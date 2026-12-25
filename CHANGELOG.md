# Changelog

All notable changes to `antigravity-custom-agents` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and release milestones follow the repository's semantic versioning (`plugins/antigravity-sdlc/plugin.json`).

## [Unreleased]

## [2.5.1] - 2026-12-25

### Security
- **Least-privilege default & hardened `git -C` validation in `mcp/central_memory_mcp.py`:** Changed the default `AGENT_ROLE` from `"antigravity"` (writer) to `"readonly"` when unset, and added `_resolve_git_repo_dir` validation (rejecting empty strings, NUL bytes, leading `-`, and non-directory paths) plus `--no-pager -c core.fsmonitor=false` on `_git_tree_hash` and `_blueprint_fingerprint`.
- **Fail-closed default in `plugins/antigravity-sdlc/hooks/sdlc-guardrails.mjs`:** Switched hook stdin parsing and runtime error handling to fail-closed by default (`SDLC_GUARDRAIL_FAIL_CLOSED !== "0"`), while retaining explicit `SDLC_GUARDRAIL_FAIL_CLOSED=0` opt-out for fail-open behavior.

### Changed
- Added regression tests covering default `readonly` role, `git -C` path validation, and fail-closed guardrail defaults in `tests/test_central_memory_mcp.py` and `tests/sdlc-guardrails.test.mjs`.
- Bumped `bundle.manifest.json` (`bundleVersion`) and `plugins/antigravity-sdlc/plugin.json` (`version`) from `2.5.0` to `2.5.1`, and synced `README.md`, `README.id.md`, and `tests/test_central_memory_mcp.py`.

## [2.5.0] - 2026-12-24

### Security
- Hardened `customVerifyCommands` execution in `plugins/antigravity-sdlc/scripts/verify-gate.mjs` with a strict bare-executable allowlist (`dotnet`, `npm`, `node`, `python`/`python3`, `pytest`, `go`, `cargo`, `composer`, `mvn`, `gradle`, `php`, `tsc`, `eslint`, `vitest`, `ruff`, `mypy`), inline-eval / attached short-flag / MSBuild response-file & target-override blocking, repository-contained `cwd` & script-path validation (including relative and dangling symlink escapes via `realpathSync`), synchronous `sdlc-guardrails.mjs` hook validation across all 3 install layouts, and a `--no-custom-commands` CLI flag for remote/untrusted runners.
- Pinned the Add-on B (`Localhost`) Qdrant binary installer in `scripts/cli.mjs` to `QDRANT_PINNED_VERSION = "v1.21.0"` with an immutable repository-pinned `QDRANT_PINNED_SHA256` table (5 OS/Arch assets), strict HTTPS host allowlisting per redirect hop, bounded downloads (150 MiB max), constant-time fail-closed SHA-256 verification (`crypto.timingSafeEqual`) prior to extraction, Zip-Slip / tar path-traversal protection in isolated staging directories, atomic binary swap, and optional `ANTIGRAVITY_QDRANT_VERSION` / `ANTIGRAVITY_QDRANT_SHA256` overrides.

### Removed
- Removed the Windows AV/EDR-hostile VBScript hidden launcher (`scripts/qdrant-tunnel-hidden.vbs`) from Add-on C, installer verification, CI workflow (`.github/workflows/verify.yml`), bilingual i18n catalog (`scripts/i18n.catalog.json`), and documentation (`README.md`, `README.id.md`, `AGENTS.md`). Both `install` (`--with-tunnel`) and `uninstall` in `scripts/cli.mjs` now proactively clean up any pre-existing legacy `qdrant-tunnel-hidden.vbs` file.

### Changed
- Updated `scripts/qdrant-tunnel.ps1` with a `Write-TunnelLog` helper that gracefully falls back to `stderr` when `qdrant-tunnel.log` is locked by another active tunnel instance, and updated Windows Task Scheduler guidance to invoke `pwsh.exe`/`powershell.exe` or `ssh.exe` directly.
- Added comprehensive security regression tests in `tests/verify-gate.test.mjs` and `tests/cli.test.mjs` covering `customVerifyCommands` allowlist/bypass attempts, `--no-custom-commands`, legacy `.vbs` cleanup, and Qdrant `v1.21.0` SHA-256 verification (fail-closed on mismatch, missing digest, and untrusted redirects).
- Bumped `bundle.manifest.json` (`bundleVersion`) and `plugins/antigravity-sdlc/plugin.json` (`version`) from `2.4.1` to `2.5.0`, and synced `README.md`, `README.id.md`, and `tests/test_central_memory_mcp.py`.

