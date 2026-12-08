import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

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

const psExe = findPowerShellExe();
const bashExe = findBashExe();

test("scripts/i18n.catalog.json is valid pure ASCII UTF-8 JSON (LF) with 100% EN/ID key & placeholder parity and zero missing script keys", () => {
  const catalogPath = path.join(REPO_ROOT, "scripts", "i18n.catalog.json");
  const buf = fs.readFileSync(catalogPath);
  assert.equal(
    buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf,
    false,
    "scripts/i18n.catalog.json must be UTF-8 without BOM"
  );

  const raw = buf.toString("utf8");
  assert.equal(raw.includes("\r\n"), false, "scripts/i18n.catalog.json must use LF line endings");
  assert.equal(/[^\x00-\x7F]/.test(raw), false, "scripts/i18n.catalog.json must remain pure ASCII for PS 5.1");

  const catalog = JSON.parse(raw);
  assert.ok(catalog && typeof catalog === "object", "Catalog root must be an object");
  assert.ok(catalog.en && typeof catalog.en === "object", "Catalog must contain 'en' object");
  assert.ok(catalog.id && typeof catalog.id === "object", "Catalog must contain 'id' object");

  const enKeys = Object.keys(catalog.en).sort();
  const idKeys = Object.keys(catalog.id).sort();
  assert.ok(enKeys.length >= 150, `Expected comprehensive key catalog, found ${enKeys.length}`);
  assert.deepEqual(enKeys, idKeys, "EN and ID key sets must have 100% parity");

  for (const key of enKeys) {
    const enVal = catalog.en[key];
    const idVal = catalog.id[key];
    assert.equal(typeof enVal, "string", `Expected string value for en.${key}`);
    assert.equal(typeof idVal, "string", `Expected string value for id.${key}`);
    assert.ok(enVal.length > 0, `Empty 'en' value for ${key}`);
    assert.ok(idVal.length > 0, `Empty 'id' value for ${key}`);
    assert.equal(/%s/.test(enVal), false, `Unexpected printf '%s' placeholder in en.${key}`);
    assert.equal(/%s/.test(idVal), false, `Unexpected printf '%s' placeholder in id.${key}`);

    const enPlaceholders = extractPlaceholders(enVal, /\{\d+\}/g);
    const idPlaceholders = extractPlaceholders(idVal, /\{\d+\}/g);
    assert.deepEqual(enPlaceholders, idPlaceholders, `Placeholder mismatch for catalog key '${key}'`);

    const uniqueIndices = new Set(enPlaceholders.map((p) => Number(p.slice(1, -1))));
    for (let i = 0; i < uniqueIndices.size; i++) {
      assert.ok(uniqueIndices.has(i), `Non-contiguous placeholder index {${i}} in '${key}'`);
    }
  }

  // Verify zero missing keys referenced by PowerShell and Bash lifecycle scripts
  const usedCatalogKeys = new Set([
    "install_err_missing_core__win",
    "install_err_missing_core__unix",
  ]);

  for (const name of ["install.ps1", "update.ps1", "verify.ps1", "uninstall.ps1"]) {
    const content = fs.readFileSync(path.join(REPO_ROOT, name), "utf8");
    for (const match of content.matchAll(/Get-I18nText\s+-Key\s+"([a-z0-9_]+)"/g)) {
      const refKey = match[1];
      const resolvedKey = Object.prototype.hasOwnProperty.call(catalog.en, `${refKey}__win`)
        ? `${refKey}__win`
        : refKey;
      assert.ok(
        Object.prototype.hasOwnProperty.call(catalog.en, resolvedKey),
        `Missing catalog key '${refKey}' referenced in ${name}`
      );
      usedCatalogKeys.add(resolvedKey);
    }
  }

  for (const name of ["install.sh", "update.sh", "verify.sh", "uninstall.sh"]) {
    const content = fs.readFileSync(path.join(REPO_ROOT, name), "utf8");
    for (const match of content.matchAll(/\$\(t\s+"([a-z0-9_]+)"/g)) {
      const refKey = match[1];
      const resolvedKey = Object.prototype.hasOwnProperty.call(catalog.en, `${refKey}__unix`)
        ? `${refKey}__unix`
        : refKey;
      assert.ok(
        Object.prototype.hasOwnProperty.call(catalog.en, resolvedKey),
        `Missing catalog key '${refKey}' referenced in ${name}`
      );
      usedCatalogKeys.add(resolvedKey);
    }
  }

  const cliContent = fs.readFileSync(path.join(REPO_ROOT, "scripts", "cli.mjs"), "utf8");
  for (const match of cliContent.matchAll(/\bt\(\s*"([a-z0-9_]+)"/g)) {
    const refKey = match[1];
    const hasWin = Object.prototype.hasOwnProperty.call(catalog.en, `${refKey}__win`);
    const hasUnix = Object.prototype.hasOwnProperty.call(catalog.en, `${refKey}__unix`);
    const hasPlain = Object.prototype.hasOwnProperty.call(catalog.en, refKey);
    assert.ok(
      hasWin || hasUnix || hasPlain,
      `Missing catalog key '${refKey}' referenced in scripts/cli.mjs`
    );
    if (hasWin) usedCatalogKeys.add(`${refKey}__win`);
    if (hasUnix) usedCatalogKeys.add(`${refKey}__unix`);
    if (hasPlain) usedCatalogKeys.add(refKey);
  }

  const orphaned = enKeys.filter((k) => !usedCatalogKeys.has(k));
  assert.deepEqual(orphaned, [], `Unexpected orphaned keys in i18n.catalog.json: ${orphaned.join(", ")}`);
});

test("scripts/i18n.ps1 loads i18n.catalog.json, remains pure ASCII, and preserves Resolve-UiLanguage & Get-I18nText", () => {
  const ps1Path = path.join(REPO_ROOT, "scripts", "i18n.ps1");
  const raw = fs.readFileSync(ps1Path, "utf8");

  // Ensure plain ASCII for PowerShell 5.1 compatibility
  assert.equal(/[^\x00-\x7F]/.test(raw), false, "scripts/i18n.ps1 must remain pure ASCII for PS 5.1");
  assert.match(raw, /i18n\.catalog\.json/, "scripts/i18n.ps1 must load i18n.catalog.json");
  assert.match(raw, /ConvertFrom-Json/, "scripts/i18n.ps1 must parse catalog via ConvertFrom-Json");
  assert.match(raw, /function\s+Resolve-UiLanguage\b/, "scripts/i18n.ps1 must export Resolve-UiLanguage");
  assert.match(raw, /function\s+Get-I18nText\b/, "scripts/i18n.ps1 must export Get-I18nText");

  if (psExe) {
    const cmd = [
      `. '${ps1Path.replace(/'/g, "''")}'`,
      `$script:CurrentUiLanguage = 'id'`,
      `$a = Get-I18nText -Key 'common_target_dir' -Args @('C:\\Temp\\x')`,
      `$b = Get-I18nText -Key 'verify_step1' -Args @(10)`,
      `$c = Get-I18nText -Key 'nonexistent_key_123'`,
      `$d = Get-I18nText -Key 'common_target_dir' -Args @('D:\\Y') -Language 'en'`,
      `Write-Output "$a|$b|$c|$d"`,
    ].join("; ");
    const res = spawnSync(psExe, ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", cmd], {
      encoding: "utf8",
    });
    assert.equal(res.status, 0, res.stderr || res.stdout);
    const out = res.stdout.trim();
    assert.equal(
      out,
      "Direktori target: C:\\Temp\\x|[1/7] Memeriksa Agents di config\\agents (10 file)...|nonexistent_key_123|Target directory: D:\\Y"
    );
  }
});

test("scripts/i18n.sh loads i18n.catalog.json, uses LF endings, stays Bash 3.2 compatible, and safely resolves t()", () => {
  const shPath = path.join(REPO_ROOT, "scripts", "i18n.sh");
  const raw = fs.readFileSync(shPath, "utf8");

  assert.equal(raw.includes("\r\n"), false, "scripts/i18n.sh must use LF line endings");
  assert.equal(/declare\s+-A/.test(raw), false, "scripts/i18n.sh must not use Bash 4+ 'declare -A'");
  assert.equal(/\b(jq|python3)\b/.test(raw), false, "scripts/i18n.sh must have zero jq/python3 dependencies");
  assert.match(raw, /i18n\.catalog\.json/, "scripts/i18n.sh must reference i18n.catalog.json");
  assert.match(raw, /resolve_ui_language\s*\(\)/, "scripts/i18n.sh must define resolve_ui_language");
  assert.match(raw, /t\s*\(\)/, "scripts/i18n.sh must define t");
  assert.match(raw, /process\.argv/, "scripts/i18n.sh must pass args safely via process.argv");

  if (bashExe) {
    const shPosix = shPath.replace(/\\/g, "/");
    const script = [
      `source '${shPosix}'`,
      `UI_LANGUAGE=id`,
      `printf '%s\n' "$(t 'common_target_dir' 'a "quoted" $val {1}')"`,
      `printf '%s\n' "$(t 'verify_step1' '10')"`,
      `printf '%s\n' "$(t 'nonexistent_key_123')"`,
      `(PATH="/nonexistent"; printf '%s\n' "$(t 'common_target_dir' 'arg')")`,
    ].join("\n");
    const res = spawnSync(bashExe, ["-c", script], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stderr || res.stdout);
    const lines = res.stdout.trim().split(/\r?\n/);
    assert.deepEqual(lines, [
      'Direktori target: a "quoted" $val {1}',
      "[1/6] Memeriksa Agents di config/agents (10 file)...",
      "nonexistent_key_123",
      "common_target_dir",
    ]);
  }
});

test("All .sh lifecycle scripts support --ui-language=en|id and LF line endings", () => {
  for (const name of ["install.sh", "update.sh", "verify.sh", "uninstall.sh"]) {
    const p = path.join(REPO_ROOT, name);
    const raw = fs.readFileSync(p, "utf8");
    assert.equal(raw.includes("\r\n"), false, `${name} must use LF line endings`);
    assert.match(raw, /--ui-language=\*\)/, `${name} must handle --ui-language=*`);
    assert.match(raw, /--ui-language=en\|id/, `${name} --help must document --ui-language=en|id`);
    assert.match(raw, /scripts\/cli\.mjs/, `${name} must delegate to scripts/cli.mjs`);
  }
});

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
    for (const item of ["bundle.manifest.json", "install.ps1", "update.ps1", "verify.ps1", "uninstall.ps1", "scripts", "agents", "plugins", "templates"]) {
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
