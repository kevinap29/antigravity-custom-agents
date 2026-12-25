import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  evaluateCommandLine,
  extractCommand,
  extractCwd,
  handleStdinPayload,
  resolveRepoSdlcConfig,
} from "../plugins/antigravity-sdlc/hooks/sdlc-guardrails.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HOOK_SCRIPT_PATH = path.resolve(
  __dirname,
  "../plugins/antigravity-sdlc/hooks/sdlc-guardrails.mjs"
);

const featureBranchResolver = () => "feature/login";
const mainBranchResolver = () => "main";

test("allows safe commands and dry-runs", () => {
  const safeCommands = [
    "git push origin feature/login",
    "git status",
    "git clean -n -fd",
    "git clean --dry-run -fdx",
    "git clean -nfd",
    "git clean -ndf",
    'rg "git push --force"',
    'echo "sqlcmd"',
  ];

  for (const cmd of safeCommands) {
    assert.equal(
      evaluateCommandLine(cmd, { branchResolver: featureBranchResolver }),
      null,
      `Expected safe command to be allowed: ${cmd}`
    );
  }
});

test("blocks all git push force-push variants", () => {
  const forcePushCommands = [
    "git push -f",
    "git push --force",
    "git push --force-with-lease",
    "git push --force-with-lease=main",
    "git push --force-if-includes",
    "git push -uf origin feature/x",
    "git push -fu origin feature/x",
    "git push -fv origin feature/x",
    "git push origin +feature/x",
    "git push origin +HEAD:feature/x",
    "git push +main",
    "git push --signed --force origin feat/x",
  ];

  for (const cmd of forcePushCommands) {
    const reason = evaluateCommandLine(cmd, { branchResolver: featureBranchResolver });
    assert.ok(reason, `Expected force-push command to be blocked: ${cmd}`);
    assert.match(reason, /\[SDLC Guardrail\]/);
  }
});

test("blocks direct pushes to protected branches", () => {
  const protectedCommands = [
    "git push origin main",
    "git push origin master",
    "git push origin HEAD:refs/heads/develop",
  ];

  for (const cmd of protectedCommands) {
    const reason = evaluateCommandLine(cmd, { branchResolver: featureBranchResolver });
    assert.ok(reason, `Expected protected branch push to be blocked: ${cmd}`);
    assert.match(reason, /protected branch/i);
  }
});

test("blocks implicit git push when on protected branch and allows on feature branch", () => {
  for (const cmd of ["git push", "git push origin"]) {
    const blocked = evaluateCommandLine(cmd, { branchResolver: mainBranchResolver });
    assert.ok(blocked, `Expected implicit push on main to be blocked: ${cmd}`);
    assert.match(blocked, /Implicit git push while on protected branch 'main'/);

    const allowed = evaluateCommandLine(cmd, { branchResolver: featureBranchResolver });
    assert.equal(allowed, null, `Expected implicit push on feature branch to be allowed: ${cmd}`);
  }
});

test("tracks directory changes and global git flags for implicit git push", () => {
  const baseCwd = path.resolve("workspace-root");
  const subrepoCwd = path.resolve(baseCwd, "subrepo");

  const calls = [];
  const spyResolver = (globalGitArgs, cwd) => {
    calls.push({ globalGitArgs, cwd });
    return "main";
  };

  const cdReason = evaluateCommandLine("cd subrepo && git push", {
    cwd: baseCwd,
    branchResolver: spyResolver,
  });
  assert.ok(cdReason);
  assert.deepEqual(calls[0], { globalGitArgs: [], cwd: subrepoCwd });

  const slReason = evaluateCommandLine("Set-Location subrepo; git push", {
    cwd: baseCwd,
    branchResolver: spyResolver,
  });
  assert.ok(slReason);
  assert.deepEqual(calls[1], { globalGitArgs: [], cwd: subrepoCwd });

  const gitDirReason = evaluateCommandLine("git --git-dir=/custom/.git push", {
    cwd: baseCwd,
    branchResolver: spyResolver,
  });
  assert.ok(gitDirReason);
  assert.deepEqual(calls[2], { globalGitArgs: ["--git-dir=/custom/.git"], cwd: baseCwd });

  const gitCReason = evaluateCommandLine("git -C ../other push", {
    cwd: baseCwd,
    branchResolver: spyResolver,
  });
  assert.ok(gitCReason);
  assert.deepEqual(calls[3], { globalGitArgs: ["-C", "../other"], cwd: baseCwd });
});

