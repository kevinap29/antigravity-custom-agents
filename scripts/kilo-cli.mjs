#!/usr/bin/env node

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { exportAgents } from "./export-agents.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MANIFEST = ".kilo/bundle-manifest.json";
const SHA256 = /^[a-f0-9]{64}$/;

function entry(location) {
  return fs.lstatSync(location, { throwIfNoEntry: false });
}

function safePath(root, relative, leaf = false) {
  const parts = relative.split("/");
  if (parts[0] !== ".kilo" || parts.some((part) => !part || part === "." || part === ".." || part.includes("\\")) ||
      (leaf && parts.length < 2)) {
    throw new Error(`Unsafe bundle path: ${relative}`);
  }
  let current = root;
  for (let i = 0; i < parts.length; i++) {
    current = path.join(current, parts[i]);
    const stat = entry(current);
    if (stat && (stat.isSymbolicLink() || (i < parts.length - 1 ? !stat.isDirectory() : leaf && !stat.isFile()))) {
      throw new Error(`Unsafe or conflicting path: ${current}`);
    }
  }
  return current;
}

function projectRoot(project) {
  const root = path.resolve(project);
  const stat = entry(root);
  if (!stat?.isDirectory() || stat.isSymbolicLink()) throw new Error(`Project must be a real directory: ${root}`);
  return root;
}

function checksum(data) {
  return createHash("sha256").update(data).digest("hex");
}

function catalog(repoRoot) {
  const data = JSON.parse(fs.readFileSync(path.join(repoRoot, "bundle.manifest.json"), "utf8"));
  if (typeof data.bundleVersion !== "string" || !data.stackPacks || typeof data.stackPacks !== "object") {
    throw new Error("Invalid source bundle.manifest.json");
  }
  return data;
}

export function parseStacks(value, available) {
  if (typeof value !== "string" || !value.trim()) throw new Error("--stacks requires a value");
  const names = Object.keys(available);
  const tokens = value.toLowerCase().split(",").map((s) => s.trim());
  if (tokens.length === 1 && tokens[0] === "all") return names;
  if (tokens.length === 1 && tokens[0] === "none") return [];
  if (tokens.some((s) => !s || !Object.hasOwn(available, s))) {
    throw new Error(`Invalid --stacks value: ${value}; expected ${names.join(", ")}, all, or none`);
  }
  return names.filter((s) => tokens.includes(s));
}

export function parseArgs(argv) {
  const [action, ...args] = argv;
  if (!["install", "update", "verify", "uninstall"].includes(action)) {
    throw new Error("Usage: kilo-cli.mjs <install|update|verify|uninstall> [--project PATH] [--stacks LIST] [--lite]");
  }
  const options = { action, project: process.cwd() };
  const seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const [flag, inline] = args[i].split(/=(.*)/s, 2);
    if (flag === "--lite" && inline === undefined) { options.lite = true; continue; }
    if (flag !== "--project" && flag !== "--stacks") throw new Error(`Unknown argument: ${args[i]}`);
    const value = inline ?? args[++i];
    if (!value || value.startsWith("--")) throw new Error(`${flag} requires a value`);
    if (seen.has(flag)) throw new Error(`Duplicate option: ${flag}`);
    seen.add(flag);
    options[flag.slice(2)] = value;
  }
  if ((action === "verify" || action === "uninstall") && (options.stacks !== undefined || options.lite !== undefined)) {
    throw new Error(`${action} does not accept --stacks or --lite`);
  }
  return options;
}

function readManifest(root, available) {
  const location = safePath(root, MANIFEST, true);
  if (!entry(location)) return null;
  if (!entry(location).isFile()) throw new Error(`Invalid ownership manifest: ${location}`);
  let data;
  try { data = JSON.parse(fs.readFileSync(location, "utf8")); } catch { throw new Error(`Invalid ownership manifest: ${location}`); }
  if (data?.schemaVersion !== 1 || typeof data.bundleVersion !== "string" || typeof data.lite !== "boolean" ||
      !Array.isArray(data.stacks) || data.stacks.some((s) => typeof s !== "string" || !Object.hasOwn(available, s)) ||
      !data.files || typeof data.files !== "object" || Array.isArray(data.files)) {
    throw new Error(`Invalid ownership manifest: ${location}`);
  }
  for (const [name, hash] of Object.entries(data.files)) {
    if (name === MANIFEST) throw new Error(`Invalid ownership entry: ${name}`);
    safePath(root, name, true);
    if (!SHA256.test(hash)) throw new Error(`Invalid ownership checksum: ${name}`);
  }
  return data;
}