## [2.4.1] - 2026-12-17

### Added
- `[CRITICAL]` AV/EDR-Safe Mock Data rules in `plugins/antigravity-sdlc/rules/UI_STANDARDS.md` (`## 5`), `agents/ui-prototyper.md` (self-verification gate), and `agents/qa-auditor.md` banning raw destructive CLI, encoded shell, download-cradle, and secret path-traversal literals in `_prototypes/*.html` inline `<script>` blocks in favor of sanitized neutral placeholders.
- `[CRITICAL]` Windows AV/EDR behavioral hygiene rules (`conhost.exe --headless`, `mshta`/`wscript` hidden launchers, `<Hidden>true</Hidden>` scheduled tasks, `ntdll.dll!NtQueryInformationProcess` / `OpenProcess` + cross-process `Kill`, and download-and-execute cradles unless explicitly requested or documented in `AGENTS.md`, with native-safe `WinExe`/Windows Service & `EventWaitHandle`/cooperative shutdown alternatives) plus `[WARNING]` PE VersionInfo metadata, unsigned self-extracting single-file `.exe`, and optional Authenticode signing guidance across `plugins/antigravity-sdlc/skills/dotnet-cqrs-patterns/SKILL.md`, `agents/dotnet-backend.md`, `agents/devops-release.md`, and `agents/qa-auditor.md`.
- `.slnx` solution detection and exported `selectSolutionTargets(slnFiles, mode)` helper in `plugins/antigravity-sdlc/scripts/verify-gate.mjs` with same-directory same-stem `.sln`/`.slnx` deduplication (`.slnx` in modern mode, `.sln` in legacy mode) and `.sln`-first prioritization for legacy `.NET Framework` MSBuild targets.
- Regression tests covering `.slnx` detection/deduplication/legacy ordering in `tests/verify-gate.test.mjs` and AV/EDR SSOT rule sync in `tests/test_central_memory_mcp.py`.

### Changed
- Bumped `bundle.manifest.json` (`bundleVersion`) and `plugins/antigravity-sdlc/plugin.json` (`version`) from `2.4.0` to `2.4.1`, and synced `README.md`, `README.id.md`, and `tests/test_central_memory_mcp.py`.

## [2.4.0] - 2026-12-14

### Added
- Managed SDLC guardrail bridge template (`templates/agy-fast.AGENTS.local.md`, LF-locked in `.gitattributes`) enforcing DB-first, full Git safety, destructive wipe protection, read-only subagent locks (`code-explorer`, `qa-auditor`), `team-lead` Lane 2/3 code boundary, blind-spot `rg` fallback, and Silent Skip rules for the optional `agy-fast` plugin.
- Automatic lifecycle synchronization of `agy-fast` guardrail bridge (`AGENTS.local.md`) in `scripts/cli.mjs` (`install`, `update`, `verify`, `uninstall`) with managed marker detection (Silent Skip when `agy-fast` is absent; preserves custom user files without the managed marker) and bilingual EN/ID catalog keys in `scripts/i18n.catalog.json`.
- Optional `agy-fast` MCP integration across `code-explorer`, `qa-auditor` (strictly read-only, forbidding `apply_edits` and `run_checks`), `pr-fixer`, `fullstack-engineer`, `dotnet-backend`, and `frontend-mobile`, plus coexistence guidance with `rtk` in `ENGINEERING_RULES.md`.
- Bilingual `agy-fast` setup, `PreToolUse` vs soft-prompt Security Boundary disclosure, and `AGY_FAST_TOOLS` hardening presets in `README.md` and `README.id.md`.
- Automated tests covering `agy-fast` guardrail bridge lifecycle in `tests/cli.test.mjs` and zero-residual MCP cleanup, read-only locks, and `templates/agy-fast.AGENTS.local.md` validation in `tests/test_central_memory_mcp.py`.

### Removed
- Pruned 5 unused/overlapping MCP servers (`jcodemunch`, `tokensave`, `serena`, `fetch`, `sqlite`) from `mcp_config.example.json`, agent prompts, `TEAM_LEAD_OPTIONAL_GATES.md` (`MCP Fit Warning Gate`), documentation, and tests; retained `context7`, `central_memory`, and `central_memory_local`.

