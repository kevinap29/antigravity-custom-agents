# 🎯 Antigravity Custom Agents — Prompt Cheatsheet

🌐 [English](CHEATSHEET.md) | **Bahasa Indonesia**

Panduan cepat contoh prompt nyata untuk memicu masing-masing agent dan workflow di **Antigravity / Gemini CLI**.

> **Default Tanpa Ribet:** Anda **tidak wajib** memasang Graphify, Central Memory, RTK, atau MCP tambahan untuk memakai prompt di bawah—semua fitur opsional otomatis *Silent Skip* saat belum tersedia, dan `team-lead` otomatis memilih jalur kerja (`Lane 1 (Direct)` `100-0` untuk docs/micro, `Lane 2 (Small)` `50-50` untuk fix kecil, `Lane 3 (Full SDLC)` `30-70` untuk fitur standar/kompleks).

---

## 0. Starter Prompt 30 Detik (Mulai dari Sini)

Baru menginstal (termasuk mode `-Lite` / `--lite`) dan ingin langsung bekerja tanpa memikirkan fase atau rasio:

- **Fix kecil atau perubahan yang sudah jelas (`gas` / `express` — langsung jalan tanpa jeda konfirmasi):**
  ```text
  @team-lead gas: Tambahkan field opsional `notes` (maks 250 karakter) di `UpdateShiftRequest` dan modal edit `/shifts`. Pastikan build & test hijau.
  ```
- **Fitur standar (otomatis planning, delegasi `30-70`, dan QA):**
  ```text
  @team-lead Tambahkan pagination (`page`, `pageSize`) di `GET /api/orders` dan sesuaikan tampilan tabel Orders.
  ```
- **Beresin komentar review PR:**
  ```text
  @pr-fixer Perbaiki komentar PR berikut dengan minimal diff dan buatkan draft balasan siap salin:
  <tempel komentar di sini>
  ```

> **Tips Bahasa CLI:** Seluruh skrip lifecycle (`install`, `update`, `verify`, `uninstall`) menyediakan pilihan bahasa CLI (`[1] English (Default) | [2] Bahasa Indonesia`) saat mode interaktif, menyimpan `uiLanguage` ke `~/.gemini/.addons.json`, serta mendukung flag `-UiLanguage en|id` (PowerShell) atau `--ui-language=en|id` (Bash). Pengaturan ini terpisah dari `-ResponseLanguage` / `--response-language` di `GEMINI.md`.

---

## 1. Fitur Fullstack Baru & Rasio Delegasi (`30-70` / `50-50`) — `team-lead`

Gunakan Main Agent `team-lead` saat membangun fitur end-to-end agar discovery (`code-explorer`), perencanaan, backend, frontend, dan QA terkoordinasi otomatis.
- Default untuk **`Lane 3 (Full SDLC)`** adalah **`30-70`** (hemat token orchestrator).
- Tambahkan **`rasio 50-50`** untuk refactor sensitif (auth, transaksi DB, legacy tricky) agar `team-lead` ikut membaca file inti secara langsung bersama `code-explorer`.
- Tambahkan **`express`** (atau **`gas`**) jika requirement, endpoint/field, dan scope UI sudah eksplisit serta tidak ambigu (tanpa perubahan destruktif/breaking) agar `team-lead` langsung menggabungkan Phase 0 planning + eksekusi tanpa berhenti di Ambiguity Gate.

```text
@team-lead Saya ingin menambah fitur Manajemen Shift Karyawan (rasio 30-70):
- Backend (.NET 8 CQRS): endpoint GET/POST/PUT /api/shifts dengan validasi bentrok jam.
- Database (SQLite WAL): tabel `shifts` (DB-first, buat skrip SQL terpisah).
- Frontend (SvelteKit + Tailwind): halaman `/shifts` dengan modal form tambah/edit.
Tolong buat plan dulu di .gemini/plans/, lalu delegasikan implementasi dan akhiri dengan QA review.
```

- **Mode Express / Auto-Proceed (`express` / `gas`):**
  ```text
  @team-lead gas: Tambahkan field opsional `notes` (maks 250 karakter, nullable string) ke `POST/PUT /api/shifts` dan modal form `/shifts` yang sudah ada.
  Tidak perlu ubah skema DB (kolom sudah tersedia). Langsung jalan dari planning ke implementasi lalu tutup dengan QA.
  ```