function listGenerated(root) {
  const files = {};
  function visit(folder, relative) {
    for (const dirent of fs.readdirSync(folder, { withFileTypes: true })) {
      const name = `${relative}/${dirent.name}`;
      safePath(root, name, !dirent.isDirectory());
      if (dirent.isDirectory()) visit(path.join(folder, dirent.name), name);
      else if (dirent.isFile()) {
        if (name === MANIFEST) throw new Error("Exporter must not generate the ownership manifest");
        files[name] = fs.readFileSync(path.join(folder, dirent.name));
      } else throw new Error(`Exporter generated an unsupported entry: ${name}`);
    }
  }
  const kilo = safePath(root, ".kilo");
  if (!entry(kilo)?.isDirectory()) throw new Error("Exporter did not produce .kilo/");
  visit(kilo, ".kilo");
  if (!Object.keys(files).length || !Object.keys(files).some((s) => s.startsWith(".kilo/plugin/"))) {
    throw new Error("Exporter output is missing bundle files or the Kilo plugin");
  }
  return files;
}

function inspect(root, manifest, missingConflict = true) {
  const conflicts = [];
  for (const [name, hash] of Object.entries(manifest.files)) {
    const location = safePath(root, name, true);
    if (!entry(location) ? missingConflict : checksum(fs.readFileSync(location)) !== hash) conflicts.push(name);
  }
  return conflicts;
}

function writeAtomically(location, data) {
  const temp = `${location}.${process.pid}-${Math.random().toString(16).slice(2)}.tmp`;
  try {
    fs.writeFileSync(temp, data, { flag: "wx" });
    fs.renameSync(temp, location);
  } finally {
    if (entry(temp)) fs.rmSync(temp);
  }
}

function ensureParents(root, relative) {
  const parts = relative.split("/").slice(0, -1);
  for (let i = 1; i <= parts.length; i++) {
    const dir = safePath(root, parts.slice(0, i).join("/"));
    if (!entry(dir)) fs.mkdirSync(dir);
  }
}

function prune(root, names) {
  for (const name of names) {
    const parts = name.split("/").slice(0, -1);
    for (let i = parts.length; i >= 1; i--) {
      const dir = safePath(root, parts.slice(0, i).join("/"));
      if (!entry(dir)?.isDirectory() || fs.readdirSync(dir).length) break;
      fs.rmdirSync(dir);
    }
  }
}

