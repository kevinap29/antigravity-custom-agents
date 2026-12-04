import { execFileSync } from "node:child_process";

const PROTECTED_BRANCHES = new Set(["main", "master", "develop"]);

const GIT_GLOBAL_VALUE_FLAGS = new Set([
  "-C",
  "-c",
  "--git-dir",
  "--work-tree",
  "--namespace",
  "--exec-path",
  "--super-prefix",
  "--config-env",
]);

const GIT_PUSH_VALUE_FLAGS = new Set([
  "--repo",
  "--receive-pack",
  "--exec",
  "-o",
  "--push-option",
]);

const GIT_CHECKOUT_VALUE_FLAGS = new Set([
  "-b",
  "-B",
  "--orphan",
  "--conflict",
  "-U",
  "--unified",
  "--pathspec-from-file",
]);

const GIT_RESTORE_VALUE_FLAGS = new Set([
  "-s",
  "--source",
  "--conflict",
  "--pathspec-from-file",
]);

const GIT_BRANCH_VALUE_FLAGS = new Set([
  "--contains",
  "--no-contains",
  "--merged",
  "--no-merged",
  "--points-at",
  "--sort",
  "--format",
  "-u",
  "--set-upstream-to",
]);

function isDotWorktreeTarget(raw) {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  return trimmed === "." || trimmed === "./" || trimmed === ".\\" || trimmed === ":/";
}

