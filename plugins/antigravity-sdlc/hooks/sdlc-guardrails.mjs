#!/usr/bin/env node

import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  DIR_CHANGE_COMMANDS,
  SHELL_EXECUTABLES,
  decodePowerShellEncodedCommand,
  extractCommand,
  extractCommandSubstitutions,
  extractCwd,
  extractDirectoryChangeTarget,
  isPowerShellEncodedFlag,
  normalizeExeName,
  splitSegments,
  stripLeadingPrefixes,
  tokenizeSegment,
} from "./lib/parser.mjs";
import { normalizeSdlcConfig, resolveRepoSdlcConfig } from "./lib/config.mjs";
import { checkGitCommand, resolveCurrentGitBranch } from "./lib/rules-git.mjs";
import { checkDirectDbCli, checkDotnetEf } from "./lib/rules-db.mjs";
import {
  PS_DELETE_COMMANDS,
  checkPowerShellDeleteCommand,
  checkRmCommand,
} from "./lib/rules-wipe.mjs";

function allow() {
  process.stdout.write(JSON.stringify({ decision: "allow" }) + "\n");
}

function deny(reason) {
  process.stdout.write(JSON.stringify({ decision: "deny", reason }) + "\n");
}

function isFailClosedEnabled() {
  return process.env.SDLC_GUARDRAIL_FAIL_CLOSED !== "0";
}

function evaluateCommandLine(commandLine, optionsOrDepth = {}, depthArg = 0) {
  let options = {};
  let depth = depthArg;
  if (typeof optionsOrDepth === "number") {
    depth = optionsOrDepth;
  } else if (optionsOrDepth && typeof optionsOrDepth === "object") {
    options = optionsOrDepth;
    if (typeof options.depth === "number") {
      depth = options.depth;
    }
  }

  if (depth > 3) {
    return "[SDLC Guardrail] Command nesting depth exceeded (> 3); blocked to prevent guardrail bypass.";
  }
  let currentCwd = options.cwd || process.cwd();
  const branchResolver =
    typeof options.branchResolver === "function" ? options.branchResolver : resolveCurrentGitBranch;
  const allowGitCommit = options.allowGitCommit === true;

  const segments = splitSegments(commandLine);

  for (const segment of segments) {
    const rawTokens = tokenizeSegment(segment);
    const { tokens, envOverrides: segEnv } = stripLeadingPrefixes(rawTokens);
    const envOverrides = options.envOverrides ? { ...options.envOverrides, ...segEnv } : segEnv;

    const substitutions = extractCommandSubstitutions(segment);
    for (const subCmd of substitutions) {
      const subReason = evaluateCommandLine(
        subCmd,
        {
          cwd: currentCwd,
          branchResolver,
          envOverrides,
          allowGitCommit,
          repoConfig: options.repoConfig,
        },
        depth + 1
      );
      if (subReason) return subReason;
    }

    if (tokens.length === 0) continue;

    const exe = normalizeExeName(tokens[0].text);

    if (DIR_CHANGE_COMMANDS.has(exe)) {
      const targetDir = extractDirectoryChangeTarget(tokens);
      if (targetDir && targetDir !== "-") {
        currentCwd = path.resolve(currentCwd, targetDir);
      }
      continue;
    }

    const effectiveConfig = options.repoConfig
      ? normalizeSdlcConfig(options.repoConfig)
      : resolveRepoSdlcConfig(currentCwd);

    const dbCliReason = checkDirectDbCli(exe, effectiveConfig);
    if (dbCliReason) return dbCliReason;

    if (exe === "git") {
      const reason = checkGitCommand(tokens, currentCwd, branchResolver, envOverrides, allowGitCommit);
      if (reason) return reason;
    }

    if (exe === "dotnet") {
      const reason = checkDotnetEf(tokens, effectiveConfig);
      if (reason) return reason;
    }

    if (exe === "rm") {
      const reason = checkRmCommand(tokens) || checkPowerShellDeleteCommand(tokens);
      if (reason) return reason;
    }

    if (PS_DELETE_COMMANDS.has(exe)) {
      const reason = checkPowerShellDeleteCommand(tokens);
      if (reason) return reason;
    }

    if (SHELL_EXECUTABLES.has(exe)) {
      const isPowerShell = exe === "pwsh" || exe === "powershell";
      for (let i = 1; i < tokens.length; i++) {
        const flag = tokens[i].text.toLowerCase();
        if (isPowerShell && isPowerShellEncodedFlag(flag)) {
          if (i + 1 >= tokens.length) {
            return "[SDLC Guardrail] Unreadable PowerShell -EncodedCommand payload is blocked.";
          }
          const decoded = decodePowerShellEncodedCommand(tokens[i + 1].text);
          if (!decoded) {
            return "[SDLC Guardrail] Unreadable PowerShell -EncodedCommand payload is blocked.";
          }
          const nestedReason = evaluateCommandLine(
            decoded,
            {
              cwd: currentCwd,
              branchResolver,
              envOverrides,
              allowGitCommit,
              repoConfig: options.repoConfig,
            },
            depth + 1
          );
          if (nestedReason) return nestedReason;
          i++;
          continue;
        }
        if ((flag === "-c" || flag === "-command" || flag === "/c") && i + 1 < tokens.length) {
          const nestedReason = evaluateCommandLine(
            tokens[i + 1].text,
            {
              cwd: currentCwd,
              branchResolver,
              envOverrides,
              allowGitCommit,
              repoConfig: options.repoConfig,
            },
            depth + 1
          );
          if (nestedReason) return nestedReason;
          i++;
        }
      }
    }
  }

  return null;
}

