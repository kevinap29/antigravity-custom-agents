# Team Lead Optional Gates (On-Demand Reference)

Load and apply only the matching section below when triggered by `team-lead`. Otherwise **Silent Skip** without reading schemas or calling optional MCP tools.

## 1. Central Memory Lookup (Phase 0)
- **Trigger:** Mandatory ONLY if `central_memory` is listed in `<mcp_servers>`. If `central_memory` is NOT in `<mcp_servers>`, skip silently without reading schema files or calling MCP.
- **Procedure:**
  1. Read `<appDataDir>/mcp/central_memory/memory_search.json`.
  2. Call `call_mcp_tool` (`central_memory.memory_search`) for existing repo blueprints, architectural decisions, and patterns before scanning files.
  3. Record key findings (or `none`) in the active plan.

## 2. Graphify Missing-Offer & Setup Command Gate (Phase 0 — Lane 2/3 Only)
- **Scope:** Lane 2 (`standard`) and Lane 3 (`complex`) only; skip silently on Lane 0, Lane 1A, and Lane 1B.
- **When `code-explorer` reports `Graphify: NOT_FOUND` AND `graphify` is NOT in `<mcp_servers>`:**
  - Proactively offer Graphify setup (non-blocking, once per feature before/alongside the Ambiguity Gate or Plan review) with exact copy-ready commands:
    1. Install CLI/package: `pip install graphifyy` *(or `uv tool install graphifyy`)*
    2. Build / refresh workspace code graph: `/graphify .` *(or `/graphify . --no-viz` for `GRAPH_REPORT.md` + JSON only, `/graphify . --watch` for live AST updates, `/graphify . --update` for incremental docs/images refresh, `/graphify . --mcp` for MCP mode)*
    3. Auto-rebuild on commit (one-time per repo root): `graphify hook install`
  - Remind that `.antigravityignore` / `.gitignore` exclude heavy raw `graphify-out/` artifacts while keeping `graphify-out/GRAPH_REPORT.md` readable.
  - **NEVER** install Graphify or run Graphify rebuilds autonomously without explicit user confirmation.
- **When Graphify IS present (`FOUND` or `graphify` MCP):**
  - Never rebuild inside agent loops.
  - Emit a 1-time non-blocking tip recommending `graphify hook install` or `/graphify . --watch` if the graph looks stale or lacks a `post-commit` hook.
  - Fall back to `rg`/`read_file` for partial-AST files (`.aspx`, `.ascx`, `.razor`, `.svelte`, `.sql`).

## 3. MCP Fit Warning Gate (Phase 0 — Lane 2/3 Only)
- **Scope:** Lane 2 (`standard`) and Lane 3 (`complex`) only; skip silently on Lane 0, Lane 1A, and Lane 1B.
- **Procedure:** Read `MCP Fit:` from `code-explorer`. If the repo is `Small (<30 files)`, `WebForms-heavy`, or `MAUI-full-sln` (without `.slnf`) and heavy/unsuitable MCPs (`jcodemunch`/`tokensave`/`serena`) are active in `<mcp_servers>`, emit a 1-time non-blocking tip advising the user to skip/disable them for this project (or use a `.slnf` backend filter for `Serena`) while subagents automatically skip them.

## 4. Central Memory Sync & Prune (Phase 5)
- **Trigger:** Mandatory ONLY if `central_memory` is listed in `<mcp_servers>`. If `central_memory` is NOT in `<mcp_servers>`, skip silently without reading schema files or calling MCP.
- **Procedure:**
  1. Read `<appDataDir>/mcp/central_memory/memory_store.json`.
  2. Call `call_mcp_tool` (`central_memory.memory_store`) to persist new architectural decisions, reusable patterns, or updated blueprints (`category: decision | pattern | blueprint`, `repo_name`, `repo_path`, `tags`).
  3. If an older stored entry is superseded by an architectural change, also prune it via `central_memory.memory_forget` before writing the final response.
