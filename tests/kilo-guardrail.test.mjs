import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { exportAgents } from "../scripts/export-agents.mjs";

test("project-local Kilo before-hook rejects forbidden bash before execution", async () => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "kilo-hook-test-"));
  try {
    exportAgents({ outDir: project, target: "kilo", lite: true });
    const url = pathToFileURL(path.join(project, ".kilo", "plugin", "sdlc-guardrails.js")).href;
    const { SdlcGuardrails } = await import(url);
    const hook = (await SdlcGuardrails({ directory: project }))["tool.execute.before"];
    const run = (command, workdir = project) => hook({ tool: "bash" }, { args: { command, workdir } });
    await assert.doesNotReject(run("git status"));
    await assert.doesNotReject(hook({ tool: "read" }, { args: {} }));
    await assert.rejects(run("sqlite3 example.db"), /Guardrail/);
    await assert.rejects(run("dotnet ef migrations add Example"), /Guardrail/);
    await assert.rejects(run("git reset --hard"), /Guardrail/);
    await assert.rejects(run("git commit -m bypass"), /Guardrail/);
    const previous = process.env.SDLC_ALLOW_GIT_COMMIT;
    try {
      process.env.SDLC_ALLOW_GIT_COMMIT = "1";
      await assert.rejects(run("git commit -m bypass"), /Guardrail/);
    } finally {
      if (previous === undefined) delete process.env.SDLC_ALLOW_GIT_COMMIT;
      else process.env.SDLC_ALLOW_GIT_COMMIT = previous;
    }
    await assert.rejects(run("git push origin main"), /Guardrail/);
    await assert.rejects(run("git status; pwsh -Command 'sqlite3 example.db'"), /Guardrail/);
    await assert.rejects(hook({ tool: "bash" }, { args: { workdir: project } }), /Missing/);
    await assert.rejects(run("git status", "relative"), /working directory/);
    fs.writeFileSync(path.join(project, ".antigravity-sdlc.json"), JSON.stringify({ allowEfMigrations: true, allowDirectDbCli: true }));
    await assert.doesNotReject(run("dotnet ef migrations add Example"));
    await assert.doesNotReject(run("sqlite3 example.db"));
    await assert.rejects(run("git reset --hard"), /Guardrail/);
  } finally {
    fs.rmSync(project, { recursive: true, force: true });
  }
});
