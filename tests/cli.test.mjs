import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  ALL_AGENTS,
  ALL_STACKS,
  CORE_AGENTS,
  EXPECTED_SDLC_FILES,
  STACK_PACKS,
  parseStacks,
  runCli,
} from "../scripts/cli.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const CLI_PATH = path.join(REPO_ROOT, "scripts", "cli.mjs");

function withTempHome(fn) {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "ag-cli-test-"));
  try {
    return fn(tmpHome);
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
}

function findPowerShellExe() {
  for (const candidate of ["pwsh", "powershell"]) {
    const res = spawnSync(candidate, ["-NoProfile", "-Command", "$PSVersionTable.PSVersion.Major"], {
      encoding: "utf8",
    });
    if (res.status === 0) return candidate;
  }
  return null;
}

function runCliSubprocess(args, envExtra = {}) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    env: { ...process.env, ...envExtra },
  });
}

function listMd(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .sort();
}

test("parseStacks validates stack CSV, all, none, canonical order, and rejects invalid stacks", () => {
  assert.deepEqual(parseStacks("all"), [...ALL_STACKS]);
  assert.deepEqual(parseStacks("ALL"), [...ALL_STACKS]);
  assert.deepEqual(parseStacks("none"), []);
  assert.deepEqual(parseStacks(" NONE "), []);
  assert.deepEqual(parseStacks("db, dotnet, db"), ["dotnet", "db"]);
  assert.deepEqual(parseStacks("frontend-mobile,webforms"), ["webforms", "frontend-mobile"]);

  assert.throws(() => parseStacks(""), /Invalid stack pack value/);
  assert.throws(() => parseStacks("   "), /Invalid stack pack value/);
  assert.throws(() => parseStacks("unknown-stack"), /Unknown stack pack/);
  assert.throws(() => parseStacks("all,dotnet"), /Cannot combine/);
  assert.throws(() => parseStacks("none,db"), /Cannot combine/);
});

test("CORE_AGENTS (7) + STACK_PACKS (4) = ALL_AGENTS (11)", () => {
  assert.equal(CORE_AGENTS.length, 7);
  assert.equal(Object.keys(STACK_PACKS).length, 4);
  assert.equal(ALL_AGENTS.length, 11);
  assert.ok(CORE_AGENTS.includes("fullstack-engineer.md"));
});

test("cli.mjs install --lite installs 7 core agents + SDLC + skills + GEMINI.md, skips RTK/memory, and passes verify", async () => {
  await withTempHome(async (tmpHome) => {
    const out = [];
    const err = [];
    const res = await runCli(["install", "--lite", "--non-interactive", "--gemini-mode=overwrite"], {
      env: { ...process.env, ANTIGRAVITY_HOME: tmpHome },
      stdout: (l) => out.push(l),
      stderr: (l) => err.push(l),
      isInteractive: false,
    });

    assert.equal(res.exitCode, 0, err.join("\n"));

    const geminiDir = path.join(tmpHome, ".gemini");
    assert.deepEqual(listMd(path.join(geminiDir, "config", "agents")), [...CORE_AGENTS].sort());
    assert.deepEqual(listMd(path.join(geminiDir, "antigravity", "agents")), [...CORE_AGENTS].sort());

    // Optional stack agents must not be installed
    for (const stackFile of Object.values(STACK_PACKS)) {
      assert.equal(fs.existsSync(path.join(geminiDir, "config", "agents", stackFile)), false);
    }

    // Core SDLC plugin (including hooks/lib/*.mjs and all 5 skills) & gate scripts must exist
    for (const rel of EXPECTED_SDLC_FILES) {
      assert.ok(
        fs.existsSync(path.join(geminiDir, "config", "plugins", "antigravity-sdlc", ...rel.split("/"))),
        `Missing SDLC file in lite install: ${rel}`
      );
    }
    const hooksJson = fs.readFileSync(
      path.join(geminiDir, "config", "plugins", "antigravity-sdlc", "hooks.json"),
      "utf8"
    );
    assert.equal(hooksJson.includes("__HOOK_SCRIPT_PATH__"), false);
    assert.ok(fs.existsSync(path.join(geminiDir, "scripts", "verify-gate.mjs")));
    assert.ok(fs.existsSync(path.join(geminiDir, "scripts", "verify-gate.ps1")));
    assert.ok(fs.existsSync(path.join(geminiDir, "GEMINI.md")));

    // RTK & Central Memory skipped in Lite mode
    assert.equal(fs.existsSync(path.join(geminiDir, "config", "plugins", "rtk")), false);
    assert.equal(fs.existsSync(path.join(geminiDir, "mcp")), false);
    assert.equal(fs.existsSync(path.join(geminiDir, "memory")), false);

    // .addons.json UTF-8 without BOM + liteMode=true + installedStacks=[]
    const addonsBuf = fs.readFileSync(path.join(geminiDir, ".addons.json"));
    assert.equal(addonsBuf[0] === 0xef && addonsBuf[1] === 0xbb && addonsBuf[2] === 0xbf, false);
    const addons = JSON.parse(addonsBuf.toString("utf8"));
    assert.equal(addons.liteMode, true);
    assert.deepEqual(addons.installedStacks, []);

    const verifyRes = await runCli(["verify"], {
      env: { ...process.env, ANTIGRAVITY_HOME: tmpHome },
      stdout: () => {},
      stderr: (l) => err.push(l),
      isInteractive: false,
    });
    assert.equal(verifyRes.exitCode, 0, err.join("\n"));
    assert.equal(verifyRes.failCount, 0);
    assert.equal(verifyRes.expectedAgents.length, 7);
  });
});

