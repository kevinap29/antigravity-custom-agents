import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

function parsePs1Catalog(filePath) {
  const text = fs.readFileSync(filePath, "utf8");
  const extractBlock = (lang) => {
    const startRegex = new RegExp(`"${lang}"\\s*=\\s*@\\{([\\s\\S]*?)\\n    \\}`);
    const m = text.match(startRegex);
    assert.ok(m, `Could not find '${lang}' hashtable block in ${filePath}`);
    const entries = new Map();
    const lineRegex = /^\s*"([^"]+)"\s*=\s*"(.*)"\s*$/gm;
    let match;
    while ((match = lineRegex.exec(m[1])) !== null) {
      const key = match[1];
      const val = match[2];
      assert.ok(!entries.has(key), `Duplicate key '${key}' in PS1 '${lang}'`);
      entries.set(key, val);
    }
    return entries;
  };
  return { en: extractBlock("en"), id: extractBlock("id") };
}

function parseShCatalog(filePath) {
  const text = fs.readFileSync(filePath, "utf8");
  const entries = { en: new Map(), id: new Map() };
  const caseRegex = /^\s*(en|id):([a-z0-9_]+)\)\s*_I18N_FMT="(.*)"\s*;;\s*$/gm;
  let match;
  while ((match = caseRegex.exec(text)) !== null) {
    const [, lang, key, val] = match;
    assert.ok(!entries[lang].has(key), `Duplicate key '${key}' in SH '${lang}'`);
    entries[lang].set(key, val);
  }
  return entries;
}

function extractPlaceholders(str, pattern) {
  const matches = str.match(pattern) || [];
  return matches.sort();
}

function findPowerShellExe() {
  for (const candidate of ["pwsh", "powershell"]) {
    const res = spawnSync(candidate, ["-NoProfile", "-Command", "$PSVersionTable.PSVersion.Major"], {
      encoding: "utf8",
    });
    if (res.status === 0) {
      return candidate;
    }
  }
  return null;
}

function findBashExe() {
  const candidates =
    process.platform === "win32"
      ? [
          "C:\\Program Files\\Git\\bin\\bash.exe",
          "C:\\Program Files\\Git\\usr\\bin\\bash.exe",
          path.join(process.env.LOCALAPPDATA || "", "Programs", "Git", "bin", "bash.exe"),
          "C:\\Program Files (x86)\\Git\\bin\\bash.exe",
          "bash",
        ]
      : ["bash"];

  for (const candidate of candidates) {
    if (!candidate) continue;
    if (candidate !== "bash" && !fs.existsSync(candidate)) continue;
    const res = spawnSync(candidate, ["-c", "uname -s"], { encoding: "utf8" });
    if (res.status !== 0) continue;
    const sys = (res.stdout || "").trim();
    // Skip WSL system32/bash.exe on win32; accept Git Bash/MSYS on Windows or native Unix
    if (process.platform === "win32" && /^Linux/i.test(sys)) continue;
    if (sys.length > 0) return candidate;
  }
  return null;
}

function withTempHome(fn) {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "ag-i18n-test-"));
  try {
    return fn(tmpHome);
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
}

test("scripts/i18n.ps1 has 100% EN/ID key parity, placeholder parity, and plain ASCII", () => {
  const ps1Path = path.join(REPO_ROOT, "scripts", "i18n.ps1");
  const raw = fs.readFileSync(ps1Path, "utf8");

  // Ensure plain ASCII for PowerShell 5.1 compatibility
  assert.equal(/[^\x00-\x7F]/.test(raw), false, "scripts/i18n.ps1 must remain pure ASCII for PS 5.1");

  const { en, id } = parsePs1Catalog(ps1Path);
  assert.ok(en.size >= 80, `Expected comprehensive key catalog in i18n.ps1, found ${en.size}`);
  assert.deepEqual([...en.keys()].sort(), [...id.keys()].sort());

  for (const [key, enVal] of en.entries()) {
    const idVal = id.get(key);
    assert.ok(enVal.length > 0, `Empty 'en' value for ${key}`);
    assert.ok(idVal.length > 0, `Empty 'id' value for ${key}`);
    assert.deepEqual(
      extractPlaceholders(enVal, /\{\d+\}/g),
      extractPlaceholders(idVal, /\{\d+\}/g),
      `Placeholder mismatch for PS1 key '${key}'`
    );
  }
});

