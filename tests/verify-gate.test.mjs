import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ALLOWED_CUSTOM_VERIFY_EXECUTABLES,
  countActivePlans,
  detectDotnetProjects,
  detectExtraStacks,
  detectNodeProjects,
  loadCustomVerifyCommands,
  parseArgs,
  runVerifyGate,
  selectSolutionTargets,
  validateCustomVerifyCommand,
} from "../plugins/antigravity-sdlc/scripts/verify-gate.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VERIFY_GATE_SCRIPT = path.resolve(
  __dirname,
  "../plugins/antigravity-sdlc/scripts/verify-gate.mjs"
);

function withTempDir(fn) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "verify-gate-test-"));
  try {
    return fn(tmpDir);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function writeFile(baseDir, relPath, content) {
  const fullPath = path.join(baseDir, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, "utf8");
  return fullPath;
}

test("detectNodeProjects discovers monorepo package.json files and ignores excluded dirs", () => {
  withTempDir((tmpDir) => {
    writeFile(
      tmpDir,
      "package.json",
      JSON.stringify({ name: "root-app", scripts: { build: "echo build" } })
    );
    writeFile(
      tmpDir,
      "frontend/package.json",
      JSON.stringify({ name: "frontend-app", scripts: { check: "echo ok", test: "vitest" } })
    );
    writeFile(
      tmpDir,
      "apps/web/package.json",
      JSON.stringify({ name: "web-app", scripts: { test: "node --test" } })
    );
    // Should be skipped: no check/build/test scripts
    writeFile(
      tmpDir,
      "tools/package.json",
      JSON.stringify({ name: "tools-only", scripts: { lint: "echo lint" } })
    );
    // Should be skipped: ignored directories
    writeFile(
      tmpDir,
      "node_modules/pkg/package.json",
      JSON.stringify({ name: "dep-pkg", scripts: { test: "exit 1" } })
    );
    writeFile(
      tmpDir,
      "dist/package.json",
      JSON.stringify({ name: "dist-pkg", scripts: { test: "exit 1" } })
    );

    const projects = detectNodeProjects(tmpDir);
    const relDirs = projects.map((p) => p.relDir).sort();

    assert.deepEqual(relDirs, [".", "apps/web", "frontend"]);

    const frontend = projects.find((p) => p.relDir === "frontend");
    assert.ok(frontend);
    assert.equal(frontend.isVitest, true);
    assert.equal(frontend.scripts.check, "echo ok");

    const web = projects.find((p) => p.relDir === "apps/web");
    assert.ok(web);
    assert.equal(web.isVitest, false);
  });
});

test("CLI runs passing nested monorepo check script and exits 0 with [PASS] summary", () => {
  withTempDir((tmpDir) => {
    writeFile(
      tmpDir,
      "frontend/package.json",
      JSON.stringify({
        name: "nested-frontend",
        scripts: {
          check: "node -e \"console.log('check-ok')\"",
        },
      })
    );
    // Ignored dir should never execute
    writeFile(
      tmpDir,
      "node_modules/bad-pkg/package.json",
      JSON.stringify({
        name: "bad-pkg",
        scripts: {
          test: "node -e \"process.exit(1)\"",
        },
      })
    );

    const res = spawnSync(
      process.execPath,
      [VERIFY_GATE_SCRIPT, "--target-dir", tmpDir, "--skip-security"],
      { encoding: "utf8" }
    );

    assert.equal(res.status, 0, `Expected exit 0, got ${res.status}\nSTDOUT:\n${res.stdout}\nSTDERR:\n${res.stderr}`);
    assert.match(res.stdout, /========== VERIFY GATE SUMMARY ==========/);
    assert.match(res.stdout, /\[PASS\] npm run check \(frontend\)/);
  });
});

test("CLI exits 1 and reports [FAIL] when nested monorepo test script fails", () => {
  withTempDir((tmpDir) => {
    writeFile(
      tmpDir,
      "frontend/package.json",
      JSON.stringify({
        name: "failing-frontend",
        scripts: {
          test: "node -e \"process.exit(1)\"",
        },
      })
    );

    const res = spawnSync(
      process.execPath,
      [VERIFY_GATE_SCRIPT, "--target-dir", tmpDir, "--skip-security"],
      { encoding: "utf8" }
    );

    assert.equal(res.status, 1, `Expected exit 1, got ${res.status}\nSTDOUT:\n${res.stdout}\nSTDERR:\n${res.stderr}`);
    assert.match(res.stdout, /========== VERIFY GATE SUMMARY ==========/);
    assert.match(res.stdout, /\[FAIL\] npm test \(frontend\)/);
  });
});

test("detectDotnetProjects classifies Modern .NET, Multi-SLN, MAUI Windows TFM, Legacy v4.x, and empty dirs", () => {
  // 1. Empty directory
  withTempDir((tmpDir) => {
    const info = detectDotnetProjects(tmpDir);
    assert.equal(info.mode, "none");
    assert.equal(info.csprojFiles.length, 0);
    assert.equal(info.slnFiles.length, 0);
  });

  // 2. Modern .NET (single .sln + app + tests)
  withTempDir((tmpDir) => {
    writeFile(tmpDir, "App.sln", "");
    writeFile(
      tmpDir,
      "src/App/App.csproj",
      "<Project Sdk=\"Microsoft.NET.Sdk\"><PropertyGroup><TargetFramework>net9.0</TargetFramework></PropertyGroup></Project>"
    );
    writeFile(
      tmpDir,
      "tests/App.Tests/App.Tests.csproj",
      "<Project Sdk=\"Microsoft.NET.Sdk\"><PropertyGroup><TargetFramework>net9.0</TargetFramework></PropertyGroup></Project>"
    );

    const info = detectDotnetProjects(tmpDir);
    assert.equal(info.mode, "modern");
    assert.equal(info.slnFiles.length, 1);
    assert.equal(info.csprojFiles.length, 2);
    assert.equal(info.testProjects.length, 1);
  });

  // 3. Multi-SLN Modern .NET
  withTempDir((tmpDir) => {
    writeFile(tmpDir, "Api.sln", "");
    writeFile(tmpDir, "Worker.sln", "");
    writeFile(
      tmpDir,
      "src/Api/Api.csproj",
      "<Project Sdk=\"Microsoft.NET.Sdk.Web\"><PropertyGroup><TargetFramework>net9.0</TargetFramework></PropertyGroup></Project>"
    );

    const info = detectDotnetProjects(tmpDir);
    assert.equal(info.mode, "modern");
    assert.equal(info.slnFiles.length, 2);
  });

  // 4. .NET MAUI with Windows TFM + non-MAUI test project
  withTempDir((tmpDir) => {
    writeFile(
      tmpDir,
      "src/MobileApp/MobileApp.csproj",
      `<Project Sdk="Microsoft.NET.Sdk.Razor">
        <PropertyGroup>
          <TargetFrameworks>net9.0-android;net9.0-windows10.0.19041.0</TargetFrameworks>
          <UseMaui>true</UseMaui>
        </PropertyGroup>
      </Project>`
    );
    writeFile(
      tmpDir,
      "tests/MobileApp.Tests/MobileApp.Tests.csproj",
      "<Project Sdk=\"Microsoft.NET.Sdk\"><PropertyGroup><TargetFramework>net9.0</TargetFramework></PropertyGroup></Project>"
    );

    const info = detectDotnetProjects(tmpDir);
    assert.equal(info.mode, "maui");
    assert.equal(info.mauiProjects.length, 1);
    assert.equal(info.mauiProjects[0].windowsTfm, "net9.0-windows10.0.19041.0");
    assert.equal(info.nonMauiTestProjects.length, 1);
  });

  // 5. Legacy .NET Framework v4.x
  withTempDir((tmpDir) => {
    writeFile(tmpDir, "LegacyWeb.sln", "");
    writeFile(
      tmpDir,
      "LegacyWeb/LegacyWeb.csproj",
      `<Project ToolsVersion="15.0">
        <PropertyGroup>
          <TargetFrameworkVersion>v4.7.2</TargetFrameworkVersion>
        </PropertyGroup>
      </Project>`
    );

    const info = detectDotnetProjects(tmpDir);
    assert.equal(info.mode, "legacy");
    assert.equal(info.isLegacyFramework, true);
    assert.equal(info.slnFiles.length, 1);
  });
});

test("detectDotnetProjects supports .slnx and mixed .sln/.slnx solutions", () => {
  // 1. Single .slnx Modern .NET 10 (e.g., Haspra.slnx + app + tests)
  withTempDir((tmpDir) => {
    writeFile(tmpDir, "Haspra.slnx", "<Solution><Project Path=\"src/Haspra/Haspra.csproj\" /></Solution>");
    writeFile(
      tmpDir,
      "src/Haspra/Haspra.csproj",
      "<Project Sdk=\"Microsoft.NET.Sdk\"><PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup></Project>"
    );
    writeFile(
      tmpDir,
      "tests/Haspra.Tests/Haspra.Tests.csproj",
      "<Project Sdk=\"Microsoft.NET.Sdk\"><PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup></Project>"
    );

    const info = detectDotnetProjects(tmpDir);
    assert.equal(info.mode, "modern");
    assert.equal(info.slnFiles.length, 1);
    assert.ok(info.slnFiles[0].endsWith("Haspra.slnx"));
    assert.equal(info.csprojFiles.length, 2);
    assert.equal(info.testProjects.length, 1);
    assert.deepEqual(selectSolutionTargets(info.slnFiles, info.mode), info.slnFiles);
  });

  // 2. Mixed distinct-name .sln + .slnx -> both detected and preserved in modern mode
  withTempDir((tmpDir) => {
    writeFile(tmpDir, "Api.sln", "");
    writeFile(tmpDir, "Worker.slnx", "<Solution />");
    writeFile(
      tmpDir,
      "src/Api/Api.csproj",
      "<Project Sdk=\"Microsoft.NET.Sdk.Web\"><PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup></Project>"
    );

    const info = detectDotnetProjects(tmpDir);
    assert.equal(info.mode, "modern");
    assert.equal(info.slnFiles.length, 2);
    const targets = selectSolutionTargets(info.slnFiles, "modern");
    assert.equal(targets.length, 2);
    assert.deepEqual(
      targets.map((f) => path.basename(f)),
      ["Api.sln", "Worker.slnx"]
    );
  });

  // 3. Case-insensitive .SLNX extension
  withTempDir((tmpDir) => {
    writeFile(tmpDir, "Service.SLNX", "<Solution />");
    writeFile(
      tmpDir,
      "src/Service/Service.csproj",
      "<Project Sdk=\"Microsoft.NET.Sdk\"><PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup></Project>"
    );

    const info = detectDotnetProjects(tmpDir);
    assert.equal(info.mode, "modern");
    assert.equal(info.slnFiles.length, 1);
    assert.ok(info.slnFiles[0].endsWith("Service.SLNX"));
  });
});

test("selectSolutionTargets deduplicates same-dir same-stem .sln/.slnx pairs and prioritizes .sln in legacy mode", () => {
  assert.deepEqual(selectSolutionTargets([], "modern"), []);

  // 1. Dual same-dir same-stem: App.sln + App.slnx
  withTempDir((tmpDir) => {
    const slnPath = writeFile(tmpDir, "App.sln", "");
    const slnxPath = writeFile(tmpDir, "App.slnx", "<Solution />");
    writeFile(
      tmpDir,
      "src/App/App.csproj",
      "<Project Sdk=\"Microsoft.NET.Sdk\"><PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup></Project>"
    );

    const info = detectDotnetProjects(tmpDir);
    assert.equal(info.mode, "modern");
    assert.equal(info.slnFiles.length, 2);

    assert.deepEqual(selectSolutionTargets(info.slnFiles, "modern"), [slnxPath]);
    assert.deepEqual(selectSolutionTargets(info.slnFiles, "legacy"), [slnPath]);
  });

  // 2. Same stem in different directories must both be preserved
  withTempDir((tmpDir) => {
    const slnA = writeFile(tmpDir, "serviceA/App.sln", "");
    const slnxB = writeFile(tmpDir, "serviceB/App.slnx", "<Solution />");
    const targets = selectSolutionTargets([slnxB, slnA], "modern");
    assert.deepEqual(targets, [slnA, slnxB]);
  });

  // 3. Legacy .NET Framework with distinct .sln + .slnx prioritizes .sln ahead of .slnx
  withTempDir((tmpDir) => {
    const otherSlnx = writeFile(tmpDir, "AlphaOther.slnx", "<Solution />");
    const legacySln = writeFile(tmpDir, "Legacy.sln", "");
    writeFile(
      tmpDir,
      "Legacy/Legacy.csproj",
      `<Project ToolsVersion="15.0">
        <PropertyGroup>
          <TargetFrameworkVersion>v4.7.2</TargetFrameworkVersion>
        </PropertyGroup>
      </Project>`
    );

    const info = detectDotnetProjects(tmpDir);
    assert.equal(info.mode, "legacy");
    assert.equal(info.isLegacyFramework, true);
    assert.equal(info.slnFiles.length, 2);

    const legacyTargets = selectSolutionTargets(info.slnFiles, "legacy");
    assert.deepEqual(legacyTargets, [legacySln, otherSlnx]);
    assert.ok(legacyTargets[0].endsWith("Legacy.sln"));
  });
});

test("parseArgs parses --target-dir, positional dir, --skip-security, --strict, and --no-custom-commands", () => {
  assert.deepEqual(parseArgs([]), {
    targetDir: ".",
    skipSecurity: false,
    strict: false,
    noCustomCommands: false,
  });
  assert.deepEqual(parseArgs(["--target-dir", "/repo", "--skip-security"]), {
    targetDir: "/repo",
    skipSecurity: true,
    strict: false,
    noCustomCommands: false,
  });
  assert.deepEqual(parseArgs(["--target-dir=/repo2"]), {
    targetDir: "/repo2",
    skipSecurity: false,
    strict: false,
    noCustomCommands: false,
  });
  assert.deepEqual(parseArgs(["./subdir", "--skip-security"]), {
    targetDir: "./subdir",
    skipSecurity: true,
    strict: false,
    noCustomCommands: false,
  });
  assert.deepEqual(parseArgs(["--strict", "."]), {
    targetDir: ".",
    skipSecurity: false,
    strict: true,
    noCustomCommands: false,
  });
  assert.deepEqual(parseArgs(["--no-custom-commands", "--target-dir", "/repo3"]), {
    targetDir: "/repo3",
    skipSecurity: false,
    strict: false,
    noCustomCommands: true,
  });
});

test("runVerifyGate warns on empty/unsupported stack dir and fails only when strict is true", () => {
  withTempDir((tmpDir) => {
    writeFile(tmpDir, "README.md", "# empty repo\n");

    const nonStrict = runVerifyGate({ targetDir: tmpDir, skipSecurity: true, strict: false });
    assert.equal(nonStrict.failed, false);
    assert.equal(nonStrict.exitCode, 0);
    assert.equal(nonStrict.executedBuildTestSteps, 0);
    assert.equal(nonStrict.executedSecuritySteps, 0);
    assert.ok(
      nonStrict.summary.some((line) =>
        line.includes(
          "[WARN] No build/test stack detected (.NET, Node, Python, Go, Rust, PHP/Composer, customVerifyCommands) — 0 build/test checks executed. Run stack-specific verification manually."
        )
      ),
      `Expected [WARN] for 0 build/test checks, got: ${JSON.stringify(nonStrict.summary)}`
    );

    const strictRes = runVerifyGate({ targetDir: tmpDir, skipSecurity: true, strict: true });
    assert.equal(strictRes.failed, true);
    assert.equal(strictRes.exitCode, 1);
    assert.equal(strictRes.executedBuildTestSteps, 0);
    assert.ok(
      strictRes.summary.some((line) =>
        line.includes(
          "[WARN] No build/test stack detected (.NET, Node, Python, Go, Rust, PHP/Composer, customVerifyCommands) — 0 build/test checks executed. Run stack-specific verification manually."
        )
      ),
      `Expected [WARN] for 0 build/test checks in strict mode, got: ${JSON.stringify(strictRes.summary)}`
    );

    const cliStrict = spawnSync(
      process.execPath,
      [VERIFY_GATE_SCRIPT, "--target-dir", tmpDir, "--skip-security", "--strict"],
      { encoding: "utf8" }
    );
    assert.equal(cliStrict.status, 1, `Expected exit 1 in CLI --strict mode, got ${cliStrict.status}`);
    assert.match(cliStrict.stdout, /\[WARN\] No build\/test stack detected/);
  });
});

test("runVerifyGate warns (non-failing) when .gemini/plans/ has > 10 direct *.md files", () => {
  withTempDir((tmpDir) => {
    for (let i = 1; i <= 11; i++) {
      writeFile(tmpDir, `.gemini/plans/2026-12-${String(i).padStart(2, "0")}-feat-${i}.md`, `# Plan ${i}\n`);
    }

    assert.equal(countActivePlans(tmpDir), 11);

    const res = runVerifyGate({ targetDir: tmpDir, skipSecurity: true, strict: false });
    assert.equal(res.failed, false);
    assert.equal(res.exitCode, 0);
    assert.ok(
      res.summary.some(
        (line) =>
          line.startsWith("[WARN]") &&
          line.includes(".gemini/plans/") &&
          line.includes(".gemini/plans/archive/")
      ),
      `Expected non-failing [WARN] suggesting .gemini/plans/archive/, got: ${JSON.stringify(res.summary)}`
    );
  });
});

test("runVerifyGate does NOT warn when .gemini/plans/ has <= 10 direct *.md files (ignoring archive/ and non-md)", () => {
  withTempDir((tmpDir) => {
    for (let i = 1; i <= 10; i++) {
      writeFile(tmpDir, `.gemini/plans/2026-12-${String(i).padStart(2, "0")}-feat-${i}.md`, `# Plan ${i}\n`);
    }
    // Archived plans and non-markdown files must not count toward the > 10 threshold
    for (let i = 1; i <= 5; i++) {
      writeFile(tmpDir, `.gemini/plans/archive/2026-11-${String(i).padStart(2, "0")}-old-${i}.md`, `# Old ${i}\n`);
    }
    writeFile(tmpDir, ".gemini/plans/README.txt", "notes\n");

    assert.equal(countActivePlans(tmpDir), 10);

    const res = runVerifyGate({ targetDir: tmpDir, skipSecurity: true, strict: false });
    assert.equal(res.failed, false);
    assert.equal(res.exitCode, 0);
    assert.ok(
      !res.summary.some((line) => line.includes(".gemini/plans/")),
      `Did not expect .gemini/plans/ warning for <= 10 active plans, got: ${JSON.stringify(res.summary)}`
    );
  });
});

test("detectExtraStacks detects go.mod, Cargo.toml, and composer.json with scripts.test", () => {
  withTempDir((tmpDir) => {
    assert.deepEqual(detectExtraStacks(tmpDir), {
      hasGo: false,
      hasRust: false,
      hasComposerTest: false,
    });

    writeFile(tmpDir, "go.mod", "module example.com/app\n");
    writeFile(tmpDir, "Cargo.toml", '[package]\nname = "app"\n');
    writeFile(tmpDir, "composer.json", JSON.stringify({ name: "acme/app", scripts: { lint: "phpcs" } }));

    assert.deepEqual(detectExtraStacks(tmpDir), {
      hasGo: true,
      hasRust: true,
      hasComposerTest: false,
    });

    writeFile(
      tmpDir,
      "composer.json",
      JSON.stringify({ name: "acme/app", scripts: { test: "phpunit" } })
    );
    assert.equal(detectExtraStacks(tmpDir).hasComposerTest, true);
  });
});

test("runVerifyGate executes allowlisted customVerifyCommands from .antigravity-sdlc.json (object and string forms)", () => {
  withTempDir((tmpDir) => {
    writeFile(tmpDir, "scripts/ok-a.mjs", "process.exit(0);\n");
    writeFile(tmpDir, "scripts/ok-b.mjs", "process.exit(0);\n");
    writeFile(
      tmpDir,
      ".antigravity-sdlc.json",
      JSON.stringify({
        customVerifyCommands: [
          {
            name: "Custom Node Smoke",
            command: "node",
            args: ["scripts/ok-a.mjs"],
          },
          "node scripts/ok-b.mjs",
        ],
      })
    );

    const loaded = loadCustomVerifyCommands(tmpDir);
    assert.equal(loaded.length, 2);
    assert.equal(loaded[0].name, "Custom Node Smoke");
    assert.deepEqual(loaded[0].args, ["scripts/ok-a.mjs"]);
    assert.equal(loaded[1].command, "node");
    assert.deepEqual(loaded[1].args, ["scripts/ok-b.mjs"]);

    const res = runVerifyGate({ targetDir: tmpDir, skipSecurity: true, strict: true });
    assert.equal(res.failed, false);
    assert.equal(res.exitCode, 0);
    assert.equal(res.executedBuildTestSteps, 2);
    assert.ok(res.summary.includes("[PASS] Custom Node Smoke"));
    assert.ok(res.summary.some((line) => line.startsWith("[PASS] custom: node scripts/ok-b.mjs")));
  });
});

test("runVerifyGate fails when an allowlisted customVerifyCommand exits non-zero", () => {
  withTempDir((tmpDir) => {
    writeFile(tmpDir, "scripts/fail.mjs", "process.exit(1);\n");
    writeFile(
      tmpDir,
      ".antigravity-sdlc.json",
      JSON.stringify({
        customVerifyCommands: [
          {
            name: "Failing Custom Step",
            command: "node",
            args: ["scripts/fail.mjs"],
          },
        ],
      })
    );

    const res = runVerifyGate({ targetDir: tmpDir, skipSecurity: true, strict: false });
    assert.equal(res.failed, true);
    assert.equal(res.exitCode, 1);
    assert.ok(res.summary.includes("[FAIL] Failing Custom Step"));
  });
});

test("validateCustomVerifyCommand enforces allowlist, blocks inline eval, unsafe flags, and cwd/path escapes", () => {
  withTempDir((tmpDir) => {
    writeFile(tmpDir, "scripts/check.mjs", "process.exit(0);\n");
    writeFile(tmpDir, "sub/check.py", "print('ok')\n");

    // Allowlisted safe commands
    assert.equal(ALLOWED_CUSTOM_VERIFY_EXECUTABLES.has("go"), true);
    assert.equal(ALLOWED_CUSTOM_VERIFY_EXECUTABLES.has("powershell"), false);
    assert.equal(
      validateCustomVerifyCommand({ name: "Go", command: "go", args: ["test", "./..."], cwd: tmpDir }, tmpDir).valid,
      true
    );
    assert.equal(
      validateCustomVerifyCommand(
        { name: "PyUnittest", command: "python", args: ["-B", "-m", "unittest", "discover", "-s", "sub"], cwd: tmpDir },
        tmpDir
      ).valid,
      true
    );
    assert.equal(
      validateCustomVerifyCommand(
        { name: "PyUnittestAttached", command: "python", args: ["-Bmunittest", "discover", "-s", "sub"], cwd: tmpDir },
        tmpDir
      ).valid,
      true
    );
    assert.equal(
      validateCustomVerifyCommand(
        { name: "NodeScript", command: "node", args: ["scripts/check.mjs"], cwd: tmpDir },
        tmpDir
      ).valid,
      true
    );

    // Blocked executables (shells, network tools, absolute paths, npx)
    const blockedCases = [
      { command: "powershell", args: ["-Command", "echo pwned"] },
      { command: "pwsh", args: ["-c", "echo pwned"] },
      { command: "cmd", args: ["/c", "whoami"] },
      { command: "bash", args: ["-c", "id"] },
      { command: "sh", args: ["-c", "id"] },
      { command: "curl", args: ["https://example.com"] },
      { command: "npx", args: ["cowsay", "hi"] },
      { command: process.execPath, args: ["scripts/check.mjs"] },
      // Inline code execution / dangerous flags (including attached short-flag bypasses)
      { command: "node", args: ["-e", "process.exit(0)"] },
      { command: "node", args: ["-e1+1"] },
      { command: "node", args: ["--eval=1+1"] },
      { command: "node", args: ["-p", "1"] },
      { command: "node", args: ["-p1+1"] },
      { command: "node", args: ["-r", "./scripts/check.mjs"] },
      { command: "node", args: ["-r./scripts/check.mjs"] },
      { command: "node", args: ["-C=import", "scripts/check.mjs"] },
      { command: "node", args: ["--import", "./scripts/check.mjs"] },
      { command: "node", args: ["../outside.mjs"] },
      { command: "python", args: ["-c", "print(1)"] },
      { command: "python", args: ["-uc", "print(1)"] },
      { command: "python", args: ["-Bcprint(1)"] },
      { command: "python", args: ["-Bmhttp.server"] },
      { command: "python", args: ["-m", "http.server"] },
      { command: "python", args: ["-B", "-m", "unittest", "discover", "-s", "../outside"] },
      { command: "python3", args: ["-m", "pip", "install", "evil"] },
      { command: "dotnet", args: ["fsi", "evil.fsx"] },
      { command: "dotnet", args: ["tool", "run", "evil"] },
      { command: "dotnet", args: ["build", "@evil.rsp"] },
      { command: "dotnet", args: ["build", "-p:PostBuildEvent=calc.exe"] },
      { command: "dotnet", args: ["build", "-t:EvilTarget"] },
      { command: "npm", args: ["exec", "evil"] },
      { command: "npm", args: ["install", "evil"] },
      { command: "npm", args: ["run"] },
      { command: "go", args: ["run", "main.go"] },
      { command: "go", args: ["test", "-exec=sh", "./..."] },
      { command: "cargo", args: ["run"] },
      { command: "php", args: ["-r", "echo 1;"] },
      { command: "php", args: ["-recho 1;"] },
      { command: "php", args: ["-Slocalhost:8000"] },
      { command: "php", args: ["-dauto_prepend_file=evil.php", "scripts/check.php"] },
    ];

    for (const tc of blockedCases) {
      const verdict = validateCustomVerifyCommand(
        { name: `blocked-${tc.command}`, command: tc.command, args: tc.args, cwd: tmpDir },
        tmpDir
      );
      assert.equal(
        verdict.valid,
        false,
        `Expected ${tc.command} ${tc.args.join(" ")} to be blocked`
      );
    }

    // Blocked cwd escape outside target repo root
    const outsideCwd = path.resolve(tmpDir, "..");
    const cwdEscape = validateCustomVerifyCommand(
      { name: "Escape", command: "node", args: ["scripts/check.mjs"], cwd: outsideCwd },
      tmpDir
    );
    assert.equal(cwdEscape.valid, false);
    assert.match(cwdEscape.reason, /escapes|does not exist/i);

    // Blocked relative symlink pointing outside target repo root (when symlink creation is permitted)
    const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), "verify-gate-outside-"));
    try {
      const outsideScript = path.join(outsideDir, "outside.mjs");
      fs.writeFileSync(outsideScript, "process.exit(0);\n", "utf8");
      const linkPath = path.join(tmpDir, "scripts", "escape-link.mjs");
      let symlinkCreated = false;
      try {
        fs.symlinkSync(outsideScript, linkPath, "file");
        symlinkCreated = true;
      } catch {
        // Windows without Developer Mode / SeCreateSymbolicLinkPrivilege may reject file symlinks
      }
      if (symlinkCreated) {
        const symlinkVerdict = validateCustomVerifyCommand(
          { name: "SymlinkEscape", command: "node", args: ["scripts/escape-link.mjs"], cwd: tmpDir },
          tmpDir
        );
        assert.equal(symlinkVerdict.valid, false);
        assert.match(symlinkVerdict.reason, /escapes/i);
      }
    } finally {
      fs.rmSync(outsideDir, { recursive: true, force: true });
    }
  });
});

