# Repository Agent Instructions (`antigravity-custom-agents`)

Repository-level engineering conventions for contributors and coding agents working inside `antigravity-custom-agents`.

## Architecture Overview

- `agents/` — 11 custom agent definitions (7 Core: `team-lead`, `pr-fixer`, `code-explorer`, `fullstack-engineer`, `devops-release`, `ui-prototyper`, `qa-auditor`; 4 Stack Packs: `dotnet-backend`, `webforms-legacy`, `frontend-mobile`, `db-engineer`).
- `plugins/antigravity-sdlc/` — Modular SDLC bundle (`plugin.json`, `hooks.json`, `hooks/sdlc-guardrails.mjs` + `hooks/lib/`, `rules/ENGINEERING_RULES.md` + on-demand `RATIO_PROFILES.md` / `TEAM_LEAD_OPTIONAL_GATES.md` / `UI_STANDARDS.md`, `scripts/verify-gate.{mjs,ps1}`, and 5 Core `skills/*/SKILL.md`).
- `plugins/rtk/` — Independent RTK token optimizer plugin (`plugin.json`, `hooks.json`, `rules/AGENTS.md`).
- `scripts/` — Unified Node.js lifecycle CLI (`cli.mjs`, including `agy-fast` guardrail bridge sync), cross-IDE exporter (`export-agents.mjs`), Kilo project-local CLI & bash guardrail (`kilo-cli.mjs`, `kilo-guardrail-plugin.js`), i18n SSOT (`i18n.catalog.json`, `i18n.{ps1,sh}`), and Windows SSH tunnel (`qdrant-tunnel.ps1`). Root `install/update/verify/uninstall.{ps1,sh}` are thin wrappers delegating to `scripts/cli.mjs`.
- `templates/` — Starter project/profile templates (`.antigravityignore`, `.gitignore`, `AGENTS.md`, `GEMINI.md`) and LF-locked `agy-fast.AGENTS.local.md` guardrail bridge.
- `mcp/` & `memory/` — Optional Central Memory MCP server (`central_memory_mcp.py`, `requirements.txt`) and global reference templates (`GLOBAL_RULES.md`, `ARCHITECTURE_NOTES.md`).
- `tests/` — Built-in Node.js test suite (`tests/*.test.mjs`) and Python unit/rule-drift suite (`tests/test_*.py`).
- `bundle.manifest.json` — Single Source of Truth (SSOT) manifest listing `coreAgents`, `stackPacks`, `legacyBundleAgents`, `legacyBundleSkills`, `sdlcFiles`, and `rtkFiles`.

## Mandatory Conventions

1. **Zero-Dependency Node.js ESM:** Never add `package.json` or `node_modules/`. Use Node 20+ built-in APIs only (`node:fs`, `node:path`, `node:test`, `node:assert`).
2. **`bundle.manifest.json` SSOT:** Update `bundle.manifest.json` whenever adding or removing agents, skills, rules, hooks, or plugin files; never duplicate file/agent arrays across scripts.
3. **Pure-ASCII UTF-8 LF for `scripts/i18n.catalog.json`:** Keep EN/ID keys in 1:1 parity, escape non-ASCII with `\uXXXX`, and preserve LF line endings.
4. **LF Line Endings:** All shell scripts (`*.sh`), `scripts/i18n.catalog.json`, `agents/*.md`, `AGENTS.md`, and `templates/*.md` must use LF (enforced by `.gitattributes`).
5. **Thin Kernel Size Budget:** `agents/team-lead.md` must stay `<= 10,000` bytes (enforced by `tests/test_central_memory_mcp.py`). Keep this root `AGENTS.md` `<= 4,096` bytes.
6. **Prevent `__pycache__` Pollution:** Always pass `-B` (`python -B`) when running Python tests locally or in CI.

## Verification & Maintenance Commands

```bash
# Node.js syntax checks
node --check scripts/cli.mjs
node --check scripts/export-agents.mjs
node --check scripts/kilo-cli.mjs
node --check scripts/kilo-guardrail-plugin.js
node --check plugins/antigravity-sdlc/hooks/sdlc-guardrails.mjs
node --check plugins/antigravity-sdlc/scripts/verify-gate.mjs

# Unit & E2E tests (cross-shell Node + Python without __pycache__)
node --test "tests/*.test.mjs"
python -B -m unittest discover -s tests -p "test_*.py" -v

# Clean local __pycache__ and dated Graphify snapshots (preserves active GRAPH_REPORT.md)
node scripts/cli.mjs clean-cache
```