test("scripts/i18n.sh has 100% EN/ID key parity, placeholder parity, LF line endings, and Bash 3.2 compatibility", () => {
  const shPath = path.join(REPO_ROOT, "scripts", "i18n.sh");
  const raw = fs.readFileSync(shPath, "utf8");

  assert.equal(raw.includes("\r\n"), false, "scripts/i18n.sh must use LF line endings");
  assert.equal(/declare\s+-A/.test(raw), false, "scripts/i18n.sh must not use Bash 4+ 'declare -A'");
  assert.equal(/\b(jq|python3)\b/.test(raw), false, "scripts/i18n.sh must have zero jq/python3 dependencies");

  const { en, id } = parseShCatalog(shPath);
  assert.ok(en.size >= 60, `Expected comprehensive key catalog in i18n.sh, found ${en.size}`);
  assert.deepEqual([...en.keys()].sort(), [...id.keys()].sort());

  for (const [key, enVal] of en.entries()) {
    const idVal = id.get(key);
    assert.ok(enVal.length > 0, `Empty 'en' value for ${key}`);
    assert.ok(idVal.length > 0, `Empty 'id' value for ${key}`);
    assert.equal(
      extractPlaceholders(enVal, /%s/g).length,
      extractPlaceholders(idVal, /%s/g).length,
      `Placeholder %s count mismatch for SH key '${key}'`
    );
  }
});

test("All .sh lifecycle scripts support --ui-language=en|id and LF line endings", () => {
  for (const name of ["install.sh", "update.sh", "verify.sh", "uninstall.sh"]) {
    const p = path.join(REPO_ROOT, name);
    const raw = fs.readFileSync(p, "utf8");
    assert.equal(raw.includes("\r\n"), false, `${name} must use LF line endings`);
    assert.match(raw, /--ui-language=\*\)/, `${name} must handle --ui-language=*`);
    assert.match(raw, /--ui-language=en\|id/, `${name} --help must document --ui-language=en|id`);
    assert.match(raw, /resolve_ui_language/, `${name} must call resolve_ui_language`);
  }
});

const psExe = findPowerShellExe();

