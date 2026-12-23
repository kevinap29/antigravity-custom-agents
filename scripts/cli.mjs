#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import readline from "node:readline";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(__dirname, "..");

export function loadBundleManifest(repoRoot = DEFAULT_REPO_ROOT) {
  const manifestPath = path.join(repoRoot, "bundle.manifest.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Bundle manifest not found: ${manifestPath}`);
  }
  const parsed = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  if (
    !parsed ||
    !Array.isArray(parsed.coreAgents) ||
    !parsed.stackPacks ||
    typeof parsed.stackPacks !== "object" ||
    !Array.isArray(parsed.sdlcFiles) ||
    !Array.isArray(parsed.rtkFiles)
  ) {
    throw new Error(`Invalid bundle.manifest.json schema at ${manifestPath}`);
  }
  return parsed;
}

const DEFAULT_MANIFEST = loadBundleManifest(DEFAULT_REPO_ROOT);

export const CORE_AGENTS = Object.freeze([...DEFAULT_MANIFEST.coreAgents]);
export const STACK_PACKS = Object.freeze({ ...DEFAULT_MANIFEST.stackPacks });
export const ALL_STACKS = Object.freeze(Object.keys(STACK_PACKS));
export const ALL_AGENTS = Object.freeze(
  [...CORE_AGENTS, ...Object.values(STACK_PACKS)].sort()
);
export const LEGACY_BUNDLE_AGENTS = Object.freeze([
  ...(DEFAULT_MANIFEST.legacyBundleAgents || []),
]);
export const LEGACY_BUNDLE_SKILLS = Object.freeze([
  ...(DEFAULT_MANIFEST.legacyBundleSkills || []),
]);
export const EXPECTED_SDLC_FILES = Object.freeze([...DEFAULT_MANIFEST.sdlcFiles]);
export const EXPECTED_RTK_FILES = Object.freeze([...DEFAULT_MANIFEST.rtkFiles]);
export const AGY_FAST_BRIDGE_MARKER =
  "<!-- antigravity-custom-agents: managed-agy-fast-guardrail-bridge -->";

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

export function createTranslator(
  catalog,
  language = "en",
  isWindows = process.platform === "win32"
) {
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

export function formatPrompt(text) {
  return `${String(text).replace(/[:\s]+$/, "")}: `;
}

function createPrompter(input = process.stdin, writeRaw = (s) => process.stdout.write(s)) {
  const rl = readline.createInterface({ input, terminal: Boolean(input.isTTY) });
  const queue = [];
  const waiters = [];
  let closed = false;

  rl.on("line", (line) => {
    if (waiters.length > 0) {
      const resolve = waiters.shift();
      resolve(line);
    } else {
      queue.push(line);
    }
  });

  rl.on("close", () => {
    closed = true;
    while (waiters.length > 0) {
      const resolve = waiters.shift();
      resolve("");
    }
  });

  return {
    async ask(promptText) {
      writeRaw(formatPrompt(promptText));
      if (queue.length > 0) {
        return queue.shift();
      }
      if (closed) {
        return "";
      }
      return await new Promise((resolve) => {
        waiters.push(resolve);
      });
    },
    close() {
      rl.close();
    },
  };
}

function readAddonsProfile(addonsPath) {
  if (!fs.existsSync(addonsPath)) {
    return { exists: false, valid: true, data: {} };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(addonsPath, "utf8"));
    return {
      exists: true,
      valid: true,
      data: parsed && typeof parsed === "object" ? parsed : {},
    };
  } catch {
    return { exists: true, valid: false, data: {} };
  }
}

function findCommand(binName, env = process.env, isWindows = process.platform === "win32") {
  const whichCmd = isWindows ? "where.exe" : "which";
  const res = spawnSync(whichCmd, [binName], { encoding: "utf8", env });
  if (res.status === 0 && res.stdout) {
    const first = res.stdout.trim().split(/\r?\n/)[0]?.trim();
    if (first) return first;
  }
  return null;
}

function findPython3(env = process.env, isWindows = process.platform === "win32") {
  const candidates = isWindows ? ["python", "python3", "py"] : ["python3", "python"];
  for (const candidate of candidates) {
    const cmdPath = findCommand(candidate, env, isWindows);
    if (!cmdPath) continue;
    const res = spawnSync(cmdPath, ["--version"], { encoding: "utf8", env });
    const verText = `${res.stdout || ""} ${res.stderr || ""}`.trim();
    if (res.status === 0 && /Python\s+3\./.test(verText)) {
      return { command: cmdPath, version: verText };
    }
  }
  return null;
}

function detectUnixPkgMgr(env = process.env) {
  if (findCommand("brew", env, false)) return "brew";
  if (findCommand("apt-get", env, false)) return "apt";
  return "none";
}