---

## 2. Discovery Codebase Read-Only — `code-explorer`

Gunakan langsung (atau otomatis dipanggil oleh `team-lead` di `Lane 3 (Full SDLC)` Phase 0) untuk memetakan stack, file target, helper DRY, dan blast radius tanpa membebani context utama.

```text
@code-explorer Petakan modul Authentication & Session pada repo ini:
- Identifikasi entry point, middleware, DTO eksisting, dan helper validasi yang bisa di-reuse.
- Laporkan status Graphify (`FOUND` atau `NOT_FOUND`) serta blast radius jika masa berlaku token diubah.
```

---

## 3. Fitur & Maintenance Legacy ASP.NET WebForms — `webforms-legacy`

Cocok untuk proyek `.NET Framework 4.x` (`.aspx`, `.ascx`, `.aspx.cs`, `.designer.cs`, `Web.config`, EF6/ADO.NET).

```text
@webforms-legacy Tambahkan kolom filter "Status Approval" pada halaman `Pages/ApprovalList.aspx` beserta binding ke `GridView` di `ApprovalList.aspx.cs`.
Pastikan sinkronisasi `.designer.cs` dan pendaftaran file di `.csproj` non-SDK tetap utuh tanpa merusak ViewState atau event eksisting.
```

---

## 4. Desain DB-First & T-SQL — `db-engineer`

Gunakan untuk merancang skema tabel, index, stored procedure, atau optimasi query SQLite/SQL Server (tanpa Code-First migration).

```text
@db-engineer Buatkan skrip SQL DB-first untuk SQL Server:
1. Tabel `InventoryTransactions` dengan index komposit `(WarehouseId, CreatedAt DESC)`.
2. Stored procedure `usp_RecordStockMovement` yang atomik (transaksi + validasi stok minus).
Jangan eksekusi SQL langsung ke database; simpan hasilnya ke folder `database/scripts/` untuk direview.
```

---

## 5. Portainer Stack, Docker & Harbor CI/CD — `devops-release`

Gunakan untuk membuat `Dockerfile` multi-stage hemat RAM, `docker-compose.yml` ramah Portainer, workflow GitHub Actions ke Harbor, atau konfigurasi `systemd`/`cloudflared`.

```text
@devops-release Siapkan konfigurasi deployment untuk service .NET 8 API ini:
1. `Dockerfile` multi-stage non-root user.
2. `docker-compose.yml` ramah Portainer Stack (named volume, healthcheck, log rotation, mem_limit 512m).
3. Workflow `.github/workflows/build-push-harbor.yml` untuk build dan push image bertag commit SHA & semver ke Harbor registry.
```

---

## 6. Review PR, Keamanan & Zero-Regression — `qa-auditor` & `pr-fixer`

- **Audit kualitas & regresi sebelum merge (`qa-auditor`):**
  ```text
  @qa-auditor Lakukan audit perubahan pada branch saat ini terhadap `main`.
  Periksa sinkronisasi kontrak DTO API vs SvelteKit, potensi N+1 query, IDisposable, dan jalankan `verify-gate.mjs` / `dotnet test` / `npm run check`.
  ```
- **Eksekusi komentar review PR bot/reviewer (`pr-fixer`):**
  ```text
  @pr-fixer Berikut daftar komentar review pada PR #42:
  1. [File: OrderHandler.cs:58] Gunakan transaksi atomik saat update stok dan status order.
  2. [File: +page.svelte:112] Tangani state error 409 Conflict dari API.
  Tolong perbaiki dengan minimal diff, jalankan ulang test, lalu buatkan draft balasan markdown siap salin untuk setiap komentar.
  ```

---

## 7. HTML Prototype Standalone — `ui-prototyper`

Gunakan sebelum menulis kode SvelteKit atau Blazor untuk validasi layout & UX dengan cepat.

```text
@ui-prototyper Buatkan prototipe UI interaktif standalone (1 file HTML sesuai CSS/icon library proyek) untuk halaman "Dashboard Monitoring Tiket".
Harus ada filter status, search bar real-time, tabel responsif, dan slide-over detail tiket dengan data dummy yang realistis.
```
