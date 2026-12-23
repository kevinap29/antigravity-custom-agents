#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const IGNORED_DIRS = new Set([
  ".git",
  "node_modules",
  "bin",
  "obj",
  ".svelte-kit",
  "dist",
  "build",
  "packages",
  ".vs",
  ".idea",
  "TestResults",
]);

/**
 * Recursively finds files under `rootDir` up to `maxDepth` (0 = direct children of rootDir)
 * matching `predicate(filePath, entryName)`, skipping ignored directories.
 */
function findFilesByPredicate(rootDir, predicate, maxDepth = 3, ignoredDirs = IGNORED_DIRS) {
  const results = [];
  const ignoredLower = new Set(Array.from(ignoredDirs, (d) => d.toLowerCase()));

  function walk(currentDir, depth) {
    let entries;
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        if (ignoredLower.has(entry.name.toLowerCase())) {
          continue;
        }
        if (depth < maxDepth) {
          walk(fullPath, depth + 1);
        }
      } else if (entry.isFile()) {
        if (predicate(fullPath, entry.name)) {
          results.push(fullPath);
        }
      }
    }
  }

  walk(path.resolve(rootDir), 0);
  return results;
}

/**
 * Detects .NET projects (.csproj depth <= 3, .sln/.slnx depth <= 2) and classifies them
 * into legacy (.NET Framework v4.x), maui (.NET MAUI with Windows TFM), modern, or none.
 */
function detectDotnetProjects(targetDir) {
  const resolvedDir = path.resolve(targetDir);
  const csprojFiles = findFilesByPredicate(
    resolvedDir,
    (_fullPath, name) => name.toLowerCase().endsWith(".csproj"),
    3
  );
  const slnFiles = findFilesByPredicate(
    resolvedDir,
    (_fullPath, name) => {
      const lower = name.toLowerCase();
      return lower.endsWith(".sln") || lower.endsWith(".slnx");
    },
    2
  );

  let isLegacyFramework = false;
  const mauiProjects = [];
  const mauiPathSet = new Set();

  for (const projPath of csprojFiles) {
    let raw = "";
    try {
      raw = fs.readFileSync(projPath, "utf8");
    } catch {
      continue;
    }

    if (/<TargetFrameworkVersion>v4\./i.test(raw)) {
      isLegacyFramework = true;
    }

    if (/<UseMaui>\s*true\s*<\/UseMaui>/i.test(raw)) {
      const tfmMatch = raw.match(/(net\d+\.\d+-windows[\d.]+)/i);
      const windowsTfm = tfmMatch ? tfmMatch[1] : null;
      mauiProjects.push({
        path: projPath,
        name: path.basename(projPath),
        windowsTfm,
      });
      mauiPathSet.add(projPath.toLowerCase());
    }
  }

  const testProjects = csprojFiles.filter((p) => /test/i.test(path.basename(p)));
  const nonMauiTestProjects = testProjects.filter((p) => !mauiPathSet.has(p.toLowerCase()));

  let mode = "none";
  if (csprojFiles.length > 0 || slnFiles.length > 0) {
    if (isLegacyFramework) {
      mode = "legacy";
    } else if (mauiProjects.some((p) => Boolean(p.windowsTfm))) {
      mode = "maui";
    } else {
      mode = "modern";
    }
  }

  return {
    mode,
    csprojFiles,
    slnFiles,
    isLegacyFramework,
    mauiProjects,
    testProjects,
    nonMauiTestProjects,
  };
}

/**
 * Selects and deterministically orders .NET solution targets from `.sln`/`.slnx` files.
 * - Deduplicates same-directory + same-basename `.sln`/`.slnx` pairs (`App.sln` + `App.slnx`):
 *   keeps `.slnx` when `mode !== "legacy"` and `.sln` when `mode === "legacy"`.
 * - Preserves distinct-name solutions (`Api.sln` + `Worker.slnx`) in deterministic order.
 * - Prioritizes `.sln` before `.slnx` when `mode === "legacy"` for MSBuild compatibility.
 */
function selectSolutionTargets(slnFiles, mode = "modern") {
  if (!Array.isArray(slnFiles) || slnFiles.length === 0) {
    return [];
  }

  const groups = new Map();
  const sortedInputs = [...slnFiles].sort((a, b) => a.localeCompare(b));

  for (const filePath of sortedInputs) {
    const ext = path.extname(filePath);
    const lowerExt = ext.toLowerCase();
    const dir = path.dirname(filePath);
    const stem = path.basename(filePath, ext);
    const key = `${path.normalize(dir).toLowerCase()}\0${stem.toLowerCase()}`;

    if (!groups.has(key)) {
      groups.set(key, { sln: null, slnx: null, other: [] });
    }
    const group = groups.get(key);

    if (lowerExt === ".sln") {
      if (!group.sln) group.sln = filePath;
    } else if (lowerExt === ".slnx") {
      if (!group.slnx) group.slnx = filePath;
    } else {
      group.other.push(filePath);
    }
  }

  const selected = [];
  for (const group of groups.values()) {
    if (group.sln && group.slnx) {
      selected.push(mode === "legacy" ? group.sln : group.slnx);
    } else if (group.sln) {
      selected.push(group.sln);
    } else if (group.slnx) {
      selected.push(group.slnx);
    }
    for (const extra of group.other) {
      selected.push(extra);
    }
  }

  if (mode === "legacy") {
    selected.sort((a, b) => {
      const aIsSln = a.toLowerCase().endsWith(".sln") ? 0 : 1;
      const bIsSln = b.toLowerCase().endsWith(".sln") ? 0 : 1;
      if (aIsSln !== bIsSln) {
        return aIsSln - bIsSln;
      }
      return a.localeCompare(b);
    });
  } else {
    selected.sort((a, b) => a.localeCompare(b));
  }

  return selected;
}