function safeRealpath(targetPath) {
  try {
    return fs.realpathSync.native
      ? fs.realpathSync.native(targetPath)
      : fs.realpathSync(targetPath);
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

function isManagedAgyFastBridgeFile(filePath) {
  if (!lstatExists(filePath)) return false;
  try {
    const st = fs.lstatSync(filePath);
    if (st.isSymbolicLink() || !st.isFile()) return false;
    const content = fs.readFileSync(filePath, "utf8");
    return content.includes(AGY_FAST_BRIDGE_MARKER);
  } catch {
    return false;
  }
}

function formatTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(
    date.getHours()
  )}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function isYes(answer) {
  return /^(y|yes)$/i.test(String(answer || "").trim());
}

function setWindowsUserEnv(name, value, env) {
  const ps = findCommand("powershell", env, true) || findCommand("pwsh", env, true);
  if (!ps) return false;
  const escapedName = name.replace(/'/g, "''");
  const escapedVal = value.replace(/'/g, "''");
  const res = spawnSync(
    ps,
    [
      "-NoProfile",
      "-Command",
      `[Environment]::SetEnvironmentVariable('${escapedName}', '${escapedVal}', 'User')`,
    ],
    { encoding: "utf8", env }
  );
  return res.status === 0;
}

async function resolveUiLanguage({
  explicitLanguage,
  addonsProfile,
  isInteractive,
  allowSaved,
  prompter,
  writeOut,
}) {
  if (explicitLanguage !== undefined && explicitLanguage !== "") {
    const norm = String(explicitLanguage).trim().toLowerCase();
    if (norm === "en" || norm === "id") {
      return norm;
    }
    throw new Error(
      `Invalid --ui-language value: '${explicitLanguage}'. Valid options: en, id.`
    );
  }

  if (allowSaved && addonsProfile.valid && typeof addonsProfile.data.uiLanguage === "string") {
    const savedNorm = addonsProfile.data.uiLanguage.trim().toLowerCase();
    if (savedNorm === "en" || savedNorm === "id") {
      return savedNorm;
    }
  }

  if (isInteractive && prompter) {
    writeOut("Select CLI language / Pilih bahasa CLI:");
    writeOut("  [1] English (Default) | [2] Bahasa Indonesia");
    const choice = (
      await prompter.ask("Enter choice / Masukkan pilihan (1/2) [Default: 1]")
    ).trim();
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
  if (!["install", "update", "verify", "uninstall", "clean-cache"].includes(command)) {
    throw new Error(
      `Unknown command '${command}'. Expected: install, update, verify, uninstall, clean-cache.`
    );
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
    forceInteractive: false,
    withSecurityTools: false,
    withMemory: false,
    qdrantMode: "",
    withTunnel: false,
    installRtk: false,
    skipGitPull: false,
    purgeGraphifyCache: false,
    targetDir: "",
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
    } else if (arg === "--interactive") {
      opts.forceInteractive = true;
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
    } else if (arg === "--skip-git-pull" || arg === "-SkipGitPull") {
      opts.skipGitPull = true;
    } else if (arg === "--purge-graphify-cache") {
      opts.purgeGraphifyCache = true;
    } else if (arg.startsWith("--target-dir=")) {
      opts.targetDir = arg.slice("--target-dir=".length);
    } else if (arg === "--target-dir") {
      opts.targetDir = nextVal();
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (
    opts.geminiMode !== null &&
    !["prompt", "overwrite", "merge", "skip"].includes(opts.geminiMode)
  ) {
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
    "Usage: node scripts/cli.mjs <install|update|verify|uninstall|clean-cache> [options]",
    "",
    "Options:",
    "  --lite                      Install Core only (7 core agents + SDLC + GEMINI.md; skip RTK, Memory, scanners, tunnel)",
    "  --stacks=<csv|all|none>     Select optional stack packs (dotnet,webforms,frontend-mobile,db, all, none)",
    "  --add-stacks=<csv|all>      (update) Merge additional stack packs into saved installedStacks",
    "  --gemini-mode=<mode>        prompt | overwrite | merge | skip",
    "  --response-language=<lang>  AI response language in GEMINI.md (default: English)",
    "  --ui-language=<en|id>       CLI output language (en or id)",
    "  --non-interactive           Run without interactive prompts",
    "  --interactive               Force interactive wizard prompts (e.g. piped stdin E2E)",
    "  --install-rtk               Attempt to install rtk CLI via winget (Windows)",
    "  --with-security-tools       Attempt to install missing security scanners (gitleaks, trivy, semgrep)",
    "  --with-memory               Enable Central Memory MCP files (with --qdrant-mode=local|localhost|remote)",
    "  --qdrant-mode=<mode>        local | localhost | remote",
    "  --with-tunnel               Enable Qdrant SSH tunnel scripts (Windows, remote mode)",
    "  --skip-git-pull             (update) Skip git pull --ff-only and sync local files directly",
    "  --purge-graphify-cache      (clean-cache) Also remove graphify-out/cache/ directory",
    "  --target-dir=<path>         (clean-cache) Target directory to clean (default: repo root)",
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
    sourceVerifyGateMjs: path.join(
      repoRoot,
      "plugins",
      "antigravity-sdlc",
      "scripts",
      "verify-gate.mjs"
    ),
    sourceVerifyGatePs1: path.join(
      repoRoot,
      "plugins",
      "antigravity-sdlc",
      "scripts",
      "verify-gate.ps1"
    ),
    sourceTunnelPs1: path.join(repoRoot, "scripts", "qdrant-tunnel.ps1"),
    sourceMcp: path.join(repoRoot, "mcp"),
    sourceMemory: path.join(repoRoot, "memory"),
    sourceGeminiMd: path.join(repoRoot, "templates", "GEMINI.md"),
    sourceAgyFastGuardrail: path.join(repoRoot, "templates", "agy-fast.AGENTS.local.md"),
    geminiDir,
    configAgentsDir: path.join(geminiDir, "config", "agents"),
    antigravityAgentsDir: path.join(geminiDir, "antigravity", "agents"),
    configSkillsDir: path.join(geminiDir, "config", "skills"),
    configSdlcDir: path.join(geminiDir, "config", "plugins", "antigravity-sdlc"),
    configRtkDir: path.join(geminiDir, "config", "plugins", "rtk"),
    configAgyFastRulesDir: path.join(geminiDir, "config", "plugins", "agy-fast", "rules"),
    configAgyFastLocalRulesPath: path.join(
      geminiDir,
      "config",
      "plugins",
      "agy-fast",
      "rules",
      "AGENTS.local.md"
    ),
    scriptsDir: path.join(geminiDir, "scripts"),
    mcpDir: path.join(geminiDir, "mcp"),
    memoryDir: path.join(geminiDir, "memory"),
    binDir: path.join(geminiDir, "bin"),
    geminiMdPath: path.join(geminiDir, "GEMINI.md"),
    addonsProfilePath: path.join(geminiDir, ".addons.json"),
  };
}

export const QDRANT_PINNED_VERSION = "v1.21.0";
export const QDRANT_PINNED_SHA256 = Object.freeze({
  "qdrant-x86_64-pc-windows-msvc.zip":
    "204f52da70a6dc6b2efb8e28566a622c5cc5dad8b869578543d6c03c3677446a",
  "qdrant-x86_64-unknown-linux-gnu.tar.gz":
    "77c84ab3fea38257456df2da6a3d5e0579d4d710310df3fbd2137ff671ec7438",
  "qdrant-aarch64-unknown-linux-musl.tar.gz":
    "dbd156b5242d99c132e29bf51d23fa54e2aa6dc6cb8efdb3d203703a201a1556",
  "qdrant-aarch64-apple-darwin.tar.gz":
    "42fa18e85665494fa2df53581f7ef109a3a80b09ff3442e635ca7968cf1ee7b7",
  "qdrant-x86_64-apple-darwin.tar.gz":
    "d76176e76870bcaac26305c618dcd5fa8949e88f0961c518127f75337be8dd46",
});
const QDRANT_VERSION_REGEX = /^v\d+\.\d+\.\d+$/;
const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/i;
const MAX_QDRANT_ARCHIVE_BYTES = 150 * 1024 * 1024;
const MAX_RELEASE_METADATA_BYTES = 2 * 1024 * 1024;
const MAX_DOWNLOAD_REDIRECTS = 5;
const TRUSTED_GITHUB_API_HOSTS = new Set(["api.github.com"]);
const TRUSTED_GITHUB_DOWNLOAD_HOSTS = new Set([
  "github.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
]);

export function resolveQdrantVersion(env = process.env) {
  const raw = typeof env?.ANTIGRAVITY_QDRANT_VERSION === "string"
    ? env.ANTIGRAVITY_QDRANT_VERSION.trim()
    : "";
  if (!raw) {
    return QDRANT_PINNED_VERSION;
  }
  if (!QDRANT_VERSION_REGEX.test(raw)) {
    throw new Error(
      `Invalid ANTIGRAVITY_QDRANT_VERSION '${raw}'. Expected exact SemVer tag like '${QDRANT_PINNED_VERSION}'.`
    );
  }
  return raw;
}

export function resolveQdrantAsset({
  isWindows,
  osType = os.type(),
  arch = os.arch(),
  version = QDRANT_PINNED_VERSION,
} = {}) {
  if (!QDRANT_VERSION_REGEX.test(String(version || ""))) {
    throw new Error(`Invalid pinned Qdrant version '${version}'.`);
  }
  let assetName = "";
  let binaryName = isWindows ? "qdrant.exe" : "qdrant";

  if (isWindows) {
    if (arch === "x64") {
      assetName = "qdrant-x86_64-pc-windows-msvc.zip";
    }
  } else if (osType === "Linux" && arch === "x64") {
    assetName = "qdrant-x86_64-unknown-linux-gnu.tar.gz";
  } else if (osType === "Linux" && arch === "arm64") {
    assetName = "qdrant-aarch64-unknown-linux-musl.tar.gz";
  } else if (osType === "Darwin" && arch === "arm64") {
    assetName = "qdrant-aarch64-apple-darwin.tar.gz";
  } else if (osType === "Darwin" && arch === "x64") {
    assetName = "qdrant-x86_64-apple-darwin.tar.gz";
  }

  if (!assetName) {
    return null;
  }

  return {
    assetName,
    binaryName,
    version,
    downloadUrl: `https://github.com/qdrant/qdrant/releases/download/${version}/${assetName}`,
    releaseApiUrl: `https://api.github.com/repos/qdrant/qdrant/releases/tags/${version}`,
  };
}

export function assertTrustedDownloadUrl(rawUrl, mode = "download") {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || ""));
  } catch {
    throw new Error(`Invalid download URL: '${rawUrl}'`);
  }
  if (parsed.protocol !== "https:") {
    throw new Error(`Untrusted URL scheme '${parsed.protocol}' (HTTPS required).`);
  }
  if (parsed.username || parsed.password) {
    throw new Error("URL credentials are not permitted in download URLs.");
  }
  if (parsed.port !== "") {
    throw new Error(`Non-standard port '${parsed.port}' is not permitted in download URLs.`);
  }
  const host = parsed.hostname.toLowerCase();
  const allowedHosts = mode === "api" ? TRUSTED_GITHUB_API_HOSTS : TRUSTED_GITHUB_DOWNLOAD_HOSTS;
  if (!allowedHosts.has(host)) {
    throw new Error(`Untrusted host '${host}' for ${mode} URL.`);
  }
  return parsed.toString();
}

export function parseSha256Sums(content, assetName) {
  if (typeof content !== "string" || !assetName) {
    return null;
  }
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));

  // Single bare hash file (e.g. <asset>.sha256 containing only the 64-hex digest)
  if (lines.length === 1 && SHA256_HEX_REGEX.test(lines[0])) {
    return lines[0].toLowerCase();
  }

  for (const line of lines) {
    const match = line.match(/^([0-9a-fA-F]{64})\s+\*?(.+)$/);
    if (!match) continue;
    const hash = match[1].toLowerCase();
    const rawFile = match[2].trim().replace(/^\.\//, "");
    if (rawFile === assetName || path.posix.basename(rawFile) === assetName) {
      return hash;
    }
  }
  return null;
}

export function verifyFileSha256(filePath, expectedHex) {
  const normalizedExpected = typeof expectedHex === "string" ? expectedHex.trim().toLowerCase() : "";
  if (!SHA256_HEX_REGEX.test(normalizedExpected)) {
    throw new Error("Expected SHA-256 digest must be a valid 64-character hex string.");
  }

  const hash = crypto.createHash("sha256");
  const fd = fs.openSync(filePath, "r");
  try {
    const chunk = Buffer.allocUnsafe(64 * 1024);
    while (true) {
      const bytesRead = fs.readSync(fd, chunk, 0, chunk.length, null);
      if (bytesRead === 0) break;
      hash.update(bytesRead === chunk.length ? chunk : chunk.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }

  const actual = hash.digest("hex");
  const actualBuf = Buffer.from(actual, "hex");
  const expectedBuf = Buffer.from(normalizedExpected, "hex");
  const ok =
    actualBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(actualBuf, expectedBuf);
  return { ok, actual, expected: normalizedExpected };
}

async function readBoundedResponseBuffer(res, maxBytes) {
  const contentLengthHeader = res.headers?.get?.("content-length");
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new Error(`Download size (${declared} bytes) exceeds maximum allowed limit (${maxBytes} bytes).`);
    }
  }

  if (res.body && typeof res.body.getReader === "function") {
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const buf = Buffer.from(value);
        total += buf.length;
        if (total > maxBytes) {
          throw new Error(`Download exceeded maximum allowed limit (${maxBytes} bytes).`);
        }
        chunks.push(buf);
      }
    } finally {
      try {
        await reader.cancel();
      } catch {
        // Ignore reader cancel errors
      }
    }
    return Buffer.concat(chunks, total);
  }

  const ab = await res.arrayBuffer();
  const buf = Buffer.from(ab);
  if (buf.length > maxBytes) {
    throw new Error(`Download exceeded maximum allowed limit (${maxBytes} bytes).`);
  }
  return buf;
}

