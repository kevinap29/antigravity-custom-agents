#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import readline from "node:readline";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(__dirname, "..");

export const CORE_AGENTS = Object.freeze([
  "code-explorer.md",
  "devops-release.md",
  "fullstack-engineer.md",
  "pr-fixer.md",
  "qa-auditor.md",
  "team-lead.md",
  "ui-prototyper.md",
]);

export const STACK_PACKS = Object.freeze({
  dotnet: "dotnet-backend.md",
  webforms: "webforms-legacy.md",
  "frontend-mobile": "frontend-mobile.md",
  db: "db-engineer.md",
});

export const ALL_STACKS = Object.freeze(Object.keys(STACK_PACKS));

export const ALL_AGENTS = Object.freeze(
  [...CORE_AGENTS, ...Object.values(STACK_PACKS)].sort()
);

export const LEGACY_BUNDLE_AGENTS = Object.freeze([
  "db-data-engineer.md",
  "devops-git-ops.md",
  "dotnet-cqrs-dev.md",
  "dotnet-webforms-dev.md",
  "frontend-mobile-dev.md",
  "pr-review-fixer.md",
  "qa-code-reviewer.md",
  "sdlc-team-lead.md",
]);

export const LEGACY_BUNDLE_SKILLS = Object.freeze([
  "dotnet-webforms-patterns",
  "frontend-mobile-patterns",
  "portainer-harbor-deploy",
]);

export const EXPECTED_SDLC_FILES = Object.freeze([
  "plugin.json",
  "hooks.json",
  "hooks/sdlc-guardrails.mjs",
  "hooks/lib/config.mjs",
  "hooks/lib/parser.mjs",
  "hooks/lib/rules-db.mjs",
  "hooks/lib/rules-git.mjs",
  "hooks/lib/rules-wipe.mjs",
  "rules/ENGINEERING_RULES.md",
  "rules/RATIO_PROFILES.md",
  "rules/TEAM_LEAD_OPTIONAL_GATES.md",
  "rules/UI_STANDARDS.md",
  "scripts/verify-gate.mjs",
  "scripts/verify-gate.ps1",
  "skills/db-sql-patterns/SKILL.md",
  "skills/dotnet-cqrs-patterns/SKILL.md",
  "skills/dotnet-webforms-patterns/SKILL.md",
  "skills/frontend-mobile-patterns/SKILL.md",
  "skills/portainer-harbor-deploy/SKILL.md",
]);

export const EXPECTED_RTK_FILES = Object.freeze([
  "plugin.json",
  "hooks.json",
  "rules/AGENTS.md",
]);

export function parseStacks(rawValue) {
  if (typeof rawValue !== "string") {
    throw new Error("Invalid stacks value: expected string.");
  }
  const trimmed = rawValue.trim().toLowerCase();
  if (!trimmed) {
    throw new Error(
      `Invalid stack pack value: ''. Valid options: ${ALL_STACKS.join(", ")}, all, none.`
    );
  }
  if (trimmed === "all") {
    return [...ALL_STACKS];
  }
  if (trimmed === "none") {
    return [];
  }

  const parts = trimmed
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    throw new Error(
      `Invalid stack pack value: '${rawValue}'. Valid options: ${ALL_STACKS.join(", ")}, all, none.`
    );
  }

  const selected = new Set();
  for (const token of parts) {
    if (token === "all" || token === "none") {
      throw new Error(
        `Cannot combine '${token}' with other stack packs in '${rawValue}'.`
      );
    }
    if (!Object.prototype.hasOwnProperty.call(STACK_PACKS, token)) {
      throw new Error(
        `Unknown stack pack '${token}'. Valid options: ${ALL_STACKS.join(", ")}, all, none.`
      );
    }
    selected.add(token);
  }

  return ALL_STACKS.filter((s) => selected.has(s));
}

export function resolveTargetHome(env = process.env) {
  if (env.ANTIGRAVITY_HOME && env.ANTIGRAVITY_HOME.trim()) {
    return env.ANTIGRAVITY_HOME.trim();
  }
  if (env.HOME && env.HOME.trim()) {
    return env.HOME.trim();
  }
  if (env.USERPROFILE && env.USERPROFILE.trim()) {
    return env.USERPROFILE.trim();
  }
  return os.homedir();
}

export function loadCatalog(catalogPath = path.join(__dirname, "i18n.catalog.json")) {
  return JSON.parse(fs.readFileSync(catalogPath, "utf8"));
}

export function createTranslator(catalog, language = "en", isWindows = process.platform === "win32") {
  const lang = language === "id" ? "id" : "en";
  const suffix = isWindows ? "__win" : "__unix";
  const dict = catalog[lang] || catalog.en || {};
  const enDict = catalog.en || {};
  const has = (o, k) => Boolean(o) && Object.prototype.hasOwnProperty.call(o, k);

  return function t(key, ...args) {
    const platKey = `${key}${suffix}`;
    let tpl = null;
    if (has(dict, platKey)) tpl = dict[platKey];
    else if (has(dict, key)) tpl = dict[key];
    else if (has(enDict, platKey)) tpl = enDict[platKey];
    else if (has(enDict, key)) tpl = enDict[key];

    if (typeof tpl !== "string") {
      return key;
    }
    if (args.length > 0) {
      tpl = tpl.replace(/\{(\d+)\}/g, (match, idxStr) => {
        const idx = Number(idxStr);
        return idx < args.length ? String(args[idx]) : match;
      });
    }
    return tpl;
  };
}

function readAddonsProfile(addonsPath) {
  if (!fs.existsSync(addonsPath)) {
    return { exists: false, valid: true, data: {} };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(addonsPath, "utf8"));
    return { exists: true, valid: true, data: parsed && typeof parsed === "object" ? parsed : {} };
  } catch {
    return { exists: true, valid: false, data: {} };
  }
}

function findCommand(binName, env = process.env) {
  const whichCmd = process.platform === "win32" ? "where.exe" : "which";
  const res = spawnSync(whichCmd, [binName], { encoding: "utf8", env });
  if (res.status === 0 && res.stdout) {
    const first = res.stdout.trim().split(/\r?\n/)[0]?.trim();
    if (first) return first;
  }
  return null;
}