### Changed
- Bumped `bundle.manifest.json` (`bundleVersion`) and `plugins/antigravity-sdlc/plugin.json` (`version`) to `2.4.0`, renumbered `plugins/antigravity-sdlc/rules/TEAM_LEAD_OPTIONAL_GATES.md` sections `## 3`–`## 5`, added `templates/agy-fast.AGENTS.local.md` verification to `.github/workflows/verify.yml`, and synced `AGENTS.md`, `README.md`, and `README.id.md` repository structure trees and verification commands.

## [2.3.0] - 2026-12-13

### Added
- Native Kilo Code export target (`--target=kilo` and included in `--target=all`, with `--lite` and `--stacks` support) in `scripts/export-agents.mjs`, generating project-local `.kilo/agent/`, `.kilo/rules/`, `.kilo/skills/`, `.kilo/scripts/`, and `.kilo/plugin/sdlc-guardrails.js`.
- Project-local Kilo bundle lifecycle CLI (`scripts/kilo-cli.mjs`) supporting `install`, `update`, `verify`, and `uninstall` with SHA-256 ownership tracking (`.kilo/bundle-manifest.json`), conflict/symlink protection, and atomic rollback.
- Native Kilo `tool.execute.before` bash guardrail plugin (`scripts/kilo-guardrail-plugin.js`) reusing `evaluateCommandLine` with fail-closed validation.
- Automated tests (`tests/kilo-cli.test.mjs`, `tests/kilo-guardrail.test.mjs`, opt-in `tests/kilo-runtime.test.mjs`, and Kilo export assertions in `tests/export-agents.test.mjs`) plus bilingual Kilo Code setup documentation in `README.md` and `README.id.md`.

### Changed
- Upgraded GitHub Actions verification workflow (`.github/workflows/verify.yml`) from Node.js 20 (EOL) to Node.js 24 LTS, added syntax checks for `scripts/kilo-cli.mjs` and `scripts/kilo-guardrail-plugin.js`, and switched Node test invocation to cross-shell `node --test tests`.

## [2.2.2] - 2026-12-10

### Fixed
- Trimmed `agents/team-lead.md` wording (lossless) to restore safe headroom under the 10,000-byte thin-kernel budget across both LF and CRLF checkouts.
- Locked LF line endings for `agents/*.md` and `AGENTS.md` in `.gitattributes` so Windows CI checkouts do not inflate byte-budgeted Markdown files with CRLF.
- Consolidated and hardened `tests/test_central_memory_mcp.py` thin-kernel size assertions to verify LF line endings and both raw and CRLF-projected `<= 10,000`-byte compliance.

## [2.2.1] - 2026-12-10

### Changed
- Enforced `.gitignore` hygiene in `agents/team-lead.md` (`Plan Lock & Repo Hygiene`) to exclude `.gemini/plans/` and `graphify-out/` by default on existing repositories unless plan tracking is intentionally opted in.
- Extended `agents/qa-auditor.md` (`Doc Drift, Repo Hygiene & Pruning`) to flag `[WARNING]` when `.gemini/plans/` or `_prototypes/` are tracked in a production PR diff without opt-in, or when raw production IPs/hostnames appear in comments or test fixtures.
- Updated `agents/pr-fixer.md` (`Targeted Doc Pruning & Diff Hygiene`) to detect oversized dotfiles (such as tracked `.gemini/plans/`) truncating AI review-bot PR diffs and to sanitize raw production IPs/hostnames in comments or test fixtures.

## [2.2.0] - 2026-12-08