/**
 * Monorepo-aware Node / SvelteKit detector: scans `package.json` up to depth <= 2
 * (excluding ignored directories) and returns only projects defining at least one
 * of `scripts.check`, `scripts.build`, or `scripts.test`.
 */
function detectNodeProjects(targetDir) {
  const resolvedDir = path.resolve(targetDir);
  const pkgFiles = findFilesByPredicate(
    resolvedDir,
    (_fullPath, name) => name === "package.json",
    2
  );

  const projects = [];
  for (const pkgPath of pkgFiles) {
    let pkg;
    try {
      pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    } catch {
      continue;
    }

    const scripts = pkg && typeof pkg.scripts === "object" && pkg.scripts !== null ? pkg.scripts : {};
    const checkScript = typeof scripts.check === "string" && scripts.check.trim() ? scripts.check : null;
    const buildScript = typeof scripts.build === "string" && scripts.build.trim() ? scripts.build : null;
    const testScript = typeof scripts.test === "string" && scripts.test.trim() ? scripts.test : null;

    if (!checkScript && !buildScript && !testScript) {
      continue;
    }

    const dir = path.dirname(pkgPath);
    const relRaw = path.relative(resolvedDir, dir);
    const relDir = relRaw ? relRaw.split(path.sep).join("/") : ".";

    projects.push({
      packageJsonPath: pkgPath,
      dir,
      relDir,
      name: typeof pkg.name === "string" && pkg.name.trim() ? pkg.name.trim() : relDir,
      scripts: {
        check: checkScript,
        build: buildScript,
        test: testScript,
      },
      isVitest: Boolean(testScript && /\bvitest\b/.test(testScript)),
    });
  }

  return projects;
}

/**
 * Lightweight stack auto-detection for Go (`go.mod`), Rust (`Cargo.toml`),
 * and PHP/Composer (`composer.json` with `scripts.test`).
 */
function detectExtraStacks(targetDir) {
  const resolvedDir = path.resolve(targetDir);
  const hasGo = fs.existsSync(path.join(resolvedDir, "go.mod"));
  const hasRust = fs.existsSync(path.join(resolvedDir, "Cargo.toml"));

  let hasComposerTest = false;
  const composerPath = path.join(resolvedDir, "composer.json");
  if (fs.existsSync(composerPath)) {
    try {
      const composer = JSON.parse(fs.readFileSync(composerPath, "utf8"));
      const testScript = composer?.scripts?.test;
      hasComposerTest =
        (typeof testScript === "string" && testScript.trim().length > 0) ||
        (Array.isArray(testScript) && testScript.length > 0);
    } catch {
      hasComposerTest = false;
    }
  }

  return { hasGo, hasRust, hasComposerTest };
}

function splitCommandString(raw) {
  const parts = [];
  let current = "";
  let quote = null;
  let inToken = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (quote) {
      if (ch === "\\" && quote === '"' && i + 1 < raw.length && (raw[i + 1] === '"' || raw[i + 1] === "\\")) {
        current += raw[++i];
      } else if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      inToken = true;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      inToken = true;
      continue;
    }
    if (ch === " " || ch === "\t") {
      if (inToken) {
        parts.push(current);
        current = "";
        inToken = false;
      }
      continue;
    }
    current += ch;
    inToken = true;
  }
  if (inToken) {
    parts.push(current);
  }
  return parts;
}

const ALLOWED_CUSTOM_VERIFY_EXECUTABLES = new Set([
  "dotnet",
  "npm",
  "node",
  "python",
  "python3",
  "pytest",
  "go",
  "cargo",
  "composer",
  "mvn",
  "gradle",
  "php",
  "tsc",
  "eslint",
  "vitest",
  "ruff",
  "mypy",
]);

const ALLOWED_PYTHON_MODULES = new Set([
  "unittest",
  "pytest",
  "py_compile",
  "mypy",
  "ruff",
]);

const ALLOWED_NPM_SUBCOMMANDS = new Set(["test", "run", "run-script"]);
const ALLOWED_GO_SUBCOMMANDS = new Set(["test", "vet", "build", "list", "version"]);
const ALLOWED_CARGO_SUBCOMMANDS = new Set(["test", "check", "clippy", "fmt", "build", "metadata"]);
const ALLOWED_COMPOSER_SUBCOMMANDS = new Set(["test", "validate", "check-platform-reqs"]);
const ALLOWED_DOTNET_SUBCOMMANDS = new Set([
  "build",
  "test",
  "format",
  "restore",
  "clean",
  "list",
  "pack",
  "publish",
]);
const SAFE_DOTNET_MSBUILD_PROPERTIES = new Set([
  "configuration",
  "targetframework",
  "platform",
  "runtimeidentifier",
  "treatwarningsaserrors",
  "nowarn",
  "usesharedcompilation",
  "continuousintegrationbuild",
  "deterministic",
  "selfcontained",
  "publishsinglefile",
]);

