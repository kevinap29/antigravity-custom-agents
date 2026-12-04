# Project Agent Instructions (Starter Template)

> Copy this file to your team project root as `AGENTS.md` and customize the relevant sections.

## Tech Stack
- **Backend:** `[C# .NET 8/9 CQRS | ASP.NET WebForms .NET 4.x]`
- **Frontend / Mobile:** `[SvelteKit + TypeScript + Tailwind | .NET MAUI Hybrid Blazor]`
- **Database:** `[SQLite (WAL mode) | SQL Server (T-SQL)]`

## Build & Test Commands
- **Backend Build:** `dotnet build` *(or `msbuild /t:Build /p:Configuration=Debug` for WebForms)*
- **Backend Test:** `dotnet test`
- **Frontend Check & Build:** `npm ci && npm run check && npm run build`

## Project Rules (Mandatory)
1. **DB-First Only:** Migration-First / Code-First is prohibited; all schema changes must use official SQL/T-SQL scripts.
2. **Data Access:** Use `[EF Core / LINQ / ISqliteConnectionFactory + Dapper]` following existing project patterns without raw SQL template strings.
3. **Zero Regression & DRY:** Check existing helpers/handlers before writing new code, preserve API contracts, and run tests before finishing.
4. **Doc Sync:** Update `README.md` / `AGENTS.md` when adding new endpoints, env variables, or deployment workflows.

## Optional Per-Repo Opt-Out (Third-Party Repos)
> Prefer `.antigravity-sdlc.json` at the repo root, or place the marker below outside fenced code blocks:
```html
<!-- antigravity-sdlc: allowEfMigrations=true, allowDirectDbCli=sqlite3|psql, dropdownPolicy=relaxed -->
```