function extractTargetBranch(refspec) {
  let spec = refspec.replace(/^\+/, "");
  const colonIdx = spec.indexOf(":");
  if (colonIdx !== -1) {
    spec = spec.slice(colonIdx + 1);
  }
  spec = spec.replace(/^refs\/heads\//i, "");
  return spec.trim();
}

function resolveCurrentGitBranch(globalGitArgs, cwd, envOverrides = {}) {
  try {
    const env =
      envOverrides && Object.keys(envOverrides).length > 0
        ? { ...process.env, ...envOverrides }
        : process.env;
    const out = execFileSync("git", [...globalGitArgs, "rev-parse", "--abbrev-ref", "HEAD"], {
      cwd: cwd || process.cwd(),
      env,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 1500,
    });
    return out.trim();
  } catch {
    return null;
  }
}

function checkGitCommand(tokens, cwd, branchResolver, envOverrides = {}, allowGitCommit = false) {
  let i = 1;
  const globalGitArgs = [];
  while (i < tokens.length) {
    const t = tokens[i].text;
    if (t === "--") {
      i++;
      break;
    }
    if (GIT_GLOBAL_VALUE_FLAGS.has(t)) {
      if (i + 1 < tokens.length && (t === "-C" || t === "--git-dir" || t === "--work-tree")) {
        globalGitArgs.push(t, tokens[i + 1].text);
      }
      i += 2;
      continue;
    }
    if (
      t.startsWith("--git-dir=") ||
      t.startsWith("--work-tree=") ||
      (t.startsWith("-C") && t.length > 2)
    ) {
      globalGitArgs.push(t);
      i++;
      continue;
    }
    if (t.startsWith("-")) {
      i++;
      continue;
    }
    break;
  }

  if (i >= tokens.length) {
    return null;
  }

  const subcmd = tokens[i].text.toLowerCase();

  if (subcmd === "commit") {
    const commitAllowed =
      allowGitCommit === true || process.env.SDLC_ALLOW_GIT_COMMIT === "1";
    if (!commitAllowed) {
      return "[SDLC Guardrail] Autonomous 'git commit' is blocked. Require explicit user confirmation (or set SDLC_ALLOW_GIT_COMMIT=1 for intentional manual override).";
    }
    return null;
  }

  if (subcmd === "reset") {
    for (let j = i + 1; j < tokens.length; j++) {
      if (tokens[j].text === "--hard") {
        return "[SDLC Guardrail] Destructive 'git reset --hard' is blocked. Require explicit user confirmation outside automated agent runs.";
      }
    }
    return null;
  }

  if (subcmd === "clean") {
    let hasDryRun = false;
    let hasForce = false;
    let hasDir = false;
    let hasIgnored = false;
    for (let j = i + 1; j < tokens.length; j++) {
      const arg = tokens[j].text;
      if (arg === "--") break;
      if (arg === "-e" || arg === "--exclude") {
        j++;
        continue;
      }
      if (arg.startsWith("-e") && arg.length > 2) continue;
      if (arg === "--dry-run") hasDryRun = true;
      if (arg === "--force") hasForce = true;
      if (/^-[a-zA-Z]+$/.test(arg)) {
        if (arg.includes("n")) hasDryRun = true;
        if (arg.includes("f")) hasForce = true;
        if (arg.includes("d")) hasDir = true;
        if (arg.includes("x") || arg.includes("X")) hasIgnored = true;
      }
    }
    if (hasDryRun) {
      return null;
    }
    if (hasForce && (hasDir || hasIgnored)) {
      return "[SDLC Guardrail] Destructive 'git clean' (-fd/-fx/-fX/-fdx) is blocked. Require explicit user confirmation.";
    }
    return null;
  }

  if (subcmd === "checkout") {
    let afterDoubleDash = false;
    for (let j = i + 1; j < tokens.length; j++) {
      const arg = tokens[j].text;
      if (!afterDoubleDash && arg === "--") {
        afterDoubleDash = true;
        continue;
      }
      if (!afterDoubleDash && GIT_CHECKOUT_VALUE_FLAGS.has(arg)) {
        j++;
        continue;
      }
      if (!afterDoubleDash && arg.startsWith("-")) {
        continue;
      }
      if (isDotWorktreeTarget(arg)) {
        return "[SDLC Guardrail] Destructive 'git checkout .' / 'git checkout -- .' discards all unstaged worktree changes and is blocked. Require explicit user confirmation.";
      }
    }
    return null;
  }

  if (subcmd === "restore") {
    let hasStaged = false;
    let hasWorktree = false;
    let afterDoubleDash = false;
    const targets = [];

    for (let j = i + 1; j < tokens.length; j++) {
      const arg = tokens[j].text;
      if (!afterDoubleDash && arg === "--") {
        afterDoubleDash = true;
        continue;
      }
      if (!afterDoubleDash && GIT_RESTORE_VALUE_FLAGS.has(arg)) {
        j++;
        continue;
      }
      if (!afterDoubleDash && arg.startsWith("-")) {
        if (arg === "--staged" || arg === "-S") {
          hasStaged = true;
        } else if (arg === "--worktree" || arg === "-W") {
          hasWorktree = true;
        } else if (/^-[a-zA-Z]+$/.test(arg)) {
          if (arg.includes("S")) hasStaged = true;
          if (arg.includes("W")) hasWorktree = true;
        }
        continue;
      }
      targets.push(arg);
    }

    const modifiesWorktree = hasWorktree || !hasStaged;
    if (modifiesWorktree && targets.some((t) => isDotWorktreeTarget(t))) {
      return "[SDLC Guardrail] Destructive 'git restore .' discards all unstaged worktree changes and is blocked. Use targeted file paths or require explicit user confirmation.";
    }
    return null;
  }

  if (subcmd === "branch") {
    let hasDelete = false;
    let hasForce = false;
    let hasForceDelete = false;
    let afterDoubleDash = false;
    const branches = [];

    for (let j = i + 1; j < tokens.length; j++) {
      const arg = tokens[j].text;
      if (!afterDoubleDash && arg === "--") {
        afterDoubleDash = true;
        continue;
      }
      if (!afterDoubleDash && GIT_BRANCH_VALUE_FLAGS.has(arg)) {
        j++;
        continue;
      }
      if (!afterDoubleDash && arg.startsWith("-")) {
        if (arg === "-D") {
          hasForceDelete = true;
        } else if (arg === "-d" || arg === "--delete") {
          hasDelete = true;
        } else if (arg === "-f" || arg === "--force") {
          hasForce = true;
        } else if (/^-[a-zA-Z]+$/.test(arg)) {
          if (arg.includes("D")) hasForceDelete = true;
          if (arg.includes("d")) hasDelete = true;
          if (arg.includes("f")) hasForce = true;
        }
        continue;
      }
      branches.push(arg);
    }

    if (hasForceDelete || (hasDelete && hasForce)) {
      for (const branch of branches) {
        const normalized = branch.replace(/^refs\/heads\//i, "").trim().toLowerCase();
        if (PROTECTED_BRANCHES.has(normalized)) {
          return `[SDLC Guardrail] Force-deleting protected branch '${branch}' is blocked.`;
        }
      }
    }
    return null;
  }

  if (subcmd === "stash") {
    for (let j = i + 1; j < tokens.length; j++) {
      const arg = tokens[j].text;
      if (arg === "--") break;
      if (arg.startsWith("-")) continue;
      if (arg.toLowerCase() === "clear") {
        return "[SDLC Guardrail] Destructive 'git stash clear' wipes all stashed work and is blocked. Require explicit user confirmation.";
      }
      break;
    }
    return null;
  }

  if (subcmd !== "push") {
    return null;
  }

  i++;
  const positional = [];
  let endOfFlags = false;
  let isForcePush = false;
  while (i < tokens.length) {
    const t = tokens[i].text;
    if (!endOfFlags && t === "--") {
      endOfFlags = true;
      i++;
      continue;
    }
    if (!endOfFlags && GIT_PUSH_VALUE_FLAGS.has(t)) {
      i += 2;
      continue;
    }
    if (
      !endOfFlags &&
      (t === "-f" ||
        t === "--force" ||
        t === "--force-with-lease" ||
        t.startsWith("--force-with-lease=") ||
        t === "--force-if-includes" ||
        (/^-[a-zA-Z]+$/.test(t) && t.includes("f")))
    ) {
      isForcePush = true;
      i++;
      continue;
    }
    if (!endOfFlags && t.startsWith("-")) {
      i++;
      continue;
    }
    if (t.startsWith("+")) {
      isForcePush = true;
    }
    positional.push(t);
    i++;
  }

  if (isForcePush) {
    return "[SDLC Guardrail] Force push ('--force', '-f', '--force-with-lease', '--force-if-includes', or '+refspec') is blocked to prevent remote history loss.";
  }

  // Implicit push ('git push' or 'git push origin') -> resolve active branch
  if (positional.length <= 1) {
    const resolveBranch = typeof branchResolver === "function" ? branchResolver : resolveCurrentGitBranch;
    const currentBranch = resolveBranch(globalGitArgs, cwd, envOverrides);
    if (currentBranch && PROTECTED_BRANCHES.has(currentBranch.toLowerCase())) {
      return `[SDLC Guardrail] Implicit git push while on protected branch '${currentBranch}' is blocked. Switch to a feature branch and open a PR instead.`;
    }
    if (positional.length === 1) {
      const target = extractTargetBranch(positional[0]);
      if (PROTECTED_BRANCHES.has(target.toLowerCase())) {
        return `[SDLC Guardrail] Direct git push to protected branch '${target}' is blocked. Push to a feature branch and open a PR instead.`;
      }
    }
    return null;
  }

  const refspecs = positional.slice(1);
  for (const refspec of refspecs) {
    const target = extractTargetBranch(refspec);
    if (PROTECTED_BRANCHES.has(target.toLowerCase())) {
      return `[SDLC Guardrail] Direct git push to protected branch '${target}' is blocked. Push to a feature branch and open a PR instead.`;
    }
  }

  return null;
}

export {
  PROTECTED_BRANCHES,
  extractTargetBranch,
  resolveCurrentGitBranch,
  checkGitCommand,
};