function findPython3(env = process.env) {
  for (const candidate of ["python3", "python", "py"]) {
    const cmdPath = findCommand(candidate, env);
    if (!cmdPath) continue;
    const res = spawnSync(cmdPath, ["--version"], { encoding: "utf8", env });
    const verText = `${res.stdout || ""} ${res.stderr || ""}`.trim();
    if (res.status === 0 && /Python\s+3\./.test(verText)) {
      return { command: cmdPath, version: verText };
    }
  }
  return null;
}

function safeRealpath(targetPath) {
  try {
    return fs.realpathSync.native ? fs.realpathSync.native(targetPath) : fs.realpathSync(targetPath);
  } catch {
    return null;
  }
}

function lstatExists(targetPath) {
  try {
    fs.lstatSync(targetPath);
    return true;
  } catch {
    return false;
  }
}

function removePathIfExists(targetPath, recursive = false) {
  if (!lstatExists(targetPath)) return false;
  fs.rmSync(targetPath, { recursive, force: true });
  return true;
}

function formatTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

async function askQuestion(promptText) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await new Promise((resolve) => rl.question(promptText, (ans) => resolve(ans)));
  } finally {
    rl.close();
  }
}

async function resolveUiLanguage({ explicitLanguage, addonsProfile, isInteractive, allowSaved }) {
  if (explicitLanguage !== undefined && explicitLanguage !== "") {
    const norm = String(explicitLanguage).trim().toLowerCase();
    if (norm === "en" || norm === "id") {
      return norm;
    }
    throw new Error(`Invalid --ui-language value: '${explicitLanguage}'. Valid options: en, id.`);
  }

  if (allowSaved && addonsProfile.valid && typeof addonsProfile.data.uiLanguage === "string") {
    const savedNorm = addonsProfile.data.uiLanguage.trim().toLowerCase();
    if (savedNorm === "en" || savedNorm === "id") {
      return savedNorm;
    }
  }

  if (isInteractive) {
    process.stdout.write("Select CLI language / Pilih bahasa CLI:\n");
    process.stdout.write("  [1] English (Default) | [2] Bahasa Indonesia\n");
    const choice = (await askQuestion("Enter choice / Masukkan pilihan (1/2) [Default: 1]: ")).trim();
    if (choice === "2") return "id";
    return "en";
  }

  return "en";
}

function parseCliArgs(argv) {
  if (argv.length === 0 || argv[0] === "-h" || argv[0] === "--help") {
    return { help: true };
  }

  const command = argv[0];
  if (!["install", "update", "verify", "uninstall"].includes(command)) {
    throw new Error(`Unknown command '${command}'. Expected: install, update, verify, uninstall.`);
  }

  const opts = {
    command,
    lite: false,
    stacks: null,
    addStacks: null,
    geminiMode: null,
    responseLanguage: "",
    uiLanguage: "",
    nonInteractive: false,
    withSecurityTools: false,
    withMemory: false,
    qdrantMode: "",
    withTunnel: false,
    installRtk: false,
    help: false,
  };

  const rest = argv.slice(1);
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    const nextVal = () => {
      if (i + 1 >= rest.length) throw new Error(`Missing value for flag '${arg}'.`);
      i++;
      return rest[i];
    };

    if (arg === "-h" || arg === "--help") {
      opts.help = true;
      return opts;
    } else if (arg === "--lite" || arg === "-Lite") {
      opts.lite = true;
    } else if (arg.startsWith("--stacks=")) {
      opts.stacks = arg.slice("--stacks=".length);
    } else if (arg === "--stacks" || arg === "-Stacks") {
      opts.stacks = nextVal();
    } else if (arg.startsWith("--add-stacks=")) {
      opts.addStacks = arg.slice("--add-stacks=".length);
    } else if (arg === "--add-stacks" || arg === "-AddStacks") {
      opts.addStacks = nextVal();
    } else if (arg.startsWith("--gemini-mode=")) {
      opts.geminiMode = arg.slice("--gemini-mode=".length).trim().toLowerCase();
    } else if (arg === "--gemini-mode" || arg === "-GeminiMdMode") {
      opts.geminiMode = nextVal().trim().toLowerCase();
    } else if (arg.startsWith("--response-language=")) {
      opts.responseLanguage = arg.slice("--response-language=".length);
    } else if (arg === "--response-language" || arg === "-ResponseLanguage") {
      opts.responseLanguage = nextVal();
    } else if (arg.startsWith("--ui-language=")) {
      opts.uiLanguage = arg.slice("--ui-language=".length).trim().toLowerCase();
    } else if (arg === "--ui-language" || arg === "-UiLanguage") {
      opts.uiLanguage = nextVal().trim().toLowerCase();
    } else if (arg === "--non-interactive" || arg === "-NonInteractive") {
      opts.nonInteractive = true;
    } else if (arg === "--with-security-tools" || arg === "-WithSecurityTools") {
      opts.withSecurityTools = true;
    } else if (arg === "--with-memory" || arg === "-WithMemory") {
      opts.withMemory = true;
    } else if (arg.startsWith("--qdrant-mode=")) {
      opts.qdrantMode = arg.slice("--qdrant-mode=".length).trim().toLowerCase();
    } else if (arg === "--qdrant-mode" || arg === "-QdrantMode") {
      opts.qdrantMode = nextVal().trim().toLowerCase();
    } else if (arg === "--with-tunnel" || arg === "-WithTunnel") {
      opts.withTunnel = true;
    } else if (arg === "--install-rtk" || arg === "-InstallRtk") {
      opts.installRtk = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (opts.geminiMode !== null && !["prompt", "overwrite", "merge", "skip"].includes(opts.geminiMode)) {
    throw new Error(
      `Invalid --gemini-mode value: '${opts.geminiMode}'. Valid options: prompt, overwrite, merge, skip.`
    );
  }
  if (opts.qdrantMode && !["local", "localhost", "remote"].includes(opts.qdrantMode)) {
    throw new Error(
      `Invalid --qdrant-mode value: '${opts.qdrantMode}'. Valid options: local, localhost, remote.`
    );
  }

  return opts;
}

function getHelpText() {
  return [
    "Usage: node scripts/cli.mjs <install|update|verify|uninstall> [options]",
    "",
    "Options:",
    "  --lite                      Install Core only (7 core agents + SDLC + GEMINI.md; skip RTK, Memory, scanners, tunnel)",
    "  --stacks=<csv|all|none>     Select optional stack packs (dotnet,webforms,frontend-mobile,db, all, none)",
    "  --add-stacks=<csv|all>      (update) Merge additional stack packs into saved installedStacks",
    "  --gemini-mode=<mode>        prompt | overwrite | merge | skip",
    "  --response-language=<lang>  AI response language in GEMINI.md (default: English)",
    "  --ui-language=<en|id>       CLI output language (en or id)",
    "  --non-interactive           Run without interactive prompts",
    "  --with-memory               Enable Central Memory MCP files (with --qdrant-mode=local|localhost|remote)",
    "  --with-tunnel               Enable Qdrant SSH tunnel scripts (Windows, remote mode)",
    "  -h, --help                  Show this help message",
  ].join("\n");
}

function normalizeSavedStacks(addonsData) {
  if (!Array.isArray(addonsData.installedStacks)) {
    return [...ALL_STACKS];
  }
  const set = new Set();
  for (const s of addonsData.installedStacks) {
    const norm = String(s).trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(STACK_PACKS, norm)) {
      set.add(norm);
    }
  }
  return ALL_STACKS.filter((s) => set.has(s));
}