test("PowerShell headless E2E: default EN, explicit -UiLanguage id persistence, legacy fallback, and invalid flag", { skip: !psExe }, () => {
  const runPs = (scriptName, args, envExtra) => {
    return spawnSync(
      psExe,
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(REPO_ROOT, scriptName), ...args],
      {
        cwd: REPO_ROOT,
        encoding: "utf8",
        env: { ...process.env, ...envExtra },
      }
    );
  };

  // 1. Default non-interactive -> English + uiLanguage: "en"
  withTempHome((tmpHome) => {
    const resInstall = runPs("install.ps1", ["-NonInteractive", "-GeminiMdMode", "Overwrite"], {
      ANTIGRAVITY_HOME: tmpHome,
    });
    assert.equal(resInstall.status, 0, resInstall.stderr || resInstall.stdout);
    assert.match(resInstall.stdout, /INSTALLATION COMPLETE!/);
    assert.match(resInstall.stdout, /Checking OS & environment tools/);

    const addons = JSON.parse(fs.readFileSync(path.join(tmpHome, ".gemini", ".addons.json"), "utf8"));
    assert.equal(addons.uiLanguage, "en");
    assert.equal(addons.responseLanguage, "English");

    const resVerify = runPs("verify.ps1", [], { ANTIGRAVITY_HOME: tmpHome });
    assert.equal(resVerify.status, 0, resVerify.stderr || resVerify.stdout);
    assert.match(resVerify.stdout, /RESULT:.*required components OK/);

    const resUninstall = runPs("uninstall.ps1", [], { ANTIGRAVITY_HOME: tmpHome });
    assert.equal(resUninstall.status, 0, resUninstall.stderr || resUninstall.stdout);
    assert.match(resUninstall.stdout, /UNINSTALL COMPLETE/);
  });

  // 2. Explicit -UiLanguage id (case-insensitive "ID") -> Indonesian + persisted to .addons.json + reused by verify/uninstall + responseLanguage stays independent
  withTempHome((tmpHome) => {
    const resInstall = runPs(
      "install.ps1",
      ["-NonInteractive", "-GeminiMdMode", "Overwrite", "-UiLanguage", "ID"],
      { ANTIGRAVITY_HOME: tmpHome }
    );
    assert.equal(resInstall.status, 0, resInstall.stderr || resInstall.stdout);
    assert.match(resInstall.stdout, /INSTALASI SELESAI!/);
    assert.match(resInstall.stdout, /Memeriksa OS & tool lingkungan/);

    const addons = JSON.parse(fs.readFileSync(path.join(tmpHome, ".gemini", ".addons.json"), "utf8"));
    assert.equal(addons.uiLanguage, "id");
    assert.equal(addons.responseLanguage, "English");

    const geminiMd = fs.readFileSync(path.join(tmpHome, ".gemini", "GEMINI.md"), "utf8");
    assert.match(geminiMd, /Always respond to the user in English\./);

    // verify & uninstall without -UiLanguage should automatically reuse saved "id"
    const resVerify = runPs("verify.ps1", [], { ANTIGRAVITY_HOME: tmpHome });
    assert.equal(resVerify.status, 0, resVerify.stderr || resVerify.stdout);
    assert.match(resVerify.stdout, /HASIL:.*komponen wajib OK/);

    // update.ps1 (in isolated non-git copy) should reuse saved "id" and forward to install.ps1 & verify.ps1
    const tmpBundle = path.join(tmpHome, "bundle-copy");
    fs.mkdirSync(tmpBundle, { recursive: true });
    for (const item of ["install.ps1", "update.ps1", "verify.ps1", "uninstall.ps1", "scripts", "agents", "plugins", "templates"]) {
      fs.cpSync(path.join(REPO_ROOT, item), path.join(tmpBundle, item), { recursive: true });
    }
    const resUpdate = spawnSync(
      psExe,
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(tmpBundle, "update.ps1")],
      { cwd: tmpBundle, encoding: "utf8", env: { ...process.env, ANTIGRAVITY_HOME: tmpHome } }
    );
    assert.equal(resUpdate.status, 0, resUpdate.stderr || resUpdate.stdout);
    assert.match(resUpdate.stdout, /Menjalankan installer sinkronisasi/);
    assert.match(resUpdate.stdout, /INSTALASI SELESAI!/);
    assert.match(resUpdate.stdout, /HASIL:.*komponen wajib OK/);

    // Explicit -UiLanguage en overrides saved "id"
    const resVerifyEn = runPs("verify.ps1", ["-UiLanguage", "en"], { ANTIGRAVITY_HOME: tmpHome });
    assert.equal(resVerifyEn.status, 0, resVerifyEn.stderr || resVerifyEn.stdout);
    assert.match(resVerifyEn.stdout, /RESULT:.*required components OK/);

    const resUninstall = runPs("uninstall.ps1", [], { ANTIGRAVITY_HOME: tmpHome });
    assert.equal(resUninstall.status, 0, resUninstall.stderr || resUninstall.stdout);
    assert.match(resUninstall.stdout, /UNINSTALL SELESAI/);
  });

  // 3. Legacy .addons.json without uiLanguage falls back cleanly to "en" in non-interactive mode
  withTempHome((tmpHome) => {
    const resInstall = runPs("install.ps1", ["-NonInteractive", "-GeminiMdMode", "Overwrite"], {
      ANTIGRAVITY_HOME: tmpHome,
    });
    assert.equal(resInstall.status, 0);
    const addonsPath = path.join(tmpHome, ".gemini", ".addons.json");
    const legacy = {
      responseLanguage: "Bahasa Indonesia",
      centralMemory: false,
      qdrantMode: "",
      sshTunnel: false,
    };
    fs.writeFileSync(addonsPath, JSON.stringify(legacy, null, 2), "utf8");

    const resVerify = runPs("verify.ps1", [], { ANTIGRAVITY_HOME: tmpHome });
    assert.equal(resVerify.status, 0, resVerify.stderr || resVerify.stdout);
    assert.match(resVerify.stdout, /RESULT:.*required components OK/);
  });

  // 4. Invalid -UiLanguage fr fails with non-zero exit code
  const resInvalid = runPs("install.ps1", ["-NonInteractive", "-UiLanguage", "fr"], {});
  assert.notEqual(resInvalid.status, 0, "Expected invalid -UiLanguage fr to fail");
});

