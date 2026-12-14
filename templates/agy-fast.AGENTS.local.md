---
trigger: always_on
---
<!-- antigravity-custom-agents: managed-agy-fast-guardrail-bridge -->
# Antigravity SDLC Guardrail Bridge for agy-fast

- **Silent Skip When Absent:** If `agy-fast` / `agy_fast` is not listed in `<mcp_servers>` (including subagents without `inheritMcp: true` such as `db-engineer` and `webforms-legacy`), ignore all `agy-fast` tool instructions and use native tools (`read_file`, `edit_file`, `run_command`).
- **DB-First Mandatory:** Never use `agy-fast` `run_checks` or `apply_edits(verify)` to run direct database CLIs (`sqlcmd`, `Invoke-Sqlcmd`, `sqlite3`, `psql`, `mysql`, `sqlpackage`) or EF Core Code-First migrations (`dotnet ef migrations`, `dotnet ef database update`), unless the repo explicitly opts out via `.antigravity-sdlc.json` or `AGENTS.md`.
- **Git Safety (Non-Overridable):** Never use `agy-fast` `run_checks` or `apply_edits(verify)` to run `git commit`, direct `git push` to protected branches (`main`, `master`, `develop`), `git push --force` / `--force-with-lease`, `git reset --hard`, `git clean` (`-fd`/`-fx`/`-fX`/`-fdx`), `git checkout .` / `git checkout -- .`, `git restore .`, `git branch -D` on protected branches, or `git stash clear` autonomously.
- **Destructive Wipe Protection (Non-Overridable):** Never use `agy-fast` `run_checks` or `apply_edits(verify)` to run destructive recursive force deletes (`rm -rf`, `Remove-Item -Recurse -Force`, `ri`/`del`/`rd`/`rmdir` on `.`, `..`, `*`, drive/filesystem roots, or home directories).
- **Read-Only Subagent Lock:** `code-explorer` and `qa-auditor` must NEVER call `apply_edits` or `run_checks`; run verification/test gates via built-in `run_command` so sandbox and `sdlc-guardrails.mjs` remain enforced.
- **Team Lead Role Boundary:** `team-lead` must NEVER use `apply_edits` on application code in `Lane 2 (Small)` or `Lane 3 (Full SDLC)` (same boundary as `write_file`/`edit_file`).
- **Blind-Spot Fallback:** Always fall back to `rg` + `read_file` for `.aspx`, `.ascx`, `.razor` (`@code`/`@bind`/`EventCallback`), `.svelte` runes/templates, `.sql`, CQRS `IMediator.Send(...)`, and DI interface bindings.