function buildPaths(resolvedHome, repoRoot) {
  const geminiDir = path.join(resolvedHome, ".gemini");
  return {
    repoRoot,
    sourceAgents: path.join(repoRoot, "agents"),
    sourcePluginsSdlc: path.join(repoRoot, "plugins", "antigravity-sdlc"),
    sourcePluginsRtk: path.join(repoRoot, "plugins", "rtk"),
    sourceVerifyGateMjs: path.join(repoRoot, "plugins", "antigravity-sdlc", "scripts", "verify-gate.mjs"),
    sourceVerifyGatePs1: path.join(repoRoot, "plugins", "antigravity-sdlc", "scripts", "verify-gate.ps1"),
    sourceTunnelPs1: path.join(repoRoot, "scripts", "qdrant-tunnel.ps1"),
    sourceTunnelVbs: path.join(repoRoot, "scripts", "qdrant-tunnel-hidden.vbs"),
    sourceMcp: path.join(repoRoot, "mcp"),
    sourceMemory: path.join(repoRoot, "memory"),
    sourceGeminiMd: path.join(repoRoot, "templates", "GEMINI.md"),
    geminiDir,
    configAgentsDir: path.join(geminiDir, "config", "agents"),
    antigravityAgentsDir: path.join(geminiDir, "antigravity", "agents"),
    configSkillsDir: path.join(geminiDir, "config", "skills"),
    configSdlcDir: path.join(geminiDir, "config", "plugins", "antigravity-sdlc"),
    configRtkDir: path.join(geminiDir, "config", "plugins", "rtk"),
    scriptsDir: path.join(geminiDir, "scripts"),
    mcpDir: path.join(geminiDir, "mcp"),
    memoryDir: path.join(geminiDir, "memory"),
    binDir: path.join(geminiDir, "bin"),
    geminiMdPath: path.join(geminiDir, "GEMINI.md"),
    addonsProfilePath: path.join(geminiDir, ".addons.json"),
  };
}