test("preserves GIT_DIR and GIT_WORK_TREE env overrides for implicit git push", () => {
  const baseCwd = path.resolve("workspace-root");
  const calls = [];
  const envSpyResolver = (globalGitArgs, cwd, envOverrides) => {
    calls.push({ globalGitArgs, cwd, envOverrides });
    return "main";
  };

  const bareEnvReason = evaluateCommandLine("GIT_DIR=/other/.git git push", {
    cwd: baseCwd,
    branchResolver: envSpyResolver,
  });
  assert.ok(bareEnvReason);
  assert.match(bareEnvReason, /Implicit git push while on protected branch 'main'/);
  assert.deepEqual(calls[0], {
    globalGitArgs: [],
    cwd: baseCwd,
    envOverrides: { GIT_DIR: "/other/.git" },
  });

  const wrapperEnvReason = evaluateCommandLine(
    "env GIT_DIR=/other/.git GIT_WORK_TREE=/other git push",
    {
      cwd: baseCwd,
      branchResolver: envSpyResolver,
    }
  );
  assert.ok(wrapperEnvReason);
  assert.match(wrapperEnvReason, /Implicit git push while on protected branch 'main'/);
  assert.deepEqual(calls[1], {
    globalGitArgs: [],
    cwd: baseCwd,
    envOverrides: { GIT_DIR: "/other/.git", GIT_WORK_TREE: "/other" },
  });
});

test("blocks destructive git reset and git clean variants", () => {
  const destructiveCommands = [
    "git reset --hard",
    "git clean -fd",
    "git clean -fdx",
    "git clean -fx",
    "git clean -fX",
    "git clean --force -d",
    "git clean -enode -fd",
  ];

  for (const cmd of destructiveCommands) {
    const reason = evaluateCommandLine(cmd);
    assert.ok(reason, `Expected destructive git command to be blocked: ${cmd}`);
    assert.match(reason, /\[SDLC Guardrail\]/);
  }
});

test("blocks direct database CLIs including nested shell invocations", () => {
  const dbCommands = [
    "sqlcmd -S localhost -Q 'SELECT 1'",
    "Invoke-Sqlcmd -Query 'SELECT 1'",
    "sqlcmd.exe -S localhost",
    "sqlite3 app.db 'SELECT 1;'",
    "psql -U postgres -d app",
    "mysql -u root -p",
    "sqlpackage /Action:Publish",
    'pwsh -Command "Invoke-Sqlcmd -Query \'SELECT 1\'"',
  ];

  for (const cmd of dbCommands) {
    const reason = evaluateCommandLine(cmd);
    assert.ok(reason, `Expected DB CLI command to be blocked: ${cmd}`);
    assert.match(reason, /DB-first policy/i);
  }
});

test("blocks EF Core Code-First commands", () => {
  const efCommands = [
    "dotnet ef migrations add Init",
    "dotnet ef database update",
    "dotnet ef migrations add Init --project src/App.csproj",
  ];

  for (const cmd of efCommands) {
    const reason = evaluateCommandLine(cmd);
    assert.ok(reason, `Expected EF Core Code-First command to be blocked: ${cmd}`);
    assert.match(reason, /DB-first policy/i);
  }
});

test("extractCommand and extractCwd handle standard hook payload shapes", () => {
  assert.equal(extractCommand({ tool_input: { CommandLine: "git status" } }), "git status");
  assert.equal(extractCommand({ tool_info: { command_line: "git push" } }), "git push");
  assert.equal(extractCommand({}), null);

  assert.equal(extractCwd({ cwd: "/repo" }), "/repo");
  assert.equal(extractCwd({ working_directory: "/repo2" }), "/repo2");
  assert.equal(extractCwd({ tool_input: { cwd: "/repo3" } }), "/repo3");
  assert.equal(extractCwd({ tool_info: { cwd: "/repo4" } }), "/repo4");
  assert.equal(extractCwd({}), undefined);
});

test("blocks destructive git checkout and git restore worktree discards", () => {
  const blockedCommands = [
    "git checkout -- .",
    "git checkout .",
    "git checkout -- ./",
    "git checkout -- :/",
    "git checkout HEAD -- .",
    "git restore .",
    "git restore -- .",
    "git restore -- :/",
    "git restore --worktree .",
    "git restore -W .",
    "git restore --staged --worktree .",
    "git restore -SW .",
    'bash -c "git checkout -- ."',
    'pwsh -Command "git restore ."',
    "rtk git checkout -- .",
  ];

  for (const cmd of blockedCommands) {
    const reason = evaluateCommandLine(cmd, { branchResolver: featureBranchResolver });
    assert.ok(reason, `Expected destructive checkout/restore to be blocked: ${cmd}`);
    assert.match(reason, /\[SDLC Guardrail\]/);
  }
});