export function runKiloCli(options, { exporter = exportAgents, repoRoot = REPO_ROOT } = {}) {
  const { action } = options;
  const root = projectRoot(options.project ?? process.cwd());
  const source = catalog(repoRoot);
  const current = readManifest(root, source.stackPacks);
  const manifestPath = safePath(root, MANIFEST, true);

  if (action === "verify") {
    if (!current) throw new Error(`No Kilo bundle installed in ${root}`);
    const conflicts = inspect(root, current);
    if (!Object.keys(current.files).some((s) => s.startsWith(".kilo/plugin/"))) conflicts.push(".kilo/plugin/");
    if (current.bundleVersion !== source.bundleVersion) conflicts.push("bundle version differs from source");
    for (const name of Object.keys(current.files)) {
      const file = safePath(root, name, true);
      if (entry(file) && /\.gemini\/|\.gemini\\/.test(fs.readFileSync(file, "utf8"))) conflicts.push(`${name} contains an Antigravity path`);
    }
    if (conflicts.length) throw new Error(`Verification failed: ${conflicts.join(", ")}`);
    return { action, project: root, files: Object.keys(current.files).length, message: "Checksums and plugin presence verified; runtime guardrail smoke test still required" };
  }

  if (action === "uninstall") {
    if (!current) throw new Error(`No Kilo bundle installed in ${root}`);
    const conflicts = inspect(root, current, false);
    const retained = Object.fromEntries(conflicts.map((name) => [name, current.files[name]]));
    const removed = Object.keys(current.files).filter((name) => !conflicts.includes(name));
    for (const name of removed) fs.rmSync(safePath(root, name, true));
    if (conflicts.length) writeAtomically(manifestPath, JSON.stringify({ ...current, files: retained }, null, 2) + "\n");
    else fs.rmSync(manifestPath);
    prune(root, [...removed, ...(!conflicts.length ? [MANIFEST] : [])]);
    return { action, project: root, removed, conflicts };
  }

  if (action !== "install" && action !== "update") throw new Error(`Unknown action: ${action}`);
  if (action === "update" && !current) throw new Error(`No Kilo bundle installed in ${root}`);
  const stacks = options.stacks === undefined ? (current?.stacks ?? []) :
    (Array.isArray(options.stacks) ? options.stacks : parseStacks(options.stacks, source.stackPacks));
  if (stacks.some((s) => !Object.hasOwn(source.stackPacks, s))) throw new Error(`Unknown stack pack: ${stacks}`);
  const lite = options.lite ?? (options.stacks === undefined ? current?.lite : false) ?? false;
  if (lite && stacks.length) throw new Error("--lite cannot be combined with selected Stack Packs");
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), "kilo-bundle-"));
  try {
    exporter({ target: "kilo", repoRoot, outDir: stage, stacks, lite });
    const generated = listGenerated(stage);
    const conflicts = current ? inspect(root, current, false) : [];
    for (const name of Object.keys(generated)) {
      const dest = safePath(root, name, true);
      if (entry(dest) && !Object.hasOwn(current?.files ?? {}, name)) conflicts.push(name);
    }
    if (conflicts.length) throw new Error(`Bundle conflict (no files changed): ${[...new Set(conflicts)].join(", ")}`);
    const next = {
      schemaVersion: 1, bundleVersion: source.bundleVersion, stacks, lite,
      files: Object.fromEntries(Object.entries(generated).map(([name, data]) => [name, checksum(data)])),
    };
    const old = {};
    const touched = [];
    const obsolete = Object.keys(current?.files ?? {}).filter((name) => !Object.hasOwn(generated, name));
    try {
      for (const [name, data] of Object.entries(generated)) {
        const dest = safePath(root, name, true);
        if (entry(dest) && checksum(fs.readFileSync(dest)) === next.files[name]) continue;
        old[name] = entry(dest) ? fs.readFileSync(dest) : null;
        ensureParents(root, name);
        writeAtomically(dest, data);
        touched.push(name);
      }
      for (const name of obsolete) {
        const dest = safePath(root, name, true);
        old[name] = entry(dest) ? fs.readFileSync(dest) : null;
        if (entry(dest)) fs.rmSync(dest);
        touched.push(name);
      }
      writeAtomically(manifestPath, JSON.stringify(next, null, 2) + "\n");
    } catch (error) {
      for (const name of touched.reverse()) {
        const dest = safePath(root, name, true);
        if (old[name] === null) { if (entry(dest)) fs.rmSync(dest); }
        else { ensureParents(root, name); writeAtomically(dest, old[name]); }
      }
      throw error;
    }
    prune(root, obsolete);
    return { action, project: root, files: Object.keys(generated).length, stacks, lite };
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}

const direct = typeof process.argv[1] === "string" && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (direct) {
  try {
    const options = parseArgs(process.argv.slice(2));
    console.log(`Kilo project: ${path.resolve(options.project)}`);
    const result = runKiloCli(options);
    console.log(JSON.stringify(result));
    if (result.conflicts?.length) process.exitCode = 1;
  } catch (error) {
    console.error(`[FAIL] ${error.message}`);
    process.exitCode = 1;
  }
}
