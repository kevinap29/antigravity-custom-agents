# Global Engineering Rules (Pointer Stub)

- **Canonical Source of Truth:** [`plugins/antigravity-sdlc/rules/ENGINEERING_RULES.md`](../plugins/antigravity-sdlc/rules/ENGINEERING_RULES.md) holds the full engineering ruleset (DB-first, Git safety, UI dropdown policy, Testing & Safety, DRY/KISS, `AGENTS.md` hygiene, and PowerShell/RTK conventions).
- **Runtime Resolution:** `mcp/central_memory_mcp.py` (`memory_get_rules("global")`) reads `~/.gemini/config/plugins/antigravity-sdlc/rules/ENGINEERING_RULES.md` first and falls back to `~/.gemini/memory/GLOBAL_RULES.md` only when the plugin rule file is absent.
- **Installer Sync:** When Add-on B (`Central Memory`) is installed, `install.ps1` and `install.sh` automatically sync `plugins/antigravity-sdlc/rules/ENGINEERING_RULES.md` into `~/.gemini/memory/GLOBAL_RULES.md` so external readers (e.g., `hermes`) and `verify.*` checks receive the canonical ruleset on disk without duplicating rules in git.
