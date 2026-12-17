#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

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

  return { targetDir, skipSecurity, strict };
}

function runVerifyGate(options = {}) {
  const targetDir = options.targetDir || ".";
  const skipSecurity = Boolean(options.skipSecurity);
  const strict = Boolean(options.strict);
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
  for (const custom of customCommands) {
    runStep(custom.name, custom.command, custom.args, custom.cwd);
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
  findFilesByPredicate,
  detectDotnetProjects,
  selectSolutionTargets,
  detectNodeProjects,
  detectExtraStacks,
  loadCustomVerifyCommands,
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