test("cli.mjs install --stacks=dotnet,db (9 agents) -> update --add-stacks=webforms (10 agents) -> narrow --stacks=dotnet (8 agents) -> verify -> uninstall", async () => {
  await withTempHome(async (tmpHome) => {
    const geminiDir = path.join(tmpHome, ".gemini");

    // 1. Install subset: dotnet,db -> 9 agents
    const res1 = runCliSubprocess(["install", "--stacks=dotnet,db", "--non-interactive"], {
      ANTIGRAVITY_HOME: tmpHome,
    });
    assert.equal(res1.status, 0, res1.stderr || res1.stdout);
    const expected9 = [...CORE_AGENTS, "dotnet-backend.md", "db-engineer.md"].sort();
    assert.deepEqual(listMd(path.join(geminiDir, "config", "agents")), expected9);
    assert.deepEqual(
      JSON.parse(fs.readFileSync(path.join(geminiDir, ".addons.json"), "utf8")).installedStacks,
      ["dotnet", "db"]
    );

    const v1 = runCliSubprocess(["verify"], { ANTIGRAVITY_HOME: tmpHome });
    assert.equal(v1.status, 0, v1.stderr || v1.stdout);

    // 2. Update --add-stacks=webforms -> merges to dotnet,webforms,db (10 agents)
    const res2 = runCliSubprocess(["update", "--add-stacks=webforms", "--non-interactive"], {
      ANTIGRAVITY_HOME: tmpHome,
    });
    assert.equal(res2.status, 0, res2.stderr || res2.stdout);
    const expected10 = [...CORE_AGENTS, "dotnet-backend.md", "webforms-legacy.md", "db-engineer.md"].sort();
    assert.deepEqual(listMd(path.join(geminiDir, "config", "agents")), expected10);
    assert.deepEqual(
      JSON.parse(fs.readFileSync(path.join(geminiDir, ".addons.json"), "utf8")).installedStacks,
      ["dotnet", "webforms", "db"]
    );

    // 3. Narrow stacks via update --stacks=dotnet -> removes webforms-legacy.md & db-engineer.md (8 agents)
    const res3 = runCliSubprocess(["update", "--stacks=dotnet", "--non-interactive"], {
      ANTIGRAVITY_HOME: tmpHome,
    });
    assert.equal(res3.status, 0, res3.stderr || res3.stdout);
    const expected8 = [...CORE_AGENTS, "dotnet-backend.md"].sort();
    assert.deepEqual(listMd(path.join(geminiDir, "config", "agents")), expected8);
    assert.deepEqual(listMd(path.join(geminiDir, "antigravity", "agents")), expected8);

    // 4. Add personal custom agent; uninstall must remove bundle components without touching personal agent or GEMINI.md
    const personalAgentPath = path.join(geminiDir, "config", "agents", "my-personal-agent.md");
    fs.writeFileSync(personalAgentPath, "# Personal\n", "utf8");

    const resUn = runCliSubprocess(["uninstall"], { ANTIGRAVITY_HOME: tmpHome });
    assert.equal(resUn.status, 0, resUn.stderr || resUn.stdout);
    assert.deepEqual(listMd(path.join(geminiDir, "config", "agents")), ["my-personal-agent.md"]);
    assert.deepEqual(listMd(path.join(geminiDir, "antigravity", "agents")), []);
    assert.equal(fs.existsSync(path.join(geminiDir, "config", "plugins", "antigravity-sdlc")), false);
    assert.equal(fs.existsSync(path.join(geminiDir, "config", "plugins", "rtk")), false);
    assert.equal(fs.existsSync(path.join(geminiDir, "scripts", "verify-gate.mjs")), false);
    assert.ok(fs.existsSync(path.join(geminiDir, "GEMINI.md")));
  });
});

