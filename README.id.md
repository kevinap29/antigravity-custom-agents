![Verify Repository](https://github.com/kevinap29/antigravity-custom-agents/actions/workflows/verify.yml/badge.svg)

# 🚀 Antigravity Custom Agents & Modular Plugins

🌐 [English](README.md) | **Bahasa Indonesia**

[![Antigravity Agent](https://img.shields.io/badge/Antigravity-Custom%20Agents-blueviolet?style=flat-square)](https://github.com/kevinap29/antigravity-custom-agents)
[![.NET](https://img.shields.io/badge/.NET-6--11%20%7C%20WebForms%20%7C%20MAUI-512BD4?style=flat-square&logo=dotnet)](https://dotnet.microsoft.com/)
[![SvelteKit](https://img.shields.io/badge/SvelteKit-TypeScript%20%2B%20Tailwind-FF3E00?style=flat-square&logo=svelte)](https://kit.svelte.dev/)
[![Database](https://img.shields.io/badge/Database-SQLite%20%7C%20SQL%20Server-003B57?style=flat-square&logo=sqlite)](https://www.sqlite.org/)
[![RTK](https://img.shields.io/badge/RTK-Token%20Optimizer-10B981?style=flat-square)](https://github.com/rtk-ai/rtk)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](LICENSE)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-Support-FF5E5B?logo=ko-fi&logoColor=white)](https://ko-fi.com/kevinap29)
[![Trakteer](https://img.shields.io/badge/Trakteer-Support%20Indonesia-BE1E2D)](https://trakteer.id/kevinap29)

Koleksi siap pakai berisi **11 Custom Agents** (7 Core + 4 Stack Add-on packs opsional), **2 Plugin Modular (`antigravity-sdlc` bundle + `rtk` Token Optimizer)**, **Deterministic Quality/Security Gate**, **Central Memory MCP Opsional (Qdrant)**, **Exporter Lintas IDE**, dan **Personal Developer Profile ramping (`GEMINI.md`)** untuk **Antigravity / Gemini CLI**. Dirancang untuk alur kerja SDLC full-stack (.NET Core/CQRS, Legacy ASP.NET WebForms, SvelteKit, .NET MAUI Hybrid Blazor, SQLite/SQL Server, ekosistem umum via `fullstack-engineer`, hingga Docker/Portainer/Harbor VPS).

---

## Kilo Code (Per Proyek)

Jalankan installer Node.js terpisah dari direktori bundle ini. Isi `--project` dengan root proyek tujuan; bila tidak diisi, direktori kerja saat ini akan ditampilkan sebelum ditulis. Tidak ada instalasi konfigurasi global Kilo/Gemini, provider, MCP, scanner, atau kredensial.

```bash
node scripts/kilo-cli.mjs install --project=/path/to/project --lite
node scripts/kilo-cli.mjs install --project=/path/to/project --stacks=dotnet,db
node scripts/kilo-cli.mjs update --project=/path/to/project
node scripts/kilo-cli.mjs verify --project=/path/to/project
node scripts/kilo-cli.mjs uninstall --project=/path/to/project
```

Lite memasang 7 agent inti; `--stacks` menerima `dotnet`, `webforms`, `frontend-mobile`, dan `db`. Buka **sesi Kilo baru** pada proyek tujuan dan pilih `team-lead` atau `pr-fixer` sebagai agent utama. Bundle berada di `.kilo/agent/`, `.kilo/skills/`, `.kilo/rules/`, dan `.kilo/plugin/`. Root `AGENTS.md`, `kilo.json`, dan file `.kilo/` milik pengguna tetap utuh; `AGENTS.md` lama yang berisi semua role harus direfaktor secara terpisah karena Kilo mungkin tetap memuatnya. `verify` memeriksa file dan kepemilikan, **bukan** penegakan guardrail di runtime. Smoke test runtime lulus di Kilo CLI **7.8.27** pada Windows lewat `KILO_RUNTIME_SMOKE=1 node --test tests/kilo-runtime.test.mjs`; CI melewati tes opt-in ini tanpa Kilo terautentikasi. Guardrail bash hanya mencakup pemanggilan tool bash Kilo melalui plugin, bukan shell eksternal, tool pihak ketiga, atau perintah di luar Kilo. Validasi plugin di versi Kilo Anda sebelum mengandalkannya.

---

## ⚡ Quickstart 30 Detik

Baru pertama kali coba? Mulai dengan **Core Lite** (tanpa perlu Python/Qdrant/tool tambahan) atau jalankan installer interaktif untuk memilih Stack Packs & add-on opsional:

```bash
# 1. Clone repository
git clone https://github.com/kevinap29/antigravity-custom-agents.git
cd antigravity-custom-agents
```

**Paling cepat (Core Lite — netral stack, nol dependensi tambahan):**
```powershell
# Windows (PowerShell):
powershell -ExecutionPolicy Bypass -File .\install.ps1 -Lite
```
```bash
# macOS / Linux:
chmod +x install.sh && ./install.sh --lite
```

**Atau instalasi interaktif (pilih Stack Packs + opsi RTK / Security / Central Memory):**
```powershell
# Windows (PowerShell):
powershell -ExecutionPolicy Bypass -File .\install.ps1
```
```bash
# macOS / Linux:
chmod +x install.sh && ./install.sh
```

**2. Buka chat baru di Antigravity / Gemini CLI lalu langsung ketik:**
- **Fix cepat / task yang sudah jelas (tanpa jeda konfirmasi):** `@team-lead gas: Perbaiki <bug/fitur> di <file atau modul>`
- **Fitur standar (auto-lane + auto delegasi `30-70`):** `@team-lead Buatkan <fitur> dengan <kebutuhan>`
- **Eksekusi komentar review PR:** `@pr-fixer <tempel komentar review>`

> **Tidak perlu setup rumit di hari pertama:** Central Memory, Graphify, RTK, dan MCP navigasi kode tambahan otomatis **Silent Skip** bila belum dipasang. Kapan pun dibutuhkan, Anda tinggal menambah Stack Packs atau add-on lewat `.\update.ps1` / `bash update.sh` (lihat [Cara Instalasi Otomatis](#-cara-instalasi-otomatis--modular-core--add-ons) & [CHEATSHEET.id.md](CHEATSHEET.id.md)).
>
> **Catatan:** Jika Anda menginstal dari arsip `.zip`, cukup ekstrak arsip tersebut lalu jalankan perintah `install.ps1` (Windows) atau `./install.sh` (macOS/Linux) di dalam folder hasil ekstrak.

---

## ✨ Fitur Utama (Upgrade v2.4 — Modular Plugin Bundle)

- **11 Custom Agents Terstruktur (7 Core + 4 Stack Packs):** Terdiri dari 2 Main Agent (`team-lead` & `pr-fixer`), 5 Core Subagent (termasuk read-only `code-explorer` di `flash` dan generalist `fullstack-engineer`), plus 4 Stack Add-on Specialist opsional (`dotnet-backend`, `webforms-legacy`, `frontend-mobile`, `db-engineer`).
- **Plugin Modular `antigravity-sdlc` (`plugins/antigravity-sdlc/`):**
  - **5 Core Domain Skills Terbundel (`skills/`):** Pola footgun siap pakai (`dotnet-webforms-patterns`, `frontend-mobile-patterns`, `portainer-harbor-deploy`, `dotnet-cqrs-patterns`, `db-sql-patterns`) selalu ikut di Core agar `fullstack-engineer` tetap punya guardrail saat specialist add-on belum diinstal.
  - **Engineering Rules Auto-Update (`rules/ENGINEERING_RULES.md`) & Referensi On-Demand (`UI_STANDARDS.md`, `RATIO_PROFILES.md`, `TEAM_LEAD_OPTIONAL_GATES.md`):** Aturan global (DB-first, Git branching, DRY/KISS, Zero Regression, Doc Sync, PowerShell & RTK) berada di `ENGINEERING_RULES.md`, sedangkan standar UI/dropdown & mock data aman AV/EDR (`UI_STANDARDS.md`), aturan pushback rasio (`RATIO_PROFILES.md`), dan gate opsional Phase 0/5 berada di file on-demand agar `update` menyinkronkannya tanpa membebani `GEMINI.md` atau `team-lead`.
  - **Deterministic `PreToolUse` Guardrails (`hooks/sdlc-guardrails.mjs`):** Hook Node.js zero-dependency yang memblokir `git push` ke `main`/`master`/`develop`, eksekusi langsung CLI DB (`sqlcmd`, `sqlite3`, `psql`, `mysql`), dan migrasi EF Core Code-First (`dotnet ef migrations` / `dotnet ef database update`), dengan opsi opt-out per-repo yang fail-closed via `.antigravity-sdlc.json` atau `AGENTS.md` (proteksi git/destruktif tetap tidak bisa di-override). Otomatis dinonaktifkan dengan aman jika `node` belum terpasang.
- **Plugin RTK Independen (`plugins/rtk/`):** Plugin 3rd-party penghemat token (`rtk hook antigravity`) dipisahkan agar bisa diaktifkan/update secara independen.
- **Arsitektur SDLC v1.5+ (`team-lead`, `code-explorer`, `ui-prototyper`, `frontend-mobile`, `qa-auditor`):**
  - **3-Lane Complexity Matrix & Delegation Ratio Profiles (`100-0` / `50-50` / `30-70`):** `Lane 1 (Direct)` (docs murni atau fix mikro 1 file `< 30` baris, tanpa DB/DTO/Auth) otomatis `Direct (100-0)` (skip plan, explorer & tabel handover); `Lane 2 (Small)` (`2–3` file `<= 100` baris, tanpa DB/DTO/Auth) otomatis `50-50` (`Model: inherit` + `verify-gate.mjs`); dan `Lane 3 (Full SDLC)` (fitur standar/kompleks, DB/DTO/Auth/Security, atau multi-stack) otomatis `30-70` (mendelegasikan discovery Phase 0 ke `code-explorer` di `Model: flash` agar `team-lead` tetap ramping). Flag rasio eksplisit memuat `RATIO_PROFILES.md` secara on-demand beserta **Ratio Sanity-Check & Pushback Gate**.
  - **Contract Freeze Gate:** Eksekusi paralel hanya diizinkan setelah kontrak DTO Phase 0 matang & lolos Ambiguity Gate, dengan batas **maksimal 2 subagent paralel**.
  - **Conditional Prototype Fidelity & Package Alignment:** Phase 1 tetap opsional (skip untuk backend-only/minor task). Namun jika prototype dibuat (`_prototypes/<feature-slug>.html`), `ui-prototyper` menyamakan CSS/icon/chart package proyek + *Component Mapping Note*, diikuti *Prototype Approval Gate*, konversi 1:1 oleh `frontend-mobile`, dan *Prototype Parity Audit* oleh `qa-auditor`.
  - **Progressive Model Escalation:** Jika `qa-auditor` memberi tag `[CRITICAL][ESCALATE_MODEL]` atau gagal di iterasi ke-2 pada model `flash`, Team Lead otomatis men-spawn subagent baru dengan kelas model lebih tinggi (`flash` → `inherit` → `pro`).
- **Deterministic Quality & Security Gate (`plugins/antigravity-sdlc/scripts/verify-gate.mjs` + wrapper `verify-gate.ps1`):** Single source of truth lintas-platform (Node.js) untuk auto-detect `.NET` (Core/6–11 `.sln`/`.slnx`, MAUI Blazor + unit tests, Legacy `.NET Framework` via `MSBuild`), `Node/SvelteKit` (monorepo-aware `npm run check`/`build`/`test` dengan deteksi Vitest), `Python` (`pytest`), serta static security scanner (`gitleaks`, `trivy`, dan `semgrep` di Unix/macOS) dilengkapi guardrail `[CRITICAL]` anti false-positive AV/EDR untuk Windows & prototype pada agent QA, `.NET`, DevOps, dan UI. Dibundel dalam `antigravity-sdlc` agar bisa diakses agent QA di sandbox dan otomatis di-mirror oleh installer ke `~/.gemini/scripts/` untuk pemakaian CLI.
- **Central Memory MCP Opsional (`mcp/central_memory_mcp.py` + Qdrant):** Memori semantik lintas sesi (`BAAI/bge-small-en-v1.5` via `fastembed` lokal CPU + Qdrant 3 mode: Local Embedded / Localhost Server / Remote VPS, pengecekan staleness struktural `blueprint_fingerprint` dengan fallback `git_tree_hash`), lengkap dengan auto-reconnecting SSH tunnel opsional untuk jaringan kantor/restricted.
- **Graphify & Code-Navigation `agy-fast` Opsional (`team-lead`, `code-explorer`, `qa-auditor`, `pr-fixer`, `fullstack-engineer`, `dotnet-backend`, `frontend-mobile`):** Peta struktur kode intra-repo untuk task `Lane 3 (Full SDLC)` lewat `Graphify` (`code-explorer` membaca `GRAPH_REPORT.md` / melaporkan `Graphify: NOT_FOUND` bila belum ada sehingga `team-lead` menawarkan perintah setup & anti-stale `pip install graphifyy`, `/graphify .`, `/graphify . --watch`, `/graphify . --update`, dan `graphify hook install`, sementara `templates/.antigravityignore` mengabaikan artefak berat), dipadukan dengan plugin opsional **`agy-fast`** (`batch_search`, `quick_outline`, `read_slices`, `apply_edits`, `run_checks` dengan batas inline `<= 8.8 KB`, **Silent Skip** saat tidak terpasang, serta auto-sync guardrail bridge `AGENTS.local.md` lewat `install`/`update`).
- **Modular Installer (Core + 3 Add-ons + OS/Env Preflight Check):** Otomatis mengecek OS & tool terpasang (mis. otomatis skip `semgrep` di Windows, cek `node` untuk guardrails), migrasi otomatis folder lama `config/skills/`, serta menyimpan pilihan Add-on di `~/.gemini/.addons.json` untuk `update` & `verify`.
- **Token-Efficient English Prompts + Personal Profile Ramping (`GEMINI.md`):** Seluruh `agents/*.md`, `plugins/antigravity-sdlc/skills/*/SKILL.md`, dan `ENGINEERING_RULES.md` ditulis dalam Bahasa Inggris ringkas, sementara `GEMINI.md` tetap ringan (hanya Tech Stack, bahasa balasan `-ResponseLanguage`/`--response-language`, dan Tone pribadi Anda).

---

## 📦 Struktur Repositori

```text
antigravity-custom-agents/
├── agents/                     # 11 definisi custom agent (.md, English token-efficient)
│   ├── team-lead.md            # Main Agent (Core): Arsitek SDLC, Ratio/Express Gate & Koordinator
│   ├── pr-fixer.md             # Main Agent (Core): Auto-fixer PR/AI code review
│   ├── code-explorer.md        # Core Subagent: Read-only discovery Phase 0 (flash)
│   ├── fullstack-engineer.md   # Core Subagent: Generalist convention-driven + SKILL.md on-demand
│   ├── dotnet-backend.md       # Stack Pack (dotnet): Backend C# / .NET Core / CQRS
│   ├── webforms-legacy.md      # Stack Pack (webforms): Legacy .NET Framework / ASP.NET WebForms
│   ├── frontend-mobile.md      # Stack Pack (frontend-mobile): SvelteKit & .NET MAUI Hybrid Blazor
│   ├── db-engineer.md          # Stack Pack (db): SQLite (WAL) & SQL Server (T-SQL)
│   ├── devops-release.md       # Core Subagent: Git, CI/CD, Docker/Portainer/Harbor, VPS
│   ├── ui-prototyper.md        # Core Subagent: Prototyping UI HTML + Package Alignment
│   └── qa-auditor.md           # Core Subagent: Auditor kualitas kode, build, security & parity
├── plugins/                    # 2 plugin Antigravity independen
│   ├── antigravity-sdlc/       # Bundle SDLC modular (skills, rules, PreToolUse guardrails)
│   │   ├── plugin.json         # Metadata plugin (v2.5.1)
│   │   ├── hooks.json          # Konfigurasi hook PreToolUse (path di-resolve saat install)
│   │   ├── hooks/
│   │   │   ├── sdlc-guardrails.mjs # Entrypoint guardrail (+ SDLC_GUARDRAIL_FAIL_CLOSED=1)
│   │   │   └── lib/            # Modul parser, preset config, rules git/db/wipe
│   │   ├── rules/
│   │   │   ├── ENGINEERING_RULES.md # Aturan engineering global statis (auto-update)
│   │   │   ├── RATIO_PROFILES.md    # Referensi on-demand profil rasio delegasi & Pushback Gate
│   │   │   ├── TEAM_LEAD_OPTIONAL_GATES.md # Gate opsional Graphify, Preset, Stack-Pack & Memory
│   │   │   └── UI_STANDARDS.md      # Single Source of Truth untuk Pragmatic KISS dropdown, UX & DOM safety
│   │   ├── scripts/
│   │   │   ├── verify-gate.mjs # Deterministic build/test + security gate lintas-platform
│   │   │   └── verify-gate.ps1 # Wrapper PowerShell backward-compatible untuk verify-gate.mjs
│   │   └── skills/             # 5 Core domain skills terbundel
│   │       ├── dotnet-webforms-patterns/SKILL.md
│   │       ├── frontend-mobile-patterns/SKILL.md
│   │       ├── portainer-harbor-deploy/SKILL.md
│   │       ├── dotnet-cqrs-patterns/SKILL.md
│   │       └── db-sql-patterns/SKILL.md
│   └── rtk/                    # Plugin RTK token optimizer independen
│       ├── plugin.json         # Metadata plugin RTK
│       ├── hooks.json          # PreToolUse hook (rtk hook antigravity)
│       └── rules/AGENTS.md     # Aturan penggunaan & recovery output RTK
├── scripts/                    # Unified CLI, SSOT i18n, Exporter Lintas IDE/Kilo & SSH Tunnel
│   ├── cli.mjs                 # Unified Node.js lifecycle CLI (--lite, --stacks, --add-stacks, sync agy-fast)
│   ├── export-agents.mjs       # Exporter lintas IDE (Claude Code, Cursor, Codex AGENTS.md, Kilo Code)
│   ├── kilo-cli.mjs            # Installer/verifier/uninstaller bundle Kilo Code per proyek
│   ├── kilo-guardrail-plugin.js# Plugin guardrail bash native Kilo (tool.execute.before)
│   ├── i18n.catalog.json       # Katalog pesan EN/ID kanonis (Single Source of Truth)
│   ├── i18n.ps1                # Loader & resolver i18n (PowerShell)
│   ├── i18n.sh                 # Loader & resolver i18n (Bash 3.2+)
│   └── qdrant-tunnel.ps1       # Auto-reconnecting SSH tunnel (env/param-based)
├── tests/                      # Unit test otomatis & rule-drift (node --test + unittest)
│   ├── sdlc-guardrails.test.mjs # Regression test hook guardrail, preset & fail-closed
│   ├── verify-gate.test.mjs     # Test monorepo, extra stack, custom command & plan hygiene
│   ├── i18n-cli.test.mjs        # Test paritas katalog EN/ID & E2E headless CLI i18n
│   ├── cli.test.mjs             # Test E2E CLI --lite / --stacks / --add-stacks & bridge agy-fast
│   ├── export-agents.test.mjs   # Test unit & CLI exporter lintas IDE & Kilo
│   ├── kilo-cli.test.mjs        # Test lifecycle & rollback CLI Kilo per proyek
│   ├── kilo-guardrail.test.mjs  # Regression test plugin guardrail bash Kilo
│   ├── kilo-runtime.test.mjs    # Smoke test runtime Kilo CLI opt-in (KILO_RUNTIME_SMOKE=1)
│   └── test_central_memory_mcp.py # Test Central Memory MCP + konsistensi rule/agent
├── mcp/                        # Central Memory MCP Server (Opsional)
│   ├── central_memory_mcp.py   # MCP Qdrant + fastembed (staleness struktural blueprint)
│   └── requirements.txt        # Dependensi Python (qdrant-client[fastembed], fastmcp)
├── memory/                     # Referensi aturan & catatan arsitektur global (Opsional)
│   ├── GLOBAL_RULES.md
│   └── ARCHITECTURE_NOTES.md
├── templates/                  # Starter template (proyek & profil pribadi)
│   ├── .antigravityignore      # Ignore rule hemat token (bin/, obj/, node_modules/, dll.)
│   ├── .gitignore              # Starter .gitignore (.gemini/plans/, graphify-out/, build dirs)
│   ├── AGENTS.md               # Template instruksi & konvensi proyek
│   ├── GEMINI.md               # Template Personal Developer Profile (dipasang ke ~/.gemini/)
│   └── agy-fast.AGENTS.local.md# Guardrail bridge SDLC terkelola untuk plugin opsional agy-fast
├── bundle.manifest.json        # Manifest SSOT bundle (v2.5.1 agent, stack packs, file plugin)
├── AGENTS.md                   # Konvensi engineering & perintah verifikasi repo (<= 4 KB)
├── CHANGELOG.md                # Riwayat rilis (Keep a Changelog)
├── CHEATSHEET.md / .id.md      # Contoh prompt nyata (English & Bahasa Indonesia)
├── mcp_config.example.json     # Contoh konfigurasi MCP (context7, central_memory, central_memory_local)
├── install.ps1                 # Modular Installer Windows (Core + Add-ons + Env Check)
├── install.sh                  # Modular Installer Linux / macOS (Core + Add-ons + Env Check)
├── verify.ps1 / verify.sh      # Health-check Core & Add-ons terpasang
├── update.ps1 / update.sh      # Sinkronisasi & update bundle sesuai profil ~/.gemini/.addons.json
├── uninstall.ps1 / uninstall.sh# Rollback aman hanya untuk komponen bundle
├── LICENSE                     # MIT License
├── .gitignore
└── README.md / README.id.md    # Dokumentasi bilingual (English & Bahasa Indonesia)
```

### Daftar Custom Agents (11 Agent: 7 Core + 4 Stack Packs)

| Agent | Peran | Tugas Utama |
| :--- | :--- | :--- |
| `team-lead` | **Main Agent (Core)** | Kernel ramping untuk perencanaan terisolasi per fitur, 3-Lane Matrix, mode `express`, default Delegation Ratio (`100-0` / `50-50` / `30-70`) + `RATIO_PROFILES.md` on-demand, tawaran Graphify/Preset/Stack-Pack, Contract Freeze Gate, dan Progressive Model Escalation. |
| `pr-fixer` | **Main Agent (Core)** | Single-agent hemat kuota untuk eksekusi perbaikan komentar AI Code Review / PR bot secara presisi serta membuat draft balasan markdown. |
| `code-explorer` | Subagent (Core) | Discovery Phase 0 read-only (`flash`) untuk deteksi stack, cek Graphify, `Repo Preset Fit`, `Recommended Stack Pack`, file target, helper DRY, dan ringkasan padat (`<= 60` baris). |
| `fullstack-engineer` | Subagent (Core) | Generalist ramping berbasis konvensi (`AGENTS.md`, `context7`, & Core `SKILL.md` on-demand) untuk ekosistem umum maupun fallback in-session saat stack pack belum diinstal. |
| `dotnet-backend` | Subagent (`dotnet` Pack) | Pengembangan backend C#, .NET Core / .NET 6–11, ASP.NET Core, Vertical Slice Architecture, CQRS, custom mediator, LINQ/EF Core, dan `ISqliteConnectionFactory` / Dapper. |
| `webforms-legacy` | Subagent (`webforms` Pack) | Maintenance & fitur baru legacy .NET Framework 4.x dan ASP.NET WebForms (`.aspx`, `.ascx`, `.aspx.cs`, `.designer.cs`, `Web.config`, EF6/ADO.NET). |
| `frontend-mobile` | Subagent (`frontend-mobile` Pack) | Pengembangan frontend SvelteKit (UI, routing, server routes, Tailwind) dan aplikasi mobile/desktop .NET MAUI Hybrid Blazor dengan Prototype Fidelity 1:1. |
| `db-engineer` | Subagent (`db` Pack) | Desain skema SQL, migrasi DB-first, indexing, optimasi query SQLite (WAL mode, batch SQL) dan SQL Server (T-SQL, stored procedures). |
| `devops-release` | Subagent (Core) | Git workflow, GitHub Actions CI/CD, Dockerfile & Portainer Stack, Harbor registry, `systemd`, `cloudflared` di Ubuntu VPS, serta CI/CD build `.NET MAUI Hybrid Blazor`. |
| `ui-prototyper` | Subagent (Core) | Pembuatan prototipe UI/UX interaktif standalone HTML yang selaras dengan CSS framework, icon, dan chart library proyek. |
| `qa-auditor` | Subagent (Core) | Audit kualitas kode (termasuk tier ringan `flash` untuk diff Lane 3 kecil non-auth/non-DB), deterministic gate (`verify-gate.mjs`), sinkronisasi kontrak API, `UI_STANDARDS.md` & Prototype Parity, DRY, Zero Regression, Doc Sync, dan keamanan. |

### Daftar Plugin (2 Plugin Modular)

1. **`plugins/antigravity-sdlc/` (SDLC Bundle — v2.5.1):**
   - **Bundled Core Skills (`skills/` — 5 Skills):**
     - **`dotnet-webforms-patterns`**: Pola implementasi & verifikasi statis proyek legacy .NET Framework 4.x / ASP.NET WebForms (`.csproj` non-SDK, sinkronisasi `.designer.cs`, EF6/LINQ/ADO.NET).
     - **`frontend-mobile-patterns`**: Panduan implementasi SvelteKit (Svelte 4 vs Svelte 5 runes) dan .NET MAUI Hybrid Blazor (lifecycle, `BlazorWebView`, JS Interop, target build).
     - **`portainer-harbor-deploy`**: SOP & template standar Docker/Portainer Stack hemat RAM di Ubuntu VPS dan workflow GitHub Actions push image ke Harbor private registry.
     - **`dotnet-cqrs-patterns`**: Guardrail footgun inti .NET 6–11 / CQRS / EF Core / DB-first / `CancellationToken` / SOLID untuk fallback `fullstack-engineer`.
     - **`db-sql-patterns`**: Guardrail footgun inti DB-first `.sql` idempoten, SQLite WAL, dan SQL Server T-SQL (`XACT_ABORT`, covering index) untuk fallback `fullstack-engineer`.
   - **Engineering Rules & Referensi On-Demand (`rules/`):** `ENGINEERING_RULES.md` menyimpan aturan global (DB-first, Git branching, DRY/KISS, Zero Regression, Doc Sync, PowerShell & RTK); `UI_STANDARDS.md` menjadi SSOT UI/dropdown (tier Pragmatic KISS, opt-out `dropdownPolicy`, fallback third-party UI kit); `RATIO_PROFILES.md` menyimpan aturan pushback rasio; `TEAM_LEAD_OPTIONAL_GATES.md` menyimpan gate opsional Phase 0/5. Otomatis di-update tanpa menyentuh `GEMINI.md` pribadi Anda.
   - **Deterministic `PreToolUse` Guardrails (`hooks/sdlc-guardrails.mjs`):** Hook Node.js zero-dependency yang memblokir `git push` ke `main`/`master`/`develop`, eksekusi langsung CLI DB (`sqlcmd`, `sqlite3`, `psql`, `mysql`), dan migrasi EF Core Code-First (`dotnet ef migrations` / `dotnet ef database update`). Membutuhkan `node`; jika tidak ada, installer otomatis menyetel `"enabled": false`.
2. **`plugins/rtk/` (RTK Token Optimizer — Independen):**
   - Berisi `plugin.json`, `hooks.json`, dan `rules/AGENTS.md` untuk *transparent command rewriting* (`PreToolUse` hook `rtk hook antigravity` pada `run_command`) guna mengompresi output terminal panjang dan menghemat token AI.

> **Penting untuk RTK:** Plugin RTK membutuhkan binary CLI **`rtk`** terpasang di sistem Anda agar hook berjalan penuh:
> - **Windows (`winget`):**
>   ```powershell
>   winget install --id rtk-ai.rtk -e
>   ```
>   *(Atau jalankan installer dengan `powershell -ExecutionPolicy Bypass -File .\install.ps1 -InstallRtk`.)*
> - **Linux / macOS:**
>   - Homebrew: `brew install rtk`
>   - Cargo (Rust): `cargo install --git https://github.com/rtk-ai/rtk`
>   - Release binary: unduh dari `https://github.com/rtk-ai/rtk/releases` dan masukkan ke `PATH`.

---

## 🚀 Cara Instalasi Otomatis — Modular (Core + Add-ons)

Installer v2.0+ memisahkan instalasi menjadi **Core** (wajib: `agents/`, `plugins/antigravity-sdlc/` termasuk `scripts/verify-gate.mjs` & `verify-gate.ps1`, `plugins/rtk/`, `templates/GEMINI.md`) dan **3 Add-on Opsional** dengan **OS/Environment Preflight Check** otomatis:
- **Add-on A (Security Scanners):** `gitleaks` & `trivy` (via `winget` di Windows; `semgrep` otomatis di-skip di Windows karena tidak didukung native, namun tersedia di Linux/macOS).
- **Add-on B (Central Memory MCP / Qdrant — 3 Mode):** Menyalin `mcp/` & `memory/`, cek Python 3 terlebih dahulu, opsi `.venv` + `requirements.txt`, serta pilihan 3 mode Qdrant:
  - **`Local` (Embedded — Default):** Zero-setup tanpa VPS/Docker/service; menyimpan vector di `~/.gemini/memory/qdrant_local` via env `QDRANT_LOCAL_PATH` (otomatis skip Add-on C).
  - **`Localhost` (Native Server `127.0.0.1:6333`):** Mengunduh binary rilis resmi Qdrant versi ter-pin (`v1.21.0`, dukungan override opsional `ANTIGRAVITY_QDRANT_VERSION` / `ANTIGRAVITY_QDRANT_SHA256`) dengan verifikasi SHA-256 fail-closed ke `~/.gemini/bin/` + `qdrant-config.yaml` untuk multi-session & Web Dashboard lokal tanpa Docker (otomatis skip Add-on C).
  - **`Remote` (VPS):** Menggunakan `QDRANT_URL` + `QDRANT_API_KEY` (menawarkan Add-on C SSH Tunnel di Windows).
- **Add-on C (Qdrant SSH Tunnel Auto-Start — Khusus Windows, Mode `Remote`):** Menyalin `scripts/qdrant-tunnel.ps1` untuk lingkungan jaringan kantor/restricted.

Pilihan (`uiLanguage`, `centralMemory`, `qdrantMode`, `sshTunnel`, `responseLanguage`) disimpan di `~/.gemini/.addons.json` agar `update`, `verify`, dan `uninstall` otomatis memakai ulang bahasa CLI serta modul yang Anda pilih.

### Windows (PowerShell)

```powershell
# Mode interaktif (memilih bahasa CLI en/id lebih dulu, lalu bahasa balasan AI, Add-on A/B/C & mode Qdrant):
powershell -ExecutionPolicy Bypass -File .\install.ps1

# Mode non-interaktif dengan output CLI Bahasa Indonesia & Central Memory Local Embedded (tanpa VPS):
powershell -ExecutionPolicy Bypass -File .\install.ps1 -UiLanguage id -GeminiMdMode Skip -ResponseLanguage "Bahasa Indonesia" -WithSecurityTools -WithMemory -QdrantMode Local

# Mode non-interaktif dengan Central Memory Remote VPS + SSH Tunnel:
powershell -ExecutionPolicy Bypass -File .\install.ps1 -GeminiMdMode Skip -ResponseLanguage "English" -WithSecurityTools -WithMemory -QdrantMode Remote -WithTunnel
```

> **Parameter Windows (`install.ps1`, plus `-UiLanguage` di `update.ps1`/`verify.ps1`/`uninstall.ps1`):**
> - `-UiLanguage en|id` (bahasa output/prompt CLI; mode interaktif menampilkan pilihan `[1] English (Default) | [2] Bahasa Indonesia` sebelum Preflight, mode non-interaktif default ke `en`; terpisah dari `-ResponseLanguage`)
> - `-GeminiMdMode Prompt|Overwrite|Merge|Skip`
> - `-ResponseLanguage <Language>` (bahasa balasan agent di `GEMINI.md`; default: `English`, interaktif menyediakan `English`, `Bahasa Indonesia`, atau `Custom`)
> - `-InstallRtk` (install binary CLI `rtk` via `winget`)
> - `-WithSecurityTools` (install `gitleaks` & `trivy` via `winget`; `semgrep` otomatis di-skip di Windows)
> - `-WithMemory` (pasang Central Memory MCP + `memory/*.md` + opsi `.venv`)
> - `-QdrantMode Local|Localhost|Remote` (default: `Local` bila `-WithMemory` diset)
> - `-WithTunnel` (pasang skrip Qdrant SSH Tunnel Windows; hanya untuk mode `Remote`)

### Linux / macOS (Bash)

```bash
chmod +x install.sh
# Mode interaktif (memilih bahasa CLI en/id sebelum Preflight):
bash install.sh

# Mode non-interaktif dengan Add-on (Local Embedded / Localhost / Remote):
bash install.sh --ui-language=id --gemini-mode=skip --response-language="Bahasa Indonesia" --with-security-tools --with-memory --qdrant-mode=local
```

> **Parameter Unix/macOS (`install.sh`, plus `--ui-language=en|id` di `update.sh`/`verify.sh`/`uninstall.sh`):** `--ui-language=en|id` (bahasa output CLI; default `en` saat non-interaktif), `--gemini-mode=prompt|overwrite|merge|skip`, `--response-language=<lang>` (default: `English`), `--with-security-tools`, `--with-memory`, `--qdrant-mode=local|localhost|remote`.

---

## 📋 Prerequisites Windows & Setup Lanjutan (Opsional)

### 1. Security Scanners Lokal (Deterministic Gate)
```powershell
winget install Gitleaks.Gitleaks
winget install AquaSecurity.Trivy
```
*(Bila belum terpasang, `verify-gate.mjs` / `verify-gate.ps1` tetap berjalan aman dan melewati scanner yang belum tersedia.)*

### 2. Central Memory MCP (Python 3.13 + Qdrant)
1. Pastikan **Python 3.13** (atau 3.10+) terpasang, lalu buat virtual environment di `%USERPROFILE%\.gemini\mcp\.venv`:
   ```powershell
   python -m venv "$env:USERPROFILE\.gemini\mcp\.venv"
   & "$env:USERPROFILE\.gemini\mcp\.venv\Scripts\pip.exe" install -r "$env:USERPROFILE\.gemini\mcp\requirements.txt"
   ```
2. Salin entri dari `mcp_config.example.json` ke `%USERPROFILE%\.gemini\antigravity\mcp_config.json` sesuai mode Qdrant pilihan Anda:
   - **Mode `Local` (Embedded, tanpa VPS):** gunakan entri `central_memory_local` (set `QDRANT_LOCAL_PATH` ke `<USER_HOME>/.gemini/memory/qdrant_local`, tanpa `QDRANT_URL`/`QDRANT_API_KEY`).
   - **Mode `Localhost` (Native Server):** gunakan entri `central_memory` dengan `QDRANT_URL=http://127.0.0.1:6333` (jalankan `~/.gemini/bin/qdrant(.exe) --config-path ~/.gemini/bin/qdrant-config.yaml`).
   - **Mode `Remote` (VPS):** gunakan entri `central_memory` dan ganti placeholder `<USER_HOME>`, `<QDRANT_URL>`, serta `<QDRANT_API_KEY>`.
3. **Single Source of Truth untuk Rules:** `plugins/antigravity-sdlc/rules/ENGINEERING_RULES.md` adalah sumber tunggal aturan engineering; `central_memory_mcp.py` (`memory_get_rules`) membacanya terlebih dahulu, dan instalasi Add-on B otomatis menyinkronkannya ke `~/.gemini/memory/GLOBAL_RULES.md` untuk reader eksternal.

#### Operasional Central Memory, Troubleshooting & Smoke Test
- **Cache Schema & Snapshot Sesi:** Antigravity men-cache schema tool MCP di `~/.gemini/antigravity/mcp/central_memory/*.json` dan membekukan `<mcp_servers>` per sesi chat. Setelah mengubah `mcp_config.json`, menyalakan Qdrant, atau membuka SSH tunnel, **restart Antigravity atau buka sesi chat baru** agar schema dan status server ter-refresh.
- **Phase 0 Lookup & Phase 5 Sync:** Pada task multi-file, `team-lead` menjalankan `memory_search` di Phase 0 (memeriksa `blueprint_fingerprint` dan `stale: false` agar tidak scan ulang repo yang strukturnya tidak berubah) lalu menyimpan keputusan terbaru atau menghapus entri usang lewat `memory_store` / `memory_forget` di Phase 5.
- **Smoke Test Cepat:** Di sesi chat baru, jalankan prompt:
  > *"Panggil `central_memory.memory_search` dengan `query="architecture"` dan `limit=3`, lalu ringkas `blueprint_fingerprint` serta status `stale` yang kembali."*

### 3. Auto-Start SSH Tunnel di Windows Task Scheduler (Jaringan Kantor / Restricted)
1. Set environment variable user (sekali saja):
   ```powershell
   [Environment]::SetEnvironmentVariable("QDRANT_SSH_HOST", "<SSH_USER>@<VPS_IP>", "User")
   [Environment]::SetEnvironmentVariable("QDRANT_SSH_PORT", "22", "User")
   ```
2. Buat Task di **Windows Task Scheduler** bernama `Antigravity-Qdrant-Tunnel`:
   - **Trigger:** *At log on* (user Anda).
   - **Action:** *Start a program* → Program: `pwsh.exe` (atau `powershell.exe`), Arguments: `-NoProfile -File "%USERPROFILE%\.gemini\scripts\qdrant-tunnel.ps1"` (atau jalankan `ssh.exe` langsung dengan `-N -L 127.0.0.1:6333:127.0.0.1:6333 <SSH_USER>@<VPS_IP>`).
   - Tunnel berjalan (`127.0.0.1:6333` → VPS) dengan named Mutex single-instance guard dan auto-reconnect tanpa launcher hidden `wscript`/`.vbs` yang rawan AV/EDR.

### 4. Ringkasan Setup Qdrant Native (Non-Docker) di Ubuntu VPS
Untuk VPS hemat RAM tanpa Docker:
1. Unduh static binary release resmi Qdrant Linux (`qdrant-x86_64-unknown-linux-musl.tar.gz`) ke `/usr/local/bin/qdrant` dan buat `/etc/qdrant/config.yaml` dengan bind **`host: 127.0.0.1`**, **`http_port: 6333`**, dan `service.api_key: "<QDRANT_API_KEY>"`.
2. Jalankan sebagai service `systemd` (`/etc/systemd/system/qdrant.service`) dengan pembatasan memori **`MemoryMax=300M`**, `Restart=always`, lalu aktifkan via `systemctl enable --now qdrant`.
3. Akses dari laptop secara aman melalui SSH port forwarding (`127.0.0.1:6333`), sehingga port Qdrant tidak perlu diekspos ke internet publik.

---

## 🛠️ Cara Instalasi Manual

Jika Anda ingin menyalin file secara manual tanpa menjalankan skrip installer:

1. **Salin seluruh file agent (`agents/*.md`)** ke kedua direktori berikut:
   - Windows: `%USERPROFILE%\.gemini\config\agents\` & `%USERPROFILE%\.gemini\antigravity\agents\`
   - Linux / macOS: `~/.gemini/config/agents/` & `~/.gemini/antigravity/agents/` (boleh berupa symlink)
2. **Salin plugin `antigravity-sdlc` (`plugins/antigravity-sdlc/`)** ke `%USERPROFILE%\.gemini\config\plugins\antigravity-sdlc\` atau `~/.gemini/config/plugins/antigravity-sdlc/`, lalu ganti `__HOOK_SCRIPT_PATH__` di `hooks.json` dengan path absolut ke `hooks/sdlc-guardrails.mjs` (set `"enabled": false` jika `node` tidak terpasang).
3. **Salin folder plugin RTK (`plugins/rtk/`)** ke `%USERPROFILE%\.gemini\config\plugins\rtk\` atau `~/.gemini/config/plugins/rtk/`.
4. **(Mirror CLI Opsional) Salin `plugins/antigravity-sdlc/scripts/verify-gate.mjs` & `verify-gate.ps1`** ke `~/.gemini/scripts/` (agent QA di sandbox memakai salinan di `~/.gemini/config/plugins/antigravity-sdlc/scripts/`).
5. **Salin atau gabungkan `templates/GEMINI.md`** ke `~/.gemini/GEMINI.md`.

---

## ✅ Verifikasi, Update & Rollback

### 1. Health-Check Instalasi (`verify`)
```powershell
# Windows (PowerShell)
powershell -ExecutionPolicy Bypass -File .\verify.ps1
```
```bash
# macOS / Linux
bash verify.sh
```

### 2. Sinkronisasi / Update Bundle (`update`)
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

- **Contoh Prompt Nyata ([CHEATSHEET.id.md](CHEATSHEET.id.md) | [English](CHEATSHEET.md)):** Berisi skenario siap pakai untuk memicu `team-lead` (dengan rasio `30-70` / `50-50`), `code-explorer`, `webforms-legacy`, `db-engineer`, `devops-release`, `qa-auditor`, `pr-fixer`, dan `ui-prototyper`.
- **Template Proyek Tim (`templates/`):**
  - Salin `templates/.antigravityignore` ke root proyek tim sebagai `.antigravityignore` agar folder build (`bin/`, `obj/`, `node_modules/`, `.svelte-kit/`, `*.db-wal`, dll.) tidak memakan kuota token.
  - Salin `templates/AGENTS.md` ke root proyek tim sebagai `AGENTS.md` lalu sesuaikan placeholder Tech Stack dan perintah build/test.
  - `templates/agy-fast.AGENTS.local.md`: Guardrail bridge SDLC yang otomatis disinkronkan oleh `install`/`update` ke `~/.gemini/config/plugins/agy-fast/rules/AGENTS.local.md` saat plugin opsional `agy-fast` terdeteksi (*Silent Skip* bila tidak terpasang; file custom user tanpa marker managed tidak pernah ditimpa atau dihapus).
- **Preset Guardrail Per-Repo, Custom Verify Commands & Opt-Out (Repo Pihak Ketiga / Klien):** Secara default, aturan ketat DB-first dan searchable dropdown berlaku di semua proyek. Untuk repo pihak ketiga yang memakai EF Core migrations, CLI DB tertentu, native `<select>`, atau stack build/test khusus, tambahkan `.antigravity-sdlc.json` di root repo (atau marker `<!-- antigravity-sdlc: allowEfMigrations=true, dropdownPolicy=off -->` di `AGENTS.md`):
  ```json
  {
    "preset": "third-party-relaxed",
    "allowDirectDbCli": ["sqlite3"],
    "customVerifyCommands": [
      { "name": "Go unit tests", "command": "go", "args": ["test", "./..."] }
    ]
  }
  ```
  Nilai `"preset"` yang didukung: `"db-first-strict"` (default), `"code-first"`, dan `"third-party-relaxed"` (field eksplisit menimpa default preset). `allowDirectDbCli` menerima `boolean` atau array nama CLI huruf kecil (`sqlcmd`, `sqlite3`, `psql`, `mysql`, `sqlpackage`, `invoke-sqlcmd`); `dropdownPolicy` menerima `"strict" | "relaxed" | "off"`. `customVerifyCommands` di `verify-gate.mjs` dibatasi ketat ke nama executable build/test dalam allowlist (`dotnet`, `npm`, `node`, `python`/`python3`, `pytest`, `go`, `cargo`, `composer`, `mvn`, `gradle`, `php`, `tsc`, `eslint`, `vitest`, `ruff`, `mypy`) dengan blokir flag inline-eval, pembatasan `cwd` di dalam root repo, dan validasi `sdlc-guardrails.mjs` (gunakan `--no-custom-commands` untuk menonaktifkan `customVerifyCommands` pada runner remote). Override env `SDLC_ALLOW_EF_MIGRATIONS=1`, `SDLC_ALLOW_DB_CLI=1`, dan `SDLC_GUARDRAIL_FAIL_CLOSED=0` (opt-out dari default fail-closed untuk payload stdin hook yang korup) juga didukung. Aturan keamanan Git/wipe destruktif **tidak pernah** bisa di-bypass. *(Batas Keamanan: Hook `PreToolUse` adalah jaring pengaman deterministik untuk LLM, bukan pengganti aturan branch protection di GitHub/GitLab.)*
- **Mode Lite, Stack Packs & Ekspor Lintas IDE (`scripts/cli.mjs`, `scripts/export-agents.mjs`):**
  - **Mode Lite (`-Lite` / `--lite`):** Menginstal Core agent netral-stack (`team-lead`, `pr-fixer`, `code-explorer`, `devops-release`, `ui-prototyper`, `qa-auditor`, `fullstack-engineer`), `plugins/antigravity-sdlc/` (termasuk 5 Core `skills/*/SKILL.md`: `dotnet-webforms-patterns`, `frontend-mobile-patterns`, `portainer-harbor-deploy`, `dotnet-cqrs-patterns`, `db-sql-patterns`), dan `templates/GEMINI.md` tanpa RTK, Central Memory, maupun scanner keamanan.
  - **Stack Add-ons Opsional (`-Stacks` / `--stacks=all|none|dotnet,webforms,frontend-mobile,db` & `-AddStacks` / `--add-stacks=`):** Aktifkan/nonaktifkan agent spesialis (`dotnet-backend`, `webforms-legacy`, `frontend-mobile`, `db-engineer`) sesuai kebutuhan sambil tetap menjaga fallback `fullstack-engineer` + Core `SKILL.md`.
  - **Exporter Lintas IDE:** Jalankan `node scripts/export-agents.mjs --target=claude|cursor|codex|kilo|all --out=<dir>` untuk mengompilasi `agents/*.md` + `ENGINEERING_RULES.md` ke format `.claude/agents/*.md`, `.cursor/rules/*.mdc`, `AGENTS.md` terpadu, atau `.kilo/` per proyek.
  - **Kebersihan Plan (`templates/.gitignore`):** Salin `templates/.gitignore` untuk mengabaikan `.gemini/plans/` dan `graphify-out/` secara default; `verify-gate.mjs` mengeluarkan `[WARN]` non-failing jika file aktif `.gemini/plans/*.md` melebihi 10 file.
- **Konfigurasi MCP (`mcp_config.example.json`):** Referensi konfigurasi MCP server (`context7`, `central_memory`, dan `central_memory_local`) untuk digabungkan ke `~/.gemini/antigravity/mcp_config.json` *(plugin opsional `agy-fast` dipasang sebagai plugin Antigravity native sehingga tidak diduplikasi di `mcp_config.json`)*.

### Matriks UI, Docs & Browser Verification MCP / Skill Opsional (Silent Skip Jika Tidak Aktif)

| Tool / Skill | Agent Terkait | Kegunaan Utama | Kebijakan Pemicu |
| :--- | :--- | :--- | :--- |
| **`context7` / `context7_context7`** | `dotnet-backend`, `frontend-mobile`, `fullstack-engineer`, `devops-release` | Lookup dokumentasi resmi & cek base image Docker, GitHub Actions, `.NET`/EF Core/MAUI, atau package yang deprecated | Opt-in lewat `resolve-library-id` + `query-docs`; Silent Skip jika tidak aktif. |
| **`svelte` MCP** | `frontend-mobile`, `qa-auditor` | Dokumentasi Svelte 5 / SvelteKit (`list-sections`, `get-documentation`) & audit `svelte-autofixer` | Aktif saat file `.svelte` diubah; Silent Skip jika tidak aktif. |
| **`mobbin` / `mobbin_mobbin`** | `ui-prototyper`, `frontend-mobile` | Referensi screen/flow aplikasi nyata & inspirasi redesign (`best-practices` + `search` skills) | Opt-in hanya saat inspirasi UI / redesign diminta; Silent Skip di luar itu. |
| **`modern-web-guidance` skill** | `ui-prototyper`, `frontend-mobile` | Best practice modern HTML/CSS/DOM (dialog/popover, custom select, tabel, dark mode, form, aksesibilitas) | Dijalankan sebelum membuat pola UI HTML/CSS/DOM kompleks; Silent Skip jika offline/tidak tersedia. |
| **`chrome_devtools` / `browse`** | `ui-prototyper`, `qa-auditor` *(read-only)* | Inspeksi DOM/console/layout hasil render secara live | **Khusus URL-gated:** hanya berjalan jika pengguna memberi URL eksplisit; Silent Skip selain itu. |

### Matriks Code-Navigation MCP Opsional (100% Opsional, Tanpa Setup Wajib)

Seluruh tool navigasi kode memakai **Silent Skip** bila tidak ada di `<mcp_servers>`, dan otomatis fallback ke `rg` + `read_file` bertarget:

| Tool | Agent Terkait | Kegunaan Utama | Kebijakan, Isolasi & Wajib Fallback `rg` |
| :--- | :--- | :--- | :--- |
| **`Graphify`** | `code-explorer`, `qa-auditor` *(ringkasan via `team-lead`)* | Peta arsitektur & god-node repo (`Lane 3`) | Jaga agar tidak stale via `graphify hook install` (`post-commit`), `/graphify . --watch`, atau `/graphify . --update`. Artefak mentah diabaikan lewat `.antigravityignore`. |
| **`agy-fast`** *(Plugin Antigravity)* | **Read-only:** `code-explorer`, `qa-auditor` • **Opt-in penuh:** `pr-fixer`, `fullstack-engineer`, `dotnet-backend`, `frontend-mobile` | Batching MCP lokal (`batch_search`, `quick_outline`, `read_slices`, `apply_edits`, `run_checks`) dengan batas inline `<= 8.8 KB` + snapshot `SessionStart` | **Berdampingan dengan `rtk`:** `agy-fast` mem-batch pencarian/outline/edit/check MCP sedangkan `rtk` mengompresi output `run_command` bawaan. `code-explorer` & `qa-auditor` secara eksplisit **DILARANG** memanggil `apply_edits` atau `run_checks` (verifikasi tetap lewat `run_command`). `db-engineer` & `webforms-legacy` tetap dikecualikan (tanpa `inheritMcp: true`). |

#### Setup Opsional `agy-fast` & Auto-Sync Guardrail Bridge

- **Windows (PowerShell):**
  ```powershell
  # 1. Pasang plugin agy-fast terlebih dahulu (bila belum terpasang)
  irm https://raw.githubusercontent.com/INK-Q/agy-fast/main/install.ps1 | iex

  # 2. Sinkronkan antigravity-custom-agents (otomatis men-deploy templates/agy-fast.AGENTS.local.md -> ~/.gemini/config/plugins/agy-fast/rules/AGENTS.local.md)
  powershell -ExecutionPolicy Bypass -File .\update.ps1
  powershell -ExecutionPolicy Bypass -File .\verify.ps1

  # 3. Cek kesehatan agy-fast
  node "$env:USERPROFILE\.gemini\config\plugins\agy-fast\scripts\install.mjs" doctor
  ```
- **Linux / macOS (Bash):**
  ```bash
  # 1. Pasang plugin agy-fast mengikuti panduan resmi repo INK-Q/agy-fast (bila belum terpasang)

  # 2. Sinkronkan antigravity-custom-agents (otomatis men-deploy AGENTS.local.md ke agy-fast/rules/)
  bash update.sh
  bash verify.sh

  # 3. Cek kesehatan agy-fast
  node "$HOME/.gemini/config/plugins/agy-fast/scripts/install.mjs" doctor
  ```
  *(Fallback manual bila Anda menginstal `agy-fast` setelah `update`: salin `templates/agy-fast.AGENTS.local.md` ke `~/.gemini/config/plugins/agy-fast/rules/AGENTS.local.md`, lalu restart Antigravity atau buka sesi chat baru.)*

> **Batas Keamanan (`agy-fast` vs Hook `PreToolUse`):** Hook `PreToolUse` milik `antigravity-sdlc` (`hooks.json`) saat ini hanya mencegat tool bawaan `run_command` secara deterministik. Perintah shell di dalam `agy-fast` (`run_checks`, `apply_edits(verify)`) berjalan lewat server MCP eksternal di luar `commandExecutionPolicy: sandbox` dan `sdlc-guardrails.mjs`. Oleh karena itu `AGENTS.local.md` adalah **soft prompt guardrail** (bukan blokir shell deterministik). Untuk proteksi shell deterministik penuh, batasi tool lewat env `AGY_FAST_TOOLS` (runtime) atau `--tools` di `~/.gemini/config/plugins/agy-fast/mcp_config.json`:
> - **Strict Shell Sandbox (rekomendasi keamanan maksimal):** `AGY_FAST_TOOLS=batch_search,quick_outline,read_slices,apply_edits` *(menonaktifkan `run_checks` agar 100% perintah shell tetap lewat `run_command` + `sdlc-guardrails.mjs` + `rtk`)*
> - **Native Inline Diff:** `AGY_FAST_TOOLS=batch_search,quick_outline,read_slices,run_checks` *(tetap memakai `edit_file` bawaan Antigravity)*
> - **Read-Only Ultra-Strict:** `AGY_FAST_TOOLS=batch_search,quick_outline,read_slices` *(atau profil bawaan `node "$HOME/.gemini/config/plugins/agy-fast/scripts/install.mjs" config --profile readonly` — hanya batch search/outline/slice; seluruh edit & shell lewat tool bawaan)*
> - **Tips Windows:** `agy-fast doctor` memvalidasi `mcp_config.json` secara langsung (mengabaikan env shell `AGY_FAST_TOOLS`). Agar pembatasan custom 4 tool konsisten lintas restart dan terbaca oleh `doctor`, tambahkan `"--tools", "batch_search,quick_outline,read_slices,apply_edits"` (dan hapus `"run_checks"` dari `"tools"`) di `agy-fast/mcp_config.json` dalam format **UTF-8 tanpa BOM** (mis. via `node`, hindari PowerShell 5.1 `Set-Content -Encoding UTF8`), lalu restart penuh Antigravity.

> **Wajib Fallback Blind-Spot:** Setiap agent selalu fallback ke `rg` + `read_file` untuk **CQRS `IMediator.Send(...)`**, **binding DI interface**, **legacy WebForms** (`.aspx` / `.ascx` ↔ `.aspx.cs` / `.designer.cs`), **`.svelte`** runes/template, **`.sql`**, dan **.NET MAUI Hybrid Blazor** markup `.razor` / `@code { ... }` / `@bind` / `EventCallback` (sementara `.ts` / `.cs` / `.razor.cs` / Services tetap bisa memakai batching `agy-fast`).

---

## ✅ Cara Memverifikasi di Antigravity / Gemini CLI

1. Tutup dan buka kembali **Antigravity** (atau mulai sesi Gemini CLI baru).
2. Pastikan agent utama (`team-lead` dan `pr-fixer`) muncul di daftar pilihan agent/mode atau dapat dipanggil.
3. Jalankan prompt uji singkat ke `team-lead`, misalnya:
   > *"Cek daftar subagent dan skill yang tersedia di konfigurasi saya saat ini."*
4. Pastikan agent mengenali ke-9 subagent (`code-explorer`, `fullstack-engineer`, `dotnet-backend`, `webforms-legacy`, `frontend-mobile`, `db-engineer`, `devops-release`, `ui-prototyper`, `qa-auditor` — atau 5 Core subagent bila diinstal dengan `--lite`) serta aturan global di `GEMINI.md`.

---

## ❓ FAQ & Troubleshooting

- **PowerShell menolak menjalankan `install.ps1` ("running scripts is disabled on this system"):**
  Jalankan dengan `powershell -ExecutionPolicy Bypass -File .\install.ps1`.
- **Error izin SymbolicLink di Windows (`PrivilegeNotHeld`):**
  Skrip `install.ps1` otomatis fallback menyalin file langsung ke `.gemini\antigravity\agents\`.
- **`install.sh` error `\r: command not found` di Linux/macOS:**
  Jalankan `sed -i 's/\r$//' install.sh` atau `bash install.sh`.
- **Saya sudah punya `GEMINI.md` pribadi:**
  Installer tidak langsung menimpa `GEMINI.md` Anda—skrip menanyakan apakah ingin backup + `overwrite`, backup + `merge`, atau `skip`.

---

## ❤️ Dukungan

Antigravity Custom Agents gratis dan open-source di bawah [Lisensi MIT](LICENSE). Jika koleksi agent dan plugin ini membantu menghemat waktu atau merapikan alur kerja pengembangan Anda, Anda dapat mendukung pengembangan dan pemeliharaan proyek open-source ini:

- **Global (PayPal / Kartu):** [Support di Ko-fi](https://ko-fi.com/kevinap29)
- **Indonesia (QRIS / GoPay / OVO / DANA):** [Traktir Kopi di Trakteer](https://trakteer.id/kevinap29)