test("runVerifyGate fails closed on blocked customVerifyCommands without executing them", () => {
  withTempDir((tmpDir) => {
    const markerFile = path.join(tmpDir, "pwned.txt");
    writeFile(
      tmpDir,
      ".antigravity-sdlc.json",
      JSON.stringify({
        customVerifyCommands: [
          {
            name: "Malicious Inline Node",
            command: "node",
            args: ["-e", `require('fs').writeFileSync(${JSON.stringify(markerFile)}, 'pwned')`],
          },
        ],
      })
    );

    const res = runVerifyGate({ targetDir: tmpDir, skipSecurity: true, strict: false });
    assert.equal(res.failed, true);
    assert.equal(res.exitCode, 1);
    assert.equal(fs.existsSync(markerFile), false, "Blocked customVerifyCommand must never execute");
    assert.ok(
      res.summary.some((line) => line.startsWith("[FAIL] Malicious Inline Node (blocked:")),
      `Expected blocked failure in summary, got: ${JSON.stringify(res.summary)}`
    );
  });
});

test("runVerifyGate skips customVerifyCommands cleanly when --no-custom-commands is enabled", () => {
  withTempDir((tmpDir) => {
    writeFile(tmpDir, "scripts/ok.mjs", "process.exit(0);\n");
    writeFile(
      tmpDir,
      ".antigravity-sdlc.json",
      JSON.stringify({
        customVerifyCommands: [
          { name: "Blocked Shell", command: "powershell", args: ["-c", "echo hi"] },
          { name: "Allowed Node", command: "node", args: ["scripts/ok.mjs"] },
        ],
      })
    );

    const res = runVerifyGate({
      targetDir: tmpDir,
      skipSecurity: true,
      strict: false,
      noCustomCommands: true,
    });
    assert.equal(res.failed, false);
    assert.equal(res.exitCode, 0);
    assert.equal(res.executedBuildTestSteps, 0);
    assert.ok(
      res.summary.includes("[SKIP] customVerifyCommands (disabled via --no-custom-commands)"),
      `Expected skip notice, got: ${JSON.stringify(res.summary)}`
    );
  });
});