function hasControlChars(str) {
  return typeof str === "string" && /[\0\r\n]/.test(str);
}

function isPathContained(rootDir, targetPath, options = {}) {
  const { mustExist = false } = options;
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(targetPath);

  const normalizeForCompare = (p) => (process.platform === "win32" ? p.toLowerCase() : p);
  const rootCmp = normalizeForCompare(resolvedRoot);
  const targetCmp = normalizeForCompare(resolvedTarget);
  if (targetCmp !== rootCmp && !targetCmp.startsWith(rootCmp + path.sep)) {
    return false;
  }

  let realRoot;
  try {
    realRoot = fs.realpathSync(resolvedRoot);
  } catch {
    return false;
  }

  if (mustExist) {
    if (!fs.existsSync(resolvedTarget)) {
      return false;
    }
    try {
      const realTarget = fs.realpathSync(resolvedTarget);
      const rRootCmp = normalizeForCompare(realRoot);
      const rTargetCmp = normalizeForCompare(realTarget);
      return rTargetCmp === rRootCmp || rTargetCmp.startsWith(rRootCmp + path.sep);
    } catch {
      return false;
    }
  }

  // Fail closed on dangling symlinks pointing outside root
  try {
    if (fs.lstatSync(resolvedTarget).isSymbolicLink()) {
      const realTarget = fs.realpathSync(resolvedTarget);
      const rRootCmp = normalizeForCompare(realRoot);
      const rTargetCmp = normalizeForCompare(realTarget);
      return rTargetCmp === rRootCmp || rTargetCmp.startsWith(rRootCmp + path.sep);
    }
  } catch (err) {
    if (err && err.code !== "ENOENT") {
      return false;
    }
  }

  // Walk up to deepest existing ancestor to catch symlink/junction escapes for non-existent paths
  let probe = resolvedTarget;
  while (!fs.existsSync(probe)) {
    const parent = path.dirname(probe);
    if (parent === probe) {
      return false;
    }
    probe = parent;
  }
  try {
    const realProbe = fs.realpathSync(probe);
    const rRootCmp = normalizeForCompare(realRoot);
    const rProbeCmp = normalizeForCompare(realProbe);
    return rProbeCmp === rRootCmp || rProbeCmp.startsWith(rRootCmp + path.sep);
  } catch {
    return false;
  }
}