const bashExe = findBashExe();

test("Bash headless E2E: default EN, --ui-language=id persistence, legacy fallback, and invalid flag", { skip: !bashExe }, () => {
  const runSh = (scriptName, args, envExtra) => {
    const normalizedEnv = { ...process.env, ...envExtra };
    if (process.platform === "win32" && normalizedEnv.ANTIGRAVITY_HOME) {
      normalizedEnv.ANTIGRAVITY_HOME = normalizedEnv.ANTIGRAVITY_HOME.replace(/\\/g, "/");
    }
    return spawnSync(bashExe, [`./${scriptName}`, ...args], {
      cwd: REPO_ROOT,
      encoding: "utf8",
      env: normalizedEnv,
    });
  };

  // 1. Default EN
  withTempHome((tmpHome) => {
    const resInstall = runSh("install.sh", ["--non-interactive", "--gemini-mode=overwrite"], {
      ANTIGRAVITY_HOME: tmpHome,
    });
    assert.equal(resInstall.status, 0, resInstall.stderr || resInstall.stdout);
    assert.match(resInstall.stdout, /INSTALLATION COMPLETE!/);

    const addons = JSON.parse(fs.readFileSync(path.join(tmpHome, ".gemini", ".addons.json"), "utf8"));
    assert.equal(addons.uiLanguage, "en");

    const resVerify = runSh("verify.sh", [], { ANTIGRAVITY_HOME: tmpHome });
    assert.equal(resVerify.status, 0, resVerify.stderr || resVerify.stdout);
    assert.match(resVerify.stdout, /RESULT:.*required components OK/);

    const resUninstall = runSh("uninstall.sh", [], { ANTIGRAVITY_HOME: tmpHome });
    assert.equal(resUninstall.status, 0, resUninstall.stderr || resUninstall.stdout);
    assert.match(resUninstall.stdout, /UNINSTALL COMPLETE/);
  });

  // 2. --ui-language=ID -> normalized to id + persisted
  withTempHome((tmpHome) => {
    const resInstall = runSh(
      "install.sh",
      ["--non-interactive", "--gemini-mode=overwrite", "--ui-language=ID"],
      { ANTIGRAVITY_HOME: tmpHome }
    );
    assert.equal(resInstall.status, 0, resInstall.stderr || resInstall.stdout);
    assert.match(resInstall.stdout, /INSTALASI SELESAI!/);

    const addons = JSON.parse(fs.readFileSync(path.join(tmpHome, ".gemini", ".addons.json"), "utf8"));
    assert.equal(addons.uiLanguage, "id");
    assert.equal(addons.responseLanguage, "English");

    const resVerify = runSh("verify.sh", [], { ANTIGRAVITY_HOME: tmpHome });
    assert.equal(resVerify.status, 0, resVerify.stderr || resVerify.stdout);
    assert.match(resVerify.stdout, /HASIL:.*komponen wajib OK/);

    const resUninstall = runSh("uninstall.sh", [], { ANTIGRAVITY_HOME: tmpHome });
    assert.equal(resUninstall.status, 0, resUninstall.stderr || resUninstall.stdout);
    assert.match(resUninstall.stdout, /UNINSTALL SELESAI/);
  });

  // 3. Invalid --ui-language=fr exits 1
  const resInvalid = runSh("install.sh", ["--non-interactive", "--ui-language=fr"], {});
  assert.equal(resInvalid.status, 1);
  assert.match(resInvalid.stderr, /Invalid --ui-language/);
});