test("allows safe git checkout and git restore operations", () => {
  const allowedCommands = [
    "git checkout -b feat/x",
    "git checkout main",
    "git checkout -- path/to/file.cs",
    "git checkout HEAD -- src/App.svelte",
    "git restore --staged .",
    "git restore -S .",
    "git restore --staged file.txt",
    "git restore file.txt",
    "git restore --worktree src/index.ts",
    'echo "git checkout -- ."',
  ];

  for (const cmd of allowedCommands) {
    assert.equal(
      evaluateCommandLine(cmd, { branchResolver: featureBranchResolver }),
      null,
      `Expected safe checkout/restore to be allowed: ${cmd}`
    );
  }
});

test("blocks force-deleting protected branches and git stash clear, allows feature branch deletes", () => {
  const blockedCommands = [
    "git branch -D main",
    "git branch -D master",
    "git branch -D develop",
    "git branch -d -f main",
    "git branch -df master",
    "git branch --delete --force develop",
    "git branch -D feat/x main",
    "git stash clear",
    "rtk git stash clear",
    'sh -c "git branch -D main"',
    'pwsh -Command "git stash clear"',
  ];

  for (const cmd of blockedCommands) {
    const reason = evaluateCommandLine(cmd, { branchResolver: featureBranchResolver });
    assert.ok(reason, `Expected destructive branch/stash command to be blocked: ${cmd}`);
    assert.match(reason, /\[SDLC Guardrail\]/);
  }

  const allowedCommands = [
    "git branch -d feature/x",
    "git branch -D feature/x",
    "git branch -a",
    "git stash",
    "git stash push -m 'wip'",
    "git stash pop",
    "git stash list",
  ];

  for (const cmd of allowedCommands) {
    assert.equal(
      evaluateCommandLine(cmd, { branchResolver: featureBranchResolver }),
      null,
      `Expected safe branch/stash command to be allowed: ${cmd}`
    );
  }
});

test("blocks destructive rm -rf and PowerShell recursive force wipes on dangerous paths", () => {
  const blockedCommands = [
    "rm -rf .",
    "rm -fr ..",
    "rm -r -f ./",
    "rm --recursive --force /",
    "rm -rf ~",
    "rm -rf ~/",
    "rm -rf *",
    "rm -rf /*",
    "rm -rf ./*",
    "rm -rf C:\\",
    "rm -rf C:/",
    "rm -rf D:\\",
    "sudo rm -rf /",
    'bash -c "rm -rf ."',
    "Remove-Item -Recurse -Force .",
    "Remove-Item -r -f ..",
    "Remove-Item -rec -fo ./",
    "ri -Recurse -Force .\\",
    "del -Recurse -Force *",
    "erase -Recurse -Force /*",
    "rd -Recurse -Force C:\\",
    "rmdir -Recurse -Force ~",
    "Remove-Item -Path . -Recurse -Force",
    "Remove-Item -Path:. -Recurse -Force",
    "Remove-Item -LiteralPath C:/ -Recurse -Force",
    "Remove-Item -LiteralPath:C:/ -Recurse -Force",
    "rm -Recurse -Force .",
    "rm -Recurse -Force C:\\",
    "Remove-Item -Recurse -Force bin,.",
    'pwsh -Command "Remove-Item -Recurse -Force ."',
  ];

  for (const cmd of blockedCommands) {
    const reason = evaluateCommandLine(cmd, { branchResolver: featureBranchResolver });
    assert.ok(reason, `Expected destructive wipe to be blocked: ${cmd}`);
    assert.match(reason, /\[SDLC Guardrail\]/);
  }
});

test("allows targeted rm -rf and PowerShell Remove-Item build artifact cleanups", () => {
  const allowedCommands = [
    "rm -rf bin obj dist .svelte-kit node_modules",
    "rm -rf ./dist",
    "rm -rf build/output",
    "rm -Recurse -Force bin",
    "rm -r .", // not forced
    "Remove-Item -Recurse -Force bin,obj",
    "Remove-Item -Recurse -Force ./dist",
    "Remove-Item -Recurse -Force ./dist -Include *",
    "Remove-Item -Path .svelte-kit -Recurse -Force",
    "ri -Recurse -Force node_modules",
    "Remove-Item -Recurse .", // not forced
    'echo "rm -rf /"',
  ];

  for (const cmd of allowedCommands) {
    assert.equal(
      evaluateCommandLine(cmd, { branchResolver: featureBranchResolver }),
      null,
      `Expected safe targeted cleanup to be allowed: ${cmd}`
    );
  }
});