test("cli.mjs full default install (11 agents) & legacy .addons.json fallback pass verify", () => {
  withTempHome((tmpHome) => {
    const geminiDir = path.join(tmpHome, ".gemini");
    const res = runCliSubprocess(["install", "--non-interactive", "--gemini-mode=overwrite"], {
      ANTIGRAVITY_HOME: tmpHome,
    });
    assert.equal(res.status, 0, res.stderr || res.stdout);
    assert.deepEqual(listMd(path.join(geminiDir, "config", "agents")), [...ALL_AGENTS]);

    const vFull = runCliSubprocess(["verify"], { ANTIGRAVITY_HOME: tmpHome });
    assert.equal(vFull.status, 0, vFull.stderr || vFull.stdout);

    // Overwrite .addons.json with legacy schema (missing installedStacks & liteMode) -> defaults to all 11
    fs.writeFileSync(
      path.join(geminiDir, ".addons.json"),
      JSON.stringify({ uiLanguage: "en", responseLanguage: "English", centralMemory: false }, null, 2),
      "utf8"
    );
    const vLegacy = runCliSubprocess(["verify"], { ANTIGRAVITY_HOME: tmpHome });
    assert.equal(vLegacy.status, 0, vLegacy.stderr || vLegacy.stdout);
  });
});

test("cli.mjs rejects invalid --stacks, --ui-language, and unknown commands with non-zero exit", () => {
  const badStack = runCliSubprocess(["install", "--stacks=bogus", "--non-interactive"]);
  assert.notEqual(badStack.status, 0);
  assert.match(badStack.stderr, /Unknown stack pack/);

  const badUi = runCliSubprocess(["verify", "--ui-language=fr"]);
  assert.notEqual(badUi.status, 0);
  assert.match(badUi.stderr, /Invalid --ui-language/);

  const badCmd = runCliSubprocess(["bogus-cmd"]);
  assert.notEqual(badCmd.status, 0);
});

const psExe = findPowerShellExe();

test("PowerShell wrappers (-Lite, -Stacks, -AddStacks, verify, uninstall) work end-to-end", { skip: !psExe }, () => {
  const runPs = (scriptName, args, tmpHome) =>
    spawnSync(
      psExe,
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(REPO_ROOT, scriptName), ...args],
      {
        cwd: REPO_ROOT,
        encoding: "utf8",
        env: { ...process.env, ANTIGRAVITY_HOME: tmpHome },
      }
    );

  withTempHome((tmpHome) => {
    const geminiDir = path.join(tmpHome, ".gemini");

    // 1. install.ps1 -Lite -NonInteractive
    const resLite = runPs("install.ps1", ["-Lite", "-NonInteractive"], tmpHome);
    assert.equal(resLite.status, 0, resLite.stderr || resLite.stdout);
    assert.deepEqual(listMd(path.join(geminiDir, "config", "agents")), [...CORE_AGENTS].sort());

    const resVerifyLite = runPs("verify.ps1", [], tmpHome);
    assert.equal(resVerifyLite.status, 0, resVerifyLite.stderr || resVerifyLite.stdout);

    // 2. install.ps1 -Stacks dotnet,db -NonInteractive
    const resSub = runPs("install.ps1", ["-Stacks", "dotnet,db", "-NonInteractive", "-GeminiMdMode", "Overwrite"], tmpHome);
    assert.equal(resSub.status, 0, resSub.stderr || resSub.stdout);
    assert.equal(listMd(path.join(geminiDir, "config", "agents")).length, 9);

    // 3. update.ps1 -AddStacks webforms (in isolated copy without git pull)
    const tmpBundle = path.join(tmpHome, "bundle-copy");
    fs.mkdirSync(tmpBundle, { recursive: true });
    for (const item of ["install.ps1", "update.ps1", "verify.ps1", "uninstall.ps1", "scripts", "agents", "plugins", "templates"]) {
      fs.cpSync(path.join(REPO_ROOT, item), path.join(tmpBundle, item), { recursive: true });
    }
    const resUp = spawnSync(
      psExe,
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(tmpBundle, "update.ps1"), "-AddStacks", "webforms"],
      { cwd: tmpBundle, encoding: "utf8", env: { ...process.env, ANTIGRAVITY_HOME: tmpHome } }
    );
    assert.equal(resUp.status, 0, resUp.stderr || resUp.stdout);
    assert.equal(listMd(path.join(geminiDir, "config", "agents")).length, 10);

    // 4. uninstall.ps1
    const resUn = runPs("uninstall.ps1", [], tmpHome);
    assert.equal(resUn.status, 0, resUn.stderr || resUn.stdout);
    assert.deepEqual(listMd(path.join(geminiDir, "config", "agents")), []);
  });
});
