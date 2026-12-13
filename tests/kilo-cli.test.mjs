import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs, parseStacks, runKiloCli } from "../scripts/kilo-cli.mjs";

const source = JSON.parse(fs.readFileSync(new URL("../bundle.manifest.json", import.meta.url), "utf8"));
const manifest = ".kilo/bundle-manifest.json";

function fixture(fn) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kilo-cli-test-"));
  try { return fn(root); } finally { fs.rmSync(root, { recursive: true, force: true }); }
}

function file(root, relative, content) {
  const location = path.join(root, relative);
  fs.mkdirSync(path.dirname(location), { recursive: true });
  fs.writeFileSync(location, content);
  return location;
}

function fakeExporter({ target, outDir, stacks, lite }) {
  assert.equal(target, "kilo");
  for (const name of source.coreAgents) file(outDir, `.kilo/agent/${name}`, `${name} ${lite}\n`);
  for (const stack of stacks) file(outDir, `.kilo/agent/${source.stackPacks[stack]}`, `${stack}\n`);
  file(outDir, ".kilo/skills/example/SKILL.md", "# Skill\n");
  file(outDir, ".kilo/rules/ENGINEERING_RULES.md", "# Rules\n");
  file(outDir, ".kilo/plugin/sdlc.ts", "export const plugin = true;\n");
}

function run(root, action, opts = {}, exporter = fakeExporter) {
  return runKiloCli({ project: root, action, ...opts }, { exporter });
}

test("argument parsing and stack validation", () => {
  assert.equal(parseArgs(["install"]).project, process.cwd());
  assert.deepEqual(parseArgs(["install", "--project=/tmp/example", "--stacks", "db", "--lite"]), {
    action: "install", project: "/tmp/example", stacks: "db", lite: true,
  });
  assert.deepEqual(parseStacks("db,dotnet", source.stackPacks), ["dotnet", "db"]);
  assert.deepEqual(parseStacks("none", source.stackPacks), []);
  assert.deepEqual(parseStacks("all", source.stackPacks), Object.keys(source.stackPacks));
  assert.throws(() => parseStacks("db,unknown", source.stackPacks), /Invalid --stacks/);
  assert.throws(() => parseStacks("all,db", source.stackPacks), /Invalid --stacks/);
  assert.throws(() => parseArgs(["verify", "--lite"]), /does not accept/);
  assert.throws(() => parseArgs(["install", "--project"]), /requires a value/);
});

test("install is project-only and idempotent; verify and uninstall preserve user files", () => fixture((root) => {
  file(root, "AGENTS.md", "user agents");
  file(root, "kilo.json", "user config");
  file(root, ".kilo/agent/personal.md", "personal");
  run(root, "install", { lite: true });
  const first = fs.readFileSync(path.join(root, manifest), "utf8");
  assert.equal(Object.keys(JSON.parse(first).files).filter((s) => s.startsWith(".kilo/agent/")).length, 7);
  run(root, "install", { lite: true });
  assert.equal(fs.readFileSync(path.join(root, manifest), "utf8"), first);
  assert.match(run(root, "verify").message, /runtime guardrail smoke test still required/);
  const result = run(root, "uninstall");
  assert.deepEqual(result.conflicts, []);
  assert.equal(fs.existsSync(path.join(root, manifest)), false);
  assert.equal(fs.readFileSync(path.join(root, ".kilo/agent/personal.md"), "utf8"), "personal");
  assert.equal(fs.readFileSync(path.join(root, "AGENTS.md"), "utf8"), "user agents");
  assert.equal(fs.readFileSync(path.join(root, "kilo.json"), "utf8"), "user config");
}));

test("update retains selections and reconciles only owned files", () => fixture((root) => {
  run(root, "install", { stacks: "db,dotnet" });
  file(root, ".kilo/agent/personal.md", "mine");
  run(root, "update");
  let data = JSON.parse(fs.readFileSync(path.join(root, manifest), "utf8"));
  assert.deepEqual(data.stacks, ["dotnet", "db"]);
  assert.equal(data.lite, false);
  run(root, "update", { stacks: "none" });
  data = JSON.parse(fs.readFileSync(path.join(root, manifest), "utf8"));
  assert.deepEqual(data.stacks, []);
  assert.equal(fs.existsSync(path.join(root, ".kilo/agent/db-engineer.md")), false);
  assert.equal(fs.readFileSync(path.join(root, ".kilo/agent/personal.md"), "utf8"), "mine");
  run(root, "verify");
}));