async function executeInstallOrSync({ opts, paths, t, uiLanguage, isInteractive, isWindows, env, writeOut, writeErr }) {
  for (const reqPath of [
    paths.sourceAgents,
    paths.sourcePluginsSdlc,
    paths.sourcePluginsRtk,
    paths.sourceVerifyGateMjs,
    paths.sourceVerifyGatePs1,
    paths.sourceGeminiMd,
  ]) {
    if (!fs.existsSync(reqPath)) {
      throw new Error(t("install_err_missing_core", reqPath));
    }
  }

  const savedProfile = readAddonsProfile(paths.addonsProfilePath);
  const savedData = savedProfile.data;
  const isUpdate = opts.command === "update";

  let liteMode = opts.lite;
  let targetStacks;

  if (isUpdate) {
    if (savedProfile.exists && !savedProfile.valid) {
      writeOut(t("update_addons_warn", paths.addonsProfilePath));
    }
    const baseStacks = normalizeSavedStacks(savedData);
    if (opts.stacks !== null) {
      targetStacks = parseStacks(opts.stacks);
      if (!opts.lite) liteMode = false;
    } else if (opts.lite) {
      targetStacks = [];
      liteMode = true;
    } else {
      targetStacks = baseStacks;
      liteMode = Boolean(savedData.liteMode);
    }
    if (opts.addStacks !== null) {
      const added = parseStacks(opts.addStacks);
      const merged = new Set([...targetStacks, ...added]);
      targetStacks = ALL_STACKS.filter((s) => merged.has(s));
    }
  } else {
    if (opts.stacks !== null) {
      targetStacks = parseStacks(opts.stacks);
    } else if (opts.lite) {
      targetStacks = [];
    } else {
      targetStacks = [...ALL_STACKS];
    }
    if (opts.addStacks !== null) {
      const added = parseStacks(opts.addStacks);
      const merged = new Set([...targetStacks, ...added]);
      targetStacks = ALL_STACKS.filter((s) => merged.has(s));
    }
  }

  const selectedAgents = [...CORE_AGENTS, ...targetStacks.map((s) => STACK_PACKS[s])].sort();
  const unselectedStackAgents = ALL_STACKS.filter((s) => !targetStacks.includes(s)).map(
    (s) => STACK_PACKS[s]
  );

  // Banner
  writeOut("============================================================");
  writeOut(t(isWindows ? "install_banner_title_win" : "install_banner_title_unix"));
  writeOut("============================================================");
  writeOut(t("common_target_dir", paths.geminiDir));

  // Preflight
  writeOut("");
  writeOut(t("install_preflight_start"));
  if (isWindows) {
    writeOut(t("install_preflight_os_win", os.release()));
  } else {
    writeOut(t("install_preflight_os_unix", os.type(), os.arch()));
  }
  const pyInfo = findPython3(env);
  if (pyInfo) {
    writeOut(t("install_preflight_python_ok", pyInfo.version, pyInfo.command));
  } else {
    writeOut(t("install_preflight_python_miss"));
  }
  writeOut(t("install_preflight_node_ok", process.execPath));

  // Ensure Core directories
  const dirsToCreate = [
    paths.configAgentsDir,
    paths.antigravityAgentsDir,
    paths.configSdlcDir,
    paths.scriptsDir,
  ];
  if (!liteMode) {
    dirsToCreate.push(paths.configRtkDir);
  }
  for (const dir of dirsToCreate) {
    fs.mkdirSync(dir, { recursive: true });
  }

  // CORE 1/5: Agents (Core + selected Stack Packs)
  writeOut("");
  writeOut(
    isWindows
      ? t("install_core1_start", selectedAgents.length)
      : t("install_core1_start_unix")
  );

  if (liteMode) {
    writeOut(t("install_core1_lite", selectedAgents.length));
  } else {
    writeOut(
      t(
        "install_core1_stacks",
        targetStacks.length > 0 ? targetStacks.join(", ") : "none"
      )
    );
  }

  for (const legacyAgent of LEGACY_BUNDLE_AGENTS) {
    for (const dir of [paths.configAgentsDir, paths.antigravityAgentsDir]) {
      const p = path.join(dir, legacyAgent);
      if (removePathIfExists(p)) {
        writeOut(t("install_core1_legacy_removed", p));
      }
    }
  }

  for (const unselectedAgent of unselectedStackAgents) {
    for (const dir of [paths.configAgentsDir, paths.antigravityAgentsDir]) {
      const p = path.join(dir, unselectedAgent);
      if (removePathIfExists(p)) {
        writeOut(t("install_core1_stack_removed", p));
      }
    }
  }

  const realConfigAgents = safeRealpath(paths.configAgentsDir);
  const realAntiAgents = safeRealpath(paths.antigravityAgentsDir);
  const sameAgentsDir = Boolean(realConfigAgents && realAntiAgents && realConfigAgents === realAntiAgents);

  let linkedCount = 0;
  let copiedCount = 0;

  for (const agentFile of selectedAgents) {
    const src = path.join(paths.sourceAgents, agentFile);
    if (!fs.existsSync(src)) {
      throw new Error(t("install_err_missing_core", src));
    }
    const destConfig = path.join(paths.configAgentsDir, agentFile);
    const destAnti = path.join(paths.antigravityAgentsDir, agentFile);

    removePathIfExists(destConfig);
    fs.copyFileSync(src, destConfig);

    if (!sameAgentsDir) {
      removePathIfExists(destAnti);
      let linked = false;
      try {
        fs.symlinkSync(destConfig, destAnti, "file");
        linked = true;
        linkedCount++;
      } catch {
        linked = false;
      }
      if (!linked) {
        fs.copyFileSync(destConfig, destAnti);
        copiedCount++;
      }
    }
    writeOut(`  - ${agentFile}`);
  }

  if (sameAgentsDir) {
    writeOut(
      isWindows
        ? t("install_core1_same_dir", selectedAgents.length)
        : t("install_core1_same_dir", selectedAgents.length, paths.configAgentsDir)
    );
  } else if (isWindows) {
    if (linkedCount > 0) writeOut(t("install_core1_linked", linkedCount));
    if (copiedCount > 0) writeOut(t("install_core1_copied", copiedCount));
  } else {
    writeOut(
      t(
        "install_core1_unix_ok",
        selectedAgents.length,
        paths.configAgentsDir,
        paths.antigravityAgentsDir
      )
    );
  }

  // CORE 2/5: antigravity-sdlc Plugin
  writeOut("");
  writeOut(t("install_core2_start"));
  removePathIfExists(paths.configSdlcDir, true);
  fs.mkdirSync(paths.configSdlcDir, { recursive: true });
  fs.cpSync(paths.sourcePluginsSdlc, paths.configSdlcDir, { recursive: true });

  const installedHookScriptPath = path
    .join(paths.configSdlcDir, "hooks", "sdlc-guardrails.mjs")
    .replace(/\\/g, "/");
  const installedHooksJsonPath = path.join(paths.configSdlcDir, "hooks.json");
  let hooksRaw = fs.readFileSync(installedHooksJsonPath, "utf8");
  hooksRaw = hooksRaw.replace(/__HOOK_SCRIPT_PATH__/g, installedHookScriptPath);
  JSON.parse(hooksRaw);
  fs.writeFileSync(installedHooksJsonPath, hooksRaw, "utf8");
  writeOut(t("install_core2_hook_enabled", process.execPath));

  for (const legacySkill of LEGACY_BUNDLE_SKILLS) {
    const legacySkillPath = path.join(paths.configSkillsDir, legacySkill);
    if (removePathIfExists(legacySkillPath, true)) {
      writeOut(t("install_core2_legacy_skill_removed", legacySkillPath));
    }
  }
  writeOut(t("install_core2_ok", paths.configSdlcDir));

  // CORE 3/5: RTK Plugin (skipped in --lite mode)
  writeOut("");
  writeOut(t("install_core3_start"));
  if (liteMode) {
    writeOut(t("install_core3_rtk_lite_skip"));
  } else {
    removePathIfExists(paths.configRtkDir, true);
    fs.mkdirSync(paths.configRtkDir, { recursive: true });
    fs.cpSync(paths.sourcePluginsRtk, paths.configRtkDir, { recursive: true });
    writeOut(t("install_core3_ok", paths.configRtkDir));
    const rtkBin = findCommand("rtk", env);
    if (rtkBin) {
      writeOut(t("install_core3_rtk_found", rtkBin));
    } else {
      writeOut(t("install_core3_rtk_missing"));
      if (!isWindows) {
        writeOut(t("install_core3_rtk_hint_manual_unix"));
      }
    }
  }

  // CORE 4/5: Deterministic Gate Scripts
  writeOut("");
  writeOut(t("install_core4_start"));
  fs.copyFileSync(paths.sourceVerifyGateMjs, path.join(paths.scriptsDir, "verify-gate.mjs"));
  fs.copyFileSync(paths.sourceVerifyGatePs1, path.join(paths.scriptsDir, "verify-gate.ps1"));
  if (!isWindows) {
    try {
      fs.chmodSync(path.join(paths.scriptsDir, "verify-gate.mjs"), 0o755);
      fs.chmodSync(path.join(paths.configSdlcDir, "scripts", "verify-gate.mjs"), 0o755);
    } catch {
      // Ignore chmod failures on restricted filesystems
    }
  }
  writeOut(t("install_core4_ok", paths.scriptsDir));

  // CORE 5/5: GEMINI.md
  writeOut("");
  writeOut(t("install_core5_start"));

  let resolvedResponseLanguage = opts.responseLanguage.trim();
  if (!resolvedResponseLanguage && isUpdate && typeof savedData.responseLanguage === "string") {
    resolvedResponseLanguage = savedData.responseLanguage.trim();
  }
  if (!resolvedResponseLanguage && isInteractive) {
    writeOut(t("install_core5_lang_prompt"));
    writeOut(t("install_core5_lang_options"));
    const langChoice = (await askQuestion(`${t("install_core5_lang_ask")}: `)).trim();
    if (langChoice === "2") {
      resolvedResponseLanguage = "Bahasa Indonesia";
    } else if (langChoice === "3") {
      const custom = (await askQuestion(`${t("install_core5_lang_custom")}: `)).trim();
      resolvedResponseLanguage = custom || "English";
    } else {
      resolvedResponseLanguage = "English";
    }
  }
  if (!resolvedResponseLanguage) {
    resolvedResponseLanguage = "English";
  }

  const incomingGemini = fs
    .readFileSync(paths.sourceGeminiMd, "utf8")
    .replace(
      "Always respond to the user in English.",
      `Always respond to the user in ${resolvedResponseLanguage}.`
    );

  if (!fs.existsSync(paths.geminiMdPath)) {
    fs.writeFileSync(paths.geminiMdPath, incomingGemini, "utf8");
    writeOut(t("install_core5_created", paths.geminiMdPath, resolvedResponseLanguage));
  } else {
    let mode = opts.geminiMode || (isUpdate ? "skip" : "prompt");
    if (mode === "prompt") {
      if (isInteractive) {
        writeOut(t("install_core5_exists", paths.geminiMdPath));
        writeOut(t("install_core5_exists_opt1"));
        writeOut(t("install_core5_exists_opt2"));
        writeOut(t("install_core5_exists_opt3"));
        const choice = (await askQuestion(`${t("install_core5_exists_ask")}: `)).trim();
        mode = choice === "1" ? "overwrite" : choice === "2" ? "merge" : "skip";
      } else {
        writeOut(t("install_core5_noninteractive_skip"));
        mode = "skip";
      }
    }

    if (mode === "overwrite") {
      const backupPath = `${paths.geminiMdPath}.bak.${formatTimestamp()}`;
      fs.copyFileSync(paths.geminiMdPath, backupPath);
      fs.writeFileSync(paths.geminiMdPath, incomingGemini, "utf8");
      writeOut(t("install_core5_backup", backupPath));
      writeOut(t("install_core5_overwritten", resolvedResponseLanguage));
    } else if (mode === "merge") {
      const existing = fs.readFileSync(paths.geminiMdPath, "utf8");
      if (existing.includes("Global Developer Profile & Rules")) {
        writeOut(t("install_core5_merge_dup"));
      } else {
        const backupPath = `${paths.geminiMdPath}.bak.${formatTimestamp()}`;
        fs.copyFileSync(paths.geminiMdPath, backupPath);
        const sep = isWindows ? "\r\n\r\n---\r\n\r\n" : "\n\n---\n\n";
        fs.writeFileSync(paths.geminiMdPath, `${existing.trimEnd()}${sep}${incomingGemini}`, "utf8");
        writeOut(t("install_core5_backup", backupPath));
        writeOut(t("install_core5_merged", resolvedResponseLanguage));
      }
    } else {
      writeOut(t("install_core5_kept"));
    }
  }

  // Add-ons A/B/C
  let enableMemory = false;
  let resolvedQdrantMode = null;
  let enableTunnel = false;

  if (liteMode) {
    writeOut("");
    writeOut(t("install_addona_lite_skip"));
    writeOut(t("install_addonb_lite_skip"));
    writeOut(t("install_addonc_lite_skip"));
  } else {
    enableMemory = opts.withMemory || (isUpdate && savedData.centralMemory === true);
    enableTunnel = isWindows && (opts.withTunnel || (isUpdate && savedData.sshTunnel === true));
    resolvedQdrantMode = opts.qdrantMode || (isUpdate && typeof savedData.qdrantMode === "string" ? savedData.qdrantMode.toLowerCase() : "");

    if (enableMemory) {
      if (!pyInfo) {
        writeOut(t("install_addonb_no_python"));
        enableMemory = false;
        resolvedQdrantMode = null;
      } else if (
        !fs.existsSync(path.join(paths.sourceMcp, "central_memory_mcp.py")) ||
        !fs.existsSync(paths.sourceMemory)
      ) {
        writeOut(t("install_addonb_incomplete_src"));
        enableMemory = false;
        resolvedQdrantMode = null;
      } else {
        if (!resolvedQdrantMode) {
          resolvedQdrantMode = enableTunnel ? "remote" : "local";
        }
        fs.mkdirSync(paths.mcpDir, { recursive: true });
        fs.mkdirSync(paths.memoryDir, { recursive: true });
        fs.copyFileSync(
          path.join(paths.sourceMcp, "central_memory_mcp.py"),
          path.join(paths.mcpDir, "central_memory_mcp.py")
        );
        fs.copyFileSync(
          path.join(paths.sourceMcp, "requirements.txt"),
          path.join(paths.mcpDir, "requirements.txt")
        );
        for (const entry of fs.readdirSync(paths.sourceMemory)) {
          if (entry.endsWith(".md")) {
            fs.copyFileSync(path.join(paths.sourceMemory, entry), path.join(paths.memoryDir, entry));
          }
        }
        const canonicalRules = path.join(paths.sourcePluginsSdlc, "rules", "ENGINEERING_RULES.md");
        if (fs.existsSync(canonicalRules)) {
          fs.copyFileSync(canonicalRules, path.join(paths.memoryDir, "GLOBAL_RULES.md"));
        }
        if (resolvedQdrantMode === "local") {
          fs.mkdirSync(path.join(paths.memoryDir, "qdrant_local"), { recursive: true });
        } else if (resolvedQdrantMode === "localhost") {
          const storageDir = path.join(paths.memoryDir, "qdrant_storage");
          fs.mkdirSync(paths.binDir, { recursive: true });
          fs.mkdirSync(storageDir, { recursive: true });
          const cfgYaml = [
            "service:",
            "  host: 127.0.0.1",
            "  http_port: 6333",
            "storage:",
            `  storage_path: ${storageDir.replace(/\\/g, "/")}`,
            "",
          ].join("\n");
          fs.writeFileSync(path.join(paths.binDir, "qdrant-config.yaml"), cfgYaml, "utf8");
        }
        writeOut(t("install_addonb_files_copied", paths.mcpDir, paths.memoryDir));
      }
    } else {
      resolvedQdrantMode = null;
      writeOut(t("install_addonb_skipped"));
    }

    if (isWindows) {
      if (enableMemory && (resolvedQdrantMode === "local" || resolvedQdrantMode === "localhost")) {
        enableTunnel = false;
        writeOut(t("install_addonc_skip_mode", resolvedQdrantMode));
      } else if (enableTunnel && fs.existsSync(paths.sourceTunnelPs1) && fs.existsSync(paths.sourceTunnelVbs)) {
        fs.copyFileSync(paths.sourceTunnelPs1, path.join(paths.scriptsDir, "qdrant-tunnel.ps1"));
        fs.copyFileSync(paths.sourceTunnelVbs, path.join(paths.scriptsDir, "qdrant-tunnel-hidden.vbs"));
        writeOut(t("install_addonc_copied", paths.scriptsDir));
      } else {
        enableTunnel = false;
        writeOut(t("install_addonc_skipped"));
      }
    }
  }

  // Persist ~/.gemini/.addons.json (UTF-8 without BOM)
  const addonsProfile = {
    uiLanguage,
    responseLanguage: resolvedResponseLanguage,
    centralMemory: Boolean(enableMemory),
    qdrantMode: enableMemory ? resolvedQdrantMode : null,
    sshTunnel: Boolean(enableTunnel),
    liteMode: Boolean(liteMode),
    installedStacks: targetStacks,
  };
  fs.writeFileSync(paths.addonsProfilePath, `${JSON.stringify(addonsProfile, null, 2)}\n`, "utf8");

  writeOut("");
  writeOut("============================================================");
  writeOut(t("install_done_title"));
  writeOut("============================================================");
  writeOut(t("install_done_summary"));
  writeOut(`  - Agents (Config)      : ${paths.configAgentsDir}`);
  writeOut(`  - Agents (Antigravity) : ${paths.antigravityAgentsDir}`);
  writeOut(`  - Plugin (SDLC)        : ${paths.configSdlcDir}`);
  if (!liteMode) {
    writeOut(`  - Plugin (RTK)         : ${paths.configRtkDir}`);
  }
  writeOut(`  - Deterministic Gate   : ${path.join(paths.scriptsDir, "verify-gate.mjs")} & verify-gate.ps1`);
  writeOut(`  - Global Rules         : ${paths.geminiMdPath}`);
  writeOut(
    `  - Add-ons Profile      : ${paths.addonsProfilePath} (uiLanguage=${uiLanguage}, responseLanguage=${resolvedResponseLanguage}, liteMode=${liteMode}, stacks=${targetStacks.join(",") || "none"})`
  );
  writeOut("");
  writeOut(t("install_done_next"));
  writeOut(t("install_done_next_1"));
  writeOut(t(isWindows ? "install_done_next_2_win" : "install_done_next_2_unix"));

  return { exitCode: 0, addonsProfile, selectedAgents };
}

