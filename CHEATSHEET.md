# 🎯 Antigravity Custom Agents — Prompt Cheatsheet

🌐 **English** | [Bahasa Indonesia](CHEATSHEET.id.md)

Quick reference of real-world prompts to trigger each agent and workflow in **Antigravity / Gemini CLI**.

> **Zero-Ceremony Default:** You do **not** need Graphify, Central Memory, RTK, or extra MCPs configured to use these prompts—optional tools auto-skip silently when absent, and `team-lead` auto-picks the right lane (`Lane 1 (Direct)` `100-0` for docs/micro, `Lane 2 (Small)` `50-50` for small fixes, `Lane 3 (Full SDLC)` `30-70` for standard/complex features).

---

## 0. 30-Second Starter Prompts (Start Here)

If you just installed the bundle (even with `--lite`) and want immediate results without memorizing phases or ratios:

- **Small fix or clear change (`express` / `gas` — skips extra confirmation):**
  ```text
  @team-lead express: Add an optional `notes` field (max 250 chars) to `UpdateShiftRequest` and the `/shifts` edit modal. Run build and tests when done.
  ```
- **Standard feature (auto-plans, delegates `30-70`, and runs QA):**
  ```text
  @team-lead Add pagination (page, pageSize) to GET /api/orders and update the Orders table UI to match.
  ```
- **Fix PR / AI review comments:**
  ```text
  @pr-fixer Fix these PR comments with minimal diff and write copy-ready replies:
  <paste comments here>
  ```

> **CLI Language Tip:** All lifecycle scripts (`install`, `update`, `verify`, `uninstall`) prompt for CLI language (`[1] English (Default) | [2] Bahasa Indonesia`) in interactive mode, save `uiLanguage` to `~/.gemini/.addons.json`, and accept `-UiLanguage en|id` (PowerShell) or `--ui-language=en|id` (Bash). This is independent of `-ResponseLanguage` / `--response-language` for `GEMINI.md`.

---

## 1. New Fullstack Feature & Delegation Ratios (`30-70` / `50-50`) — `team-lead`

Use Main Agent `team-lead` for end-to-end features so discovery (`code-explorer`), planning, backend, frontend, and QA are automatically coordinated.
- Default for **`Lane 3 (Full SDLC)`** is **`30-70`** (delegate-heavy / token-saver).
- Pass **`rasio 50-50`** for sensitive refactors (auth, DB transactions, tricky legacy code) when you want `team-lead` to inspect core files directly alongside `code-explorer`.
- Pass **`express`** (or **`gas`**) when requirements, endpoints/fields, and UI scope are already explicit and unambiguous (zero destructive/breaking changes) to combine Phase 0 planning + execution without pausing at the Ambiguity Gate.

```text
@team-lead I want to add an Employee Shift Management feature (rasio 30-70):
- Backend (.NET 8 CQRS): GET/POST/PUT /api/shifts endpoints with overlap validation.
- Database (SQLite WAL): `shifts` table (DB-first, create a standalone SQL script).
- Frontend (SvelteKit + Tailwind): `/shifts` page with an add/edit modal form.
Create a plan in .gemini/plans/ first, delegate implementation, and finish with a QA review.
```

- **Express / Auto-Proceed Mode (`express` / `gas`):**
  ```text
  @team-lead express: Add an optional `notes` field (max 250 chars, nullable string) to `POST/PUT /api/shifts` and the existing `/shifts` modal form.
  No DB schema changes needed (column already exists). Proceed directly from planning to implementation and finish with QA.
  ```

---

## 2. Read-Only Codebase Discovery — `code-explorer`

Use directly (or automatically via `team-lead` in `Lane 3 (Full SDLC)` Phase 0) to map stack, target files, DRY helpers, and blast radius without bloating main context.

```text
@code-explorer Map the Authentication & Session module in this repo:
- Identify entry points, middleware, existing DTOs, and reusable validation helpers.
- Report Graphify availability (`FOUND` or `NOT_FOUND`) and blast radius for changing token expiry.
```

---

## 3. Legacy ASP.NET WebForms Maintenance & Features — `webforms-legacy`

Ideal for `.NET Framework 4.x` projects (`.aspx`, `.ascx`, `.aspx.cs`, `.designer.cs`, `Web.config`, EF6/ADO.NET).

```text
@webforms-legacy Add an "Approval Status" filter dropdown to `Pages/ApprovalList.aspx` and bind it to the `GridView` in `ApprovalList.aspx.cs`.
Ensure `.designer.cs` stays synced and non-SDK `.csproj` entries remain intact without breaking ViewState or existing events.
```

---

## 4. DB-First Design & T-SQL — `db-engineer`

Use for table schemas, indexing, stored procedures, or SQLite/SQL Server query optimization (no Code-First migrations).

```text
@db-engineer Create DB-first SQL scripts for SQL Server:
1. `InventoryTransactions` table with composite index `(WarehouseId, CreatedAt DESC)`.
2. Atomic stored procedure `usp_RecordStockMovement` (transaction + negative stock validation).
Do not execute SQL directly against the database; save scripts to `database/scripts/` for review.
```

---

## 5. Portainer Stack, Docker & Harbor CI/CD — `devops-release`

Use for RAM-efficient multi-stage `Dockerfile`, Portainer-friendly `docker-compose.yml`, GitHub Actions pushing to Harbor, or `systemd`/`cloudflared`.

```text
@devops-release Prepare deployment configs for this .NET 8 API service:
1. Multi-stage `Dockerfile` with a non-root user.
2. Portainer-friendly `docker-compose.yml` (named volumes, healthcheck, log rotation, mem_limit 512m).
3. `.github/workflows/build-push-harbor.yml` to build and push images tagged with commit SHA & semver to Harbor registry.
```

---

## 6. PR Review, Security & Zero-Regression — `qa-auditor` & `pr-fixer`

- **Pre-merge quality & regression audit (`qa-auditor`):**
  ```text
  @qa-auditor Audit changes on the current branch against `main`.
  Verify API vs SvelteKit DTO contract sync, check for N+1 queries and IDisposable leaks, and run `verify-gate.mjs` / `dotnet test` / `npm run check`.
  ```
- **Execute PR bot/reviewer comments (`pr-fixer`):**
  ```text
  @pr-fixer Here are the review comments on PR #42:
  1. [File: OrderHandler.cs:58] Use an atomic transaction when updating stock and order status.
  2. [File: +page.svelte:112] Handle 409 Conflict API error state.
  Fix with minimal diff, re-run tests, and draft copy-ready markdown replies for each comment.
  ```

---

## 7. Standalone HTML Prototype — `ui-prototyper`

Use before writing SvelteKit or Blazor code to validate layout & UX quickly (aligned with the project's CSS/icon/chart packages).

```text
@ui-prototyper Create an interactive standalone HTML prototype (matching our project's CSS/icon packages) for the "Ticket Monitoring Dashboard" page.
Include status filters, real-time search bar, responsive table, and a ticket detail slide-over with realistic dummy data.
```