test("blocks autonomous git commit by default and allows with allowGitCommit option or SDLC_ALLOW_GIT_COMMIT=1", () => {
  const prevEnv = process.env.SDLC_ALLOW_GIT_COMMIT;
  delete process.env.SDLC_ALLOW_GIT_COMMIT;

  try {
    const blocked = evaluateCommandLine('git commit -m "test"');
    assert.ok(blocked, "Expected git commit to be blocked by default");
    assert.equal(
      blocked,
      "[SDLC Guardrail] Autonomous 'git commit' is blocked. Require explicit user confirmation (or set SDLC_ALLOW_GIT_COMMIT=1 for intentional manual override)."
    );

    const nestedBlocked = evaluateCommandLine('pwsh -Command "git commit -m test"');
    assert.ok(nestedBlocked, "Expected nested git commit to be blocked by default");

    assert.equal(
      evaluateCommandLine('git commit -m "test"', { allowGitCommit: true }),
      null,
      "Expected git commit to be allowed with options.allowGitCommit = true"
    );

    assert.equal(
      evaluateCommandLine('bash -c "git commit -m test"', { allowGitCommit: true }),
      null,
      "Expected nested git commit to be allowed when options.allowGitCommit = true"
    );

    process.env.SDLC_ALLOW_GIT_COMMIT = "1";
    assert.equal(
      evaluateCommandLine('git commit -m "test"'),
      null,
      "Expected git commit to be allowed when SDLC_ALLOW_GIT_COMMIT=1"
    );
  } finally {
    if (prevEnv === undefined) {
      delete process.env.SDLC_ALLOW_GIT_COMMIT;
    } else {
      process.env.SDLC_ALLOW_GIT_COMMIT = prevEnv;
    }
  }
});

test("fails closed when command nesting depth exceeds 3", () => {
  const directDepth4 = evaluateCommandLine("git status", {}, 4);
  assert.equal(
    directDepth4,
    "[SDLC Guardrail] Command nesting depth exceeded (> 3); blocked to prevent guardrail bypass."
  );

  const nestedSubDepth = evaluateCommandLine("echo $(echo $(echo $(echo $(git status))))");
  assert.equal(
    nestedSubDepth,
    "[SDLC Guardrail] Command nesting depth exceeded (> 3); blocked to prevent guardrail bypass."
  );

  // Depth 3 should still be evaluated normally and allowed if safe
  assert.equal(evaluateCommandLine("git status", {}, 3), null);
});

test("inspects PowerShell -EncodedCommand / -enc / -ec / -e payloads and fails closed on invalid base64", () => {
  const encodePs = (cmd) => Buffer.from(cmd, "utf16le").toString("base64");

  const resetPayload = encodePs("git reset --hard");
  const statusPayload = encodePs("git status");

  const blockedFull = evaluateCommandLine(`pwsh -EncodedCommand ${resetPayload}`);
  assert.ok(blockedFull, "Expected encoded git reset --hard to be blocked");
  assert.match(blockedFull, /git reset --hard/);

  const blockedShort = evaluateCommandLine(`powershell -ec ${resetPayload}`);
  assert.ok(blockedShort, "Expected powershell -ec git reset --hard to be blocked");
  assert.match(blockedShort, /git reset --hard/);

  for (const prefixFlag of ["-en", "-enco", "-encod", "-encode", "-encoded"]) {
    const blockedPrefix = evaluateCommandLine(`pwsh ${prefixFlag} ${resetPayload}`);
    assert.ok(blockedPrefix, `Expected pwsh ${prefixFlag} git reset --hard to be blocked`);
    assert.match(blockedPrefix, /git reset --hard/);
  }

  // bash -e (errexit) must not be treated as PowerShell -EncodedCommand
  assert.equal(evaluateCommandLine('bash -e -c "git status"'), null);

  const blockedE = evaluateCommandLine(`pwsh -e ${encodePs("sqlite3 app.db")}`);
  assert.ok(blockedE, "Expected pwsh -e sqlite3 to be blocked");
  assert.match(blockedE, /DB-first policy/i);

  assert.equal(
    evaluateCommandLine(`pwsh -enc ${statusPayload}`),
    null,
    "Expected pwsh -enc 'git status' to be allowed"
  );

  const malformedCases = [
    "pwsh -EncodedCommand not-valid-base64!!!",
    "pwsh -enc abc",
    "pwsh -ec ====",
    "pwsh -e YQ==",
    "pwsh -EncodedCommand",
  ];

  for (const cmd of malformedCases) {
    const reason = evaluateCommandLine(cmd);
    assert.equal(
      reason,
      "[SDLC Guardrail] Unreadable PowerShell -EncodedCommand payload is blocked.",
      `Expected malformed encoded command to fail closed: ${cmd}`
    );
  }
});