test("selecting a Stack Pack when updating Lite enables the selected agent", () => fixture((root) => {
  run(root, "install", { lite: true });
  run(root, "update", { stacks: "db" });
  const data = JSON.parse(fs.readFileSync(path.join(root, manifest), "utf8"));
  assert.equal(data.lite, false);
  assert.deepEqual(data.stacks, ["db"]);
  assert.equal(fs.existsSync(path.join(root, ".kilo/agent/db-engineer.md")), true);
  assert.throws(() => run(root, "update", { lite: true }), /cannot be combined/);
}));

test("conflicting unowned destination prevents any install writes", () => fixture((root) => {
  file(root, ".kilo/plugin/sdlc.ts", "personal plugin");
  assert.throws(() => run(root, "install"), /Bundle conflict/);
  assert.equal(fs.readFileSync(path.join(root, ".kilo/plugin/sdlc.ts"), "utf8"), "personal plugin");
  assert.equal(fs.existsSync(path.join(root, manifest)), false);
  assert.equal(fs.existsSync(path.join(root, ".kilo/agent/team-lead.md")), false);
}));

test("modified owned files block update, verify detects drift, uninstall retains conflicts", () => fixture((root) => {
  run(root, "install");
  const modified = file(root, ".kilo/agent/team-lead.md", "user edits");
  const previous = fs.readFileSync(path.join(root, manifest), "utf8");
  assert.throws(() => run(root, "update", { stacks: "db" }), /Bundle conflict/);
  assert.equal(fs.readFileSync(path.join(root, manifest), "utf8"), previous);
  assert.equal(fs.existsSync(path.join(root, ".kilo/agent/db-engineer.md")), false);
  assert.throws(() => run(root, "verify"), /Verification failed/);
  const result = run(root, "uninstall");
  assert.deepEqual(result.conflicts, [".kilo/agent/team-lead.md"]);
  assert.equal(fs.readFileSync(modified, "utf8"), "user edits");
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(path.join(root, manifest), "utf8")).files), result.conflicts);
}));

test("missing owned files are detected by verify and safely restored by update", () => fixture((root) => {
  run(root, "install");
  const removed = path.join(root, ".kilo/agent/team-lead.md");
  fs.rmSync(removed);
  assert.throws(() => run(root, "verify"), /team-lead\.md/);
  run(root, "update");
  assert.equal(fs.existsSync(removed), true);
  run(root, "verify");
}));

test("pre-existing symlink and malicious ownership entries are rejected", () => fixture((root) => {
  const external = path.join(root, "external");
  fs.mkdirSync(external);
  file(root, "external/protected", "safe");
  try { fs.symlinkSync(external, path.join(root, ".kilo"), process.platform === "win32" ? "junction" : "dir"); }
  catch (error) { if (error.code === "EPERM") return; throw error; }
  assert.throws(() => run(root, "install"), /Unsafe or conflicting path/);
  assert.equal(fs.readFileSync(path.join(external, "protected"), "utf8"), "safe");
  fs.rmSync(path.join(root, ".kilo"));
  file(root, manifest, JSON.stringify({ schemaVersion: 1, bundleVersion: "2", lite: false, stacks: [], files: { ".kilo/../external/protected": "a".repeat(64) } }));
  assert.throws(() => run(root, "uninstall"), /Unsafe bundle path/);
  assert.equal(fs.readFileSync(path.join(external, "protected"), "utf8"), "safe");
}));

test("symlink at an output file is never followed or overwritten", () => fixture((root) => {
  const protectedFile = file(root, "protected.txt", "keep this");
  fs.mkdirSync(path.join(root, ".kilo/agent"), { recursive: true });
  try { fs.symlinkSync(protectedFile, path.join(root, ".kilo/agent/team-lead.md")); }
  catch (error) { if (error.code === "EPERM") return; throw error; }
  assert.throws(() => run(root, "install"), /Unsafe or conflicting path/);
  assert.equal(fs.readFileSync(protectedFile, "utf8"), "keep this");
  assert.equal(fs.existsSync(path.join(root, manifest)), false);
}));

test("export failures and invalid output never modify project", () => fixture((root) => {
  assert.throws(() => run(root, "install", {}, () => { throw new Error("export failed"); }), /export failed/);
  assert.throws(() => run(root, "install", {}, ({ outDir }) => { file(outDir, ".kilo/agent/test.md", "incomplete"); }), /missing bundle files or the Kilo plugin/);
  assert.equal(fs.existsSync(path.join(root, ".kilo")), false);
}));

test("production exporter installs a verifiable bundle in a temp project", () => fixture((root) => {
  const result = runKiloCli({ action: "install", project: root, lite: true });
  assert.equal(result.files > 7, true);
  assert.equal(fs.existsSync(path.join(root, ".kilo/plugin/sdlc-guardrails.js")), true);
  runKiloCli({ action: "verify", project: root });
  runKiloCli({ action: "uninstall", project: root });
  assert.equal(fs.existsSync(path.join(root, manifest)), false);
}));