function resolveSdlcGuardrailsScriptPath() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(scriptDir, "../hooks/sdlc-guardrails.mjs"),
    path.resolve(scriptDir, "../guardrails/sdlc-guardrails.mjs"),
    path.resolve(scriptDir, "../config/plugins/antigravity-sdlc/hooks/sdlc-guardrails.mjs"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

function formatCommandLineForGuardrail(command, args) {
  const quoteArg = (token) => {
    if (token.length === 0) return '""';
    if (!/[\s"'\\]/.test(token)) return token;
    return `"${token.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  };
  return [command, ...args].map(quoteArg).join(" ");
}

function evaluateCustomCommandWithGuardrails(custom, resolvedDir) {
  const guardrailScript = resolveSdlcGuardrailsScriptPath();
  if (!guardrailScript) {
    return { valid: true };
  }

  const commandLine = formatCommandLineForGuardrail(custom.command, custom.args);
  const payload = JSON.stringify({
    cwd: custom.cwd || resolvedDir,
    tool_input: { CommandLine: commandLine },
  });

  const res = spawnSync(process.execPath, [guardrailScript], {
    input: payload,
    env: { ...process.env, SDLC_GUARDRAIL_FAIL_CLOSED: "1" },
    encoding: "utf8",
    shell: false,
    timeout: 5000,
  });

  if (res.error || res.status !== 0) {
    return {
      valid: false,
      reason: `SDLC guardrail hook failed to evaluate command (fail-closed): ${res.error?.message || `exit ${res.status}`}`,
    };
  }

  const firstLine = (res.stdout || "").trim().split(/\r?\n/)[0]?.trim() || "";
  let verdict;
  try {
    verdict = JSON.parse(firstLine);
  } catch {
    return {
      valid: false,
      reason: "SDLC guardrail hook returned invalid JSON verdict (fail-closed).",
    };
  }

  if (verdict?.decision !== "allow") {
    return {
      valid: false,
      reason: verdict?.reason || "Blocked by SDLC guardrail hook.",
    };
  }

  return { valid: true };
}

function validateScriptPathArgs(args, cwd, resolvedDir, nonPathValueFlags = new Set()) {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--") {
      break;
    }
    if (arg.startsWith("-")) {
      if (nonPathValueFlags.has(arg.toLowerCase()) && !arg.includes("=")) {
        i++;
      }
      continue;
    }
    const candidate = path.resolve(cwd, arg);
    if (!isPathContained(resolvedDir, candidate)) {
      return {
        valid: false,
        reason: `Argument path '${arg}' escapes target repository root.`,
      };
    }
  }
  return { valid: true };
}

function validateExecutableArgs(exe, args, cwd, resolvedDir) {
  if (exe === "node") {
    const blockedFlags = new Set([
      "-e",
      "--eval",
      "-p",
      "--print",
      "-r",
      "--require",
      "--import",
      "--loader",
      "--experimental-loader",
      "--input-type",
      "--conditions",
      "-i",
      "--interactive",
    ]);
    for (const arg of args) {
      if (arg === "--") break;
      const lower = arg.toLowerCase();
      const flagName = lower.includes("=") ? lower.slice(0, lower.indexOf("=")) : lower;
      if (blockedFlags.has(flagName)) {
        return { valid: false, reason: `Forbidden node flag '${arg}' in customVerifyCommands.` };
      }
      if (arg.startsWith("-") && !arg.startsWith("--")) {
        const shortPrefix = arg.match(/^-([a-zA-Z]+)/)?.[1] || "";
        if (/[epriC]/.test(shortPrefix)) {
          return { valid: false, reason: `Forbidden node short flag '${arg}' in customVerifyCommands.` };
        }
      }
    }
    return validateScriptPathArgs(args, cwd, resolvedDir);
  }

  if (exe === "python" || exe === "python3") {
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === "--") break;
      if (arg === "-") {
        return { valid: false, reason: "Reading Python code from stdin ('-') is forbidden in customVerifyCommands." };
      }
      const lower = arg.toLowerCase();
      if (lower === "--command" || lower.startsWith("--command=")) {
        return { valid: false, reason: `Forbidden inline Python flag '${arg}' in customVerifyCommands.` };
      }
      if (arg.startsWith("-") && !arg.startsWith("--")) {
        const rawOpts = arg.slice(1);
        for (let j = 0; j < rawOpts.length; j++) {
          const ch = rawOpts[j];
          if (ch === "c" || ch === "i") {
            return {
              valid: false,
              reason: `Forbidden inline/interactive Python flag '${arg}' in customVerifyCommands.`,
            };
          }
          if (ch === "m") {
            const attachedMod = rawOpts.slice(j + 1);
            const mod = attachedMod.length > 0 ? attachedMod : args[i + 1];
            if (!mod || !ALLOWED_PYTHON_MODULES.has(mod.toLowerCase())) {
              return {
                valid: false,
                reason: `Python module '${mod || ""}' is not in the safe test-runner allowlist (${Array.from(ALLOWED_PYTHON_MODULES).join(", ")}).`,
              };
            }
            if (attachedMod.length === 0) {
              i++;
            }
            break;
          }
          if (ch === "W" || ch === "X") {
            if (j === rawOpts.length - 1) {
              i++;
            }
            break;
          }
        }
      }
    }
    return validateScriptPathArgs(args, cwd, resolvedDir, new Set(["-m", "-w", "-x"]));
  }

  if (exe === "php") {
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === "--") break;
      if (arg.startsWith("-") && !arg.startsWith("--")) {
        const rawOpts = arg.slice(1);
        for (let j = 0; j < rawOpts.length; j++) {
          const ch = rawOpts[j];
          if ("rRBEFSad".includes(ch)) {
            return {
              valid: false,
              reason: `Forbidden inline/server php flag '${arg}' in customVerifyCommands.`,
            };
          }
          if (ch === "f" || ch === "c" || ch === "z") {
            break;
          }
        }
      }
    }
    return validateScriptPathArgs(args, cwd, resolvedDir);
  }

  if (exe === "dotnet") {
    if (args.length === 0) {
      return { valid: false, reason: "dotnet customVerifyCommand requires an allowlisted subcommand." };
    }
    const sub = args[0].toLowerCase();
    if (sub !== "--version" && sub !== "--info" && !ALLOWED_DOTNET_SUBCOMMANDS.has(sub)) {
      return {
        valid: false,
        reason: `dotnet subcommand '${args[0]}' is not allowed in customVerifyCommands.`,
      };
    }
    for (let i = 1; i < args.length; i++) {
      const arg = args[i];
      if (arg.startsWith("@")) {
        return { valid: false, reason: `MSBuild response file '${arg}' is forbidden in customVerifyCommands.` };
      }
      const lower = arg.toLowerCase();
      if (
        lower === "-t" ||
        lower === "/t" ||
        lower === "--target" ||
        lower.startsWith("-t:") ||
        lower.startsWith("/t:") ||
        lower.startsWith("--target:") ||
        lower.startsWith("--target=")
      ) {
        return { valid: false, reason: `Custom MSBuild target flag '${arg}' is forbidden in customVerifyCommands.` };
      }
      if (
        lower.startsWith("-p:") ||
        lower.startsWith("/p:") ||
        lower.startsWith("--property:") ||
        lower.startsWith("--property=") ||
        lower === "-p" ||
        lower === "/p" ||
        lower === "--property"
      ) {
        let propSpec = "";
        if (lower === "-p" || lower === "/p" || lower === "--property") {
          propSpec = args[i + 1] || "";
          i++;
        } else {
          const sepIdx = arg.search(/[:=]/);
          propSpec = sepIdx >= 0 ? arg.slice(sepIdx + 1) : "";
        }
        const pairs = propSpec.split(/[;,]/).filter((p) => p.trim().length > 0);
        if (pairs.length === 0) {
          return { valid: false, reason: `Invalid MSBuild property override '${arg}'.` };
        }
        for (const pair of pairs) {
          const eqIdx = pair.indexOf("=");
          const propName = (eqIdx >= 0 ? pair.slice(0, eqIdx) : pair).trim().toLowerCase();
          if (!SAFE_DOTNET_MSBUILD_PROPERTIES.has(propName)) {
            return {
              valid: false,
              reason: `MSBuild property '${propName}' is not in the safe allowlist.`,
            };
          }
        }
      }
    }
    return { valid: true };
  }

  if (exe === "npm") {
    if (args.length === 0) {
      return { valid: false, reason: "npm customVerifyCommand requires an allowlisted subcommand (test, run, run-script)." };
    }
    const sub = args[0].toLowerCase();
    if (!ALLOWED_NPM_SUBCOMMANDS.has(sub)) {
      return {
        valid: false,
        reason: `npm subcommand '${args[0]}' is not allowed in customVerifyCommands.`,
      };
    }
    if ((sub === "run" || sub === "run-script") && (!args[1] || args[1].startsWith("-"))) {
      return {
        valid: false,
        reason: `npm ${sub} requires an explicit script name.`,
      };
    }
    for (const arg of args) {
      const lower = arg.toLowerCase();
      if (lower.startsWith("--script-shell") || lower.includes("file:")) {
        return { valid: false, reason: `Forbidden npm argument '${arg}' in customVerifyCommands.` };
      }
    }
    return { valid: true };
  }

  if (exe === "go") {
    if (args.length === 0 || !ALLOWED_GO_SUBCOMMANDS.has(args[0].toLowerCase())) {
      return {
        valid: false,
        reason: `go subcommand '${args[0] || ""}' is not allowed in customVerifyCommands.`,
      };
    }
    for (const arg of args) {
      const lower = arg.toLowerCase();
      if (
        lower === "-toolexec" ||
        lower.startsWith("-toolexec=") ||
        lower === "-exec" ||
        lower.startsWith("-exec=")
      ) {
        return { valid: false, reason: `Forbidden go flag '${arg}' in customVerifyCommands.` };
      }
    }
    return { valid: true };
  }

  if (exe === "cargo") {
    if (args.length === 0 || !ALLOWED_CARGO_SUBCOMMANDS.has(args[0].toLowerCase())) {
      return {
        valid: false,
        reason: `cargo subcommand '${args[0] || ""}' is not allowed in customVerifyCommands.`,
      };
    }
    return { valid: true };
  }

  if (exe === "composer") {
    if (args.length === 0 || !ALLOWED_COMPOSER_SUBCOMMANDS.has(args[0].toLowerCase())) {
      return {
        valid: false,
        reason: `composer subcommand '${args[0] || ""}' is not allowed in customVerifyCommands.`,
      };
    }
    return { valid: true };
  }

  return { valid: true };
}

/**
 * Validates a `customVerifyCommands` entry against the executable allowlist,
 * argument safety rules, `cwd` containment, and `sdlc-guardrails.mjs` (fail-closed).
 */
function validateCustomVerifyCommand(custom, resolvedDir) {
  if (!custom || typeof custom !== "object") {
    return { valid: false, reason: "Invalid customVerifyCommand entry." };
  }

  const rawCommand = typeof custom.command === "string" ? custom.command.trim() : "";
  const args = Array.isArray(custom.args) ? custom.args : [];
  const cwd = typeof custom.cwd === "string" && custom.cwd.trim().length > 0 ? custom.cwd : resolvedDir;

  if (!rawCommand || hasControlChars(rawCommand) || hasControlChars(custom.name || "") || hasControlChars(cwd)) {
    return { valid: false, reason: "Command contains empty value or control characters." };
  }
  for (const arg of args) {
    if (typeof arg !== "string" || hasControlChars(arg)) {
      return { valid: false, reason: "Command arguments contain invalid or control characters." };
    }
  }

  if (rawCommand.includes("/") || rawCommand.includes("\\") || rawCommand.includes(":")) {
    return {
      valid: false,
      reason: `Executable must be a bare allowlisted command name without path separators: '${rawCommand}'.`,
    };
  }

  const exe = rawCommand.toLowerCase();
  if (!ALLOWED_CUSTOM_VERIFY_EXECUTABLES.has(exe)) {
    return {
      valid: false,
      reason: `Executable '${rawCommand}' is not in the customVerifyCommands allowlist.`,
    };
  }

  if (!isPathContained(resolvedDir, cwd, { mustExist: true })) {
    return {
      valid: false,
      reason: `Working directory '${cwd}' does not exist or escapes target repository root.`,
    };
  }
  try {
    if (!fs.statSync(cwd).isDirectory()) {
      return { valid: false, reason: `Working directory '${cwd}' is not a directory.` };
    }
  } catch {
    return { valid: false, reason: `Working directory '${cwd}' is not accessible.` };
  }

  const argValidation = validateExecutableArgs(exe, args, cwd, resolvedDir);
  if (!argValidation.valid) {
    return argValidation;
  }

  return evaluateCustomCommandWithGuardrails({ ...custom, command: rawCommand, args, cwd }, resolvedDir);
}

/**
 * Loads optional `customVerifyCommands` from `<targetDir>/.antigravity-sdlc.json`.
 * Supports `{ name?, command, args?, cwd? }` objects or simple string commands.
 */
function loadCustomVerifyCommands(targetDir) {
  const resolvedDir = path.resolve(targetDir);
  const configPath = path.join(resolvedDir, ".antigravity-sdlc.json");
  if (!fs.existsSync(configPath)) {
    return [];
  }

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(configPath, "utf8"));
  } catch {
    return [];
  }

  if (!Array.isArray(parsed?.customVerifyCommands)) {
    return [];
  }

  const commands = [];
  for (const entry of parsed.customVerifyCommands) {
    if (typeof entry === "string" && entry.trim().length > 0) {
      const tokens = splitCommandString(entry.trim());
      if (tokens.length > 0) {
        commands.push({
          name: `custom: ${entry.trim()}`,
          command: tokens[0],
          args: tokens.slice(1),
          cwd: resolvedDir,
        });
      }
      continue;
    }

    if (entry && typeof entry === "object" && typeof entry.command === "string" && entry.command.trim().length > 0) {
      const args = Array.isArray(entry.args)
        ? entry.args.filter((a) => typeof a === "string")
        : [];
      const cwd =
        typeof entry.cwd === "string" && entry.cwd.trim().length > 0
          ? path.resolve(resolvedDir, entry.cwd.trim())
          : resolvedDir;
      const name =
        typeof entry.name === "string" && entry.name.trim().length > 0
          ? entry.name.trim()
          : `custom: ${entry.command.trim()}`;
      commands.push({
        name,
        command: entry.command.trim(),
        args,
        cwd,
      });
    }
  }

  return commands;
}

/**
 * Counts direct `*.md` children under `<targetDir>/.gemini/plans`
 * (excluding subdirectories such as `archive/`).
 */
function countActivePlans(targetDir) {
  const plansDir = path.join(path.resolve(targetDir), ".gemini", "plans");
  let entries;
  try {
    entries = fs.readdirSync(plansDir, { withFileTypes: true });
  } catch {
    return 0;
  }

  let count = 0;
  for (const entry of entries) {
    if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
      count++;
    }
  }
  return count;
}

function isCommandAvailable(cmd) {
  const locator = process.platform === "win32" ? "where" : "which";
  const result = spawnSync(locator, [cmd], {
    stdio: "ignore",
    shell: false,
  });
  return result.status === 0;
}

function findMsBuild() {
  if (isCommandAvailable("msbuild")) {
    return "msbuild";
  }

  if (process.platform === "win32") {
    const programFilesX86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
    const vswhere = path.join(
      programFilesX86,
      "Microsoft Visual Studio",
      "Installer",
      "vswhere.exe"
    );
    if (fs.existsSync(vswhere)) {
      const res = spawnSync(
        vswhere,
        [
          "-latest",
          "-requires",
          "Microsoft.Component.MSBuild",
          "-find",
          "MSBuild\\**\\Bin\\MSBuild.exe",
        ],
        { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], shell: false }
      );
      if (res.status === 0 && res.stdout) {
        const first = res.stdout
          .split(/\r?\n/)
          .map((line) => line.trim())
          .find((line) => line.length > 0 && fs.existsSync(line));
        if (first) {
          return first;
        }
      }
    }
  }

  return null;
}

function parseArgs(argv) {
  let targetDir = ".";
  let skipSecurity = false;
  let strict = false;
  let noCustomCommands = false;
  let positionalUsed = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--skip-security") {
      skipSecurity = true;
      continue;
    }
    if (arg === "--strict") {
      strict = true;
      continue;
    }
    if (arg === "--no-custom-commands") {
      noCustomCommands = true;
      continue;
    }
    if (arg === "--target-dir") {
      if (i + 1 < argv.length) {
        targetDir = argv[++i];
      }
      continue;
    }
    if (arg.startsWith("--target-dir=")) {
      targetDir = arg.slice("--target-dir=".length);
      continue;
    }
    if (!arg.startsWith("-") && !positionalUsed) {
      targetDir = arg;
      positionalUsed = true;
    }
  }

  return { targetDir, skipSecurity, strict, noCustomCommands };
}

function runVerifyGate(options = {}) {
  const targetDir = options.targetDir || ".";
  const skipSecurity = Boolean(options.skipSecurity);
  const strict = Boolean(options.strict);
  const noCustomCommands = Boolean(options.noCustomCommands);
  const resolvedDir = path.resolve(targetDir);

  if (!fs.existsSync(resolvedDir) || !fs.statSync(resolvedDir).isDirectory()) {
    console.error(`[FAIL] Target directory does not exist or is not a directory: ${resolvedDir}`);
    return {
      failed: true,
      exitCode: 1,
      summary: [`[FAIL] Invalid target directory: ${resolvedDir}`],
      executedBuildTestSteps: 0,
      executedSecuritySteps: 0,
    };
  }

  let failed = false;
  let executedBuildTestSteps = 0;
  let executedSecuritySteps = 0;
  const summary = [];

  function runStep(name, command, args, cwd, extraOpts = {}, category = "build") {
    if (category === "build") {
      executedBuildTestSteps++;
    } else if (category === "security") {
      executedSecuritySteps++;
    }

    console.log(`\n[GATE] Running: ${name} ...`);
    const result = spawnSync(command, args, {
      cwd,
      stdio: "inherit",
      shell: false,
      ...extraOpts,
    });

    if (result.error) {
      console.error(`[FAIL] ${name} : ${result.error.message}`);
      failed = true;
      summary.push(`[FAIL] ${name}`);
      return false;
    }

    if (result.status !== 0) {
      console.error(`[FAIL] ${name} (exit code ${result.status ?? "unknown"})`);
      failed = true;
      summary.push(`[FAIL] ${name}`);
      return false;
    }

    console.log(`[PASS] ${name}`);
    summary.push(`[PASS] ${name}`);
    return true;
  }

  // 1. .NET Detection (Legacy .NET Framework, .NET MAUI, Modern .NET)
  const dotnetInfo = detectDotnetProjects(resolvedDir);
  if (dotnetInfo.mode === "legacy") {
    const msbuildPath = findMsBuild();
    if (msbuildPath) {
      const legacyTargets = selectSolutionTargets(dotnetInfo.slnFiles, dotnetInfo.mode);
      const target =
        legacyTargets.find((f) => f.toLowerCase().endsWith(".sln")) ||
        legacyTargets[0] ||
        dotnetInfo.csprojFiles[0];
      runStep("MSBuild (.NET Framework)", msbuildPath, [target, "/nologo", "/v:minimal"], resolvedDir);
    } else {
      summary.push(
        "[SKIP] MSBuild (.NET Framework detected, MSBuild unavailable in environment - rely on static verification)"
      );
    }
  } else if (dotnetInfo.mode === "maui") {
    if (isCommandAvailable("dotnet")) {
      for (const mp of dotnetInfo.mauiProjects) {
        if (!mp.windowsTfm) continue;
        runStep(
          `.NET MAUI Build (${mp.name} / ${mp.windowsTfm})`,
          "dotnet",
          ["build", mp.path, "-f", mp.windowsTfm, "--nologo", "--verbosity", "minimal"],
          resolvedDir
        );
      }
      for (const tp of dotnetInfo.nonMauiTestProjects) {
        runStep(
          `.NET Test (${path.basename(tp)})`,
          "dotnet",
          ["test", tp, "--nologo", "--verbosity", "minimal"],
          resolvedDir
        );
      }
    } else {
      summary.push("[SKIP] .NET MAUI (dotnet SDK not installed)");
    }
  } else if (dotnetInfo.mode === "modern") {
    if (isCommandAvailable("dotnet")) {
      const solutionTargets = selectSolutionTargets(dotnetInfo.slnFiles, dotnetInfo.mode);
      if (solutionTargets.length > 0) {
        for (const sln of solutionTargets) {
          const slnName = path.basename(sln);
          const built = runStep(
            `.NET Build (${slnName})`,
            "dotnet",
            ["build", sln, "--nologo", "--verbosity", "minimal"],
            resolvedDir
          );
          if (built && dotnetInfo.testProjects.length > 0) {
            runStep(
              `.NET Test (${slnName})`,
              "dotnet",
              ["test", sln, "--no-build", "--nologo", "--verbosity", "minimal"],
              resolvedDir
            );
          }
        }
      } else {
        let allBuilt = true;
        for (const proj of dotnetInfo.csprojFiles) {
          const ok = runStep(
            `.NET Build (${path.basename(proj)})`,
            "dotnet",
            ["build", proj, "--nologo", "--verbosity", "minimal"],
            resolvedDir
          );
          if (!ok) allBuilt = false;
        }
        if (allBuilt) {
          for (const tp of dotnetInfo.testProjects) {
            runStep(
              `.NET Test (${path.basename(tp)})`,
              "dotnet",
              ["test", tp, "--no-build", "--nologo", "--verbosity", "minimal"],
              resolvedDir
            );
          }
        }
      }
    } else {
      summary.push("[SKIP] .NET (dotnet SDK not installed)");
    }
  }

  // 2. Node / SvelteKit Detection (Monorepo-aware)
  const nodeProjects = detectNodeProjects(resolvedDir);
  if (nodeProjects.length > 0) {
    const isWin = process.platform === "win32";
    const npmCmd = isWin ? "npm.cmd" : "npm";
    if (isCommandAvailable("npm")) {
      const npmOpts = { shell: isWin };
      for (const proj of nodeProjects) {
        const suffix = proj.relDir === "." ? "" : ` (${proj.relDir})`;
        if (proj.scripts.check) {
          runStep(`npm run check${suffix}`, npmCmd, ["run", "check"], proj.dir, npmOpts);
        }
        if (proj.scripts.build) {
          runStep(`npm run build${suffix}`, npmCmd, ["run", "build"], proj.dir, npmOpts);
        }
        if (proj.scripts.test) {
          if (proj.isVitest) {
            runStep(`npm test (vitest)${suffix}`, npmCmd, ["test", "--", "--run"], proj.dir, npmOpts);
          } else {
            runStep(`npm test${suffix}`, npmCmd, ["test"], proj.dir, npmOpts);
          }
        }
      }
    } else {
      summary.push("[SKIP] Node/npm (npm not installed)");
    }
  }

  // 3. Python Detection
  const hasPythonProject =
    fs.existsSync(path.join(resolvedDir, "pyproject.toml")) ||
    fs.existsSync(path.join(resolvedDir, "requirements.txt"));
  if (hasPythonProject) {
    if (isCommandAvailable("pytest")) {
      runStep("pytest", "pytest", ["-q"], resolvedDir);
    } else {
      summary.push("[SKIP] pytest (not installed)");
    }
  }

  // 3b. Extra Stacks Detection (Go, Rust, PHP/Composer)
  const extraStacks = detectExtraStacks(resolvedDir);
  if (extraStacks.hasGo) {
    if (isCommandAvailable("go")) {
      runStep("go test", "go", ["test", "./..."], resolvedDir);
    } else {
      summary.push("[SKIP] go test (go not installed)");
    }
  }
  if (extraStacks.hasRust) {
    if (isCommandAvailable("cargo")) {
      runStep("cargo test", "cargo", ["test"], resolvedDir);
    } else {
      summary.push("[SKIP] cargo test (cargo not installed)");
    }
  }
  if (extraStacks.hasComposerTest) {
    if (isCommandAvailable("composer")) {
      const isWin = process.platform === "win32";
      runStep("composer test", isWin ? "composer.bat" : "composer", ["test"], resolvedDir, {
        shell: isWin,
      });
    } else {
      summary.push("[SKIP] composer test (composer not installed)");
    }
  }

  // 3c. Custom Verify Commands (.antigravity-sdlc.json)
  const customCommands = loadCustomVerifyCommands(resolvedDir);
  if (noCustomCommands) {
    if (customCommands.length > 0) {
      summary.push("[SKIP] customVerifyCommands (disabled via --no-custom-commands)");
    }
  } else {
    for (const custom of customCommands) {
      const validation = validateCustomVerifyCommand(custom, resolvedDir);
      if (!validation.valid) {
        const msg = `[FAIL] ${custom.name} (blocked: ${validation.reason})`;
        console.error(msg);
        failed = true;
        summary.push(msg);
        continue;
      }
      runStep(custom.name, custom.command, custom.args, custom.cwd);
    }
  }

  // 4. Static Security Scanners (unless --skip-security)
  if (!skipSecurity) {
    if (isCommandAvailable("gitleaks")) {
      runStep(
        "Gitleaks (Secrets Scan)",
        "gitleaks",
        ["detect", "--source", ".", "--no-git", "--redact"],
        resolvedDir,
        {},
        "security"
      );
    } else {
      summary.push("[SKIP] Gitleaks (not installed)");
    }

    if (isCommandAvailable("semgrep")) {
      runStep(
        "Semgrep (SAST Scan)",
        "semgrep",
        ["scan", "--config", "auto", "--error", "--quiet"],
        resolvedDir,
        {},
        "security"
      );
    } else {
      summary.push("[SKIP] Semgrep (not installed)");
    }

    if (isCommandAvailable("trivy")) {
      runStep(
        "Trivy (Dependency Scan)",
        "trivy",
        ["fs", "--severity", "HIGH,CRITICAL", "--exit-code", "1", "--quiet", "."],
        resolvedDir,
        {},
        "security"
      );
    } else {
      summary.push("[SKIP] Trivy (not installed)");
    }
  }

  if (executedBuildTestSteps === 0) {
    summary.push(
      "[WARN] No build/test stack detected (.NET, Node, Python, Go, Rust, PHP/Composer, customVerifyCommands) — 0 build/test checks executed. Run stack-specific verification manually."
    );
    if (strict) {
      failed = true;
    }
  }

  if (!skipSecurity && executedSecuritySteps === 0) {
    summary.push(
      "[WARN] No static security scanners (gitleaks, semgrep, trivy) installed — 0 security scans executed."
    );
  }

  const activePlansCount = countActivePlans(resolvedDir);
  if (activePlansCount > 10) {
    summary.push(
      `[WARN] Found ${activePlansCount} active plan files in .gemini/plans/ (> 10). Archive completed plans to .gemini/plans/archive/ to keep the workspace tidy.`
    );
  }

  console.log("\n========== VERIFY GATE SUMMARY ==========");
  for (const line of summary) {
    console.log(line);
  }
  console.log("=========================================");

  return {
    failed,
    exitCode: failed ? 1 : 0,
    summary,
    executedBuildTestSteps,
    executedSecuritySteps,
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const result = runVerifyGate(args);
  process.exit(result.exitCode);
}

export {
  IGNORED_DIRS,
  ALLOWED_CUSTOM_VERIFY_EXECUTABLES,
  findFilesByPredicate,
  detectDotnetProjects,
  selectSolutionTargets,
  detectNodeProjects,
  detectExtraStacks,
  loadCustomVerifyCommands,
  validateCustomVerifyCommand,
  countActivePlans,
  parseArgs,
  runVerifyGate,
};

const isDirectRun =
  typeof process.argv[1] === "string" &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  main();
}