function executeVerify({ paths, t, isWindows, env, writeOut }) {
  const addonsProfile = readAddonsProfile(paths.addonsProfilePath);
  if (addonsProfile.exists && !addonsProfile.valid) {
    writeOut(t("verify_addons_warn", paths.addonsProfilePath));
  }

  const data = addonsProfile.data;
  const liteMode = Boolean(data.liteMode);
  const activeStacks = normalizeSavedStacks(data);
  const expectedAgents = [...CORE_AGENTS, ...activeStacks.map((s) => STACK_PACKS[s])].sort();

  const centralMemoryEnabled = data.centralMemory === true;
  const sshTunnelEnabled = isWindows && data.sshTunnel === true;
  let qdrantMode = typeof data.qdrantMode === "string" ? data.qdrantMode.toLowerCase() : "";
  if (!qdrantMode && centralMemoryEnabled && sshTunnelEnabled) {
    qdrantMode = "remote";
  }

  let okCount = 0;
  let warnCount = 0;
  let failCount = 0;
  let totalRequired =
    expectedAgents.length * 2 +
    EXPECTED_SDLC_FILES.length +
    (liteMode ? 0 : EXPECTED_RTK_FILES.length) +
    3;

  if (centralMemoryEnabled) {
    totalRequired += 4;
    if (qdrantMode === "local" || qdrantMode === "localhost") {
      totalRequired += 1;
    }
  }
  if (sshTunnelEnabled) {
    totalRequired += 2;
  }

  const checkFile = (filePath, label) => {
    if (!lstatExists(filePath)) {
      writeOut(t("verify_fail_missing", label, filePath));
      failCount++;
      return false;
    }
    if (!fs.existsSync(filePath)) {
      writeOut(t("verify_fail_symlink", label, filePath));
      failCount++;
      return false;
    }
    writeOut(`  [OK]   ${label}`);
    okCount++;
    return true;
  };

  const checkDir = (dirPath, label) => {
    if (!fs.existsSync(dirPath) || !fs.statSync(dirPath).isDirectory()) {
      writeOut(t("verify_fail_dir", label, dirPath));
      failCount++;
      return false;
    }
    writeOut(`  [OK]   ${label}`);
    okCount++;
    return true;
  };

  writeOut("============================================================");
  writeOut(t(isWindows ? "verify_banner_win" : "verify_banner_unix"));
  writeOut("============================================================");
  writeOut(t("common_target_dir", paths.geminiDir));
  writeOut(t("verify_stacks_info", activeStacks.length > 0 ? activeStacks.join(", ") : "none"));
  writeOut("");

  const sep = isWindows ? "\\" : "/";

  writeOut(t("verify_step1", expectedAgents.length));
  for (const agent of expectedAgents) {
    checkFile(path.join(paths.configAgentsDir, agent), `config${sep}agents${sep}${agent}`);
  }

  writeOut("");
  writeOut(t("verify_step2", expectedAgents.length));
  for (const agent of expectedAgents) {
    checkFile(path.join(paths.antigravityAgentsDir, agent), `antigravity${sep}agents${sep}${agent}`);
  }

  writeOut("");
  writeOut(t("verify_step3", EXPECTED_SDLC_FILES.length));
  for (const sdlcFile of EXPECTED_SDLC_FILES) {
    checkFile(
      path.join(paths.configSdlcDir, ...sdlcFile.split("/")),
      `config${sep}plugins${sep}antigravity-sdlc${sep}${sdlcFile.replace(/\//g, sep)}`
    );
  }

  const sdlcHooksPath = path.join(paths.configSdlcDir, "hooks.json");
  if (fs.existsSync(sdlcHooksPath)) {
    const hooksRaw = fs.readFileSync(sdlcHooksPath, "utf8");
    if (hooksRaw.includes("__HOOK_SCRIPT_PATH__")) {
      writeOut(t("verify_warn_placeholder"));
      warnCount++;
    }
  }
  writeOut(t("verify_node_ok", process.execPath));

  writeOut("");
  writeOut(t("verify_step4"));
  if (liteMode) {
    writeOut(t("verify_rtk_lite_skip"));
  } else {
    for (const rtkFile of EXPECTED_RTK_FILES) {
      checkFile(
        path.join(paths.configRtkDir, ...rtkFile.split("/")),
        `config${sep}plugins${sep}rtk${sep}${rtkFile.replace(/\//g, sep)}`
      );
    }
    const rtkBin = findCommand("rtk", env);
    if (rtkBin) {
      writeOut(t("verify_rtk_ok", rtkBin));
    } else {
      writeOut(t(isWindows ? "verify_rtk_warn_win" : "verify_rtk_warn_unix"));
      warnCount++;
    }
  }

  writeOut("");
  writeOut(t("verify_step5"));
  checkFile(path.join(paths.scriptsDir, "verify-gate.mjs"), `scripts${sep}verify-gate.mjs`);
  checkFile(path.join(paths.scriptsDir, "verify-gate.ps1"), `scripts${sep}verify-gate.ps1`);
  checkFile(paths.geminiMdPath, "GEMINI.md");

  writeOut("");
  writeOut(t(isWindows ? "verify_step6_win" : "verify_step6_unix"));
  if (centralMemoryEnabled) {
    checkFile(path.join(paths.mcpDir, "central_memory_mcp.py"), `mcp${sep}central_memory_mcp.py`);
    checkFile(path.join(paths.mcpDir, "requirements.txt"), `mcp${sep}requirements.txt`);
    checkFile(path.join(paths.memoryDir, "GLOBAL_RULES.md"), `memory${sep}GLOBAL_RULES.md`);
    checkFile(path.join(paths.memoryDir, "ARCHITECTURE_NOTES.md"), `memory${sep}ARCHITECTURE_NOTES.md`);

    if (qdrantMode === "local") {
      checkDir(path.join(paths.memoryDir, "qdrant_local"), `memory${sep}qdrant_local (mode=local)`);
    } else if (qdrantMode === "localhost") {
      checkFile(path.join(paths.binDir, "qdrant-config.yaml"), `bin${sep}qdrant-config.yaml (mode=localhost)`);
      const qdrantBin = path.join(paths.binDir, isWindows ? "qdrant.exe" : "qdrant");
      if (fs.existsSync(qdrantBin)) {
        writeOut(t("verify_qdrant_bin_ok", qdrantBin));
      } else {
        writeOut(t("verify_qdrant_bin_warn", paths.binDir));
        warnCount++;
      }
    } else if (qdrantMode === "remote") {
      writeOut(t("verify_qdrant_remote_ok"));
    } else {
      writeOut(t("verify_qdrant_legacy_info"));
    }

    const venvPy = isWindows
      ? path.join(paths.mcpDir, ".venv", "Scripts", "python.exe")
      : path.join(paths.mcpDir, ".venv", "bin", "python");
    if (fs.existsSync(venvPy)) {
      writeOut(t("verify_venv_ok", venvPy));
    } else {
      writeOut(t("verify_venv_warn", paths.mcpDir));
      warnCount++;
    }
  } else {
    writeOut(t("verify_memory_skip"));
  }

  if (isWindows) {
    writeOut("");
    writeOut(t("verify_step7_win"));
    if (sshTunnelEnabled) {
      checkFile(path.join(paths.scriptsDir, "qdrant-tunnel.ps1"), "scripts\\qdrant-tunnel.ps1");
      checkFile(path.join(paths.scriptsDir, "qdrant-tunnel-hidden.vbs"), "scripts\\qdrant-tunnel-hidden.vbs");
      if (findCommand("ssh", env)) {
        writeOut(t("verify_ssh_ok"));
      } else {
        writeOut(t("verify_ssh_warn"));
        warnCount++;
      }
      const sshHost = env.QDRANT_SSH_HOST || "";
      const sshPort = env.QDRANT_SSH_PORT || "22";
      if (sshHost.trim() && !/<SSH_USER>|<VPS_IP>/.test(sshHost)) {
        writeOut(t("verify_ssh_env_ok", sshHost, sshPort));
      } else {
        writeOut(t("verify_ssh_env_warn"));
        warnCount++;
      }
    } else {
      writeOut(t("verify_tunnel_skip"));
    }
  }

  const scanners = isWindows ? ["gitleaks", "trivy"] : ["gitleaks", "trivy", "semgrep"];
  for (const tool of scanners) {
    const toolPath = findCommand(tool, env);
    if (toolPath) {
      writeOut(t("verify_scanner_ok", tool, toolPath));
    } else {
      writeOut(t("verify_scanner_info", tool));
    }
  }
  if (isWindows) {
    writeOut(t("verify_semgrep_skip"));
  }

  writeOut("");
  writeOut("============================================================");
  if (failCount === 0 && warnCount === 0) {
    writeOut(t("verify_result_all_ok", okCount, totalRequired));
  } else if (failCount === 0) {
    writeOut(t("verify_result_warn", okCount, totalRequired, warnCount));
  } else {
    writeOut(t("verify_result_fail", okCount, totalRequired, failCount, warnCount));
  }
  writeOut("============================================================");

  return {
    exitCode: failCount > 0 ? 1 : 0,
    okCount,
    warnCount,
    failCount,
    totalRequired,
    expectedAgents,
    liteMode,
  };
}