function handleStdinPayload(raw, options = {}) {
  const failClosed =
    typeof options.failClosed === "boolean" ? options.failClosed : isFailClosedEnabled();

  if (typeof raw !== "string" || raw.trim().length === 0) {
    return failClosed
      ? {
          decision: "deny",
          reason:
            "[SDLC Guardrail] Empty or unreadable hook stdin payload blocked (fail-closed; set SDLC_GUARDRAIL_FAIL_CLOSED=0 to allow).",
        }
      : { decision: "allow" };
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return failClosed
      ? {
          decision: "deny",
          reason:
            "[SDLC Guardrail] Malformed JSON hook payload blocked (fail-closed; set SDLC_GUARDRAIL_FAIL_CLOSED=0 to allow).",
        }
      : { decision: "allow" };
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return failClosed
      ? {
          decision: "deny",
          reason:
            "[SDLC Guardrail] Invalid hook payload object blocked (fail-closed; set SDLC_GUARDRAIL_FAIL_CLOSED=0 to allow).",
        }
      : { decision: "allow" };
  }

  const commandLine = extractCommand(payload);
  if (!commandLine) {
    return { decision: "allow" };
  }

  const cwd = extractCwd(payload);
  const denyReason = evaluateCommandLine(commandLine, { cwd });
  if (denyReason) {
    return { decision: "deny", reason: denyReason };
  }

  return { decision: "allow" };
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function main() {
  let raw = "";
  try {
    raw = await readStdin();
  } catch {
    if (isFailClosedEnabled()) {
      deny("[SDLC Guardrail] Failed to read hook stdin payload (fail-closed; set SDLC_GUARDRAIL_FAIL_CLOSED=0 to allow).");
    } else {
      allow();
    }
    return;
  }

  const result = handleStdinPayload(raw);
  if (result.decision === "deny") {
    deny(result.reason);
  } else {
    allow();
  }
}

export {
  evaluateCommandLine,
  extractCommand,
  extractCwd,
  resolveRepoSdlcConfig,
  handleStdinPayload,
};

const isDirectRun =
  typeof process.argv[1] === "string" &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  main().catch(() => {
    if (isFailClosedEnabled()) {
      deny("[SDLC Guardrail] Unexpected hook runtime error blocked (fail-closed; set SDLC_GUARDRAIL_FAIL_CLOSED=0 to allow).");
    } else {
      allow();
    }
  });
}