test("inspects command substitutions $() and backticks while respecting single quotes and normal variables", () => {
  const blockedCommands = [
    "echo $(sqlite3 app.db)",
    'echo "$(git reset --hard)"',
    "echo `git commit -m x`",
    'echo "`sqlite3 app.db`"',
    "echo $(echo $(git reset --hard))",
    "X=$(sqlite3)",
    "X=`psql`",
    "echo $(git status; git reset --hard)",
    "echo `git status && git commit -m x`",
    'echo "$(git status || sqlite3 app.db)"',
  ];

  for (const cmd of blockedCommands) {
    const reason = evaluateCommandLine(cmd, { branchResolver: featureBranchResolver });
    assert.ok(reason, `Expected command substitution to be blocked: ${cmd}`);
    assert.match(reason, /\[SDLC Guardrail\]/);
  }

  const allowedCommands = [
    "echo '$(sqlite3 app.db)'",
    "echo '`git reset --hard`'",
    'echo "hello"',
    "echo $env:PATH",
    "echo $foo",
    "echo $(git status)",
  ];

  for (const cmd of allowedCommands) {
    assert.equal(
      evaluateCommandLine(cmd, { branchResolver: featureBranchResolver }),
      null,
      `Expected safe command to be allowed: ${cmd}`
    );
  }
});

