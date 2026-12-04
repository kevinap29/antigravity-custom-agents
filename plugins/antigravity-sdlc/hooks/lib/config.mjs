import fs from "node:fs";
import path from "node:path";

const REPO_SDLC_PRESETS = Object.freeze({
  "db-first-strict": Object.freeze({
    allowEfMigrations: false,
    allowDirectDbCli: false,
    dropdownPolicy: "strict",
  }),
  "code-first": Object.freeze({
    allowEfMigrations: true,
    allowDirectDbCli: false,
    dropdownPolicy: "strict",
  }),
  "third-party-relaxed": Object.freeze({
    allowEfMigrations: true,
    allowDirectDbCli: false,
    dropdownPolicy: "relaxed",
  }),
});

const DEFAULT_REPO_SDLC_CONFIG = REPO_SDLC_PRESETS["db-first-strict"];
const VALID_DROPDOWN_POLICIES = new Set(["strict", "relaxed", "off"]);
const MAX_CONFIG_WALK_DEPTH = 12;

function normalizeSdlcConfig(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_REPO_SDLC_CONFIG };
  }

  const presetBase =
    typeof raw.preset === "string" &&
    Object.prototype.hasOwnProperty.call(REPO_SDLC_PRESETS, raw.preset)
      ? REPO_SDLC_PRESETS[raw.preset]
      : DEFAULT_REPO_SDLC_CONFIG;

  const config = { ...presetBase };

  if (typeof raw.allowEfMigrations === "boolean") {
    config.allowEfMigrations = raw.allowEfMigrations;
  }

  if (typeof raw.allowDirectDbCli === "boolean") {
    config.allowDirectDbCli = raw.allowDirectDbCli;
  } else if (
    Array.isArray(raw.allowDirectDbCli) &&
    raw.allowDirectDbCli.every(
      (item) => typeof item === "string" && item.trim().length > 0 && item === item.toLowerCase()
    )
  ) {
    config.allowDirectDbCli = [...raw.allowDirectDbCli];
  }

  if (typeof raw.dropdownPolicy === "string" && VALID_DROPDOWN_POLICIES.has(raw.dropdownPolicy)) {
    config.dropdownPolicy = raw.dropdownPolicy;
  }

  return config;
}

function parseAgentsMdOptOut(markdown) {
  if (typeof markdown !== "string" || markdown.length === 0) {
    return null;
  }
  // Ignore example markers inside fenced code blocks so documentation examples never activate opt-outs.
  const stripped = markdown.replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, "");
  const match = stripped.match(/<!--\s*antigravity-sdlc:\s*([\s\S]*?)-->/i);
  if (!match) {
    return null;
  }

  const parsed = {};
  const tokens = match[1]
    .split(/[;,]/)
    .map((t) => t.trim())
    .filter(Boolean);

  for (const token of tokens) {
    const eqIdx = token.indexOf("=");
    if (eqIdx <= 0) {
      continue;
    }
    const key = token.slice(0, eqIdx).trim();
    const val = token.slice(eqIdx + 1).trim();

    if (key === "preset") {
      if (Object.prototype.hasOwnProperty.call(REPO_SDLC_PRESETS, val)) {
        parsed.preset = val;
      }
    } else if (key === "allowEfMigrations") {
      if (val === "true") parsed.allowEfMigrations = true;
      else if (val === "false") parsed.allowEfMigrations = false;
    } else if (key === "allowDirectDbCli") {
      if (val === "true") {
        parsed.allowDirectDbCli = true;
      } else if (val === "false") {
        parsed.allowDirectDbCli = false;
      } else {
        const parts = val
          .split("|")
          .map((p) => p.trim())
          .filter(Boolean);
        if (parts.length > 0 && parts.every((p) => /^[a-z0-9_-]+$/.test(p))) {
          parsed.allowDirectDbCli = parts;
        }
      }
    } else if (key === "dropdownPolicy") {
      if (VALID_DROPDOWN_POLICIES.has(val)) {
        parsed.dropdownPolicy = val;
      }
    }
  }

  return normalizeSdlcConfig(parsed);
}

function resolveRepoSdlcConfig(startCwd) {
  if (typeof startCwd !== "string" || startCwd.trim().length === 0) {
    return { ...DEFAULT_REPO_SDLC_CONFIG };
  }

  const walkDirs = [];
  let dir = path.resolve(startCwd);
  for (let level = 0; level < MAX_CONFIG_WALK_DEPTH; level++) {
    walkDirs.push(dir);
    try {
      if (fs.existsSync(path.join(dir, ".git"))) {
        break;
      }
    } catch {
      break;
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      break;
    }
    dir = parent;
  }

  for (const candidateDir of walkDirs) {
    const jsonPath = path.join(candidateDir, ".antigravity-sdlc.json");
    try {
      const raw = fs.readFileSync(jsonPath, "utf8");
      const parsed = JSON.parse(raw);
      return normalizeSdlcConfig(parsed);
    } catch (err) {
      if (err && err.code === "ENOENT") {
        continue;
      }
      return { ...DEFAULT_REPO_SDLC_CONFIG };
    }
  }

  for (const candidateDir of walkDirs) {
    const agentsPath = path.join(candidateDir, "AGENTS.md");
    try {
      const md = fs.readFileSync(agentsPath, "utf8");
      const markerConfig = parseAgentsMdOptOut(md);
      if (markerConfig) {
        return markerConfig;
      }
    } catch (err) {
      if (err && err.code === "ENOENT") {
        continue;
      }
      return { ...DEFAULT_REPO_SDLC_CONFIG };
    }
  }

  return { ...DEFAULT_REPO_SDLC_CONFIG };
}

export {
  REPO_SDLC_PRESETS,
  DEFAULT_REPO_SDLC_CONFIG,
  VALID_DROPDOWN_POLICIES,
  normalizeSdlcConfig,
  parseAgentsMdOptOut,
  resolveRepoSdlcConfig,
};