function executeUninstall({ paths, t, isWindows, writeOut }) {
  let removedCount = 0;

  writeOut("============================================================");
  writeOut(t(isWindows ? "uninstall_banner_win" : "uninstall_banner_unix"));
  writeOut("============================================================");
  writeOut(t("common_target_dir", paths.geminiDir));
  writeOut("");

  writeOut(t("uninstall_step1"));
  for (const agent of [...ALL_AGENTS, ...LEGACY_BUNDLE_AGENTS]) {
    for (const dir of [paths.configAgentsDir, paths.antigravityAgentsDir]) {
      const targetPath = path.join(dir, agent);
      if (removePathIfExists(targetPath)) {
        writeOut(t("uninstall_removed", targetPath));
        removedCount++;
      }
    }
  }

  writeOut("");
  writeOut(t("uninstall_step2"));
  if (removePathIfExists(paths.configSdlcDir, true)) {
    writeOut(t("uninstall_removed", paths.configSdlcDir));
    removedCount++;
  }
  for (const skill of LEGACY_BUNDLE_SKILLS) {
    const skillPath = path.join(paths.configSkillsDir, skill);
    if (removePathIfExists(skillPath, true)) {
      writeOut(t("uninstall_removed_legacy", skillPath));
      removedCount++;
    }
  }

  writeOut("");
  writeOut(t("uninstall_step3"));
  if (removePathIfExists(paths.configRtkDir, true)) {
    writeOut(t("uninstall_removed", paths.configRtkDir));
    removedCount++;
  }

  writeOut("");
  writeOut(t("uninstall_step4"));
  for (const gateScript of ["verify-gate.mjs", "verify-gate.ps1"]) {
    const gatePath = path.join(paths.scriptsDir, gateScript);
    if (removePathIfExists(gatePath)) {
      writeOut(t("uninstall_removed", gatePath));
      removedCount++;
    }
  }

  writeOut("");
  writeOut("============================================================");
  writeOut(t("uninstall_done", removedCount));
  writeOut("============================================================");
  writeOut(t("uninstall_note", paths.geminiDir));

  return { exitCode: 0, removedCount };
}