async function fetchWithTrustedRedirects(
  url,
  {
    mode = "download",
    fetchImpl = globalThis.fetch,
    headers = {},
    maxBytes = MAX_QDRANT_ARCHIVE_BYTES,
    timeoutMs = 120000,
  } = {}
) {
  if (typeof fetchImpl !== "function") {
    throw new Error("Node.js fetch API is not available.");
  }

  let currentUrl = assertTrustedDownloadUrl(url, mode);
  let currentMode = mode;

  for (let hop = 0; hop <= MAX_DOWNLOAD_REDIRECTS; hop++) {
    const res = await fetchImpl(currentUrl, {
      method: "GET",
      headers: {
        "User-Agent": "antigravity-custom-agents-cli",
        ...headers,
      },
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers?.get?.("location");
      if (!location) {
        throw new Error(`Redirect response (${res.status}) missing Location header.`);
      }
      if (hop === MAX_DOWNLOAD_REDIRECTS) {
        throw new Error("Too many redirects while downloading Qdrant asset.");
      }
      const nextUrl = new URL(location, currentUrl).toString();
      currentMode = "download";
      currentUrl = assertTrustedDownloadUrl(nextUrl, currentMode);
      continue;
    }

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} while fetching ${currentUrl}`);
    }

    const buffer = await readBoundedResponseBuffer(res, maxBytes);
    return { url: currentUrl, buffer };
  }

  throw new Error("Exceeded redirect limit while downloading Qdrant asset.");
}

async function resolveQdrantReleaseAssetAndChecksum({ asset, env, fetchImpl }) {
  const explicitPin = typeof env?.ANTIGRAVITY_QDRANT_SHA256 === "string"
    ? env.ANTIGRAVITY_QDRANT_SHA256.trim()
    : "";
  if (explicitPin && !SHA256_HEX_REGEX.test(explicitPin)) {
    throw new Error("Invalid ANTIGRAVITY_QDRANT_SHA256 format (expected 64-character hex digest).");
  }

  const staticPinnedSha =
    asset.version === QDRANT_PINNED_VERSION &&
    Object.prototype.hasOwnProperty.call(QDRANT_PINNED_SHA256, asset.assetName)
      ? QDRANT_PINNED_SHA256[asset.assetName]
      : null;

  if (explicitPin) {
    return {
      downloadUrl: assertTrustedDownloadUrl(asset.downloadUrl, "download"),
      expectedSha256: explicitPin.toLowerCase(),
    };
  }

  // Prefer immutable repository-pinned SHA-256 for the default QDRANT_PINNED_VERSION
  // (avoids GitHub API rate limits and protects against mutable tag/API tampering).
  if (staticPinnedSha) {
    return {
      downloadUrl: assertTrustedDownloadUrl(asset.downloadUrl, "download"),
      expectedSha256: staticPinnedSha.toLowerCase(),
    };
  }

  // For explicit ANTIGRAVITY_QDRANT_VERSION overrides, query GitHub Releases API for official SHA-256 digest
  const releaseResp = await fetchWithTrustedRedirects(asset.releaseApiUrl, {
    mode: "api",
    fetchImpl,
    headers: { Accept: "application/vnd.github+json" },
    maxBytes: MAX_RELEASE_METADATA_BYTES,
    timeoutMs: 20000,
  });

  let releaseJson;
  try {
    releaseJson = JSON.parse(releaseResp.buffer.toString("utf8"));
  } catch {
    throw new Error(`Malformed GitHub Release JSON for Qdrant ${asset.version}.`);
  }

  const assets = Array.isArray(releaseJson?.assets) ? releaseJson.assets : [];
  const targetAsset = assets.find((item) => item && item.name === asset.assetName);
  if (!targetAsset || typeof targetAsset.browser_download_url !== "string") {
    throw new Error(`Release asset '${asset.assetName}' not found in Qdrant ${asset.version}.`);
  }

  const downloadUrl = assertTrustedDownloadUrl(targetAsset.browser_download_url, "download");

  // 1. Prefer GitHub Releases native immutable SHA-256 digest field (`sha256:<64-hex>`)
  if (typeof targetAsset.digest === "string") {
    const digestMatch = targetAsset.digest.trim().match(/^sha256:([0-9a-f]{64})$/i);
    if (digestMatch) {
      return { downloadUrl, expectedSha256: digestMatch[1].toLowerCase() };
    }
  }

  // 2. Fallback to official sidecar checksum asset published in the same release
  const checksumCandidates = [
    `${asset.assetName}.sha256`,
    "SHA256SUMS",
    "SHA256SUMS.txt",
    "checksums.txt",
    "sha256sums.txt",
  ];
  for (const candidateName of checksumCandidates) {
    const checksumAsset = assets.find(
      (item) => item && typeof item.name === "string" && item.name.toLowerCase() === candidateName.toLowerCase()
    );
    if (!checksumAsset || typeof checksumAsset.browser_download_url !== "string") {
      continue;
    }
    const checksumUrl = assertTrustedDownloadUrl(checksumAsset.browser_download_url, "download");
    const checksumResp = await fetchWithTrustedRedirects(checksumUrl, {
      mode: "download",
      fetchImpl,
      maxBytes: 1024 * 1024,
      timeoutMs: 20000,
    });
    const parsedHash = parseSha256Sums(checksumResp.buffer.toString("utf8"), asset.assetName);
    if (parsedHash) {
      return { downloadUrl, expectedSha256: parsedHash };
    }
  }

  throw new Error(
    `No trusted SHA-256 digest found in GitHub Release metadata for '${asset.assetName}' (${asset.version}).`
  );
}

function findRegularBinaryInStaging(stagingDir, binaryName) {
  const realRoot = fs.realpathSync(stagingDir);
  const normalizeCmp = (p) => (process.platform === "win32" ? p.toLowerCase() : p);
  const rootCmp = normalizeCmp(realRoot);

  const stack = [stagingDir];
  while (stack.length > 0) {
    const current = stack.pop();
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isSymbolicLink()) {
        continue;
      }
      if (entry.isDirectory()) {
        stack.push(fullPath);
        continue;
      }
      if (entry.isFile() && entry.name.toLowerCase() === binaryName.toLowerCase()) {
        const realFound = fs.realpathSync(fullPath);
        const foundCmp = normalizeCmp(realFound);
        if (foundCmp === rootCmp || foundCmp.startsWith(rootCmp + path.sep)) {
          return realFound;
        }
      }
    }
  }
  return null;
}

function validateTarEntriesSafe(archivePath, env) {
  const listRes = spawnSync("tar", ["-tzf", archivePath], {
    encoding: "utf8",
    env,
    shell: false,
  });
  if (listRes.status !== 0) {
    throw new Error((listRes.stderr || "Failed to inspect tar archive entries.").trim());
  }
  const entries = (listRes.stdout || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  for (const entry of entries) {
    if (
      entry.startsWith("/") ||
      entry.startsWith("\\") ||
      /^[A-Za-z]:/.test(entry) ||
      entry.split(/[\\/]+/).includes("..")
    ) {
      throw new Error(`Unsafe archive entry rejected (path traversal): '${entry}'`);
    }
  }
}

function extractVerifiedQdrantArchive({ archivePath, stagingDir, isWindows, binaryName, env, extractImpl }) {
  fs.mkdirSync(stagingDir, { recursive: true });
  if (typeof extractImpl === "function") {
    extractImpl({ archivePath, stagingDir, isWindows, binaryName });
  } else if (isWindows) {
    const ps = findCommand("powershell", env, true) || findCommand("pwsh", env, true);
    if (!ps) {
      throw new Error("PowerShell not available to extract ZIP archive.");
    }
    const extractRes = spawnSync(
      ps,
      [
        "-NoProfile",
        "-Command",
        "$ErrorActionPreference = 'Stop'; Expand-Archive -LiteralPath $env:AG_ZIP_SRC -DestinationPath $env:AG_ZIP_DEST -Force",
      ],
      {
        encoding: "utf8",
        env: { ...env, AG_ZIP_SRC: archivePath, AG_ZIP_DEST: stagingDir },
        shell: false,
      }
    );
    if (extractRes.status !== 0) {
      throw new Error((extractRes.stderr || "Expand-Archive failed.").trim());
    }
  } else {
    validateTarEntriesSafe(archivePath, env);
    const tarRes = spawnSync("tar", ["-xzf", archivePath, "-C", stagingDir], {
      encoding: "utf8",
      env,
      shell: false,
    });
    if (tarRes.status !== 0) {
      throw new Error((tarRes.stderr || "tar extraction failed.").trim());
    }
  }

  return findRegularBinaryInStaging(stagingDir, binaryName);
}

export async function tryDownloadQdrantBinary({
  paths,
  isWindows,
  t,
  env = process.env,
  writeOut,
  fetchImpl = globalThis.fetch,
  extractImpl = null,
  osType = os.type(),
  arch = os.arch(),
}) {
  let version;
  try {
    version = resolveQdrantVersion(env);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    writeOut(t("install_addonb_localhost_dl_fail", msg));
    return { ok: false, reason: "invalid_version", error: msg };
  }

  const asset = resolveQdrantAsset({ isWindows, osType, arch, version });
  if (!asset) {
    writeOut(t("install_addonb_localhost_unsupported_arch", isWindows ? "Windows" : osType, arch));
    return { ok: false, reason: "unsupported_arch" };
  }

  const writeManualHint = () => {
    if (isWindows) {
      writeOut(t("install_addonb_localhost_dl_manual_win", paths.binDir, asset.version));
    } else {
      writeOut(t("install_addonb_localhost_dl_manual_unix", asset.assetName, paths.binDir, asset.version));
    }
  };

  if (isWindows) {
    writeOut(t("install_addonb_localhost_dl_win", asset.version, paths.binDir));
  } else {
    writeOut(t("install_addonb_localhost_dl_unix", asset.assetName, asset.version, paths.binDir));
  }

  const tmpWorkDir = fs.mkdtempSync(path.join(os.tmpdir(), "ag-qdrant-"));
  const archivePath = path.join(tmpWorkDir, asset.assetName);
  const stagingDir = path.join(tmpWorkDir, "extract");

  try {
    const { downloadUrl, expectedSha256 } = await resolveQdrantReleaseAssetAndChecksum({
      asset,
      env,
      fetchImpl,
    });

    const archiveResp = await fetchWithTrustedRedirects(downloadUrl, {
      mode: "download",
      fetchImpl,
      maxBytes: MAX_QDRANT_ARCHIVE_BYTES,
      timeoutMs: 120000,
    });
    fs.writeFileSync(archivePath, archiveResp.buffer);

    const shaCheck = verifyFileSha256(archivePath, expectedSha256);
    if (!shaCheck.ok) {
      removePathIfExists(archivePath);
      writeOut(
        t(
          "install_addonb_localhost_sha256_fail",
          `expected ${shaCheck.expected.slice(0, 16)}..., got ${shaCheck.actual.slice(0, 16)}...`
        )
      );
      writeManualHint();
      return {
        ok: false,
        reason: "sha256_mismatch",
        expected: shaCheck.expected,
        actual: shaCheck.actual,
      };
    }

    writeOut(t("install_addonb_localhost_sha256_ok", `${shaCheck.actual.slice(0, 16)}...`));

    const extractedBinary = extractVerifiedQdrantArchive({
      archivePath,
      stagingDir,
      isWindows,
      binaryName: asset.binaryName,
      env,
      extractImpl,
    });

    if (!extractedBinary) {
      writeOut(t("install_addonb_localhost_extract_miss", asset.binaryName));
      writeManualHint();
      return { ok: false, reason: "binary_missing_in_archive" };
    }

    fs.mkdirSync(paths.binDir, { recursive: true });
    const destBin = path.join(paths.binDir, asset.binaryName);
    const tempDest = path.join(paths.binDir, `.${asset.binaryName}.${process.pid}.tmp`);
    try {
      fs.copyFileSync(extractedBinary, tempDest);
      if (!isWindows) {
        try {
          fs.chmodSync(tempDest, 0o755);
        } catch {
          // Ignore chmod errors on restricted filesystems
        }
      }
      fs.renameSync(tempDest, destBin);
    } catch (copyErr) {
      removePathIfExists(tempDest);
      throw copyErr;
    }

    writeOut(t("install_addonb_localhost_dl_ok", destBin));
    return {
      ok: true,
      binaryPath: destBin,
      version: asset.version,
      sha256: shaCheck.actual,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    writeOut(t("install_addonb_localhost_dl_fail", msg));
    writeManualHint();
    return { ok: false, reason: "download_or_verify_failed", error: msg };
  } finally {
    removePathIfExists(tmpWorkDir, true);
  }
}

async function executeInstallOrSync({
  opts,
  paths,
  t,
  uiLanguage,
  isInteractive,
  isWindows,
  env,
  prompter,
  writeOut,
}) {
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
    } else if (isInteractive && prompter) {
      const rawStackAns = (
        await prompter.ask(t("install_core1_stacks_prompt", ALL_STACKS.join(",")))
      ).trim();
      targetStacks = rawStackAns ? parseStacks(rawStackAns) : [...ALL_STACKS];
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
  writeOut(isWindows ? t("install_banner_title_win") : t("install_banner_title_unix"));
  writeOut("============================================================");
  writeOut(t("common_target_dir", paths.geminiDir));

  // Preflight OS & environment tools
  writeOut("");
  writeOut(t("install_preflight_start"));
  const pkgMgr = isWindows ? "winget" : detectUnixPkgMgr(env);
  if (isWindows) {
    writeOut(t("install_preflight_os_win", os.release()));
  } else {
    writeOut(t("install_preflight_os_unix", os.type(), os.arch()));
    writeOut(t("install_preflight_pkg_mgr", pkgMgr));
  }

  const pyInfo = findPython3(env, isWindows);
  if (pyInfo) {
    writeOut(t("install_preflight_python_ok", pyInfo.version, pyInfo.command));
  } else {
    writeOut(t("install_preflight_python_miss"));
  }

  writeOut(t("install_preflight_node_ok", process.execPath));

  const sshBin = findCommand("ssh", env, isWindows);
  if (sshBin) {
    writeOut(t("install_preflight_ssh_ok", sshBin));
  } else {
    writeOut(t("install_preflight_ssh_miss"));
  }

  const wingetBin = isWindows ? findCommand("winget", env, true) : null;
  if (isWindows) {
    if (wingetBin) {
      writeOut(t("install_preflight_winget_ok", wingetBin));
    } else {
      writeOut(t("install_preflight_winget_miss"));
    }
  }

  const gitleaksBin = findCommand("gitleaks", env, isWindows);
  const trivyBin = findCommand("trivy", env, isWindows);
  const semgrepBin = isWindows ? null : findCommand("semgrep", env, false);

  if (gitleaksBin) {
    writeOut(t("install_preflight_tool_ok", "gitleaks", gitleaksBin));
  } else {
    writeOut(t("install_preflight_tool_miss", "gitleaks"));
  }
  if (trivyBin) {
    writeOut(t("install_preflight_tool_ok", "trivy   ", trivyBin));
  } else {
    writeOut(t("install_preflight_tool_miss", "trivy   "));
  }
  if (isWindows) {
    writeOut(t("install_preflight_semgrep_skip"));
  } else if (semgrepBin) {
    writeOut(t("install_preflight_tool_ok", "semgrep ", semgrepBin));
  } else {
    writeOut(t("install_preflight_tool_miss", "semgrep "));
  }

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
  const sameAgentsDir = Boolean(
    realConfigAgents && realAntiAgents && realConfigAgents === realAntiAgents
  );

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

  // Optional agy-fast SDLC guardrail bridge (Silent Skip when agy-fast plugin is not installed)
  if (
    fs.existsSync(paths.sourceAgyFastGuardrail) &&
    fs.existsSync(paths.configAgyFastRulesDir) &&
    fs.statSync(paths.configAgyFastRulesDir).isDirectory()
  ) {
    if (
      !lstatExists(paths.configAgyFastLocalRulesPath) ||
      isManagedAgyFastBridgeFile(paths.configAgyFastLocalRulesPath)
    ) {
      fs.copyFileSync(paths.sourceAgyFastGuardrail, paths.configAgyFastLocalRulesPath);
      writeOut(t("install_agy_fast_bridge_synced", paths.configAgyFastLocalRulesPath));
    } else {
      writeOut(t("install_agy_fast_bridge_preserved", paths.configAgyFastLocalRulesPath));
    }
  }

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
    const rtkBin = findCommand("rtk", env, isWindows);
    if (rtkBin) {
      writeOut(t("install_core3_rtk_found", rtkBin));
    } else {
      writeOut(t("install_core3_rtk_missing"));
      if (isWindows) {
        if (wingetBin) {
          let wantRtk = opts.installRtk;
          if (!wantRtk && isInteractive && prompter) {
            const ans = await prompter.ask(t("install_core3_rtk_prompt"));
            wantRtk = isYes(ans);
          }
          if (wantRtk) {
            writeOut(t("install_core3_rtk_running"));
            const rtkRes = spawnSync(wingetBin, ["install", "--id", "rtk-ai.rtk", "-e"], {
              stdio: "inherit",
              env,
            });
            if (rtkRes.status !== 0) {
              writeOut(t("install_core3_rtk_fail", rtkRes.status ?? 1));
            }
          } else {
            writeOut(t("install_core3_rtk_hint_winget"));
            writeOut("      winget install --id rtk-ai.rtk -e");
          }
        } else {
          writeOut(t("install_core3_rtk_hint_manual_win"));
        }
      } else {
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
  if (!resolvedResponseLanguage && isInteractive && prompter) {
    writeOut(t("install_core5_lang_prompt"));
    writeOut(t("install_core5_lang_options"));
    const langChoice = (await prompter.ask(t("install_core5_lang_ask"))).trim();
    if (langChoice === "2") {
      resolvedResponseLanguage = "Bahasa Indonesia";
    } else if (langChoice === "3") {
      const custom = (await prompter.ask(t("install_core5_lang_custom"))).trim();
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
      if (isInteractive && prompter) {
        writeOut(t("install_core5_exists", paths.geminiMdPath));
        writeOut(t("install_core5_exists_action"));
        writeOut(t("install_core5_exists_opt1"));
        writeOut(t("install_core5_exists_opt2"));
        writeOut(t("install_core5_exists_opt3"));
        const choice = (await prompter.ask(t("install_core5_exists_ask"))).trim();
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
        fs.writeFileSync(
          paths.geminiMdPath,
          `${existing.trimEnd()}${sep}${incomingGemini}`,
          "utf8"
        );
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
    // ADD-ON A: Security Scanners
    writeOut("");
    if (isWindows) {
      writeOut(t("install_addona_start_win"));
      writeOut(t("install_addona_semgrep_skip_win"));
      const missingWinTools = [];
      if (!gitleaksBin) missingWinTools.push("Gitleaks.Gitleaks");
      if (!trivyBin) missingWinTools.push("AquaSecurity.Trivy");

      if (missingWinTools.length === 0) {
        writeOut(t("install_addona_all_ok_win"));
      } else {
        let wantSec = opts.withSecurityTools;
        if (!wantSec && isInteractive && prompter) {
          const ans = await prompter.ask(
            t("install_addona_prompt_win", missingWinTools.join(", "))
          );
          wantSec = isYes(ans);
        }
        if (wantSec) {
          if (wingetBin) {
            for (const pkgId of missingWinTools) {
              writeOut(t("install_addona_winget_run", pkgId));
              const wRes = spawnSync(wingetBin, ["install", "--id", pkgId, "-e"], {
                stdio: "inherit",
                env,
              });
              if (wRes.status !== 0) {
                writeOut(t("install_addona_winget_fail", pkgId, wRes.status ?? 1));
              }
            }
          } else {
            writeOut(t("install_addona_winget_missing"));
          }
        } else {
          writeOut(t("install_addona_skipped"));
        }
      }
    } else {
      writeOut(t("install_addona_start_unix"));
      const missingUnixTools = [];
      if (!gitleaksBin) missingUnixTools.push("gitleaks");
      if (!trivyBin) missingUnixTools.push("trivy");
      if (!semgrepBin) missingUnixTools.push("semgrep");

      if (missingUnixTools.length === 0) {
        writeOut(t("install_addona_all_ok_unix"));
      } else {
        let wantSec = opts.withSecurityTools;
        if (!wantSec && isInteractive && prompter) {
          const ans = await prompter.ask(
            t("install_addona_prompt_unix", missingUnixTools.join(", "))
          );
          wantSec = isYes(ans);
        }
        if (wantSec) {
          if (pkgMgr === "brew") {
            for (const tool of missingUnixTools) {
              writeOut(t("install_addona_brew_run", tool));
              const bRes = spawnSync("brew", ["install", tool], {
                stdio: "inherit",
                env,
              });
              if (bRes.status !== 0) {
                writeOut(t("install_addona_brew_fail", tool));
              }
            }
          } else {
            writeOut(t("install_addona_pkg_manual", pkgMgr));
            writeOut("         - gitleaks : https://github.com/gitleaks/gitleaks/releases");
            writeOut("         - trivy    : https://aquasecurity.github.io/trivy/");
            writeOut(t("install_addona_semgrep_opt"));
          }
        } else {
          writeOut(t("install_addona_skipped"));
        }
      }
    }

    // ADD-ON B: Central Memory MCP
    writeOut("");
    writeOut(t("install_addonb_start"));
    enableMemory = opts.withMemory || (isUpdate && savedData.centralMemory === true);
    if (!enableMemory && !isUpdate && isInteractive && prompter) {
      const memAns = await prompter.ask(t("install_addonb_prompt"));
      enableMemory = isYes(memAns);
    }

    resolvedQdrantMode =
      opts.qdrantMode ||
      (isUpdate && typeof savedData.qdrantMode === "string"
        ? savedData.qdrantMode.toLowerCase()
        : "");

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
          if (opts.withTunnel) {
            resolvedQdrantMode = "remote";
          } else if (isInteractive && prompter) {
            writeOut(t("install_addonb_qdrant_prompt"));
            writeOut(t("install_addonb_qdrant_opt1"));
            writeOut(t("install_addonb_qdrant_opt2"));
            writeOut(
              isWindows
                ? t("install_addonb_qdrant_opt3_win")
                : t("install_addonb_qdrant_opt3_unix")
            );
            const qChoice = (await prompter.ask(t("install_addonb_qdrant_ask"))).trim();
            resolvedQdrantMode =
              qChoice === "2" ? "localhost" : qChoice === "3" ? "remote" : "local";
          } else {
            resolvedQdrantMode = "local";
          }
        }

        writeOut(t("install_addonb_qdrant_selected", resolvedQdrantMode));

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
            fs.copyFileSync(
              path.join(paths.sourceMemory, entry),
              path.join(paths.memoryDir, entry)
            );
          }
        }
        const canonicalRules = path.join(paths.sourcePluginsSdlc, "rules", "ENGINEERING_RULES.md");
        if (fs.existsSync(canonicalRules)) {
          fs.copyFileSync(canonicalRules, path.join(paths.memoryDir, "GLOBAL_RULES.md"));
        }
        writeOut(t("install_addonb_files_copied", paths.mcpDir, paths.memoryDir));

        if (resolvedQdrantMode === "local") {
          const localDir = path.join(paths.memoryDir, "qdrant_local");
          fs.mkdirSync(localDir, { recursive: true });
          writeOut(t("install_addonb_local_ready", localDir));
          if (isWindows) {
            writeOut(t("install_addonb_local_hint"));
            writeOut(`         "QDRANT_LOCAL_PATH": "${localDir.replace(/\\/g, "/")}"`);
          } else {
            writeOut(t("install_addonb_local_hint_unix", localDir));
          }
        } else if (resolvedQdrantMode === "localhost") {
          const storageDir = path.join(paths.memoryDir, "qdrant_storage");
          fs.mkdirSync(paths.binDir, { recursive: true });
          fs.mkdirSync(storageDir, { recursive: true });
          const cfgPath = path.join(paths.binDir, "qdrant-config.yaml");
          const cfgYaml = [
            "service:",
            "  host: 127.0.0.1",
            "  http_port: 6333",
            "storage:",
            `  storage_path: ${storageDir.replace(/\\/g, "/")}`,
            "",
          ].join("\n");
          fs.writeFileSync(cfgPath, cfgYaml, "utf8");
          writeOut(t("install_addonb_localhost_cfg", cfgPath));

          const qdrantBin = path.join(paths.binDir, isWindows ? "qdrant.exe" : "qdrant");
          if (fs.existsSync(qdrantBin)) {
            writeOut(t("install_addonb_localhost_bin_exists", qdrantBin));
          } else if (isInteractive) {
            await tryDownloadQdrantBinary({ paths, isWindows, t, env, writeOut });
          } else {
            const pinnedVer = QDRANT_PINNED_VERSION;
            if (isWindows) {
              writeOut(t("install_addonb_localhost_dl_manual_win", paths.binDir, pinnedVer));
            } else {
              const unixAsset =
                resolveQdrantAsset({ isWindows: false, version: pinnedVer })?.assetName ||
                "qdrant-x86_64-unknown-linux-gnu.tar.gz";
              writeOut(
                t(
                  "install_addonb_localhost_dl_manual_unix",
                  unixAsset,
                  paths.binDir,
                  pinnedVer
                )
              );
            }
          }
          writeOut(t("install_addonb_localhost_run_hint", qdrantBin, cfgPath));
          writeOut(t("install_addonb_localhost_url_hint"));
        } else {
          writeOut(t("install_addonb_remote_hint"));
        }

        // Optional Python .venv setup
        const venvDir = path.join(paths.mcpDir, ".venv");
        const venvPython = isWindows
          ? path.join(venvDir, "Scripts", "python.exe")
          : path.join(venvDir, "bin", "python");
        if (fs.existsSync(venvPython)) {
          writeOut(t("install_addonb_venv_exists", venvDir));
        } else {
          let wantVenv = false;
          if (isInteractive && prompter) {
            const vAns = await prompter.ask(t("install_addonb_venv_prompt", venvDir));
            wantVenv = isYes(vAns);
          }
          if (wantVenv) {
            writeOut(t("install_addonb_venv_creating", venvDir));
            const mkVenv = spawnSync(pyInfo.command, ["-m", "venv", venvDir], {
              stdio: "inherit",
              env,
            });
            if (mkVenv.status === 0 && fs.existsSync(venvPython)) {
              writeOut(t("install_addonb_venv_installing"));
              const pipUp = spawnSync(venvPython, ["-m", "pip", "install", "--upgrade", "pip"], {
                stdio: "inherit",
                env,
              });
              if (pipUp.status !== 0) {
                writeOut(t("install_addonb_venv_pip_warn", pipUp.status ?? 1));
              }
              const pipReq = spawnSync(
                venvPython,
                ["-m", "pip", "install", "-r", path.join(paths.mcpDir, "requirements.txt")],
                { stdio: "inherit", env }
              );
              if (pipReq.status !== 0) {
                writeOut(t("install_addonb_venv_req_warn", pipReq.status ?? 1));
              }
            } else {
              writeOut(t("install_addonb_venv_fail"));
            }
          } else {
            writeOut(t("install_addonb_venv_manual_hint"));
            writeOut(
              `         python -m venv "${venvDir}" && "${venvPython}" -m pip install -r "${path.join(
                paths.mcpDir,
                "requirements.txt"
              )}"`
            );
          }
        }
      }
    } else {
      resolvedQdrantMode = null;
      writeOut(t("install_addonb_skipped"));
    }

    // ADD-ON C: Qdrant SSH Tunnel (Windows-only)
    writeOut("");
    if (isWindows) {
      writeOut(t("install_addonc_start_win"));
      enableTunnel = opts.withTunnel || (isUpdate && savedData.sshTunnel === true);
      if (enableMemory && (resolvedQdrantMode === "local" || resolvedQdrantMode === "localhost")) {
        enableTunnel = false;
        writeOut(t("install_addonc_skip_mode", resolvedQdrantMode));
      } else {
        if (!enableTunnel && enableMemory && resolvedQdrantMode === "remote" && isInteractive && prompter) {
          const tunAns = await prompter.ask(t("install_addonc_prompt"));
          enableTunnel = isYes(tunAns);
        }
        if (enableTunnel) {
          if (fs.existsSync(paths.sourceTunnelPs1)) {
            fs.copyFileSync(paths.sourceTunnelPs1, path.join(paths.scriptsDir, "qdrant-tunnel.ps1"));
            removePathIfExists(path.join(paths.scriptsDir, "qdrant-tunnel-hidden.vbs"));
            writeOut(t("install_addonc_copied", paths.scriptsDir));

            const existingSshHost = (env.QDRANT_SSH_HOST || "").trim();
            const existingSshPort = (env.QDRANT_SSH_PORT || "").trim() || "22";
            if (existingSshHost && !/<SSH_USER>|<VPS_IP>/.test(existingSshHost)) {
              writeOut(t("install_addonc_ssh_exists", existingSshHost, existingSshPort));
            } else if (isInteractive && prompter) {
              const inputHost = (
                await prompter.ask(t("install_addonc_ssh_host_prompt"))
              ).trim();
              if (inputHost) {
                const inputPort =
                  (await prompter.ask(t("install_addonc_ssh_port_prompt"))).trim() || "22";
                setWindowsUserEnv("QDRANT_SSH_HOST", inputHost, env);
                setWindowsUserEnv("QDRANT_SSH_PORT", inputPort, env);
                writeOut(t("install_addonc_ssh_saved", inputHost, inputPort));
              } else {
                writeOut(t("install_addonc_ssh_info"));
              }
            } else {
              writeOut(t("install_addonc_ssh_warn"));
            }
          } else {
            enableTunnel = false;
            writeOut(t("install_addonc_src_missing"));
          }
        } else {
          writeOut(t("install_addonc_skipped"));
        }
      }
    } else {
      writeOut(t("install_addonc_start_unix"));
      if (enableMemory && resolvedQdrantMode === "remote") {
        writeOut(t("install_addonc_unix_info"));
      } else {
        writeOut(t("install_addonc_unix_skip", resolvedQdrantMode || "none"));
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
  writeOut(
    `  - Deterministic Gate   : ${path.join(paths.scriptsDir, "verify-gate.mjs")} & verify-gate.ps1`
  );
  writeOut(`  - Global Rules         : ${paths.geminiMdPath}`);
  writeOut(
    `  - Add-ons Profile      : ${paths.addonsProfilePath} (uiLanguage=${uiLanguage}, responseLanguage=${resolvedResponseLanguage}, liteMode=${liteMode}, stacks=${
      targetStacks.join(",") || "none"
    })`
  );
  writeOut("");
  writeOut(t("install_done_next"));
  writeOut(t("install_done_next_1"));
  writeOut(isWindows ? t("install_done_next_2_win") : t("install_done_next_2_unix"));

  return { exitCode: 0, addonsProfile, selectedAgents };
}

function executeUpdatePresteps({ opts, paths, t, uiLanguage, isWindows, env, writeOut }) {
  writeOut("============================================================");
  writeOut(isWindows ? t("update_banner_win") : t("update_banner_unix"));
  writeOut("============================================================");

  const gitDir = path.join(paths.repoRoot, ".git");
  const gitBin = findCommand("git", env, isWindows);
  if (!opts.skipGitPull && fs.existsSync(gitDir) && gitBin) {
    const remRes = spawnSync(gitBin, ["-C", paths.repoRoot, "remote"], {
      encoding: "utf8",
      env,
    });
    if (remRes.status === 0 && remRes.stdout && remRes.stdout.trim()) {
      writeOut(t("update_git_pull"));
      const pullRes = spawnSync(gitBin, ["-C", paths.repoRoot, "pull", "--ff-only"], {
        stdio: "inherit",
        env,
      });
      if (pullRes.status !== 0) {
        throw new Error(t("update_git_pull_fail"));
      }
    } else {
      writeOut(t("update_git_no_remote"));
    }
  } else {
    writeOut(t("update_no_git"));
  }

  const savedProfile = readAddonsProfile(paths.addonsProfilePath);
  if (savedProfile.exists && savedProfile.valid) {
    const d = savedProfile.data;
    const summary = `uiLanguage=${uiLanguage}, responseLanguage=${
      d.responseLanguage || "English"
    }, centralMemory=${Boolean(d.centralMemory)}, qdrantMode=${
      d.qdrantMode || "null"
    }, sshTunnel=${Boolean(d.sshTunnel)}, liteMode=${Boolean(d.liteMode)}`;
    writeOut(t("update_addons_found", summary));
  }

  const effectiveGeminiMode = opts.geminiMode || "skip";
  writeOut("");
  writeOut(t("update_run_install", effectiveGeminiMode));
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
  writeOut(isWindows ? t("verify_banner_win") : t("verify_banner_unix"));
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
    checkFile(
      path.join(paths.antigravityAgentsDir, agent),
      `antigravity${sep}agents${sep}${agent}`
    );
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

  if (
    fs.existsSync(paths.configAgyFastRulesDir) &&
    fs.statSync(paths.configAgyFastRulesDir).isDirectory()
  ) {
    const hasAgyFastBridge =
      fs.existsSync(paths.configAgyFastLocalRulesPath) &&
      fs.statSync(paths.configAgyFastLocalRulesPath).isFile();
    if (hasAgyFastBridge) {
      writeOut(t("verify_agy_fast_bridge_ok", paths.configAgyFastLocalRulesPath));
    } else {
      writeOut(t("verify_agy_fast_bridge_warn", paths.configAgyFastLocalRulesPath));
      warnCount++;
    }
  }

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
    const rtkBin = findCommand("rtk", env, isWindows);
    if (rtkBin) {
      writeOut(t("verify_rtk_ok", rtkBin));
    } else {
      writeOut(isWindows ? t("verify_rtk_warn_win") : t("verify_rtk_warn_unix"));
      warnCount++;
    }
  }

  writeOut("");
  writeOut(t("verify_step5"));
  checkFile(path.join(paths.scriptsDir, "verify-gate.mjs"), `scripts${sep}verify-gate.mjs`);
  checkFile(path.join(paths.scriptsDir, "verify-gate.ps1"), `scripts${sep}verify-gate.ps1`);
  checkFile(paths.geminiMdPath, "GEMINI.md");

  writeOut("");
  writeOut(isWindows ? t("verify_step6_win") : t("verify_step6_unix"));
  if (centralMemoryEnabled) {
    checkFile(path.join(paths.mcpDir, "central_memory_mcp.py"), `mcp${sep}central_memory_mcp.py`);
    checkFile(path.join(paths.mcpDir, "requirements.txt"), `mcp${sep}requirements.txt`);
    checkFile(path.join(paths.memoryDir, "GLOBAL_RULES.md"), `memory${sep}GLOBAL_RULES.md`);
    checkFile(
      path.join(paths.memoryDir, "ARCHITECTURE_NOTES.md"),
      `memory${sep}ARCHITECTURE_NOTES.md`
    );

    if (qdrantMode === "local") {
      checkDir(
        path.join(paths.memoryDir, "qdrant_local"),
        `memory${sep}qdrant_local (mode=local)`
      );
    } else if (qdrantMode === "localhost") {
      checkFile(
        path.join(paths.binDir, "qdrant-config.yaml"),
        `bin${sep}qdrant-config.yaml (mode=localhost)`
      );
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
      if (findCommand("ssh", env, true)) {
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
    const toolPath = findCommand(tool, env, isWindows);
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
  writeOut(isWindows ? t("uninstall_banner_win") : t("uninstall_banner_unix"));
  writeOut("============================================================");
  writeOut(t("common_target_dir", paths.geminiDir));
  writeOut("");

  writeOut(t("uninstall_step1", ALL_AGENTS.length));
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
  if (isManagedAgyFastBridgeFile(paths.configAgyFastLocalRulesPath)) {
    if (removePathIfExists(paths.configAgyFastLocalRulesPath)) {
      writeOut(t("uninstall_agy_fast_bridge_removed", paths.configAgyFastLocalRulesPath));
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
  for (const scriptFile of [
    "verify-gate.mjs",
    "verify-gate.ps1",
    "qdrant-tunnel.ps1",
    "qdrant-tunnel-hidden.vbs",
  ]) {
    const scriptPath = path.join(paths.scriptsDir, scriptFile);
    if (removePathIfExists(scriptPath)) {
      writeOut(t("uninstall_removed", scriptPath));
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

export function executeCleanCache({ targetDir, purgeGraphifyCache = false, t, writeOut }) {
  const root = path.resolve(targetDir);
  const removedPaths = [];
  const skipDirs = new Set([".git", ".venv", "node_modules"]);

  writeOut("============================================================");
  writeOut(t("clean_cache_banner"));
  writeOut("============================================================");
  writeOut(t("common_target_dir", root));

  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (skipDirs.has(entry.name)) continue;
        if (entry.name === "__pycache__") {
          fs.rmSync(fullPath, { recursive: true, force: true });
          removedPaths.push(fullPath);
          writeOut(t("clean_cache_removed", fullPath));
          continue;
        }
        walk(fullPath);
      } else if (entry.isFile() && entry.name.endsWith(".pyc")) {
        fs.rmSync(fullPath, { force: true });
        removedPaths.push(fullPath);
        writeOut(t("clean_cache_removed", fullPath));
      }
    }
  };

  if (fs.existsSync(root)) {
    walk(root);

    const graphifyDir = path.join(root, "graphify-out");
    if (fs.existsSync(graphifyDir) && fs.statSync(graphifyDir).isDirectory()) {
      for (const entry of fs.readdirSync(graphifyDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const fullPath = path.join(graphifyDir, entry.name);
        if (/^\d{4}-\d{2}-\d{2}$/.test(entry.name)) {
          fs.rmSync(fullPath, { recursive: true, force: true });
          removedPaths.push(fullPath);
          writeOut(t("clean_cache_removed", fullPath));
        } else if (purgeGraphifyCache && entry.name === "cache") {
          fs.rmSync(fullPath, { recursive: true, force: true });
          removedPaths.push(fullPath);
          writeOut(t("clean_cache_removed", fullPath));
        }
      }
    }
  }

  writeOut("");
  if (removedPaths.length === 0) {
    writeOut(t("clean_cache_none"));
  } else {
    writeOut(t("clean_cache_done", removedPaths.length));
  }

  return { exitCode: 0, removedPaths };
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
    (!opts.nonInteractive && (opts.forceInteractive || Boolean(process.stdin.isTTY)));

  const prompter = isInteractive
    ? createPrompter(options.stdin || process.stdin, (s) =>
        options.stdout ? options.stdout(s) : process.stdout.write(s)
      )
    : null;

  try {
    const allowSavedUi = opts.command !== "install";
    const addonsProfile = readAddonsProfile(paths.addonsProfilePath);

    let uiLanguage;
    try {
      uiLanguage = await resolveUiLanguage({
        explicitLanguage: opts.uiLanguage,
        addonsProfile,
        isInteractive,
        allowSaved: allowSavedUi,
        prompter,
        writeOut,
      });
    } catch (err) {
      writeErr(`[ERROR] ${err instanceof Error ? err.message : String(err)}`);
      return { exitCode: 1 };
    }

    const catalog = loadCatalog(path.join(repoRoot, "scripts", "i18n.catalog.json"));
    const t = createTranslator(catalog, uiLanguage, isWindows);

    if (opts.command === "install") {
      return await executeInstallOrSync({
        opts,
        paths,
        t,
        uiLanguage,
        isInteractive,
        isWindows,
        env,
        prompter,
        writeOut,
      });
    }
    if (opts.command === "update") {
      executeUpdatePresteps({ opts, paths, t, uiLanguage, isWindows, env, writeOut });
      const syncRes = await executeInstallOrSync({
        opts,
        paths,
        t,
        uiLanguage,
        isInteractive: false,
        isWindows,
        env,
        prompter: null,
        writeOut,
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
    if (opts.command === "clean-cache") {
      return executeCleanCache({
        targetDir: opts.targetDir || repoRoot,
        purgeGraphifyCache: opts.purgeGraphifyCache,
        t,
        writeOut,
      });
    }
  } catch (err) {
    writeErr(`[ERROR] ${err instanceof Error ? err.message : String(err)}`);
    return { exitCode: 1 };
  } finally {
    if (prompter) {
      prompter.close();
    }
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
