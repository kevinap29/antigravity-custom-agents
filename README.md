![Verify Repository](https://github.com/kevinap29/antigravity-custom-agents/actions/workflows/verify.yml/badge.svg)

# 🚀 Antigravity Custom Agents & Modular Plugins

🌐 **English** | [Bahasa Indonesia](README.id.md)

[![Antigravity Agent](https://img.shields.io/badge/Antigravity-Custom%20Agents-blueviolet?style=flat-square)](https://github.com/kevinap29/antigravity-custom-agents)
[![.NET](https://img.shields.io/badge/.NET-6--11%20%7C%20WebForms%20%7C%20MAUI-512BD4?style=flat-square&logo=dotnet)](https://dotnet.microsoft.com/)
[![SvelteKit](https://img.shields.io/badge/SvelteKit-TypeScript%20%2B%20Tailwind-FF3E00?style=flat-square&logo=svelte)](https://kit.svelte.dev/)
[![Database](https://img.shields.io/badge/Database-SQLite%20%7C%20SQL%20Server-003B57?style=flat-square&logo=sqlite)](https://www.sqlite.org/)
[![RTK](https://img.shields.io/badge/RTK-Token%20Optimizer-10B981?style=flat-square)](https://github.com/rtk-ai/rtk)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](LICENSE)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-Support-FF5E5B?logo=ko-fi&logoColor=white)](https://ko-fi.com/kevinap29)
[![Trakteer](https://img.shields.io/badge/Trakteer-Support%20Indonesia-BE1E2D)](https://trakteer.id/kevinap29)

Ready-to-use collection of **11 Custom Agents** (7 Core + 4 optional Stack Add-on packs), **2 Modular Plugins (`antigravity-sdlc` bundle + `rtk` Token Optimizer)**, **Deterministic Quality/Security Gate**, **Optional Central Memory MCP (Qdrant)**, **Cross-IDE Exporter**, and a **Slim Personal Developer Profile (`GEMINI.md`)** for **Antigravity / Gemini CLI**. Designed for full-stack SDLC workflows (.NET Core/CQRS, Legacy ASP.NET WebForms, SvelteKit, .NET MAUI Hybrid Blazor, SQLite/SQL Server, general ecosystems via `fullstack-engineer`, and Docker/Portainer/Harbor VPS).

---

## Kilo Code (Project-Local)

Run the separate Node.js installer from this bundle repository. Set `--project` to your target project's root; without it, the current directory is used and printed before writing. No global Kilo/Gemini config, provider, MCP, scanner, or credentials are installed.

```bash
node scripts/kilo-cli.mjs install --project=/path/to/project --lite
node scripts/kilo-cli.mjs install --project=/path/to/project --stacks=dotnet,db
node scripts/kilo-cli.mjs update --project=/path/to/project
node scripts/kilo-cli.mjs verify --project=/path/to/project
node scripts/kilo-cli.mjs uninstall --project=/path/to/project
```

Lite installs 7 core agents; `--stacks` accepts `dotnet`, `webforms`, `frontend-mobile`, and `db`. Start a **new Kilo session** in the target project and select `team-lead` or `pr-fixer` as the primary agent. Project-local `.kilo/agent/`, `.kilo/skills/`, `.kilo/rules/`, and `.kilo/plugin/` carry the bundle. Existing root `AGENTS.md`, `kilo.json`, and unrelated `.kilo/` files remain untouched; an old `AGENTS.md` containing all roles must be refactored separately because Kilo may still load it. `verify` checks files and ownership, **not** runtime guardrail enforcement. Runtime smoke tested with Kilo CLI **7.8.27** on Windows using `KILO_RUNTIME_SMOKE=1 node --test tests/kilo-runtime.test.mjs`; CI skips this opt-in test without authenticated Kilo. The bash guardrail only covers Kilo bash tool calls through the installed plugin, not external shells, third-party tools, or commands run outside Kilo. Validate the plugin in your Kilo version before relying on it.

---

## ⚡ 30-Second Quickstart

New here? Start with **Lite Core** (zero Python/Qdrant/external tools needed) or run the interactive installer to pick Stack Packs and optional add-ons:

```bash
# 1. Clone repository
git clone https://github.com/kevinap29/antigravity-custom-agents.git
cd antigravity-custom-agents
```

**Fastest start (Core Lite — stack-neutral, zero extra dependencies):**
```powershell
# Windows (PowerShell):
powershell -ExecutionPolicy Bypass -File .\install.ps1 -Lite
```
```bash
# macOS / Linux:
chmod +x install.sh && ./install.sh --lite
```

**Or interactive install (choose Stack Packs + optional RTK / Security / Central Memory):**
```powershell
# Windows (PowerShell):
powershell -ExecutionPolicy Bypass -File .\install.ps1
```
```bash
# macOS / Linux:
chmod +x install.sh && ./install.sh
```

**2. Open a fresh chat in Antigravity / Gemini CLI and type:**
- **Quick fix or clear task (skips extra pauses):** `@team-lead express: Fix <bug/feature> in <file or module>`
- **Standard feature (auto-lanes + auto `30-70` delegation):** `@team-lead Build <feature> with <requirements>`
- **PR review comments:** `@pr-fixer <paste review comments>`

> **No extra setup required on Day 1:** Central Memory, Graphify, RTK, and extra code-nav MCPs **auto-skip silently** when absent. You can add Stack Packs or add-ons anytime later via `.\update.ps1` / `bash update.sh` (see [Automated Installation](#-automated-installation--modular-core--add-ons) & [CHEATSHEET.md](CHEATSHEET.md)).
>
> **Note:** If installing from a `.zip` archive, extract it first and run `install.ps1` (Windows) or `./install.sh` (macOS/Linux) inside the extracted folder.

---

## ✨ Key Features (v2.4 Modular Plugin Bundle)

- **11 Structured Custom Agents (7 Core + 4 Stack Packs):** 2 Main Agents (`team-lead` & `pr-fixer`), 5 Core Subagents (including read-only `code-explorer` on `flash` and convention-driven generalist `fullstack-engineer`), plus 4 optional Stack Add-on Specialists (`dotnet-backend`, `webforms-legacy`, `frontend-mobile`, `db-engineer`).
- **Modular `antigravity-sdlc` Plugin (`plugins/antigravity-sdlc/`):**
  - **Bundled 5 Core Domain Skills (`skills/`):** Reusable stack-footgun patterns (`dotnet-webforms-patterns`, `frontend-mobile-patterns`, `portainer-harbor-deploy`, `dotnet-cqrs-patterns`, `db-sql-patterns`) always kept in Core so `fullstack-engineer` retains guardrails even when specialist add-ons are not installed.
  - **Auto-Updated Engineering Rules (`rules/ENGINEERING_RULES.md`) & On-Demand References (`UI_STANDARDS.md`, `RATIO_PROFILES.md`, `TEAM_LEAD_OPTIONAL_GATES.md`):** Global guardrails (DB-first, Git branching, DRY/KISS, Zero Regression, Doc Sync, PowerShell & RTK) live in `ENGINEERING_RULES.md`, while UI/dropdown & AV/EDR-safe mock data standards (`UI_STANDARDS.md`), delegation ratio pushback rules (`RATIO_PROFILES.md`), and Phase 0/5 optional gates live in focused on-demand files so `update` refreshes them cleanly without bloating `GEMINI.md` or `team-lead`.
  - **Deterministic `PreToolUse` Guardrails (`hooks/sdlc-guardrails.mjs`):** Zero-dependency Node.js hook that blocks `git push` to `main`/`master`/`develop`, direct DB CLIs (`sqlcmd`, `sqlite3`, `psql`, `mysql`), and EF Core Code-First migrations (`dotnet ef migrations` / `dotnet ef database update`), with optional fail-closed per-repo opt-out via `.antigravity-sdlc.json` or `AGENTS.md` (git/destructive safety remains non-overridable). Auto-disables safely if `node` is not installed.
- **Independent RTK Plugin (`plugins/rtk/`):** Standalone 3rd-party token optimizer hook (`rtk hook antigravity`) kept separate so it can be toggled or updated independently.
- **SDLC v1.5+ Architecture (`team-lead`, `code-explorer`, `ui-prototyper`, `frontend-mobile`, `qa-auditor`):**
  - **3-Lane Complexity Matrix & Delegation Ratio Profiles (`100-0` / `50-50` / `30-70`):** `Lane 1 (Direct)` (pure docs or single-file micro fix `< 30` lines, non-DB/DTO/Auth) defaults to `Direct (100-0)` (skip plan, explorer & handover tables); `Lane 2 (Small)` (`2–3` files `<= 100` lines, non-DB/DTO/Auth) defaults to `50-50` (`Model: inherit` + `verify-gate.mjs`); and `Lane 3 (Full SDLC)` (standard/complex features, DB/DTO/Auth/Security, or multi-stack work) defaults to `30-70` (offloads Phase 0 discovery to read-only `code-explorer` on `Model: flash` so `team-lead` stays a thin kernel). Explicit ratio requests trigger on-demand `RATIO_PROFILES.md` with its **Ratio Sanity-Check & Pushback Gate**.
  - **Contract Freeze Gate:** Parallel execution is only allowed after Phase 0 DTO contracts are finalized & pass the Ambiguity Gate, capped at **max 2 parallel subagents**.
  - **Conditional Prototype Fidelity & Package Alignment:** Phase 1 remains optional (skipped for backend-only/minor tasks). When a prototype is created (`_prototypes/<feature-slug>.html`), `ui-prototyper` aligns with the project's CSS/icon/chart packages + *Component Mapping Note*, followed by a *Prototype Approval Gate*, 1:1 conversion by `frontend-mobile`, and *Prototype Parity Audit* by `qa-auditor`.
  - **Progressive Model Escalation:** If `qa-auditor` emits `[CRITICAL][ESCALATE_MODEL]` or a `flash` subagent fails on iteration 2+, Team Lead spawns a new subagent with a higher model tier (`flash` → `inherit` → `pro`).
- **Deterministic Quality & Security Gate (`plugins/antigravity-sdlc/scripts/verify-gate.mjs` + `verify-gate.ps1` wrapper):** Cross-platform Node.js single-source-of-truth gate auto-detecting `.NET` (Core/6–11 `.sln`/`.slnx`, MAUI Blazor + unit tests, Legacy `.NET Framework` via `MSBuild`), `Node/SvelteKit` (monorepo-aware `npm run check`/`build`/`test` with Vitest detection), `Python` (`pytest`), plus static security scanners (`gitleaks`, `trivy`, and `semgrep` on Unix/macOS) alongside `[CRITICAL]` Windows & prototype AV/EDR false-positive guardrails across QA, `.NET`, DevOps, and UI agents. Bundled inside `antigravity-sdlc` for sandboxed QA agents and mirrored to `~/.gemini/scripts/` by the installer for CLI convenience.
- **Optional Central Memory MCP (`mcp/central_memory_mcp.py` + Qdrant):** Cross-session semantic memory (`BAAI/bge-small-en-v1.5` local CPU embeddings via `fastembed` + 3 Qdrant modes: Local Embedded / Localhost Server / Remote VPS, structural `blueprint_fingerprint` staleness check with `git_tree_hash` fallback), plus an optional auto-reconnecting SSH tunnel for restricted/office networks.
- **Optional Graphify & `agy-fast` Code-Navigation (`team-lead`, `code-explorer`, `qa-auditor`, `pr-fixer`, `fullstack-engineer`, `dotnet-backend`, `frontend-mobile`):** Zero-overhead intra-repo structural map for `Lane 3 (Full SDLC)` tasks via `Graphify` (`code-explorer` reads `GRAPH_REPORT.md` / reports `Graphify: NOT_FOUND` when missing, prompting `team-lead` to offer copy-ready setup & anti-stale commands `pip install graphifyy`, `/graphify .`, `/graphify . --watch`, `/graphify . --update`, and `graphify hook install`, while `templates/.antigravityignore` excludes heavy raw artifacts), paired with optional **`agy-fast`** plugin batching (`batch_search`, `quick_outline`, `read_slices`, `apply_edits`, `run_checks` with `<= 8.8 KB` inline cap, **Silent Skip** when absent, and auto-synced `AGENTS.local.md` SDLC guardrail bridge via `install`/`update`).
- **Modular Installer (Core + 3 Add-ons + OS/Env Preflight Check):** Auto-detects OS & installed tools (e.g., automatically skips `semgrep` on Windows, checks `node` for guardrails), auto-migrates legacy `config/skills/` bundle folders, and persists Add-on selections in `~/.gemini/.addons.json` for `update` & `verify`.
- **Token-Efficient English Prompts + Slim Personal Profile (`GEMINI.md`):** All `agents/*.md`, `plugins/antigravity-sdlc/skills/*/SKILL.md`, and `ENGINEERING_RULES.md` are written in concise bullet-style English, while `GEMINI.md` stays lightweight (only your Tech Stack, Response Language `-ResponseLanguage`/`--response-language`, and Tone).

---

## 📦 Repository Structure

```text
antigravity-custom-agents/
├── agents/                     # 11 custom agent definitions (.md, token-efficient English)
│   ├── team-lead.md            # Main Agent: SDLC Architect, Ratio/Express Gate & Orchestrator
│   ├── pr-fixer.md             # Main Agent: PR / AI code review auto-fixer
│   ├── code-explorer.md        # Core Subagent: Read-only Phase 0 discovery (flash)
│   ├── fullstack-engineer.md   # Core Subagent: Convention-driven generalist + on-demand SKILL.md
│   ├── dotnet-backend.md       # Stack Pack (dotnet): C# / .NET Core / CQRS backend
│   ├── webforms-legacy.md      # Stack Pack (webforms): Legacy .NET Framework / ASP.NET WebForms
│   ├── frontend-mobile.md      # Stack Pack (frontend-mobile): SvelteKit & .NET MAUI Hybrid Blazor
│   ├── db-engineer.md          # Stack Pack (db): SQLite (WAL) & SQL Server (T-SQL)
│   ├── devops-release.md       # Core Subagent: Git, CI/CD, Docker/Portainer/Harbor, VPS
│   ├── ui-prototyper.md        # Core Subagent: Standalone HTML prototyping + Package Alignment
│   └── qa-auditor.md           # Core Subagent: Code quality, build, security & parity auditor
├── plugins/                    # 2 independent Antigravity plugins
│   ├── antigravity-sdlc/       # Modular SDLC bundle (skills, rules, PreToolUse guardrails)
│   │   ├── plugin.json         # Plugin metadata (v2.5.0)
│   │   ├── hooks.json          # PreToolUse guardrail hook config (auto-resolved on install)
│   │   ├── hooks/
│   │   │   ├── sdlc-guardrails.mjs # Guardrail entrypoint (+ SDLC_GUARDRAIL_FAIL_CLOSED=1)
│   │   │   └── lib/            # Modular parser, config presets, git/db/wipe rules
│   │   ├── rules/
│   │   │   ├── ENGINEERING_RULES.md # Static global engineering guardrails (auto-updated)
│   │   │   ├── RATIO_PROFILES.md    # On-demand delegation ratio profiles & Pushback Gate
│   │   │   ├── TEAM_LEAD_OPTIONAL_GATES.md # On-demand Graphify, Preset, Stack-Pack & Memory gates
│   │   │   └── UI_STANDARDS.md      # Single Source of Truth for Pragmatic KISS dropdowns, UX & DOM safety
│   │   ├── scripts/
│   │   │   ├── verify-gate.mjs # Cross-platform deterministic build/test + security gate
│   │   │   └── verify-gate.ps1 # Backward-compatible PowerShell wrapper for verify-gate.mjs
│   │   └── skills/             # 5 bundled Core domain skills
│   │       ├── dotnet-webforms-patterns/SKILL.md
│   │       ├── frontend-mobile-patterns/SKILL.md
│   │       ├── portainer-harbor-deploy/SKILL.md
│   │       ├── dotnet-cqrs-patterns/SKILL.md
│   │       └── db-sql-patterns/SKILL.md
│   └── rtk/                    # Independent RTK token optimizer plugin
│       ├── plugin.json         # RTK plugin metadata
│       ├── hooks.json          # PreToolUse hook (rtk hook antigravity)
│       └── rules/AGENTS.md     # RTK usage & output recovery rules
├── scripts/                    # Unified CLI, i18n SSOT, Cross-IDE/Kilo Exporter & SSH Tunnel
│   ├── cli.mjs                 # Unified Node.js lifecycle CLI (--lite, --stacks, --add-stacks, agy-fast sync)
│   ├── export-agents.mjs       # Cross-IDE exporter (Claude Code, Cursor, Codex AGENTS.md, Kilo Code)
│   ├── kilo-cli.mjs            # Project-local Kilo Code bundle installer/verifier/uninstaller
│   ├── kilo-guardrail-plugin.js# Native Kilo tool.execute.before bash guardrail plugin
│   ├── i18n.catalog.json       # Canonical EN/ID message catalog (Single Source of Truth)
│   ├── i18n.ps1                # PowerShell i18n loader & resolver
│   ├── i18n.sh                 # Bash 3.2+ i18n loader & resolver
│   └── qdrant-tunnel.ps1       # Auto-reconnecting SSH tunnel (env/param-based)
├── tests/                      # Automated unit & rule-drift tests (node --test + unittest)
│   ├── sdlc-guardrails.test.mjs # Guardrail hook, preset & fail-closed regression tests
│   ├── verify-gate.test.mjs     # Monorepo, extra stacks, custom commands & plan-hygiene tests
│   ├── i18n-cli.test.mjs        # CLI i18n catalog EN/ID parity & headless E2E tests
│   ├── cli.test.mjs             # Unified CLI --lite / --stacks / --add-stacks & agy-fast bridge tests
│   ├── export-agents.test.mjs   # Cross-IDE & Kilo exporter unit/CLI tests
│   ├── kilo-cli.test.mjs        # Project-local Kilo CLI lifecycle & rollback tests
│   ├── kilo-guardrail.test.mjs  # Kilo bash guardrail regression tests
│   ├── kilo-runtime.test.mjs    # Opt-in Kilo CLI runtime smoke test (KILO_RUNTIME_SMOKE=1)
│   └── test_central_memory_mcp.py # Central Memory MCP + rule/agent consistency tests
├── mcp/                        # Central Memory MCP Server (Optional)
│   ├── central_memory_mcp.py   # Qdrant + fastembed MCP (structural blueprint staleness check)
│   └── requirements.txt        # Python dependencies (qdrant-client[fastembed], fastmcp)
├── memory/                     # Global rules & architecture notes reference (Optional)
│   ├── GLOBAL_RULES.md
│   └── ARCHITECTURE_NOTES.md
├── templates/                  # Starter templates (project & personal profile)
│   ├── .antigravityignore      # Token-saving ignore rules (bin/, obj/, node_modules/, etc.)
│   ├── .gitignore              # Starter .gitignore (.gemini/plans/, graphify-out/, build dirs)
│   ├── AGENTS.md               # Project conventions & build/test template
│   ├── GEMINI.md               # Slim Personal Developer Profile template (installed to ~/.gemini/)
│   └── agy-fast.AGENTS.local.md# Managed SDLC guardrail bridge for optional agy-fast plugin
├── bundle.manifest.json        # SSOT bundle manifest (v2.5.0 agents, stack packs, plugin files)
├── AGENTS.md                   # Repo engineering conventions & verification commands (<= 4 KB)
├── CHANGELOG.md                # Release history (Keep a Changelog)
├── CHEATSHEET.md / .id.md      # Real-world prompt examples (English & Bahasa Indonesia)
├── mcp_config.example.json     # Example MCP config (context7, central_memory, central_memory_local)
├── install.ps1                 # Modular Windows Installer (Core + Add-ons + Env Check)
├── install.sh                  # Modular Linux / macOS Installer (Core + Add-ons + Env Check)
├── verify.ps1 / verify.sh      # Health-check for installed Core & Add-ons
├── update.ps1 / update.sh      # Sync & update bundle respecting ~/.gemini/.addons.json
├── uninstall.ps1 / uninstall.sh# Safe rollback removing only bundle components
├── LICENSE                     # MIT License
├── .gitignore
└── README.md / README.id.md    # Bilingual documentation (English & Bahasa Indonesia)
```

### Custom Agents Overview (11 Agents: 7 Core + 4 Stack Packs)

| Agent | Role | Primary Responsibility |
| :--- | :--- | :--- |
| `team-lead` | **Main Agent (Core)** | Thin kernel for isolated per-feature planning, 3-Lane Matrix, `express` mode, Delegation Ratio defaults (`100-0` / `50-50` / `30-70`) + on-demand `RATIO_PROFILES.md`, Graphify/Preset/Stack-Pack offers, Contract Freeze Gate, and Progressive Model Escalation. |
| `pr-fixer` | **Main Agent (Core)** | Quota-efficient single-agent executor for PR / AI code review comments with minimal-diff fixes and copy-ready markdown replies. |
| `code-explorer` | Subagent (Core) | Strictly read-only Phase 0 discovery (`flash`) for stack detection, Graphify check, `Repo Preset Fit`, `Recommended Stack Pack`, target files, DRY helpers, and compact handover (`<= 60` lines). |
| `fullstack-engineer` | Subagent (Core) | Slim convention-driven generalist following repo `AGENTS.md`, `context7` docs, and on-demand Core `SKILL.md` guardrails (handles general stacks or acts as in-session fallback when specialist add-ons aren't installed). |
| `dotnet-backend` | Subagent (`dotnet` Pack) | C#, .NET Core / .NET 6–11, ASP.NET Core, Vertical Slice Architecture, CQRS, custom mediator, LINQ/EF Core, and `ISqliteConnectionFactory` / Dapper. |
| `webforms-legacy` | Subagent (`webforms` Pack) | Zero-regression maintenance & features for legacy .NET Framework 4.x and ASP.NET WebForms (`.aspx`, `.ascx`, `.aspx.cs`, `.designer.cs`, `Web.config`, EF6/ADO.NET). |
| `frontend-mobile` | Subagent (`frontend-mobile` Pack) | SvelteKit (UI, routing, server routes, Tailwind) and .NET MAUI Hybrid Blazor (Android/Desktop) with 1:1 Prototype Fidelity. |
| `db-engineer` | Subagent (`db` Pack) | DB-first SQL schemas, idempotent migrations, indexing, SQLite (WAL mode, batch SQL), and SQL Server (T-SQL, stored procedures). |
| `devops-release` | Subagent (Core) | Git workflows, GitHub Actions CI/CD, Dockerfile & Portainer Stacks, Harbor registry, `systemd`, `cloudflared` on Ubuntu VPS, and `.NET MAUI Hybrid Blazor` CI/CD. |
| `ui-prototyper` | Subagent (Core) | Interactive standalone HTML prototypes aligned with the project's CSS framework, icon library, and chart library. |
| `qa-auditor` | Subagent (Core) | Read-only quality & security audit (plus lightweight `flash` tier on small non-auth/non-DB Lane 3 diffs), deterministic gate (`verify-gate.mjs`), API contract sync, `UI_STANDARDS.md` & Prototype Parity, DRY, Zero Regression, and Doc Sync. |

### Included Plugins (2 Modular Plugins)

1. **`plugins/antigravity-sdlc/` (SDLC Bundle — v2.5.0):**
   - **Bundled Core Skills (`skills/` — 5 Skills):**
     - **`dotnet-webforms-patterns`**: Legacy .NET Framework 4.x / ASP.NET WebForms patterns & static verification (non-SDK `.csproj`, `.designer.cs` sync, EF6/LINQ/ADO.NET).
     - **`frontend-mobile-patterns`**: SvelteKit (Svelte 4 vs Svelte 5 runes) and .NET MAUI Hybrid Blazor (lifecycle, `BlazorWebView`, JS Interop, Windows target builds).
     - **`portainer-harbor-deploy`**: RAM-efficient Docker/Portainer Stack SOP on Ubuntu VPS and GitHub Actions workflows pushing to Harbor private registry.
     - **`dotnet-cqrs-patterns`**: Core .NET 6–11 / CQRS / EF Core / DB-first / `CancellationToken` / SOLID footgun guardrails for `fullstack-engineer` fallback.
     - **`db-sql-patterns`**: Core DB-first idempotent `.sql`, SQLite WAL, and SQL Server T-SQL (`XACT_ABORT`, covering indexes) footgun guardrails for `fullstack-engineer` fallback.
   - **Engineering Rules & On-Demand References (`rules/`):** `ENGINEERING_RULES.md` holds global guardrails (DB-first, Git branching, DRY/KISS, Zero Regression, Doc Sync, PowerShell & RTK); `UI_STANDARDS.md` is the UI/dropdown SSOT (Pragmatic KISS tiers, `dropdownPolicy` opt-out, third-party UI kit fallback); `RATIO_PROFILES.md` holds ratio pushback rules; `TEAM_LEAD_OPTIONAL_GATES.md` holds Phase 0/5 optional gates. Updated automatically without touching your personal `GEMINI.md`.
   - **Deterministic `PreToolUse` Guardrails (`hooks/sdlc-guardrails.mjs`):** Zero-dependency Node.js hook blocking `git push` to `main`/`master`/`develop`, direct DB CLI invocations (`sqlcmd`, `sqlite3`, `psql`, `mysql`), and EF Core Code-First migrations (`dotnet ef migrations` / `dotnet ef database update`). Requires `node`; if unavailable, the installer safely sets `"enabled": false`.
2. **`plugins/rtk/` (RTK Token Optimizer — Independent):**
   - Provides `plugin.json`, `hooks.json`, and `rules/AGENTS.md` for transparent `PreToolUse` command rewriting (`rtk hook antigravity`) to condense verbose terminal output and save AI tokens.

> **Prerequisite for RTK:** Install the **`rtk`** CLI binary for full hook compression:
> - **Windows (`winget`):**
>   ```powershell
>   winget install --id rtk-ai.rtk -e
>   ```
>   *(Or pass `-InstallRtk` to `install.ps1`.)*
> - **Linux / macOS:**
>   - Homebrew: `brew install rtk`
>   - Cargo (Rust): `cargo install --git https://github.com/rtk-ai/rtk`
>   - Release binary: `https://github.com/rtk-ai/rtk/releases`

---

## 🚀 Automated Installation — Modular (Core + Add-ons)

The v2.0+ installer splits setup into **Core** (mandatory: `agents/`, `plugins/antigravity-sdlc/` including `scripts/verify-gate.mjs` & `verify-gate.ps1`, `plugins/rtk/`, `templates/GEMINI.md`) and **3 Optional Add-ons** with an automatic **OS/Environment Preflight Check**:
- **Add-on A (Security Scanners):** `gitleaks` & `trivy` (via `winget` on Windows; `semgrep` is automatically skipped on Windows due to lack of native support, and offered on Linux/macOS).
- **Add-on B (Central Memory MCP / Qdrant — 3 Modes):** Copies `mcp/` & `memory/`, checks Python 3 first, offers `.venv` + `requirements.txt` setup, and lets you choose from 3 Qdrant modes:
  - **`Local` (Embedded — Default):** Zero-setup, no VPS/Docker/service required; stores vectors in `~/.gemini/memory/qdrant_local` via `QDRANT_LOCAL_PATH` (automatically skips Add-on C).
  - **`Localhost` (Native Server `127.0.0.1:6333`):** Downloads the pinned official Qdrant release binary (`v1.21.0`, optional `ANTIGRAVITY_QDRANT_VERSION` / `ANTIGRAVITY_QDRANT_SHA256` overrides) with fail-closed SHA-256 verification to `~/.gemini/bin/` + `qdrant-config.yaml` for multi-session access & local Web Dashboard without Docker (automatically skips Add-on C).
  - **`Remote` (VPS):** Uses `QDRANT_URL` + `QDRANT_API_KEY` (offers Add-on C SSH Tunnel on Windows).
- **Add-on C (Qdrant SSH Tunnel Auto-Start — Windows Only, `Remote` Mode):** Copies `scripts/qdrant-tunnel.ps1` for restricted/office networks.

Selections (`uiLanguage`, `centralMemory`, `qdrantMode`, `sshTunnel`, `responseLanguage`) are persisted in `~/.gemini/.addons.json` so `update`, `verify`, and `uninstall` automatically reuse your chosen CLI language and selected add-ons.

### Windows (PowerShell)

```powershell
# Interactive mode (prompts CLI language en/id first, then AI response language, Add-ons A/B/C & Qdrant mode):
powershell -ExecutionPolicy Bypass -File .\install.ps1

# Non-interactive with Indonesian CLI output & Central Memory Local Embedded (no VPS):
powershell -ExecutionPolicy Bypass -File .\install.ps1 -UiLanguage id -GeminiMdMode Skip -ResponseLanguage "English" -WithSecurityTools -WithMemory -QdrantMode Local

# Non-interactive with Central Memory Remote VPS + SSH Tunnel:
powershell -ExecutionPolicy Bypass -File .\install.ps1 -GeminiMdMode Skip -ResponseLanguage "English" -WithSecurityTools -WithMemory -QdrantMode Remote -WithTunnel
```

> **Windows Parameters (`install.ps1`, plus `-UiLanguage` on `update.ps1`/`verify.ps1`/`uninstall.ps1`):**
> - `-UiLanguage en|id` (CLI output/prompt language; interactive installs prompt `[1] English (Default) | [2] Bahasa Indonesia` before Preflight, non-interactive defaults to `en`; independent of `-ResponseLanguage`)
> - `-GeminiMdMode Prompt|Overwrite|Merge|Skip`
> - `-ResponseLanguage <Language>` (agent response language in `GEMINI.md`; default: `English`, interactive offers `English`, `Bahasa Indonesia`, or `Custom`)
> - `-InstallRtk` (install `rtk` CLI via `winget`)
> - `-WithSecurityTools` (install `gitleaks` & `trivy` via `winget`; `semgrep` is auto-skipped on Windows)
> - `-WithMemory` (install Central Memory MCP + `memory/*.md` + optional `.venv`)
> - `-QdrantMode Local|Localhost|Remote` (default: `Local` when `-WithMemory` is set)
> - `-WithTunnel` (install Windows Qdrant SSH Tunnel scripts; `Remote` mode only)

### Linux / macOS (Bash)

```bash
chmod +x install.sh
# Interactive mode (prompts CLI language en/id before Preflight):
bash install.sh

# Non-interactive with Add-ons (Local Embedded / Localhost / Remote):
bash install.sh --ui-language=en --gemini-mode=skip --response-language="English" --with-security-tools --with-memory --qdrant-mode=local
```

> **Unix/macOS Parameters (`install.sh`, plus `--ui-language=en|id` on `update.sh`/`verify.sh`/`uninstall.sh`):** `--ui-language=en|id` (CLI output language; defaults to `en` in non-interactive mode), `--gemini-mode=prompt|overwrite|merge|skip`, `--response-language=<lang>` (default: `English`), `--with-security-tools`, `--with-memory`, `--qdrant-mode=local|localhost|remote`.

---

## 📋 Windows Prerequisites & Advanced Setup (Optional)

### 1. Local Security Scanners (Deterministic Gate)
```powershell
winget install Gitleaks.Gitleaks
winget install AquaSecurity.Trivy
```
*(If not installed, `verify-gate.mjs` / `verify-gate.ps1` runs safely and skips unavailable scanners.)*

### 2. Central Memory MCP (Python 3.13 + Qdrant)
1. Ensure **Python 3.13** (or 3.10+) is installed, then create a virtual environment at `%USERPROFILE%\.gemini\mcp\.venv`:
   ```powershell
   python -m venv "$env:USERPROFILE\.gemini\mcp\.venv"
   & "$env:USERPROFILE\.gemini\mcp\.venv\Scripts\pip.exe" install -r "$env:USERPROFILE\.gemini\mcp\requirements.txt"
   ```
2. Copy the matching entry from `mcp_config.example.json` into `%USERPROFILE%\.gemini\antigravity\mcp_config.json`:
   - **`Local` (Embedded, no VPS):** use `central_memory_local` (set `QDRANT_LOCAL_PATH` to `<USER_HOME>/.gemini/memory/qdrant_local`, no `QDRANT_URL`/`QDRANT_API_KEY`).
   - **`Localhost` (Native Server):** use `central_memory` with `QDRANT_URL=http://127.0.0.1:6333` (start `~/.gemini/bin/qdrant(.exe) --config-path ~/.gemini/bin/qdrant-config.yaml`).
   - **`Remote` (VPS):** use `central_memory` and replace `<USER_HOME>`, `<QDRANT_URL>`, and `<QDRANT_API_KEY>`.
3. **Single Source of Truth for Rules:** `plugins/antigravity-sdlc/rules/ENGINEERING_RULES.md` is the canonical engineering ruleset; `central_memory_mcp.py` (`memory_get_rules`) reads it first, and installing Add-on B automatically syncs it into `~/.gemini/memory/GLOBAL_RULES.md` for external readers.

#### Central Memory Operations, Troubleshooting & Smoke Test
- **Schema Cache & Session Snapshot:** Antigravity caches MCP tool schemas at `~/.gemini/antigravity/mcp/central_memory/*.json` and freezes `<mcp_servers>` per chat session. After editing `mcp_config.json`, starting Qdrant, or opening the SSH tunnel, **restart Antigravity or open a new chat session** so schemas and server connectivity refresh.
- **Phase 0 Lookup & Phase 5 Sync:** In multi-file tasks, `team-lead` runs `memory_search` in Phase 0 (inspecting `blueprint_fingerprint` and `stale: false` to avoid re-scanning unchanged repos) and persists updated decisions or removes obsolete entries via `memory_store` / `memory_forget` in Phase 5.
- **Quick Smoke Test:** In a fresh chat session, run:
  > *"Call `central_memory.memory_search` with `query="architecture"` and `limit=3`, then summarize the returned `blueprint_fingerprint` and `stale` status."*

### 3. Auto-Start SSH Tunnel via Windows Task Scheduler (Office / Restricted Network)
1. Set user environment variables (one-time):
   ```powershell
   [Environment]::SetEnvironmentVariable("QDRANT_SSH_HOST", "<SSH_USER>@<VPS_IP>", "User")
   [Environment]::SetEnvironmentVariable("QDRANT_SSH_PORT", "22", "User")
   ```
2. Create a **Windows Task Scheduler** task named `Antigravity-Qdrant-Tunnel`:
   - **Trigger:** *At log on* (your user).
   - **Action:** *Start a program* → Program: `pwsh.exe` (or `powershell.exe`), Arguments: `-NoProfile -File "%USERPROFILE%\.gemini\scripts\qdrant-tunnel.ps1"` (or run `ssh.exe` directly with `-N -L 127.0.0.1:6333:127.0.0.1:6333 <SSH_USER>@<VPS_IP>`).
   - Runs (`127.0.0.1:6333` → VPS) with a named Mutex single-instance guard and auto-reconnect without AV/EDR-hostile `wscript`/`.vbs` hidden launchers.

### 4. Native Qdrant (Non-Docker) on Ubuntu VPS
For RAM-constrained VPS without Docker:
1. Download the official Qdrant Linux static binary (`qdrant-x86_64-unknown-linux-musl.tar.gz`) to `/usr/local/bin/qdrant` and create `/etc/qdrant/config.yaml` binding **`host: 127.0.0.1`**, **`http_port: 6333`**, and `service.api_key: "<QDRANT_API_KEY>"`.
2. Run via `systemd` (`/etc/systemd/system/qdrant.service`) with **`MemoryMax=300M`**, `Restart=always`, then enable with `systemctl enable --now qdrant`.
3. Connect securely from your laptop over SSH port forwarding (`127.0.0.1:6333`) without exposing Qdrant publicly.

---

## 🛠️ Manual Installation

If you prefer copying files manually:
1. **Copy all agents (`agents/*.md`)** to both `~/.gemini/config/agents/` and `~/.gemini/antigravity/agents/` (symlink allowed).
2. **Copy `antigravity-sdlc` plugin (`plugins/antigravity-sdlc/`)** to `~/.gemini/config/plugins/antigravity-sdlc/` and replace `__HOOK_SCRIPT_PATH__` in its `hooks.json` with the absolute path to `hooks/sdlc-guardrails.mjs` (set `"enabled": false` if `node` is not installed).
3. **Copy RTK plugin (`plugins/rtk/`)** to `~/.gemini/config/plugins/rtk/`.
4. **(Optional CLI Mirror) Copy `plugins/antigravity-sdlc/scripts/verify-gate.mjs` & `verify-gate.ps1`** to `~/.gemini/scripts/` (sandboxed QA uses the copy inside `~/.gemini/config/plugins/antigravity-sdlc/scripts/`).
5. **Copy or merge `templates/GEMINI.md`** to `~/.gemini/GEMINI.md`.

---

## ✅ Verify, Update & Rollback

### 1. Health-Check (`verify`)
```powershell
# Windows (PowerShell)
powershell -ExecutionPolicy Bypass -File .\verify.ps1
```
```bash
# macOS / Linux
bash verify.sh
```

### 2. Sync / Update Bundle (`update`)
```powershell
# Windows (PowerShell)
powershell -ExecutionPolicy Bypass -File .\update.ps1
```
```bash
# macOS / Linux
bash update.sh
```

### 3. Rollback / Uninstall (`uninstall`)
```powershell
# Windows (PowerShell)
powershell -ExecutionPolicy Bypass -File .\uninstall.ps1
```
```bash
# macOS / Linux
bash uninstall.sh
```

---

## 🧩 Starter Templates, MCP & Cheatsheet

- **Real-World Prompt Examples ([CHEATSHEET.md](CHEATSHEET.md) | [Bahasa Indonesia](CHEATSHEET.id.md)):** Ready-to-use scenarios covering `team-lead` (with `30-70` / `50-50` ratios), `code-explorer`, `webforms-legacy`, `db-engineer`, `devops-release`, `qa-auditor`, `pr-fixer`, and `ui-prototyper`.
- **Team Project Templates (`templates/`):**
  - Copy `templates/.antigravityignore` to your project root as `.antigravityignore` to keep build folders (`bin/`, `obj/`, `node_modules/`, `.svelte-kit/`, `*.db-wal`, etc.) out of context.
  - Copy `templates/AGENTS.md` to your project root as `AGENTS.md` and fill in your stack and build/test commands.
  - `templates/agy-fast.AGENTS.local.md`: Managed SDLC guardrail bridge auto-synced to `~/.gemini/config/plugins/agy-fast/rules/AGENTS.local.md` by `install`/`update` whenever the optional `agy-fast` plugin is detected (Silent Skip when absent; custom user files without the managed marker are never overwritten or deleted).
- **Per-Repo Guardrail Presets, Custom Verify Commands & Opt-Out (Third-Party / Client Repos):** By default, strict DB-first and searchable-dropdown rules apply everywhere. For third-party repos that intentionally use EF Core migrations, specific DB CLIs, native `<select>` elements, or custom build/test stacks, add `.antigravity-sdlc.json` at the repo root (or an inline `<!-- antigravity-sdlc: allowEfMigrations=true, dropdownPolicy=off -->` marker in `AGENTS.md`):
  ```json
  {
    "preset": "third-party-relaxed",
    "allowDirectDbCli": ["sqlite3"],
    "customVerifyCommands": [
      { "name": "Go unit tests", "command": "go", "args": ["test", "./..."] }
    ]
  }
  ```
  Supported `"preset"` values: `"db-first-strict"` (default), `"code-first"`, and `"third-party-relaxed"` (explicit fields override preset defaults). `allowDirectDbCli` accepts `boolean` or an array of lowercase CLI names (`sqlcmd`, `sqlite3`, `psql`, `mysql`, `sqlpackage`, `invoke-sqlcmd`); `dropdownPolicy` accepts `"strict" | "relaxed" | "off"`. `customVerifyCommands` in `verify-gate.mjs` only allows bare allowlisted build/test executables (`dotnet`, `npm`, `node`, `python`/`python3`, `pytest`, `go`, `cargo`, `composer`, `mvn`, `gradle`, `php`, `tsc`, `eslint`, `vitest`, `ruff`, `mypy`) with inline-eval flags blocked, repository-contained `cwd`, and `sdlc-guardrails.mjs` validation (pass `--no-custom-commands` to disable `customVerifyCommands` entirely in remote/untrusted runners). Env overrides `SDLC_ALLOW_EF_MIGRATIONS=1`, `SDLC_ALLOW_DB_CLI=1`, and `SDLC_GUARDRAIL_FAIL_CLOSED=0` (opt out of the fail-closed default for malformed hook stdin payloads) are also supported. Git/destructive-wipe safety rules are **never** overridable. *(Security Boundary: `PreToolUse` hooks are a deterministic LLM safety net, not a substitute for remote GitHub/GitLab branch protection rulesets.)*
- **Lite Install, Stack Packs & Cross-IDE Export (`scripts/cli.mjs`, `scripts/export-agents.mjs`):**
  - **Lite Mode (`-Lite` / `--lite`):** Installs Core stack-neutral agents (`team-lead`, `pr-fixer`, `code-explorer`, `devops-release`, `ui-prototyper`, `qa-auditor`, `fullstack-engineer`), `plugins/antigravity-sdlc/` (including all 5 Core `skills/*/SKILL.md` — `dotnet-webforms-patterns`, `frontend-mobile-patterns`, `portainer-harbor-deploy`, `dotnet-cqrs-patterns`, `db-sql-patterns`), and `templates/GEMINI.md` without RTK, Central Memory, or security scanners.
  - **Optional Stack Add-ons (`-Stacks` / `--stacks=all|none|dotnet,webforms,frontend-mobile,db` & `-AddStacks` / `--add-stacks=`):** Toggle specialist agents (`dotnet-backend`, `webforms-legacy`, `frontend-mobile`, `db-engineer`) per machine while keeping `fullstack-engineer` + Core `SKILL.md` guardrails available in-session.
  - **Cross-IDE Exporter:** Run `node scripts/export-agents.mjs --target=claude|cursor|codex|kilo|all --out=<dir>` to compile `agents/*.md` + `ENGINEERING_RULES.md` into `.claude/agents/*.md`, `.cursor/rules/*.mdc`, unified `AGENTS.md`, or project-local `.kilo/`.
  - **Plan Hygiene (`templates/.gitignore`):** Copy `templates/.gitignore` to ignore `.gemini/plans/` and `graphify-out/` by default; `verify-gate.mjs` emits a non-failing `[WARN]` when active `.gemini/plans/*.md` exceeds 10 files.
- **MCP Config (`mcp_config.example.json`):** Reference entries for `context7`, `central_memory`, and `central_memory_local` to merge into `~/.gemini/antigravity/mcp_config.json` *(optional `agy-fast` is installed as a native Antigravity plugin rather than duplicated in `mcp_config.json`)*.

### Optional UI, Docs & Browser Verification MCPs / Skills (Silent Skip When Absent)

| Tool / Skill | Assigned Agents | Best For | Trigger Policy |
| :--- | :--- | :--- | :--- |
| **`context7` / `context7_context7`** | `dotnet-backend`, `frontend-mobile`, `fullstack-engineer`, `devops-release` | Live official docs lookup & checking deprecated base images, GitHub Actions, `.NET`/EF Core/MAUI, or infra packages | Opt-in via `resolve-library-id` + `query-docs`; Silent Skip if absent. |
| **`svelte` MCP** | `frontend-mobile`, `qa-auditor` | Svelte 5 / SvelteKit docs (`list-sections`, `get-documentation`) and `svelte-autofixer` rune/template checks | Active when `.svelte` files are touched; Silent Skip if absent. |
| **`mobbin` / `mobbin_mobbin`** | `ui-prototyper`, `frontend-mobile` | Real-app UI screen/flow inspiration and redesign references (`best-practices` + `search` skills) | Opt-in only when UI inspiration or redesign is requested; Silent Skip otherwise. |
| **`modern-web-guidance` skill** | `ui-prototyper`, `frontend-mobile` | Modern HTML/CSS/DOM patterns (dialogs/popovers, custom selects, tables, dark mode, forms, accessibility) | Run before complex HTML/CSS/DOM UI work; Silent Skip if offline/unavailable. |
| **`chrome_devtools` / `browse`** | `ui-prototyper`, `qa-auditor` *(read-only)* | Live rendered DOM/console/layout inspection | **Strictly URL-gated:** runs only when the user explicitly provides a URL; Silent Skip otherwise. |

### Optional Code-Navigation MCP Matrix (100% Optional, Zero Forced Setup)

All code-navigation tools use **Silent Skip** when absent from `<mcp_servers>`, falling back cleanly to `rg` + targeted `read_file`:

| Tool | Assigned Agents | Best For | Policy, Isolation & Mandatory `rg` Fallback |
| :--- | :--- | :--- | :--- |
| **`Graphify`** | `code-explorer`, `qa-auditor` *(summary via `team-lead`)* | Repo-wide architecture & god-nodes (`Lane 3`) | Keep fresh via `graphify hook install` (`post-commit`), `/graphify . --watch`, or `/graphify . --update`. Excluded raw artifacts live in `.antigravityignore`. |
| **`agy-fast`** *(Antigravity Plugin)* | **Read-only:** `code-explorer`, `qa-auditor` • **Full opt-in:** `pr-fixer`, `fullstack-engineer`, `dotnet-backend`, `frontend-mobile` | Local MCP batching (`batch_search`, `quick_outline`, `read_slices`, `apply_edits`, `run_checks`) with `<= 8.8 KB` inline cap + `SessionStart` snapshot | **Coexists with `rtk`:** `agy-fast` batches MCP search/outline/edit/check calls while `rtk` compresses built-in `run_command` output. `code-explorer` & `qa-auditor` are explicitly **FORBIDDEN** from calling `apply_edits` or `run_checks` (verification runs via `run_command`). `db-engineer` & `webforms-legacy` remain excluded (no `inheritMcp: true`). |

#### Optional `agy-fast` Setup & Guardrail Bridge Auto-Sync

- **Windows (PowerShell):**
  ```powershell
  # 1. Install agy-fast plugin (if not installed yet)
  irm https://raw.githubusercontent.com/INK-Q/agy-fast/main/install.ps1 | iex

  # 2. Sync antigravity-custom-agents (auto-deploys templates/agy-fast.AGENTS.local.md -> ~/.gemini/config/plugins/agy-fast/rules/AGENTS.local.md)
  powershell -ExecutionPolicy Bypass -File .\update.ps1
  powershell -ExecutionPolicy Bypass -File .\verify.ps1

  # 3. Verify agy-fast health
  node "$env:USERPROFILE\.gemini\config\plugins\agy-fast\scripts\install.mjs" doctor
  ```
- **Linux / macOS (Bash):**
  ```bash
  # 1. Install agy-fast plugin following the official INK-Q/agy-fast instructions (if not installed yet)

  # 2. Sync antigravity-custom-agents (auto-deploys AGENTS.local.md into agy-fast/rules/)
  bash update.sh
  bash verify.sh

  # 3. Verify agy-fast health
  node "$HOME/.gemini/config/plugins/agy-fast/scripts/install.mjs" doctor
  ```
  *(Manual fallback if you installed `agy-fast` after running `update`: copy `templates/agy-fast.AGENTS.local.md` to `~/.gemini/config/plugins/agy-fast/rules/AGENTS.local.md`, then restart Antigravity or open a new chat session.)*

> **Security Boundary (`agy-fast` vs `PreToolUse` Hook):** `antigravity-sdlc`'s `PreToolUse` hook (`hooks.json`) deterministically intercepts built-in `run_command` calls only. Shell commands executed inside `agy-fast` (`run_checks`, `apply_edits(verify)`) run inside the external MCP server outside `commandExecutionPolicy: sandbox` and `sdlc-guardrails.mjs`. Therefore `AGENTS.local.md` is a **soft prompt guardrail** (not a deterministic shell blocker). For strict deterministic shell enforcement, restrict exposed tools via `AGY_FAST_TOOLS` (runtime env) or `--tools` in `~/.gemini/config/plugins/agy-fast/mcp_config.json`:
> - **Strict Shell Sandbox (recommended max security):** `AGY_FAST_TOOLS=batch_search,quick_outline,read_slices,apply_edits` *(disables `run_checks` so 100% of shell execution stays behind `run_command` + `sdlc-guardrails.mjs` + `rtk`)*
> - **Native Inline Diff:** `AGY_FAST_TOOLS=batch_search,quick_outline,read_slices,run_checks` *(keeps Antigravity's built-in `edit_file`)*
> - **Read-Only Ultra-Strict:** `AGY_FAST_TOOLS=batch_search,quick_outline,read_slices` *(or built-in profile `node "$HOME/.gemini/config/plugins/agy-fast/scripts/install.mjs" config --profile readonly` — batched search/outline/slice only; all edits & shell run via built-in tools)*
> - **Windows Tip:** `agy-fast doctor` validates `mcp_config.json` directly (ignoring shell `AGY_FAST_TOOLS`). To lock custom 4 tools cleanly across restarts and `doctor`, add `"--tools", "batch_search,quick_outline,read_slices,apply_edits"` (and remove `"run_checks"` from `"tools"`) in `agy-fast/mcp_config.json` using **UTF-8 without BOM** (e.g., via `node`, not Windows PowerShell 5.1 `Set-Content -Encoding UTF8`), then fully restart Antigravity.

> **Mandatory Blind-Spot Fallback:** Every agent always falls back to `rg` + `read_file` for **CQRS `IMediator.Send(...)`**, **DI interface bindings**, **legacy WebForms** (`.aspx` / `.ascx` ↔ `.aspx.cs` / `.designer.cs`), **`.svelte`** runes/templates, **`.sql`**, and **.NET MAUI Hybrid Blazor** `.razor` markup / `@code { ... }` / `@bind` / `EventCallback` (while `.ts` / `.cs` / `.razor.cs` / Services can use `agy-fast` batching).

---

## ✅ Verifying Inside Antigravity / Gemini CLI

1. Restart **Antigravity** (or open a new Gemini CLI session).
2. Confirm `team-lead` and `pr-fixer` appear in your agent list.
3. Run a quick smoke test with `team-lead`:
   > *"List all available subagents and skills in my current setup."*
4. Verify all 9 subagents (`code-explorer`, `fullstack-engineer`, `dotnet-backend`, `webforms-legacy`, `frontend-mobile`, `db-engineer`, `devops-release`, `ui-prototyper`, `qa-auditor` — or the 5 Core subagents if installed with `--lite`) and `GEMINI.md` guardrails are recognized.

---

## ❓ FAQ & Troubleshooting

- **PowerShell blocks `install.ps1` ("running scripts is disabled on this system"):**
  Run with `powershell -ExecutionPolicy Bypass -File .\install.ps1`.
- **Windows SymbolicLink permission error (`PrivilegeNotHeld`):**
  `install.ps1` automatically falls back to direct file copies into `.gemini\antigravity\agents\`.
- **`install.sh` error `\r: command not found` on Linux/macOS:**
  Run `sed -i 's/\r$//' install.sh` or invoke via `bash install.sh`.
- **I already have a personal `GEMINI.md`:**
  The installer never blindly overwrites it—you can choose backup + `overwrite`, backup + `merge`, or `skip`.

---

## ❤️ Support

Antigravity Custom Agents is free and open-source under the [MIT License](LICENSE). If this bundle saves you time or streamlines your AI-assisted workflows, consider supporting ongoing development and maintenance across my open-source projects:

- **Global (PayPal / Cards):** [Support on Ko-fi](https://ko-fi.com/kevinap29)
- **Indonesia (QRIS / GoPay / OVO / DANA):** [Traktir Kopi di Trakteer](https://trakteer.id/kevinap29)