export async function runCli(argv, options = {}) {
  const env = options.env || process.env;
  const repoRoot = options.repoRoot || DEFAULT_REPO_ROOT;
  const isWindows = options.isWindows ?? process.platform === "win32";
  const writeOut = options.stdout || ((line) => process.stdout.write(`${line}\n`));
  const writeErr = options.stderr || ((line) => process.stderr.write(`${line}\n`));

  let opts;
  try {
    opts = parseCliArgs(argv);
  } catch (err) {
    writeErr(`[ERROR] ${err instanceof Error ? err.message : String(err)}`);
    return { exitCode: 1 };
  }

  if (opts.help) {
    writeOut(getHelpText());
    return { exitCode: 0 };
  }

  const resolvedHome = resolveTargetHome(env);
  const paths = buildPaths(resolvedHome, repoRoot);
  const isInteractive =
    options.isInteractive ??
    (Boolean(process.stdin.isTTY) && !opts.nonInteractive);

  const allowSavedUi = opts.command !== "install";
  const addonsProfile = readAddonsProfile(paths.addonsProfilePath);

  let uiLanguage;
  try {
    uiLanguage = await resolveUiLanguage({
      explicitLanguage: opts.uiLanguage,
      addonsProfile,
      isInteractive,
      allowSaved: allowSavedUi,
    });
  } catch (err) {
    writeErr(`[ERROR] ${err instanceof Error ? err.message : String(err)}`);
    return { exitCode: 1 };
  }

  const catalog = loadCatalog(path.join(repoRoot, "scripts", "i18n.catalog.json"));
  const t = createTranslator(catalog, uiLanguage, isWindows);

  try {
    if (opts.command === "install") {
      return await executeInstallOrSync({
        opts,
        paths,
        t,
        uiLanguage,
        isInteractive,
        isWindows,
        env,
        writeOut,
        writeErr,
      });
    }
    if (opts.command === "update") {
      const syncRes = await executeInstallOrSync({
        opts,
        paths,
        t,
        uiLanguage,
        isInteractive,
        isWindows,
        env,
        writeOut,
        writeErr,
      });
      if (syncRes.exitCode !== 0) return syncRes;
      writeOut("");
      writeOut(t("update_run_verify"));
      const verifyRes = executeVerify({ paths, t, isWindows, env, writeOut });
      return {
        ...verifyRes,
        addonsProfile: syncRes.addonsProfile,
        selectedAgents: syncRes.selectedAgents,
      };
    }
    if (opts.command === "verify") {
      return executeVerify({ paths, t, isWindows, env, writeOut });
    }
    if (opts.command === "uninstall") {
      return executeUninstall({ paths, t, isWindows, writeOut });
    }
  } catch (err) {
    writeErr(`[ERROR] ${err instanceof Error ? err.message : String(err)}`);
    return { exitCode: 1 };
  }

  return { exitCode: 1 };
}

const entryFile = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (entryFile && import.meta.url === pathToFileURL(entryFile).href) {
  runCli(process.argv.slice(2))
    .then((res) => {
      process.exitCode = res.exitCode;
    })
    .catch((err) => {
      process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
      process.exitCode = 1;
    });
}