test("resolveRepoSdlcConfig supports .antigravity-sdlc.json opt-out with CLI array allowlist", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sdlc-optout-json-"));
  try {
    fs.mkdirSync(path.join(tmpDir, ".git"));
    fs.mkdirSync(path.join(tmpDir, "src", "Api"), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, ".antigravity-sdlc.json"),
      JSON.stringify({
        allowEfMigrations: true,
        allowDirectDbCli: ["sqlite3"],
        dropdownPolicy: "relaxed",
      }),
      "utf8"
    );

    const subCwd = path.join(tmpDir, "src", "Api");
    assert.deepEqual(resolveRepoSdlcConfig(subCwd), {
      allowEfMigrations: true,
      allowDirectDbCli: ["sqlite3"],
      dropdownPolicy: "relaxed",
    });

    assert.equal(
      evaluateCommandLine("dotnet ef migrations add Init", { cwd: subCwd }),
      null
    );
    assert.equal(
      evaluateCommandLine('sqlite3 app.db ".tables"', { cwd: subCwd }),
      null
    );

    const psqlBlocked = evaluateCommandLine("psql -U postgres -d app", { cwd: subCwd });
    assert.ok(psqlBlocked, "Expected non-allowlisted CLI psql to remain blocked");
    assert.match(psqlBlocked, /DB-first policy/i);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("resolves per-repo opt-out after cd / Set-Location in multi-segment commands", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sdlc-optout-cd-"));
  try {
    const strictRoot = path.join(tmpDir, "strict-parent");
    const optoutRepo = path.join(strictRoot, "optout-repo");
    fs.mkdirSync(path.join(strictRoot, ".git"), { recursive: true });
    fs.mkdirSync(path.join(optoutRepo, ".git"), { recursive: true });
    fs.writeFileSync(
      path.join(optoutRepo, ".antigravity-sdlc.json"),
      JSON.stringify({ allowEfMigrations: true, allowDirectDbCli: true }),
      "utf8"
    );

    // Strict root blocks EF migrations directly
    assert.ok(evaluateCommandLine("dotnet ef database update", { cwd: strictRoot }));

    // Multi-segment cd / Set-Location switches currentCwd to optout-repo before checkDotnetEf
    assert.equal(
      evaluateCommandLine("cd optout-repo && dotnet ef database update", { cwd: strictRoot }),
      null
    );
    assert.equal(
      evaluateCommandLine("Set-Location optout-repo; sqlite3 app.db", { cwd: strictRoot }),
      null
    );
    assert.equal(
      evaluateCommandLine('cd optout-repo && pwsh -Command "dotnet ef migrations add Init"', {
        cwd: strictRoot,
      }),
      null
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("falls back to AGENTS.md marker when .antigravity-sdlc.json is absent and respects .git boundary", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sdlc-optout-agents-"));
  try {
    // Outer dir has opt-out, inner git repo does NOT -> must stop at inner .git boundary
    const innerRepo = path.join(tmpDir, "inner-repo");
    fs.mkdirSync(path.join(innerRepo, ".git"), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, ".antigravity-sdlc.json"),
      JSON.stringify({ allowEfMigrations: true, allowDirectDbCli: true }),
      "utf8"
    );
    assert.deepEqual(resolveRepoSdlcConfig(innerRepo), {
      allowEfMigrations: false,
      allowDirectDbCli: false,
      dropdownPolicy: "strict",
    });

    // AGENTS.md marker fallback inside innerRepo
    fs.writeFileSync(
      path.join(innerRepo, "AGENTS.md"),
      [
        "# Repo Agents",
        "```html",
        "<!-- antigravity-sdlc: allowDirectDbCli=true -->",
        "```",
        "<!-- antigravity-sdlc: allowEfMigrations=true, dropdownPolicy=off; unknownKey=1 -->",
      ].join("\n"),
      "utf8"
    );

    assert.deepEqual(resolveRepoSdlcConfig(innerRepo), {
      allowEfMigrations: true,
      allowDirectDbCli: false,
      dropdownPolicy: "off",
    });
    assert.equal(
      evaluateCommandLine("dotnet ef migrations add Init", { cwd: innerRepo }),
      null
    );
    assert.ok(evaluateCommandLine("sqlite3 app.db", { cwd: innerRepo }));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("fails closed on missing config, malformed JSON, and invalid field types", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sdlc-optout-failclosed-"));
  try {
    fs.mkdirSync(path.join(tmpDir, ".git"));

    // 1. Missing config
    assert.deepEqual(resolveRepoSdlcConfig(tmpDir), {
      allowEfMigrations: false,
      allowDirectDbCli: false,
      dropdownPolicy: "strict",
    });
    assert.ok(evaluateCommandLine("dotnet ef migrations add Init", { cwd: tmpDir }));

    // 2. Malformed JSON (even if AGENTS.md has opt-out, broken .antigravity-sdlc.json fails closed)
    fs.writeFileSync(
      path.join(tmpDir, "AGENTS.md"),
      "<!-- antigravity-sdlc: allowEfMigrations=true -->",
      "utf8"
    );
    fs.writeFileSync(path.join(tmpDir, ".antigravity-sdlc.json"), "{ bad json", "utf8");
    assert.deepEqual(resolveRepoSdlcConfig(tmpDir), {
      allowEfMigrations: false,
      allowDirectDbCli: false,
      dropdownPolicy: "strict",
    });
    assert.ok(evaluateCommandLine("dotnet ef migrations add Init", { cwd: tmpDir }));

    // 3. Invalid field types
    fs.writeFileSync(
      path.join(tmpDir, ".antigravity-sdlc.json"),
      JSON.stringify({
        allowEfMigrations: "yes",
        allowDirectDbCli: ["SQLITE3"],
        dropdownPolicy: "anything",
      }),
      "utf8"
    );
    assert.deepEqual(resolveRepoSdlcConfig(tmpDir), {
      allowEfMigrations: false,
      allowDirectDbCli: false,
      dropdownPolicy: "strict",
    });
    assert.ok(evaluateCommandLine("sqlite3 app.db", { cwd: tmpDir }));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("keeps non-overridable git and destructive wipe safety invariants active even with opt-outs", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sdlc-optout-security-"));
  try {
    fs.mkdirSync(path.join(tmpDir, ".git"));
    fs.writeFileSync(
      path.join(tmpDir, ".antigravity-sdlc.json"),
      JSON.stringify({
        allowEfMigrations: true,
        allowDirectDbCli: true,
        dropdownPolicy: "off",
        allowAll: true,
      }),
      "utf8"
    );

    const nonOverridable = [
      "git push --force",
      "git push origin main",
      "git reset --hard",
      "git clean -fd",
      'git commit -m "bypass"',
      "rm -rf /",
    ];
    for (const cmd of nonOverridable) {
      const reason = evaluateCommandLine(cmd, {
        cwd: tmpDir,
        branchResolver: featureBranchResolver,
      });
      assert.ok(reason, `Expected safety invariant to stay blocked: ${cmd}`);
      assert.match(reason, /\[SDLC Guardrail\]/);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("blocks inline SDLC_ALLOW_* self-bypass and honors host process.env overrides without weakening git safety", () => {
  const prevEf = process.env.SDLC_ALLOW_EF_MIGRATIONS;
  const prevDb = process.env.SDLC_ALLOW_DB_CLI;
  delete process.env.SDLC_ALLOW_EF_MIGRATIONS;
  delete process.env.SDLC_ALLOW_DB_CLI;

  try {
    const inlineBypassAttempts = [
      "SDLC_ALLOW_EF_MIGRATIONS=1 dotnet ef migrations add Init",
      "SDLC_ALLOW_DB_CLI=1 sqlite3 app.db",
      "env SDLC_ALLOW_DB_CLI=1 psql -U postgres",
      'SDLC_ALLOW_DB_CLI=1 bash -c "psql -U postgres"',
    ];
    for (const cmd of inlineBypassAttempts) {
      const reason = evaluateCommandLine(cmd);
      assert.ok(reason, `Expected inline env bypass attempt to be blocked: ${cmd}`);
      assert.match(reason, /DB-first policy/i);
    }

    process.env.SDLC_ALLOW_EF_MIGRATIONS = "1";
    assert.equal(evaluateCommandLine("dotnet ef database update"), null);
    assert.ok(evaluateCommandLine("psql -U postgres"));

    process.env.SDLC_ALLOW_DB_CLI = "1";
    assert.equal(evaluateCommandLine("psql -U postgres"), null);
    assert.ok(evaluateCommandLine("git reset --hard"));
    assert.ok(evaluateCommandLine("git push --force", { branchResolver: featureBranchResolver }));
  } finally {
    if (prevEf === undefined) delete process.env.SDLC_ALLOW_EF_MIGRATIONS;
    else process.env.SDLC_ALLOW_EF_MIGRATIONS = prevEf;
    if (prevDb === undefined) delete process.env.SDLC_ALLOW_DB_CLI;
    else process.env.SDLC_ALLOW_DB_CLI = prevDb;
  }
});

test("resolves .antigravity-sdlc.json presets (db-first-strict, code-first, third-party-relaxed) and explicit overrides", () => {
  const makeTempRepo = (configObj) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sdlc-preset-"));
    fs.mkdirSync(path.join(dir, ".git"));
    fs.writeFileSync(
      path.join(dir, ".antigravity-sdlc.json"),
      JSON.stringify(configObj),
      "utf8"
    );
    return dir;
  };

  const dirs = [];
  try {
    // 1. db-first-strict
    const strictDir = makeTempRepo({ preset: "db-first-strict" });
    dirs.push(strictDir);
    assert.deepEqual(resolveRepoSdlcConfig(strictDir), {
      allowEfMigrations: false,
      allowDirectDbCli: false,
      dropdownPolicy: "strict",
    });
    assert.ok(evaluateCommandLine("dotnet ef migrations add Init", { cwd: strictDir }));

    // 2. code-first
    const codeFirstDir = makeTempRepo({ preset: "code-first" });
    dirs.push(codeFirstDir);
    assert.deepEqual(resolveRepoSdlcConfig(codeFirstDir), {
      allowEfMigrations: true,
      allowDirectDbCli: false,
      dropdownPolicy: "strict",
    });
    assert.equal(evaluateCommandLine("dotnet ef migrations add Init", { cwd: codeFirstDir }), null);
    assert.ok(evaluateCommandLine("sqlite3 app.db", { cwd: codeFirstDir }));

    // 3. third-party-relaxed
    const relaxedDir = makeTempRepo({ preset: "third-party-relaxed" });
    dirs.push(relaxedDir);
    assert.deepEqual(resolveRepoSdlcConfig(relaxedDir), {
      allowEfMigrations: true,
      allowDirectDbCli: false,
      dropdownPolicy: "relaxed",
    });
    assert.equal(evaluateCommandLine("dotnet ef database update", { cwd: relaxedDir }), null);
    assert.ok(evaluateCommandLine("psql -U postgres", { cwd: relaxedDir }));

    // Git safety & destructive wipe remain strictly non-overridable under third-party-relaxed
    assert.ok(
      evaluateCommandLine("git push --force origin feature/x", {
        cwd: relaxedDir,
        branchResolver: featureBranchResolver,
      })
    );
    assert.ok(
      evaluateCommandLine("git push origin main", {
        cwd: relaxedDir,
        branchResolver: featureBranchResolver,
      })
    );
    assert.ok(evaluateCommandLine("git reset --hard", { cwd: relaxedDir }));
    assert.ok(evaluateCommandLine("rm -rf .", { cwd: relaxedDir }));
    assert.ok(evaluateCommandLine("Remove-Item -Recurse -Force .", { cwd: relaxedDir }));

    // 4. Explicit field overrides preset
    const overrideDir = makeTempRepo({
      preset: "third-party-relaxed",
      allowEfMigrations: false,
      allowDirectDbCli: ["sqlite3"],
      dropdownPolicy: "off",
    });
    dirs.push(overrideDir);
    assert.deepEqual(resolveRepoSdlcConfig(overrideDir), {
      allowEfMigrations: false,
      allowDirectDbCli: ["sqlite3"],
      dropdownPolicy: "off",
    });
    assert.ok(evaluateCommandLine("dotnet ef migrations add Init", { cwd: overrideDir }));
    assert.equal(evaluateCommandLine("sqlite3 local.db", { cwd: overrideDir }), null);
    assert.ok(evaluateCommandLine("psql -U postgres", { cwd: overrideDir }));

    // 5. Unknown preset fails closed to db-first-strict
    const unknownDir = makeTempRepo({ preset: "yolo-disable-all" });
    dirs.push(unknownDir);
    assert.deepEqual(resolveRepoSdlcConfig(unknownDir), {
      allowEfMigrations: false,
      allowDirectDbCli: false,
      dropdownPolicy: "strict",
    });
    assert.ok(evaluateCommandLine("dotnet ef migrations add Init", { cwd: unknownDir }));
  } finally {
    for (const dir of dirs) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

test("sdlc-guardrails defaults to fail-closed on malformed/empty stdin and supports SDLC_GUARDRAIL_FAIL_CLOSED=0 opt-out", () => {
  const prev = process.env.SDLC_GUARDRAIL_FAIL_CLOSED;
  try {
    // 1. Default (env unset) fails closed
    delete process.env.SDLC_GUARDRAIL_FAIL_CLOSED;
    const defaultMalformed = handleStdinPayload("{not-valid-json");
    assert.equal(defaultMalformed.decision, "deny");
    assert.match(defaultMalformed.reason, /fail-closed/i);

    const defaultEmpty = handleStdinPayload("   ");
    assert.equal(defaultEmpty.decision, "deny");
    assert.match(defaultEmpty.reason, /fail-closed/i);

    // 2. Explicit SDLC_GUARDRAIL_FAIL_CLOSED=1 stays fail-closed
    process.env.SDLC_GUARDRAIL_FAIL_CLOSED = "1";
    const explicitClosed = handleStdinPayload("{not-valid-json");
    assert.equal(explicitClosed.decision, "deny");
    assert.match(explicitClosed.reason, /Malformed JSON/);

    // 3. Explicit SDLC_GUARDRAIL_FAIL_CLOSED=0 opts into fail-open allow
    process.env.SDLC_GUARDRAIL_FAIL_CLOSED = "0";
    assert.deepEqual(handleStdinPayload("{not-valid-json"), { decision: "allow" });
    assert.deepEqual(handleStdinPayload(""), { decision: "allow" });

    // Subprocess E2E verification via stdin
    const envDefault = { ...process.env };
    delete envDefault.SDLC_GUARDRAIL_FAIL_CLOSED;
    const defaultRun = spawnSync(process.execPath, [HOOK_SCRIPT_PATH], {
      input: "{broken-json",
      encoding: "utf8",
      env: envDefault,
    });
    assert.equal(defaultRun.status, 0);
    const parsedDefault = JSON.parse(defaultRun.stdout.trim());
    assert.equal(parsedDefault.decision, "deny");
    assert.match(parsedDefault.reason, /Malformed JSON/);

    const failOpenRun = spawnSync(process.execPath, [HOOK_SCRIPT_PATH], {
      input: "{broken-json",
      encoding: "utf8",
      env: { ...process.env, SDLC_GUARDRAIL_FAIL_CLOSED: "0" },
    });
    assert.equal(failOpenRun.status, 0);
    assert.deepEqual(JSON.parse(failOpenRun.stdout.trim()), { decision: "allow" });
  } finally {
    if (prev === undefined) delete process.env.SDLC_GUARDRAIL_FAIL_CLOSED;
    else process.env.SDLC_GUARDRAIL_FAIL_CLOSED = prev;
  }
});