### Added
- `bundle.manifest.json` as the Single Source of Truth (SSOT) manifest for core agents, stack packs, legacy migration lists, and plugin files.
- Root `AGENTS.md` (`<= 4 KB`) documenting repository architecture, zero-dependency Node.js ESM conventions, SSOT rules, and verification commands.
- `CHANGELOG.md` reconstructing release history from `v1.0.0` through `v2.1.0` and post-`v2.1.0` changes.
- `node scripts/cli.mjs clean-cache` command and `.antigravityignore` rules for dated `graphify-out/20*/` snapshots to keep local working trees clean.
- Expanded CI E2E coverage in `.github/workflows/verify.yml` for `bundle.manifest.json` validation, Add-on B (`--with-memory --qdrant-mode=local|localhost`), Add-on C (`-WithMemory -QdrantMode Remote -WithTunnel` + `qdrant-tunnel.ps1` fail-fast check), interactive CLI stdin E2E, and `python -B` test execution.
- 3-Lane Complexity Matrix (`Lane 1 Direct`, `Lane 2 Small`, `Lane 3 Full SDLC`), Phase 0 scope estimation & post-discovery auto-downgrade, and on-demand reference docs (`RATIO_PROFILES.md`, `UI_STANDARDS.md`, `TEAM_LEAD_OPTIONAL_GATES.md`).
- Modular guardrail rules (`plugins/antigravity-sdlc/hooks/lib/`), per-repo presets (`.antigravity-sdlc.json` / `AGENTS.md` opt-out markers), unified Node.js installer CLI (`scripts/cli.mjs` with `--lite`, `--stacks`, `--add-stacks`), `fullstack-engineer` Core agent, and cross-IDE exporter (`scripts/export-agents.mjs`).
- Interactive EN/ID CLI language selector (`scripts/i18n.catalog.json`, `scripts/i18n.{ps1,sh}`), standardized agent naming (`team-lead`, `code-explorer`, `pr-fixer`, etc.), optional code-navigation MCP matrices (`Graphify`, `jCodeMunch`, `tokensave`, `Serena`), and expanded `context7`/`svelte`/`mobbin`/`modern-web-guidance`/URL-gated browser checks.

### Changed
- Consolidated installer/updater/verifier/uninstaller workflows around `scripts/cli.mjs` and `bundle.manifest.json` with thin OS wrappers (`*.ps1` / `*.sh`).
- Slimmed `team-lead.md` to a `<= 10,000`-byte orchestration kernel and moved optional gates/ratios/UI standards to on-demand rule files.
- Enforced LF line endings for `*.sh` and `scripts/i18n.catalog.json` via `.gitattributes`.

## [2.1.0] - 2026-11-27

### Added
- Cross-platform Node.js deterministic quality/security gate (`plugins/antigravity-sdlc/scripts/verify-gate.mjs`) with backward-compatible `verify-gate.ps1` wrapper.
- Automated Node.js unit/E2E tests (`tests/sdlc-guardrails.test.mjs`, `tests/verify-gate.test.mjs`) and Python MCP/rule-drift tests (`tests/test_central_memory_mcp.py`).
- Structural `blueprint_fingerprint` staleness check (with `git_tree_hash` fallback) in `mcp/central_memory_mcp.py`.
- Optional Graphify lookup & repo hygiene guardrails (`templates/.gitignore`, `AGENTS.md` hygiene rule).

### Changed
- Hardened `sdlc-guardrails.mjs` and unified hub-and-spoke rule references across agents.
- Reduced subagent rule duplication and added concise output rules for `Lane 0`/`Lane 1A` tasks.
- Fixed Windows `LASTEXITCODE` handling in `install.ps1` and `update.ps1`.

## [2.0.0] - 2026-11-25

### Added
- Modular `plugins/antigravity-sdlc/` bundle with `PreToolUse` command guardrails (`hooks/sdlc-guardrails.mjs`), `rules/ENGINEERING_RULES.md`, and bundled domain `skills/*/SKILL.md`.
- GitHub Actions verification workflow (`.github/workflows/verify.yml`) and `CONTRIBUTING.md`.
- Deterministic verification gates and UI searchable dropdown audit rules.

### Fixed
- Prevented self-deletion in installers when `~/.gemini/antigravity/agents` is a directory symlink.

## [1.5.0] - 2026-11-24

### Added
- Deterministic quality & security verification gate (`verify-gate.ps1`).
- 3-mode Qdrant Central Memory MCP (`Local` embedded, `Localhost` native server, `Remote` VPS + Windows SSH tunnel `scripts/qdrant-tunnel*`).
- Modular Core + Add-on A/B/C installers (`install/update/verify/uninstall.{ps1,sh}`).
- Prototype Fidelity workflow (`ui-prototyper` -> `frontend-mobile` -> `qa-auditor`) and bilingual EN/ID documentation (`README*.md`, `CHEATSHEET*.md`).

## [1.0.0] - 2026-11-23

### Added
- Initial release of Antigravity custom agents (`agents/*.md`), domain skills, and independent `plugins/rtk/` token optimizer plugin.
- Starter project templates (`templates/`), `mcp_config.example.json`, prompt cheatsheet, and cross-platform lifecycle scripts.
