import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  AGY_FAST_BRIDGE_MARKER,
  ALL_AGENTS,
  ALL_STACKS,
  CORE_AGENTS,
  EXPECTED_SDLC_FILES,
  STACK_PACKS,
  createTranslator,
  formatPrompt,
  loadCatalog,
  parseStacks,
  runCli,
} from "../scripts/cli.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const CLI_PATH = path.join(REPO_ROOT, "scripts", "cli.mjs");

function withTempHome(fn) {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "ag-cli-test-"));
  const cleanup = () => fs.rmSync(tmpHome, { recursive: true, force: true });
  try {
    const result = fn(tmpHome);
    if (result && typeof result.then === "function") {
      return result.finally(cleanup);
    }
    cleanup();
    return result;
  } catch (err) {
    cleanup();
    throw err;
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
    const res2 = runCliSubprocess(["update", "--add-stacks=webforms", "--skip-git-pull", "--non-interactive"], {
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
    const res3 = runCliSubprocess(["update", "--stacks=dotnet", "--skip-git-pull", "--non-interactive"], {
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
    assert.match(
      resUn.stdout,
      new RegExp(`Removing ${ALL_AGENTS.length} bundled Custom Agents`)
    );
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
    for (const item of ["bundle.manifest.json", "install.ps1", "update.ps1", "verify.ps1", "uninstall.ps1", "scripts", "agents", "plugins", "templates"]) {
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

test("formatPrompt normalizes all catalog prompt keys across {en, id} x {win, unix} to single trailing ': '", () => {
  assert.equal(formatPrompt("Prompt"), "Prompt: ");
  assert.equal(formatPrompt("Prompt: "), "Prompt: ");
  assert.equal(formatPrompt("Prompt: : "), "Prompt: ");
  assert.equal(formatPrompt("Prompt:  "), "Prompt: ");
  assert.equal(formatPrompt("Prompt   "), "Prompt: ");

  const catalog = loadCatalog();
  const promptCases = [
    ["install_core1_stacks_prompt", [ALL_STACKS.join(",")]],
    ["install_core3_rtk_prompt", []],
    ["install_core5_lang_ask", []],
    ["install_core5_lang_custom", []],
    ["install_core5_exists_ask", []],
    ["install_addona_prompt_win", ["Gitleaks.Gitleaks, AquaSecurity.Trivy"]],
    ["install_addona_prompt_unix", ["gitleaks, trivy"]],
    ["install_addonb_prompt", []],
    ["install_addonb_qdrant_ask", []],
    ["install_addonb_venv_prompt", ["/tmp/.gemini/mcp/.venv"]],
    ["install_addonc_prompt", []],
    ["install_addonc_ssh_host_prompt", []],
    ["install_addonc_ssh_port_prompt", []],
  ];

  const langPromptRe = /\(1\/2\/3\) \[Default: 1\]:?\s*$/;
  const stackPromptRe = /(?:Pilih Stack Pack opsional|Select optional Stack Packs).*\[Default: all\]:\s*$/;
  const yesNoPromptRe = /\(y\/N\):?\s*$/;
  const yesNoKeys = new Set([
    "install_core3_rtk_prompt",
    "install_addona_prompt_win",
    "install_addona_prompt_unix",
    "install_addonb_prompt",
    "install_addonb_venv_prompt",
    "install_addonc_prompt",
  ]);

  for (const language of ["en", "id"]) {
    for (const isWindows of [true, false]) {
      const t = createTranslator(catalog, language, isWindows);
      const ctx = `lang=${language}, isWindows=${isWindows}`;

      for (const [key, args] of promptCases) {
        const raw = t(key, ...args);
        assert.notEqual(raw, key, `Expected catalog key '${key}' to resolve (${ctx})`);
        assert.equal(/\{\d+\}/.test(raw), false, `Uninterpolated placeholder in '${key}' (${ctx})`);

        const formatted = formatPrompt(raw);
        assert.match(
          formatted,
          /[^:\s]: $/,
          `Expected single trailing ': ' for '${key}' (${ctx}), got ${JSON.stringify(formatted)}`
        );
        assert.equal(
          formatted.includes(": : "),
          false,
          `Unexpected double colon ': : ' for '${key}' (${ctx}): ${JSON.stringify(formatted)}`
        );
        assert.equal(
          formatted.endsWith(":  "),
          false,
          `Unexpected double space ':  ' for '${key}' (${ctx}): ${JSON.stringify(formatted)}`
        );

        if (key === "install_core5_lang_ask") {
          assert.match(
            formatted,
            langPromptRe,
            `install_core5_lang_ask must match interactive responder regex (${ctx}): ${JSON.stringify(formatted)}`
          );
        }
        if (key === "install_core1_stacks_prompt") {
          assert.match(
            formatted,
            stackPromptRe,
            `install_core1_stacks_prompt must match interactive responder regex (${ctx}): ${JSON.stringify(formatted)}`
          );
        }
        if (yesNoKeys.has(key)) {
          assert.match(
            formatted,
            yesNoPromptRe,
            `${key} must match yes/no responder regex (${ctx}): ${JSON.stringify(formatted)}`
          );
        }
      }
    }
  }
});

test("cli.mjs interactive E2E via prompt-aware stdin persists .addons.json and passes verify", async () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "ag-cli-test-"));
  try {
    const geminiDir = path.join(tmpHome, ".gemini");
    const child = spawn(
      process.execPath,
      [CLI_PATH, "install", "--interactive", "--gemini-mode=overwrite"],
      {
        cwd: REPO_ROOT,
        stdio: ["pipe", "pipe", "pipe"],
        env: { ...process.env, ANTIGRAVITY_HOME: tmpHome },
      }
    );

    let fullStdout = "";
    let fullStderr = "";
    let pending = "";

    const promptResponders = [
      { match: /Enter choice \/ Masukkan pilihan \(1\/2\) \[Default: 1\]:\s*$/, answer: "2" },
      { match: /(?:Pilih Stack Pack opsional|Select optional Stack Packs).*\[Default: all\]:\s*$/, answer: "dotnet,db" },
      { match: /\(1\/2\/3\) \[Default: 1\]:?\s*$/, answer: "2" },
      { match: /\(y\/N\):?\s*$/, answer: "n" },
    ];

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => {
      fullStderr += chunk;
    });
    child.stdout.on("data", (chunk) => {
      fullStdout += chunk;
      pending += chunk;
      for (const { match, answer } of promptResponders) {
        if (match.test(pending)) {
          pending = "";
          child.stdin.write(`${answer}\n`);
          break;
        }
      }
    });

    const timeoutMs = 15_000;
    let timer;
    const exitCode = await new Promise((resolve, reject) => {
      let settled = false;
      const settle = (fn, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        fn(value);
      };

      timer = setTimeout(() => {
        try {
          child.kill();
        } catch {
          // Ignore kill errors if process already exited
        }
        settle(
          reject,
          new Error(
            [
              `Interactive cli.mjs E2E timed out after ${timeoutMs}ms waiting for prompt match.`,
              `Unmatched pending buffer: ${JSON.stringify(pending)}`,
              `Stdout:\n${fullStdout}`,
              `Stderr:\n${fullStderr}`,
            ].join("\n")
          )
        );
      }, timeoutMs);

      child.once("error", (err) => settle(reject, err));
      child.once("close", (code) => settle(resolve, code));
    }).finally(() => {
      clearTimeout(timer);
    });

    assert.equal(exitCode, 0, fullStderr || fullStdout);
    assert.match(fullStdout, /INSTALASI SELESAI!/);

    const addons = JSON.parse(fs.readFileSync(path.join(geminiDir, ".addons.json"), "utf8"));
    assert.equal(addons.uiLanguage, "id");
    assert.equal(addons.responseLanguage, "Bahasa Indonesia");
    assert.deepEqual(addons.installedStacks, ["dotnet", "db"]);
    assert.equal(addons.centralMemory, false);

    const verifyRes = runCliSubprocess(["verify"], { ANTIGRAVITY_HOME: tmpHome });
    assert.equal(verifyRes.status, 0, verifyRes.stderr || verifyRes.stdout);
    assert.match(verifyRes.stdout, /HASIL:.*komponen wajib OK/);
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("cli.mjs Add-on B (local & localhost) and Add-on C (remote + tunnel) install, verify, and uninstall cleanly", () => {
  // 1. Add-on B: local mode
  withTempHome((tmpHome) => {
    const geminiDir = path.join(tmpHome, ".gemini");
    const res = runCliSubprocess(
      ["install", "--non-interactive", "--gemini-mode=overwrite", "--with-memory", "--qdrant-mode=local"],
      { ANTIGRAVITY_HOME: tmpHome }
    );
    assert.equal(res.status, 0, res.stderr || res.stdout);
    assert.ok(fs.existsSync(path.join(geminiDir, "mcp", "central_memory_mcp.py")));
    assert.ok(fs.existsSync(path.join(geminiDir, "mcp", "requirements.txt")));
    assert.ok(fs.existsSync(path.join(geminiDir, "memory", "GLOBAL_RULES.md")));
    assert.ok(fs.existsSync(path.join(geminiDir, "memory", "ARCHITECTURE_NOTES.md")));
    assert.ok(fs.existsSync(path.join(geminiDir, "memory", "qdrant_local")));

    const addons = JSON.parse(fs.readFileSync(path.join(geminiDir, ".addons.json"), "utf8"));
    assert.equal(addons.centralMemory, true);
    assert.equal(addons.qdrantMode, "local");
    assert.equal(addons.sshTunnel, false);

    const vRes = runCliSubprocess(["verify"], { ANTIGRAVITY_HOME: tmpHome });
    assert.equal(vRes.status, 0, vRes.stderr || vRes.stdout);
  });

  // 2. Add-on B: localhost mode (generates bin/qdrant-config.yaml without forcing binary download in non-interactive)
  withTempHome((tmpHome) => {
    const geminiDir = path.join(tmpHome, ".gemini");
    const res = runCliSubprocess(
      ["install", "--non-interactive", "--gemini-mode=overwrite", "--with-memory", "--qdrant-mode=localhost"],
      { ANTIGRAVITY_HOME: tmpHome }
    );
    assert.equal(res.status, 0, res.stderr || res.stdout);
    const cfgPath = path.join(geminiDir, "bin", "qdrant-config.yaml");
    assert.ok(fs.existsSync(cfgPath), "qdrant-config.yaml must be generated");
    const cfgRaw = fs.readFileSync(cfgPath, "utf8");
    assert.match(cfgRaw, /http_port:\s*6333/);

    const vRes = runCliSubprocess(["verify"], { ANTIGRAVITY_HOME: tmpHome });
    assert.equal(vRes.status, 0, vRes.stderr || vRes.stdout);
  });

  // 3. Add-on B (remote) + Add-on C (--with-tunnel)
  withTempHome((tmpHome) => {
    const geminiDir = path.join(tmpHome, ".gemini");
    const res = runCliSubprocess(
      [
        "install",
        "--non-interactive",
        "--gemini-mode=overwrite",
        "--with-memory",
        "--qdrant-mode=remote",
        "--with-tunnel",
      ],
      { ANTIGRAVITY_HOME: tmpHome }
    );
    assert.equal(res.status, 0, res.stderr || res.stdout);

    const addons = JSON.parse(fs.readFileSync(path.join(geminiDir, ".addons.json"), "utf8"));
    assert.equal(addons.centralMemory, true);
    assert.equal(addons.qdrantMode, "remote");
    if (process.platform === "win32") {
      assert.equal(addons.sshTunnel, true);
      assert.ok(fs.existsSync(path.join(geminiDir, "scripts", "qdrant-tunnel.ps1")));
      assert.ok(fs.existsSync(path.join(geminiDir, "scripts", "qdrant-tunnel-hidden.vbs")));
    }

    const vRes = runCliSubprocess(["verify"], { ANTIGRAVITY_HOME: tmpHome });
    assert.equal(vRes.status, 0, vRes.stderr || vRes.stdout);

    const uRes = runCliSubprocess(["uninstall"], { ANTIGRAVITY_HOME: tmpHome });
    assert.equal(uRes.status, 0, uRes.stderr || uRes.stdout);
    assert.equal(fs.existsSync(path.join(geminiDir, "scripts", "qdrant-tunnel.ps1")), false);
    assert.equal(fs.existsSync(path.join(geminiDir, "scripts", "qdrant-tunnel-hidden.vbs")), false);
  });
});

test("cli.mjs clean-cache removes __pycache__, *.pyc, and dated graphify-out snapshots while preserving active reports", () => {
  withTempHome((tmpDir) => {
    const pycacheDir = path.join(tmpDir, "tests", "__pycache__");
    const loosePyc = path.join(tmpDir, "mcp", "stale.pyc");
    const oldSnapshotDir = path.join(tmpDir, "graphify-out", "2026-12-04");
    const activeCacheDir = path.join(tmpDir, "graphify-out", "cache");
    const reportFile = path.join(tmpDir, "graphify-out", "GRAPH_REPORT.md");
    const graphJsonFile = path.join(tmpDir, "graphify-out", "graph.json");

    fs.mkdirSync(pycacheDir, { recursive: true });
    fs.mkdirSync(path.dirname(loosePyc), { recursive: true });
    fs.mkdirSync(oldSnapshotDir, { recursive: true });
    fs.mkdirSync(activeCacheDir, { recursive: true });

    fs.writeFileSync(path.join(pycacheDir, "mod.cpython-312.pyc"), "bin", "utf8");
    fs.writeFileSync(loosePyc, "bin", "utf8");
    fs.writeFileSync(path.join(oldSnapshotDir, "old.json"), "{}", "utf8");
    fs.writeFileSync(path.join(activeCacheDir, "entry.json"), "{}", "utf8");
    fs.writeFileSync(reportFile, "# Graph Report\n", "utf8");
    fs.writeFileSync(graphJsonFile, "{}\n", "utf8");

    // 1. Default clean-cache keeps graphify-out/cache/ and active reports
    const res1 = runCliSubprocess(["clean-cache", `--target-dir=${tmpDir}`]);
    assert.equal(res1.status, 0, res1.stderr || res1.stdout);
    assert.equal(fs.existsSync(pycacheDir), false);
    assert.equal(fs.existsSync(loosePyc), false);
    assert.equal(fs.existsSync(oldSnapshotDir), false);
    assert.ok(fs.existsSync(activeCacheDir), "graphify-out/cache/ must be preserved by default");
    assert.ok(fs.existsSync(reportFile), "GRAPH_REPORT.md must be preserved");
    assert.ok(fs.existsSync(graphJsonFile), "graph.json must be preserved");

    // 2. --purge-graphify-cache removes graphify-out/cache/ while still preserving reports
    const res2 = runCliSubprocess([
      "clean-cache",
      "--purge-graphify-cache",
      `--target-dir=${tmpDir}`,
    ]);
    assert.equal(res2.status, 0, res2.stderr || res2.stdout);
    assert.equal(fs.existsSync(activeCacheDir), false);
    assert.ok(fs.existsSync(reportFile), "GRAPH_REPORT.md must still be preserved");
    assert.ok(fs.existsSync(graphJsonFile), "graph.json must still be preserved");
  });
});

test("cli.mjs agy-fast guardrail bridge: Silent Skip when agy-fast plugin is absent", async () => {
  await withTempHome(async (tmpHome) => {
    const geminiDir = path.join(tmpHome, ".gemini");
    const agyFastDir = path.join(geminiDir, "config", "plugins", "agy-fast");
    const out = [];
    const err = [];

    const resInstall = await runCli(
      ["install", "--lite", "--non-interactive", "--gemini-mode=overwrite"],
      {
        env: { ...process.env, ANTIGRAVITY_HOME: tmpHome },
        stdout: (l) => out.push(l),
        stderr: (l) => err.push(l),
        isInteractive: false,
      }
    );
    assert.equal(resInstall.exitCode, 0, err.join("\n"));
    assert.equal(
      fs.existsSync(agyFastDir),
      false,
      "install must NOT create config/plugins/agy-fast when agy-fast plugin is absent"
    );

    const verifyOut = [];
    const resVerify = await runCli(["verify"], {
      env: { ...process.env, ANTIGRAVITY_HOME: tmpHome },
      stdout: (l) => verifyOut.push(l),
      stderr: (l) => err.push(l),
      isInteractive: false,
    });
    assert.equal(resVerify.exitCode, 0, err.join("\n"));
    assert.equal(resVerify.failCount, 0);
    assert.equal(resVerify.warnCount, 0);
    assert.equal(verifyOut.some((l) => l.includes("agy-fast")), false);
  });
});

test("cli.mjs agy-fast guardrail bridge: managed sync on install/update, verify OK, and safe uninstall", async () => {
  await withTempHome(async (tmpHome) => {
    const geminiDir = path.join(tmpHome, ".gemini");
    const agyFastRulesDir = path.join(geminiDir, "config", "plugins", "agy-fast", "rules");
    const thirdPartyAgentsMd = path.join(agyFastRulesDir, "AGENTS.md");
    const localBridgePath = path.join(agyFastRulesDir, "AGENTS.local.md");
    const templateContent = fs.readFileSync(
      path.join(REPO_ROOT, "templates", "agy-fast.AGENTS.local.md"),
      "utf8"
    );

    fs.mkdirSync(agyFastRulesDir, { recursive: true });
    fs.writeFileSync(thirdPartyAgentsMd, "# Third-party agy-fast rules\n", "utf8");

    const installOut = [];
    const err = [];
    const resInstall = await runCli(
      ["install", "--lite", "--non-interactive", "--gemini-mode=overwrite"],
      {
        env: { ...process.env, ANTIGRAVITY_HOME: tmpHome },
        stdout: (l) => installOut.push(l),
        stderr: (l) => err.push(l),
        isInteractive: false,
      }
    );
    assert.equal(resInstall.exitCode, 0, err.join("\n"));
    assert.ok(fs.existsSync(localBridgePath), "AGENTS.local.md must be synced when agy-fast/rules exists");
    assert.equal(fs.readFileSync(localBridgePath, "utf8"), templateContent);
    assert.ok(installOut.some((l) => l.includes("Synced agy-fast SDLC guardrail bridge")));

    // Simulate outdated managed file (retaining managed marker); update must refresh it
    fs.writeFileSync(localBridgePath, `${AGY_FAST_BRIDGE_MARKER}\n# Stale version\n`, "utf8");
    const updateOut = [];
    const resUpdate = await runCli(
      ["update", "--skip-git-pull", "--non-interactive"],
      {
        env: { ...process.env, ANTIGRAVITY_HOME: tmpHome },
        stdout: (l) => updateOut.push(l),
        stderr: (l) => err.push(l),
        isInteractive: false,
      }
    );
    assert.equal(resUpdate.exitCode, 0, err.join("\n"));
    assert.equal(resUpdate.failCount, 0);
    assert.equal(resUpdate.warnCount, 0);
    assert.equal(fs.readFileSync(localBridgePath, "utf8"), templateContent);
    assert.ok(updateOut.some((l) => l.includes("agy-fast SDLC guardrail bridge active")));

    // Uninstall removes only managed AGENTS.local.md and preserves third-party agy-fast dir/files
    const uninstallOut = [];
    const resUninstall = await runCli(["uninstall"], {
      env: { ...process.env, ANTIGRAVITY_HOME: tmpHome },
      stdout: (l) => uninstallOut.push(l),
      stderr: (l) => err.push(l),
      isInteractive: false,
    });
    assert.equal(resUninstall.exitCode, 0, err.join("\n"));
    assert.equal(fs.existsSync(localBridgePath), false, "Managed AGENTS.local.md must be removed on uninstall");
    assert.ok(fs.existsSync(agyFastRulesDir), "Third-party agy-fast/rules dir must remain intact");
    assert.ok(fs.existsSync(thirdPartyAgentsMd), "Third-party agy-fast AGENTS.md must remain intact");
    assert.ok(uninstallOut.some((l) => l.includes("Removed managed agy-fast guardrail bridge")));
  });
});

test("cli.mjs agy-fast guardrail bridge: preserves custom user AGENTS.local.md without managed marker", async () => {
  await withTempHome(async (tmpHome) => {
    const geminiDir = path.join(tmpHome, ".gemini");
    const agyFastRulesDir = path.join(geminiDir, "config", "plugins", "agy-fast", "rules");
    const localBridgePath = path.join(agyFastRulesDir, "AGENTS.local.md");
    const customUserContent = "---\ntrigger: always_on\n---\n# My custom agy-fast rules\n";

    fs.mkdirSync(agyFastRulesDir, { recursive: true });
    fs.writeFileSync(localBridgePath, customUserContent, "utf8");

    const installOut = [];
    const err = [];
    const resInstall = await runCli(
      ["install", "--lite", "--non-interactive", "--gemini-mode=overwrite"],
      {
        env: { ...process.env, ANTIGRAVITY_HOME: tmpHome },
        stdout: (l) => installOut.push(l),
        stderr: (l) => err.push(l),
        isInteractive: false,
      }
    );
    assert.equal(resInstall.exitCode, 0, err.join("\n"));
    assert.equal(fs.readFileSync(localBridgePath, "utf8"), customUserContent);
    assert.ok(installOut.some((l) => l.includes("preserved")));

    const resUpdate = await runCli(["update", "--skip-git-pull", "--non-interactive"], {
      env: { ...process.env, ANTIGRAVITY_HOME: tmpHome },
      stdout: () => {},
      stderr: (l) => err.push(l),
      isInteractive: false,
    });
    assert.equal(resUpdate.exitCode, 0, err.join("\n"));
    assert.equal(resUpdate.warnCount, 0);
    assert.equal(fs.readFileSync(localBridgePath, "utf8"), customUserContent);

    const resUninstall = await runCli(["uninstall"], {
      env: { ...process.env, ANTIGRAVITY_HOME: tmpHome },
      stdout: () => {},
      stderr: (l) => err.push(l),
      isInteractive: false,
    });
    assert.equal(resUninstall.exitCode, 0, err.join("\n"));
    assert.ok(fs.existsSync(localBridgePath), "Custom user AGENTS.local.md must NOT be removed on uninstall");
    assert.equal(fs.readFileSync(localBridgePath, "utf8"), customUserContent);
  });
});

test("cli.mjs agy-fast guardrail bridge: verify emits non-failing WARN when agy-fast/rules exists without AGENTS.local.md", async () => {
  await withTempHome(async (tmpHome) => {
    const geminiDir = path.join(tmpHome, ".gemini");
    const agyFastRulesDir = path.join(geminiDir, "config", "plugins", "agy-fast", "rules");
    const err = [];

    const resInstall = await runCli(
      ["install", "--lite", "--non-interactive", "--gemini-mode=overwrite"],
      {
        env: { ...process.env, ANTIGRAVITY_HOME: tmpHome },
        stdout: () => {},
        stderr: (l) => err.push(l),
        isInteractive: false,
      }
    );
    assert.equal(resInstall.exitCode, 0, err.join("\n"));

    // Simulate user installing agy-fast AFTER bundle install without running update yet
    fs.mkdirSync(agyFastRulesDir, { recursive: true });

    const verifyOut = [];
    const resVerify = await runCli(["verify"], {
      env: { ...process.env, ANTIGRAVITY_HOME: tmpHome },
      stdout: (l) => verifyOut.push(l),
      stderr: (l) => err.push(l),
      isInteractive: false,
    });
    assert.equal(resVerify.exitCode, 0, err.join("\n"));
    assert.equal(resVerify.failCount, 0);
    assert.ok(resVerify.warnCount >= 1, `Expected warnCount >= 1, got ${resVerify.warnCount}`);
    assert.ok(
      verifyOut.some((l) => l.includes("[WARN]") && l.includes("AGENTS.local.md")),
      `Expected [WARN] mentioning AGENTS.local.md, got:\n${verifyOut.join("\n")}`
    );
  });
});
