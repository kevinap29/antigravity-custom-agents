import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  exportAgents,
  parseAgentMarkdown,
  parseExportArgs,
} from "../scripts/export-agents.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const EXPORTER_SCRIPT = path.resolve(REPO_ROOT, "scripts/export-agents.mjs");

function withTempDir(fn) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "export-agents-test-"));
  try {
    return fn(tmpDir);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

test("parseAgentMarkdown extracts frontmatter metadata, tools, and body", () => {
  const sample = `---
name: sample-agent
description: Sample description
mainAgent: false
subagent: true
model: flash
tools:
  - read_file
  - run_command
---

# Role
Do sample work.
`;
  const parsed = parseAgentMarkdown(sample, "sample-agent.md");
  assert.equal(parsed.name, "sample-agent");
  assert.equal(parsed.description, "Sample description");
  assert.equal(parsed.mainAgent, false);
  assert.equal(parsed.subagent, true);
  assert.equal(parsed.model, "flash");
  assert.deepEqual(parsed.tools, ["read_file", "run_command"]);
  assert.match(parsed.body, /^# Role\nDo sample work\.$/);
});

test("parseExportArgs parses --target, --out, and defaults", () => {
  assert.equal(parseExportArgs([]).target, "all");
  assert.equal(parseExportArgs([]).outDir, ".");
  assert.deepEqual(
    {
      target: parseExportArgs(["--target=claude", "--out=/tmp/x"]).target,
      outDir: parseExportArgs(["--target=claude", "--out=/tmp/x"]).outDir,
    },
    { target: "claude", outDir: "/tmp/x" }
  );
  assert.deepEqual(
    {
      target: parseExportArgs(["--target", "cursor", "--out", "./dist"]).target,
      outDir: parseExportArgs(["--target", "cursor", "--out", "./dist"]).outDir,
    },
    { target: "cursor", outDir: "./dist" }
  );
});

test("exportAgents generates valid claude, cursor, and codex targets in temp dir", () => {
  const expectedAgentCount = fs
    .readdirSync(path.join(REPO_ROOT, "agents"))
    .filter((f) => f.endsWith(".md")).length;
  assert.ok(expectedAgentCount >= 11, `Expected >= 11 agents, got ${expectedAgentCount}`);

  // 1. Claude target
  withTempDir((tmpDir) => {
    const res = exportAgents({ repoRoot: REPO_ROOT, outDir: tmpDir, target: "claude" });
    assert.equal(res.agentCount, expectedAgentCount);
    assert.equal(res.writtenFiles.length, expectedAgentCount);

    const fullstackPath = path.join(tmpDir, ".claude", "agents", "fullstack-engineer.md");
    assert.ok(fs.existsSync(fullstackPath));
    const content = fs.readFileSync(fullstackPath, "utf8");
    assert.match(content, /^---\nname: fullstack-engineer\n/);
    assert.match(content, /tools: Read, Write, Edit, Bash/);
  });

  // 2. Cursor target
  withTempDir((tmpDir) => {
    const res = exportAgents({ repoRoot: REPO_ROOT, outDir: tmpDir, target: "cursor" });
    assert.equal(res.writtenFiles.length, expectedAgentCount + 2);

    const rulesPath = path.join(tmpDir, ".cursor", "rules", "antigravity-engineering-rules.mdc");
    assert.ok(fs.existsSync(rulesPath));
    const rulesContent = fs.readFileSync(rulesPath, "utf8");
    assert.match(rulesContent, /alwaysApply: true/);
    assert.match(rulesContent, /DB-First Mandatory/);

    const uiRulesPath = path.join(tmpDir, ".cursor", "rules", "antigravity-ui-standards.mdc");
    assert.ok(fs.existsSync(uiRulesPath));
    const uiRulesContent = fs.readFileSync(uiRulesPath, "utf8");
    assert.match(uiRulesContent, /alwaysApply: false/);
    assert.match(uiRulesContent, /# UI Standards/);

    const teamLeadRule = path.join(tmpDir, ".cursor", "rules", "agent-team-lead.mdc");
    assert.ok(fs.existsSync(teamLeadRule));
    const tlContent = fs.readFileSync(teamLeadRule, "utf8");
    assert.match(tlContent, /alwaysApply: false/);
    assert.match(tlContent, /# Agent: team-lead/);
  });

  // 3. Codex target
  withTempDir((tmpDir) => {
    const res = exportAgents({ repoRoot: REPO_ROOT, outDir: tmpDir, target: "codex" });
    assert.equal(res.writtenFiles.length, 1);

    const bundlePath = path.join(tmpDir, "AGENTS.md");
    assert.ok(fs.existsSync(bundlePath));
    const bundle = fs.readFileSync(bundlePath, "utf8");
    assert.match(bundle, /# SDLC Engineering Rules/);
    assert.match(bundle, /# UI Standards/);
    assert.match(bundle, /### `team-lead` \(Main Orchestrator\)/);
    assert.match(bundle, /### `fullstack-engineer` \(Subagent\)/);
  });

  // 4. CLI --target=all
  withTempDir((tmpDir) => {
    const cli = spawnSync(
      process.execPath,
      [EXPORTER_SCRIPT, "--target=all", `--out=${tmpDir}`],
      { encoding: "utf8" }
    );
    assert.equal(cli.status, 0, `Expected exit 0, got ${cli.status}\nSTDERR:\n${cli.stderr}`);
    assert.match(cli.stdout, /\[OK\] Exported/);
    assert.ok(fs.existsSync(path.join(tmpDir, ".claude", "agents", "team-lead.md")));
    assert.ok(fs.existsSync(path.join(tmpDir, ".cursor", "rules", "antigravity-engineering-rules.mdc")));
    assert.ok(fs.existsSync(path.join(tmpDir, "AGENTS.md")));
    assert.ok(fs.existsSync(path.join(tmpDir, ".kilo", "agent", "team-lead.md")));
  });

  // 5. Invalid target throws
  withTempDir((tmpDir) => {
    assert.throws(
      () => exportAgents({ repoRoot: REPO_ROOT, outDir: tmpDir, target: "invalid" }),
      /Invalid export target/
    );
  });
});

test("Kilo export isolates agents, skills, guardrail and optional Stack Packs", () => {
  withTempDir((tmpDir) => {
    const lite = exportAgents({ repoRoot: REPO_ROOT, outDir: tmpDir, target: "kilo", lite: true });
    assert.equal(lite.writtenFiles.filter((file) => file.includes(`${path.sep}agent${path.sep}`)).length, 7);
    assert.equal(fs.existsSync(path.join(tmpDir, "AGENTS.md")), false);
    assert.equal(fs.existsSync(path.join(tmpDir, ".kilo", "agent", "db-engineer.md")), false);
    const explorer = fs.readFileSync(path.join(tmpDir, ".kilo", "agent", "code-explorer.md"), "utf8");
    assert.match(explorer, /mode: subagent/);
    assert.match(explorer, /edit: deny/);
    assert.match(explorer, /bash: deny/);
    assert.doesNotMatch(explorer, /model: flash|commandExecutionPolicy: sandbox|~\/\.gemini/);
    assert.ok(fs.existsSync(path.join(tmpDir, ".kilo", "plugin", "sdlc-guardrails.js")));
    assert.ok(fs.existsSync(path.join(tmpDir, ".kilo", "skills", "db-sql-patterns", "SKILL.md")));
  });
  withTempDir((tmpDir) => {
    const result = exportAgents({ repoRoot: REPO_ROOT, outDir: tmpDir, target: "kilo", stacks: ["dotnet"] });
    assert.equal(result.writtenFiles.filter((file) => file.includes(`${path.sep}agent${path.sep}`)).length, 8);
    assert.ok(fs.existsSync(path.join(tmpDir, ".kilo", "agent", "dotnet-backend.md")));
    assert.equal(fs.existsSync(path.join(tmpDir, ".kilo", "agent", "db-engineer.md")), false);
    assert.throws(() => exportAgents({ repoRoot: REPO_ROOT, outDir: tmpDir, target: "kilo", stacks: ["unknown"] }), /Unknown Kilo Stack Pack/);
  });
});

test("exportAgents rejects invalid or path-traversal agent names in frontmatter", () => {
  withTempDir((fakeRepo) => {
    const agentsDir = path.join(fakeRepo, "agents");
    const rulesDir = path.join(fakeRepo, "plugins", "antigravity-sdlc", "rules");
    fs.mkdirSync(agentsDir, { recursive: true });
    fs.mkdirSync(rulesDir, { recursive: true });
    fs.writeFileSync(path.join(rulesDir, "ENGINEERING_RULES.md"), "# Rules\n", "utf8");
    fs.writeFileSync(
      path.join(agentsDir, "malicious.md"),
      "---\nname: ../evil\ndescription: traversal attempt\n---\n\n# Body\n",
      "utf8"
    );

    withTempDir((outDir) => {
      assert.throws(
        () => exportAgents({ repoRoot: fakeRepo, outDir, target: "all" }),
        /Invalid agent name '\.\.\/evil'/
      );
    });
  });
});

test("exportAgents remains backward-compatible when UI_STANDARDS.md is absent", () => {
  withTempDir((fakeRepo) => {
    const agentsDir = path.join(fakeRepo, "agents");
    const rulesDir = path.join(fakeRepo, "plugins", "antigravity-sdlc", "rules");
    fs.mkdirSync(agentsDir, { recursive: true });
    fs.mkdirSync(rulesDir, { recursive: true });
    fs.writeFileSync(path.join(rulesDir, "ENGINEERING_RULES.md"), "# SDLC Engineering Rules\n", "utf8");
    fs.writeFileSync(
      path.join(agentsDir, "sample-agent.md"),
      "---\nname: sample-agent\ndescription: Sample\n---\n\n# Role\nWork.\n",
      "utf8"
    );

    withTempDir((outDir) => {
      const cursorRes = exportAgents({ repoRoot: fakeRepo, outDir, target: "cursor" });
      assert.equal(cursorRes.writtenFiles.length, 2);
      assert.ok(fs.existsSync(path.join(outDir, ".cursor", "rules", "antigravity-engineering-rules.mdc")));
      assert.ok(!fs.existsSync(path.join(outDir, ".cursor", "rules", "antigravity-ui-standards.mdc")));

      const codexRes = exportAgents({ repoRoot: fakeRepo, outDir, target: "codex" });
      assert.equal(codexRes.writtenFiles.length, 1);
      const bundle = fs.readFileSync(path.join(outDir, "AGENTS.md"), "utf8");
      assert.match(bundle, /# SDLC Engineering Rules/);
      assert.doesNotMatch(bundle, /# UI Standards/);
    });
  });
});
