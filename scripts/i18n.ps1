<#
.SYNOPSIS
    Shared EN/ID i18n message catalog and UI language resolver for Antigravity lifecycle scripts (PowerShell 5.1 & 7+).
#>

$script:CurrentUiLanguage = "en"

$script:I18nMessages = @{
    "en" = @{
        "common_target_dir" = "Target directory: {0}"

        "install_err_missing_core" = "Core bundle asset not found at: {0}"
        "install_banner_title_win" = "  Antigravity Custom Agents & Skills Installer (Windows)    "
        "install_preflight_start" = "[PREFLIGHT] Checking OS & environment tools..."
        "install_preflight_os_win" = "  - OS       : Windows ({0})"
        "install_preflight_python_ok" = "  [OK]   python   : {0} ({1})"
        "install_preflight_python_miss" = "  [MISS] python   : Python 3 not found (required only for Central Memory add-on)"
        "install_preflight_node_ok" = "  [OK]   node     : {0}"
        "install_preflight_node_miss" = "  [MISS] node     : Node.js not found (antigravity-sdlc-guardrails hook will be disabled)"
        "install_preflight_ssh_ok" = "  [OK]   ssh      : {0}"
        "install_preflight_ssh_miss" = "  [MISS] ssh      : OpenSSH client not found"
        "install_preflight_winget_ok" = "  [OK]   winget   : {0}"
        "install_preflight_winget_miss" = "  [MISS] winget   : not available"
        "install_preflight_tool_ok" = "  [OK]   {0} : {1}"
        "install_preflight_tool_miss" = "  [MISS] {0} : not installed"
        "install_preflight_semgrep_skip" = "  [SKIP] semgrep  : semgrep is not natively supported on Windows"

        "install_core1_start" = "[CORE 1/5] Installing Custom Agents ({0} files)..."
        "install_core1_legacy_removed" = "  [~] Removed legacy agent during migration: {0}"
        "install_core1_same_dir" = "  [OK] {0} agents installed to config\agents (antigravity\agents already linked via directory link)."
        "install_core1_linked" = "  [OK] {0} agents linked via SymbolicLink to antigravity\agents."
        "install_core1_copied" = "  [OK] {0} agents copied directly to antigravity\agents."

        "install_core2_start" = "[CORE 2/5] Installing antigravity-sdlc Plugin (Skills, Rules, Guardrails)..."
        "install_core2_hook_disabled" = "  [WARN] 'node' CLI not found in PATH; 'antigravity-sdlc-guardrails' hook disabled (`"enabled`": false) to keep run_command safe."
        "install_core2_hook_enabled" = "  [OK] Guardrail hook active (node: {0})."
        "install_core2_legacy_skill_removed" = "  [~] Removed legacy skill during migration: {0}"
        "install_core2_ok" = "  [OK] antigravity-sdlc plugin installed to {0}."

        "install_core3_start" = "[CORE 3/5] Installing RTK Plugin (Token Optimizer)..."
        "install_core3_ok" = "  [OK] RTK plugin config copied to {0}."
        "install_core3_rtk_found" = "  [OK] 'rtk' CLI detected ({0})"
        "install_core3_rtk_missing" = "  [!] 'rtk' CLI binary not installed on system."
        "install_core3_rtk_prompt" = "      Winget detected. Install 'rtk' binary now via winget? (y/N)"
        "install_core3_rtk_running" = "  [*] Running: winget install --id rtk-ai.rtk -e"
        "install_core3_rtk_fail" = "  [WARN] 'rtk' installation via winget failed (exit code {0})."
        "install_core3_rtk_hint_winget" = "      To enable RTK output compression hook, run:"
        "install_core3_rtk_hint_manual_win" = "      Install 'rtk' binary with: winget install --id rtk-ai.rtk -e (or from rtk-ai/rtk repository)."

        "install_core4_start" = "[CORE 4/5] Installing Deterministic Gate Scripts (verify-gate.mjs & verify-gate.ps1)..."
        "install_core4_ok" = "  [OK] verify-gate.mjs & verify-gate.ps1 copied to {0}."

        "install_core5_start" = "[CORE 5/5] Configuring Global Profile & Guardrails (GEMINI.md)..."
        "install_core5_lang_prompt" = "  Select AI response language in GEMINI.md:"
        "install_core5_lang_options" = "    [1] English (Default) | [2] Bahasa Indonesia | [3] Custom"
        "install_core5_lang_ask" = "  Enter choice (1/2/3) [Default: 1]"
        "install_core5_lang_custom" = "  Enter response language (e.g. Japanese)"
        "install_core5_created" = "  [OK] New GEMINI.md created at {0} (ResponseLanguage={1})."
        "install_core5_exists" = "  [!] File {0} already exists."
        "install_core5_exists_action" = "      Select action:"
        "install_core5_exists_opt1" = "      [1] Backup & Overwrite with bundled GEMINI.md"
        "install_core5_exists_opt2" = "      [2] Backup & Merge (Append new content to bottom)"
        "install_core5_exists_opt3" = "      [3] Skip (Keep existing GEMINI.md)"
        "install_core5_exists_ask" = "      Enter choice (1/2/3) [Default: 3]"
        "install_core5_noninteractive_skip" = "  [!] Non-interactive mode & GEMINI.md already exists; keeping existing file (Skip)."
        "install_core5_backup" = "  [OK] Backup saved to: {0}"
        "install_core5_overwritten" = "  [OK] GEMINI.md overwritten successfully (ResponseLanguage={0})."
        "install_core5_merge_dup" = "  [!] Section 'Global Developer Profile & Rules' already detected in GEMINI.md. Skipping duplication."
        "install_core5_merged" = "  [OK] GEMINI.md content merged successfully (ResponseLanguage={0})."
        "install_core5_kept" = "  [SKIP] Existing GEMINI.md preserved without changes."

        "install_addona_start_win" = "[ADD-ON A] Security Scanners (gitleaks & trivy)..."
        "install_addona_semgrep_skip_win" = "  [SKIP] semgrep is not natively supported on Windows (runs on Linux/macOS/CI only)."
        "install_addona_all_ok_win" = "  [OK] gitleaks & trivy are already installed."
        "install_addona_prompt_win" = "  Install missing security scanners ({0}) via winget? (y/N)"
        "install_addona_winget_run" = "  [*] Running: winget install --id {0} -e"
        "install_addona_winget_fail" = "  [WARN] Installation of '{0}' via winget failed (exit code {1})."
        "install_addona_winget_missing" = "  [WARN] winget is not available. Install manually: winget install Gitleaks.Gitleaks; winget install AquaSecurity.Trivy"
        "install_addona_skipped" = "  [SKIP] Security scanners installation skipped."

        "install_addonb_start" = "[ADD-ON B] Central Memory MCP (Qdrant)..."
        "install_addonb_prompt" = "  Install Central Memory MCP Add-on (Qdrant + memory rules)? (y/N)"
        "install_addonb_no_python" = "  [WARN] Python 3 not found. Central Memory MCP Add-on safely skipped."
        "install_addonb_incomplete_src" = "  [WARN] Source folder mcp/ or memory/ is incomplete. Central Memory MCP Add-on skipped."
        "install_addonb_qdrant_prompt" = "  Select Qdrant mode for Central Memory MCP:"
        "install_addonb_qdrant_opt1" = "    [1] Local Embedded (no external server, stored in ~/.gemini/memory/qdrant_local) [Default]"
        "install_addonb_qdrant_opt2" = "    [2] Localhost Server (download official Qdrant binary to ~/.gemini/bin/, port 6333)"
        "install_addonb_qdrant_opt3_win" = "    [3] Remote VPS (external QDRANT_URL / HTTPS / optional SSH Tunnel)"
        "install_addonb_qdrant_ask" = "  Enter choice (1/2/3) [Default: 1]"
        "install_addonb_qdrant_selected" = "  [i] Selected Qdrant mode: {0}"
        "install_addonb_files_copied" = "  [OK] MCP & memory rules copied to {0} & {1}."
        "install_addonb_local_ready" = "  [OK] Qdrant Local Embedded directory ready at {0}."
        "install_addonb_local_hint" = "  [INFO] Example env in mcp_config.json:"
        "install_addonb_localhost_cfg" = "  [OK] Local Qdrant config created at {0}."
        "install_addonb_localhost_bin_exists" = "  [OK] Qdrant binary already available at {0}."
        "install_addonb_localhost_dl_win" = "  [*] Downloading official Qdrant binary (latest release) to {0}..."
        "install_addonb_localhost_dl_ok" = "  [OK] Qdrant binary downloaded to {0}."
        "install_addonb_localhost_extract_miss" = "  [WARN] Archive extracted but qdrant.exe not found in {0}."
        "install_addonb_localhost_dl_fail" = "  [WARN] Failed to download Qdrant binary (offline/blocked): {0}"
        "install_addonb_localhost_dl_manual_win" = "         Download manually from https://github.com/qdrant/qdrant/releases (qdrant-x86_64-pc-windows-msvc.zip) and extract to {0}."
        "install_addonb_localhost_run_hint" = "  [INFO] Run local Qdrant with: `"{0}`" --config-path `"{1}`""
        "install_addonb_localhost_url_hint" = "         Then set QDRANT_URL=http://127.0.0.1:6333 in mcp_config.json."
        "install_addonb_remote_hint" = "  [INFO] Remote VPS mode selected. Set QDRANT_URL & QDRANT_API_KEY in mcp_config.json."
        "install_addonb_venv_prompt" = "  Create Python .venv & install dependencies (requirements.txt) at {0}? (y/N)"
        "install_addonb_venv_creating" = "  [*] Creating virtual environment at {0}..."
        "install_addonb_venv_installing" = "  [*] Installing dependencies from requirements.txt..."
        "install_addonb_venv_pip_warn" = "  [WARN] pip upgrade failed (exit code {0})."
        "install_addonb_venv_req_warn" = "  [WARN] requirements.txt installation failed (exit code {0})."
        "install_addonb_venv_fail" = "  [WARN] .venv creation failed. You can set it up manually later."
        "install_addonb_venv_manual_hint" = "  [INFO] To set up venv manually later, run:"
        "install_addonb_venv_exists" = "  [OK] Python .venv already exists at {0}."
        "install_addonb_skipped" = "  [SKIP] Central Memory MCP Add-on not selected."

        "install_addonc_start_win" = "[ADD-ON C] Qdrant SSH Tunnel (Windows)..."
        "install_addonc_skip_mode" = "  [SKIP] Qdrant SSH Tunnel Add-on automatically skipped (Qdrant mode '{0}')."
        "install_addonc_prompt" = "  Install Qdrant SSH Tunnel scripts (qdrant-tunnel.ps1 & .vbs)? (y/N)"
        "install_addonc_copied" = "  [OK] Tunnel scripts copied to {0}."
        "install_addonc_ssh_exists" = "  [OK] Env var QDRANT_SSH_HOST already set ({0}, port {1})."
        "install_addonc_ssh_host_prompt" = "  Enter QDRANT_SSH_HOST (format user@vps-ip, Enter to skip)"
        "install_addonc_ssh_port_prompt" = "  Enter QDRANT_SSH_PORT (default 22)"
        "install_addonc_ssh_saved" = "  [OK] Env vars QDRANT_SSH_HOST ({0}) and QDRANT_SSH_PORT ({1}) saved to Windows User Env."
        "install_addonc_ssh_info" = "  [INFO] Set env vars QDRANT_SSH_HOST (<SSH_USER>@<VPS_IP>) & QDRANT_SSH_PORT (default 22) before running tunnel."
        "install_addonc_ssh_warn" = "  [WARN] Env var QDRANT_SSH_HOST is not set in Windows User Env. Set it before running tunnel."
        "install_addonc_src_missing" = "  [WARN] Tunnel script source files not found. Skipping Add-on C."
        "install_addonc_skipped" = "  [SKIP] Qdrant SSH Tunnel Add-on not selected."

        "install_done_title" = "  INSTALLATION COMPLETE!                                    "
        "install_done_summary" = "Installed locations summary:"
        "install_done_next" = "Next steps:"
        "install_done_next_1" = "  1. Restart / reopen Antigravity or your Gemini CLI session."
        "install_done_next_2_win" = "  2. Check installation health with: powershell -ExecutionPolicy Bypass -File .\verify.ps1"

        "update_err_missing_scripts" = "install.ps1 or verify.ps1 not found in {0}"
        "update_banner_win" = "  Antigravity Bundle Updater (Windows)                      "
        "update_git_pull" = "[*] Pulling latest updates from Git remote..."
        "update_git_pull_fail" = "git pull --ff-only failed. Ensure there are no conflicting local changes."
        "update_git_no_remote" = "[i] Git repository has no remote; skipping git pull."
        "update_no_git" = "[i] Not a Git repository (archive/ZIP mode); syncing local files directly."
        "update_addons_found" = "[i] .addons.json profile found ({0})."
        "update_addons_warn" = "[WARN] Failed to read {0}; using CLI flags only."
        "update_run_install" = "[*] Running sync installer (GeminiMdMode={0})..."
        "update_install_fail" = "Installation/sync failed with exit code {0}."
        "update_run_verify" = "[*] Running installation health check..."

        "verify_addons_warn" = "[WARN] Failed to read {0}; verifying Core only."
        "verify_banner_win" = "  Antigravity Bundle Health-Check (Windows)                 "
        "verify_fail_missing" = "  [FAIL] {0} -> Not found ({1})"
        "verify_fail_symlink" = "  [FAIL] {0} -> Broken/dangling symlink ({1})"
        "verify_fail_dir" = "  [FAIL] {0} -> Directory not found ({1})"
        "verify_step1" = "[1/7] Checking Agents in config\agents ({0} files)..."
        "verify_step2" = "[2/7] Checking Agents in antigravity\agents ({0} files)..."
        "verify_step3" = "[3/7] Checking antigravity-sdlc Plugin ({0} files)..."
        "verify_warn_placeholder" = "  [WARN] hooks.json still contains __HOOK_SCRIPT_PATH__ placeholder (run install.ps1 / update.ps1)"
        "verify_node_ok" = "  [OK]   'node' CLI available in PATH ({0})"
        "verify_node_warn" = "  [WARN] 'node' CLI not found in PATH (antigravity-sdlc-guardrails hook disabled)"
        "verify_step4" = "[4/7] Checking RTK Plugin & CLI Binary..."
        "verify_rtk_ok" = "  [OK]   'rtk' CLI available in PATH ({0})"
        "verify_rtk_warn_win" = "  [WARN] 'rtk' CLI not in PATH (optional; install via: winget install --id rtk-ai.rtk -e)"
        "verify_step5" = "[5/7] Checking Core Deterministic Gate & Global Rules..."
        "verify_step6_win" = "[6/7] Checking Central Memory MCP Add-on..."
        "verify_qdrant_bin_ok" = "  [OK]   bin\qdrant.exe available ({0})"
        "verify_qdrant_bin_warn" = "  [WARN] bin\qdrant.exe not available in {0} (download manually if mode=localhost)"
        "verify_qdrant_remote_ok" = "  [OK]   Qdrant mode: remote (use QDRANT_URL / QDRANT_API_KEY)"
        "verify_qdrant_legacy_info" = "  [INFO] qdrantMode not set in .addons.json (legacy profile)"
        "verify_venv_ok" = "  [OK]   Python .venv available ({0})"
        "verify_venv_warn" = "  [WARN] Python .venv not created yet at {0}\.venv (optional)"
        "verify_memory_skip" = "  [SKIP] Central Memory MCP Add-on not enabled in .addons.json"
        "verify_step7_win" = "[7/7] Checking Qdrant SSH Tunnel Add-on & Security Scanners..."
        "verify_ssh_ok" = "  [OK]   OpenSSH client available in PATH"
        "verify_ssh_warn" = "  [WARN] ssh client not found in PATH"
        "verify_ssh_env_ok" = "  [OK]   Env var QDRANT_SSH_HOST available ({0}, port {1})"
        "verify_ssh_env_warn" = "  [WARN] Env var QDRANT_SSH_HOST not set (tunnel will fail at logon/restart)"
        "verify_tunnel_skip" = "  [SKIP] Qdrant SSH Tunnel Add-on not enabled in .addons.json"
        "verify_scanner_ok" = "  [OK]   Scanner '{0}' available ({1})"
        "verify_scanner_info" = "  [INFO] Scanner '{0}' not installed (optional for verify-gate.mjs)"
        "verify_semgrep_skip" = "  [SKIP] Scanner 'semgrep' is not natively supported on Windows"
        "verify_result_all_ok" = "  RESULT: {0} / {1} required components OK (All healthy!)"
        "verify_result_warn" = "  RESULT: {0} / {1} required components OK ({2} warnings)"
        "verify_result_fail" = "  RESULT: {0} / {1} required components OK ({2} failed, {3} warnings)"

        "uninstall_banner_win" = "  Antigravity Bundle Uninstaller (Windows)                  "
        "uninstall_step1" = "[1/4] Removing 10 bundled Custom Agents..."
        "uninstall_removed" = "  [-] Removed: {0}"
        "uninstall_removed_legacy" = "  [-] Removed (legacy): {0}"
        "uninstall_step2" = "[2/4] Removing antigravity-sdlc Plugin & legacy bundled skills..."
        "uninstall_step3" = "[3/4] Removing bundled RTK Plugin..."
        "uninstall_step4" = "[4/4] Removing bundled Deterministic Gate scripts..."
        "uninstall_done" = "  UNINSTALL COMPLETE ({0} items removed)"
        "uninstall_note" = "Note: File {0}\GEMINI.md and your personal agents/skills remain intact."
    }
    "id" = @{
        "common_target_dir" = "Direktori target: {0}"

        "install_err_missing_core" = "Aset Core bundle tidak ditemukan di: {0}"
        "install_banner_title_win" = "  Antigravity Custom Agents & Skills Installer (Windows)    "
        "install_preflight_start" = "[PREFLIGHT] Memeriksa OS & tool lingkungan..."
        "install_preflight_os_win" = "  - OS       : Windows ({0})"
        "install_preflight_python_ok" = "  [OK]   python   : {0} ({1})"
        "install_preflight_python_miss" = "  [MISS] python   : Python 3 tidak ditemukan (diperlukan hanya untuk Add-on Central Memory)"
        "install_preflight_node_ok" = "  [OK]   node     : {0}"
        "install_preflight_node_miss" = "  [MISS] node     : Node.js tidak ditemukan (hook antigravity-sdlc-guardrails akan dinonaktifkan)"
        "install_preflight_ssh_ok" = "  [OK]   ssh      : {0}"
        "install_preflight_ssh_miss" = "  [MISS] ssh      : OpenSSH client tidak ditemukan"
        "install_preflight_winget_ok" = "  [OK]   winget   : {0}"
        "install_preflight_winget_miss" = "  [MISS] winget   : tidak tersedia"
        "install_preflight_tool_ok" = "  [OK]   {0} : {1}"
        "install_preflight_tool_miss" = "  [MISS] {0} : belum terpasang"
        "install_preflight_semgrep_skip" = "  [SKIP] semgrep  : semgrep tidak didukung native di Windows"

        "install_core1_start" = "[CORE 1/5] Menginstal Custom Agents ({0} file)..."
        "install_core1_legacy_removed" = "  [~] Migrasi legacy agent dihapus: {0}"
        "install_core1_same_dir" = "  [OK] {0} agent terpasang ke config\agents (antigravity\agents sudah terhubung via directory link)."
        "install_core1_linked" = "  [OK] {0} agent ditautkan via SymbolicLink ke antigravity\agents."
        "install_core1_copied" = "  [OK] {0} agent disalin langsung ke antigravity\agents."

        "install_core2_start" = "[CORE 2/5] Menginstal Plugin antigravity-sdlc (Skills, Rules, Guardrails)..."
        "install_core2_hook_disabled" = "  [WARN] CLI 'node' tidak ditemukan di PATH; hook 'antigravity-sdlc-guardrails' dinonaktifkan (`"enabled`": false) agar run_command tetap aman."
        "install_core2_hook_enabled" = "  [OK] Hook guardrail aktif (node: {0})."
        "install_core2_legacy_skill_removed" = "  [~] Migrasi legacy skill dihapus: {0}"
        "install_core2_ok" = "  [OK] Plugin antigravity-sdlc berhasil dipasang ke {0}."

        "install_core3_start" = "[CORE 3/5] Menginstal Plugin RTK (Token Optimizer)..."
        "install_core3_ok" = "  [OK] Konfigurasi plugin RTK disalin ke {0}."
        "install_core3_rtk_found" = "  [OK] CLI 'rtk' terdeteksi ({0})"
        "install_core3_rtk_missing" = "  [!] Binary CLI 'rtk' belum terpasang di sistem."
        "install_core3_rtk_prompt" = "      Winget terdeteksi. Install binary 'rtk' sekarang via winget? (y/N)"
        "install_core3_rtk_running" = "  [*] Menjalankan: winget install --id rtk-ai.rtk -e"
        "install_core3_rtk_fail" = "  [WARN] Instalasi 'rtk' via winget gagal (exit code {0})."
        "install_core3_rtk_hint_winget" = "      Untuk mengaktifkan hook kompresi output RTK, jalankan:"
        "install_core3_rtk_hint_manual_win" = "      Pasang binary 'rtk' dengan: winget install --id rtk-ai.rtk -e (atau dari repositori rtk-ai/rtk)."

        "install_core4_start" = "[CORE 4/5] Menginstal Deterministic Gate Scripts (verify-gate.mjs & verify-gate.ps1)..."
        "install_core4_ok" = "  [OK] verify-gate.mjs & verify-gate.ps1 disalin ke {0}."

        "install_core5_start" = "[CORE 5/5] Mengatur Global Profile & Guardrails (GEMINI.md)..."
        "install_core5_lang_prompt" = "  Pilih bahasa respons AI di GEMINI.md:"
        "install_core5_lang_options" = "    [1] English (Default) | [2] Bahasa Indonesia | [3] Custom"
        "install_core5_lang_ask" = "  Masukkan pilihan (1/2/3) [Default: 1]"
        "install_core5_lang_custom" = "  Masukkan bahasa respons (contoh: Japanese)"
        "install_core5_created" = "  [OK] GEMINI.md baru dibuat di {0} (ResponseLanguage={1})."
        "install_core5_exists" = "  [!] File {0} sudah ada."
        "install_core5_exists_action" = "      Pilih tindakan:"
        "install_core5_exists_opt1" = "      [1] Backup & Timpa (Overwrite) dengan GEMINI.md dari bundle"
        "install_core5_exists_opt2" = "      [2] Backup & Gabungkan (Append/Merge) isi baru ke bagian bawah"
        "install_core5_exists_opt3" = "      [3] Lewati (Pertahankan GEMINI.md yang sudah ada)"
        "install_core5_exists_ask" = "      Masukkan pilihan (1/2/3) [Default: 3]"
        "install_core5_noninteractive_skip" = "  [!] Mode non-interaktif & GEMINI.md sudah ada; mempertahankan file eksisting (Skip)."
        "install_core5_backup" = "  [OK] Backup disimpan ke: {0}"
        "install_core5_overwritten" = "  [OK] GEMINI.md berhasil ditimpa (ResponseLanguage={0})."
        "install_core5_merge_dup" = "  [!] Bagian 'Global Developer Profile & Rules' sudah terdeteksi di GEMINI.md. Melewati duplikasi."
        "install_core5_merged" = "  [OK] Konten GEMINI.md berhasil digabungkan (ResponseLanguage={0})."
        "install_core5_kept" = "  [SKIP] GEMINI.md eksisting dipertahankan tanpa perubahan."

        "install_addona_start_win" = "[ADD-ON A] Security Scanners (gitleaks & trivy)..."
        "install_addona_semgrep_skip_win" = "  [SKIP] semgrep tidak didukung native di Windows (hanya dijalankan di Linux/macOS/CI)."
        "install_addona_all_ok_win" = "  [OK] gitleaks & trivy sudah terpasang."
        "install_addona_prompt_win" = "  Install security scanners yang belum ada ({0}) via winget? (y/N)"
        "install_addona_winget_run" = "  [*] Menjalankan: winget install --id {0} -e"
        "install_addona_winget_fail" = "  [WARN] Instalasi '{0}' via winget gagal (exit code {1})."
        "install_addona_winget_missing" = "  [WARN] winget tidak tersedia. Pasang manual: winget install Gitleaks.Gitleaks; winget install AquaSecurity.Trivy"
        "install_addona_skipped" = "  [SKIP] Instalasi security scanners dilewati."

        "install_addonb_start" = "[ADD-ON B] Central Memory MCP (Qdrant)..."
        "install_addonb_prompt" = "  Pasang Add-on Central Memory MCP (Qdrant + memory rules)? (y/N)"
        "install_addonb_no_python" = "  [WARN] Python 3 tidak ditemukan. Add-on Central Memory MCP dilewati dengan aman."
        "install_addonb_incomplete_src" = "  [WARN] Folder sumber mcp/ atau memory/ tidak lengkap. Add-on Central Memory MCP dilewati."
        "install_addonb_qdrant_prompt" = "  Pilih mode Qdrant untuk Central Memory MCP:"
        "install_addonb_qdrant_opt1" = "    [1] Local Embedded (tanpa server eksternal, simpan di ~/.gemini/memory/qdrant_local) [Default]"
        "install_addonb_qdrant_opt2" = "    [2] Localhost Server (download binary resmi Qdrant ke ~/.gemini/bin/, port 6333)"
        "install_addonb_qdrant_opt3_win" = "    [3] Remote VPS (QDRANT_URL eksternal / HTTPS / opsional SSH Tunnel)"
        "install_addonb_qdrant_ask" = "  Masukkan pilihan (1/2/3) [Default: 1]"
        "install_addonb_qdrant_selected" = "  [i] Mode Qdrant terpilih: {0}"
        "install_addonb_files_copied" = "  [OK] File MCP & memory rules disalin ke {0} & {1}."
        "install_addonb_local_ready" = "  [OK] Direktori Qdrant Local Embedded siap di {0}."
        "install_addonb_local_hint" = "  [INFO] Contoh env di mcp_config.json:"
        "install_addonb_localhost_cfg" = "  [OK] Konfigurasi Qdrant lokal dibuat di {0}."
        "install_addonb_localhost_bin_exists" = "  [OK] Binary Qdrant sudah tersedia di {0}."
        "install_addonb_localhost_dl_win" = "  [*] Mengunduh binary resmi Qdrant (latest release) ke {0}..."
        "install_addonb_localhost_dl_ok" = "  [OK] Binary Qdrant berhasil diunduh ke {0}."
        "install_addonb_localhost_extract_miss" = "  [WARN] Arsip diekstrak namun qdrant.exe tidak ditemukan di {0}."
        "install_addonb_localhost_dl_fail" = "  [WARN] Gagal mengunduh binary Qdrant (offline/diblokir): {0}"
        "install_addonb_localhost_dl_manual_win" = "         Unduh manual dari https://github.com/qdrant/qdrant/releases (qdrant-x86_64-pc-windows-msvc.zip) dan ekstrak ke {0}."
        "install_addonb_localhost_run_hint" = "  [INFO] Jalankan Qdrant lokal dengan: `"{0}`" --config-path `"{1}`""
        "install_addonb_localhost_url_hint" = "         Lalu set QDRANT_URL=http://127.0.0.1:6333 di mcp_config.json."
        "install_addonb_remote_hint" = "  [INFO] Mode Remote VPS dipilih. Set QDRANT_URL & QDRANT_API_KEY di mcp_config.json."
        "install_addonb_venv_prompt" = "  Buat Python .venv & install dependencies (requirements.txt) di {0}? (y/N)"
        "install_addonb_venv_creating" = "  [*] Membuat virtual environment di {0}..."
        "install_addonb_venv_installing" = "  [*] Menginstal dependencies dari requirements.txt..."
        "install_addonb_venv_pip_warn" = "  [WARN] Upgrade pip gagal (exit code {0})."
        "install_addonb_venv_req_warn" = "  [WARN] Instalasi dependencies requirements.txt gagal (exit code {0})."
        "install_addonb_venv_fail" = "  [WARN] Pembuatan .venv gagal. Anda dapat setup manual nanti."
        "install_addonb_venv_manual_hint" = "  [INFO] Untuk setup venv manual nanti, jalankan:"
        "install_addonb_venv_exists" = "  [OK] Virtual environment .venv sudah ada di {0}."
        "install_addonb_skipped" = "  [SKIP] Add-on Central Memory MCP tidak dipilih."

        "install_addonc_start_win" = "[ADD-ON C] Qdrant SSH Tunnel (Windows)..."
        "install_addonc_skip_mode" = "  [SKIP] Add-on Qdrant SSH Tunnel otomatis dilewati (mode Qdrant '{0}')."
        "install_addonc_prompt" = "  Pasang Add-on Qdrant SSH Tunnel scripts (qdrant-tunnel.ps1 & .vbs)? (y/N)"
        "install_addonc_copied" = "  [OK] Tunnel scripts disalin ke {0}."
        "install_addonc_ssh_exists" = "  [OK] Env var QDRANT_SSH_HOST sudah terpasang ({0}, port {1})."
        "install_addonc_ssh_host_prompt" = "  Masukkan QDRANT_SSH_HOST (format user@vps-ip, Enter untuk lewati)"
        "install_addonc_ssh_port_prompt" = "  Masukkan QDRANT_SSH_PORT (default 22)"
        "install_addonc_ssh_saved" = "  [OK] Env var QDRANT_SSH_HOST ({0}) dan QDRANT_SSH_PORT ({1}) disimpan ke Windows User Env."
        "install_addonc_ssh_info" = "  [INFO] Set env var QDRANT_SSH_HOST (<SSH_USER>@<VPS_IP>) & QDRANT_SSH_PORT (default 22) sebelum menjalankan tunnel."
        "install_addonc_ssh_warn" = "  [WARN] Env var QDRANT_SSH_HOST belum diset di Windows User Env. Set sebelum menjalankan tunnel."
        "install_addonc_src_missing" = "  [WARN] File sumber tunnel script tidak ditemukan. Melewati Add-on C."
        "install_addonc_skipped" = "  [SKIP] Add-on Qdrant SSH Tunnel tidak dipilih."

        "install_done_title" = "  INSTALASI SELESAI!                                        "
        "install_done_summary" = "Ringkasan lokasi terpasang:"
        "install_done_next" = "Langkah berikutnya:"
        "install_done_next_1" = "  1. Restart / buka ulang Antigravity atau sesi Gemini CLI Anda."
        "install_done_next_2_win" = "  2. Cek kesehatan instalasi dengan: powershell -ExecutionPolicy Bypass -File .\verify.ps1"

        "update_err_missing_scripts" = "Skrip install.ps1 atau verify.ps1 tidak ditemukan di {0}"
        "update_banner_win" = "  Antigravity Bundle Updater (Windows)                      "
        "update_git_pull" = "[*] Menarik pembaruan terbaru dari Git remote..."
        "update_git_pull_fail" = "git pull --ff-only gagal. Pastikan tidak ada perubahan lokal yang konflik."
        "update_git_no_remote" = "[i] Repositori Git belum memiliki remote; melewati git pull."
        "update_no_git" = "[i] Bukan repositori Git (mode arsip/ZIP); langsung menyinkronkan file lokal."
        "update_addons_found" = "[i] Profil .addons.json ditemukan ({0})."
        "update_addons_warn" = "[WARN] Gagal membaca {0}; menggunakan flag CLI saja."
        "update_run_install" = "[*] Menjalankan installer sinkronisasi (GeminiMdMode={0})..."
        "update_install_fail" = "Proses instalasi/sinkronisasi gagal dengan exit code {0}."
        "update_run_verify" = "[*] Menjalankan verifikasi kesehatan instalasi..."

        "verify_addons_warn" = "[WARN] Gagal membaca {0}; hanya memverifikasi Core."
        "verify_banner_win" = "  Antigravity Bundle Health-Check (Windows)                 "
        "verify_fail_missing" = "  [FAIL] {0} -> Tidak ditemukan ({1})"
        "verify_fail_symlink" = "  [FAIL] {0} -> Symlink rusak/dangling ({1})"
        "verify_fail_dir" = "  [FAIL] {0} -> Direktori tidak ditemukan ({1})"
        "verify_step1" = "[1/7] Memeriksa Agents di config\agents ({0} file)..."
        "verify_step2" = "[2/7] Memeriksa Agents di antigravity\agents ({0} file)..."
        "verify_step3" = "[3/7] Memeriksa Plugin antigravity-sdlc ({0} file)..."
        "verify_warn_placeholder" = "  [WARN] hooks.json masih berisi placeholder __HOOK_SCRIPT_PATH__ (jalankan install.ps1 / update.ps1)"
        "verify_node_ok" = "  [OK]   Binary CLI 'node' tersedia di PATH ({0})"
        "verify_node_warn" = "  [WARN] Binary CLI 'node' belum ada di PATH (hook antigravity-sdlc-guardrails dinonaktifkan)"
        "verify_step4" = "[4/7] Memeriksa Plugin RTK & Binary CLI..."
        "verify_rtk_ok" = "  [OK]   Binary CLI 'rtk' tersedia di PATH ({0})"
        "verify_rtk_warn_win" = "  [WARN] Binary CLI 'rtk' belum ada di PATH (opsional; pasang via: winget install --id rtk-ai.rtk -e)"
        "verify_step5" = "[5/7] Memeriksa Core Deterministic Gate & Global Rules..."
        "verify_step6_win" = "[6/7] Memeriksa Add-on Central Memory MCP..."
        "verify_qdrant_bin_ok" = "  [OK]   bin\qdrant.exe tersedia ({0})"
        "verify_qdrant_bin_warn" = "  [WARN] bin\qdrant.exe belum tersedia di {0} (unduh manual jika mode=localhost)"
        "verify_qdrant_remote_ok" = "  [OK]   Mode Qdrant: remote (gunakan QDRANT_URL / QDRANT_API_KEY)"
        "verify_qdrant_legacy_info" = "  [INFO] qdrantMode belum diset di .addons.json (profil lama)"
        "verify_venv_ok" = "  [OK]   Python .venv tersedia ({0})"
        "verify_venv_warn" = "  [WARN] Python .venv belum dibuat di {0}\.venv (opsional)"
        "verify_memory_skip" = "  [SKIP] Add-on Central Memory MCP tidak aktif di .addons.json"
        "verify_step7_win" = "[7/7] Memeriksa Add-on Qdrant SSH Tunnel & Security Scanners..."
        "verify_ssh_ok" = "  [OK]   OpenSSH client tersedia di PATH"
        "verify_ssh_warn" = "  [WARN] ssh client tidak ditemukan di PATH"
        "verify_ssh_env_ok" = "  [OK]   Env var QDRANT_SSH_HOST tersedia ({0}, port {1})"
        "verify_ssh_env_warn" = "  [WARN] Env var QDRANT_SSH_HOST belum diset (tunnel akan gagal saat logon/restart)"
        "verify_tunnel_skip" = "  [SKIP] Add-on Qdrant SSH Tunnel tidak aktif di .addons.json"
        "verify_scanner_ok" = "  [OK]   Scanner '{0}' tersedia ({1})"
        "verify_scanner_info" = "  [INFO] Scanner '{0}' belum terpasang (opsional untuk verify-gate.mjs)"
        "verify_semgrep_skip" = "  [SKIP] Scanner 'semgrep' tidak didukung native di Windows"
        "verify_result_all_ok" = "  HASIL: {0} / {1} komponen wajib OK (Semua sehat!)"
        "verify_result_warn" = "  HASIL: {0} / {1} komponen wajib OK ({2} peringatan)"
        "verify_result_fail" = "  HASIL: {0} / {1} komponen wajib OK ({2} gagal, {3} peringatan)"

        "uninstall_banner_win" = "  Antigravity Bundle Uninstaller (Windows)                  "
        "uninstall_step1" = "[1/4] Menghapus 10 Custom Agents bundle..."
        "uninstall_removed" = "  [-] Dihapus: {0}"
        "uninstall_removed_legacy" = "  [-] Dihapus (legacy): {0}"
        "uninstall_step2" = "[2/4] Menghapus Plugin antigravity-sdlc & legacy skills bundle..."
        "uninstall_step3" = "[3/4] Menghapus Plugin RTK bundle..."
        "uninstall_step4" = "[4/4] Menghapus Deterministic Gate scripts bundle..."
        "uninstall_done" = "  UNINSTALL SELESAI ({0} item dihapus)"
        "uninstall_note" = "Catatan: File {0}\GEMINI.md serta agent/skill pribadi Anda tetap dipertahankan."
    }
}

function Resolve-UiLanguage {
    [CmdletBinding()]
    param(
        [string]$ExplicitLanguage = "",
        [string]$AddonsProfilePath = "",
        [bool]$IsInteractive = $false,
        [bool]$AllowSaved = $true
    )

    if (-not [string]::IsNullOrWhiteSpace($ExplicitLanguage)) {
        $norm = $ExplicitLanguage.Trim().ToLowerInvariant()
        if ($norm -eq "en" -or $norm -eq "id") {
            return $norm
        }
        throw "Invalid -UiLanguage value: '$ExplicitLanguage'. Valid options: en, id."
    }

    if ($AllowSaved -and -not [string]::IsNullOrWhiteSpace($AddonsProfilePath) -and (Test-Path -LiteralPath $AddonsProfilePath)) {
        try {
            $saved = Get-Content -LiteralPath $AddonsProfilePath -Raw -Encoding UTF8 | ConvertFrom-Json
            if ($null -ne $saved.uiLanguage) {
                $savedNorm = ([string]$saved.uiLanguage).Trim().ToLowerInvariant()
                if ($savedNorm -eq "en" -or $savedNorm -eq "id") {
                    return $savedNorm
                }
            }
        } catch {
            # Ignore unreadable or legacy .addons.json and fall through
        }
    }

    if ($IsInteractive) {
        Write-Host "Select CLI language / Pilih bahasa CLI:" -ForegroundColor White
        Write-Host "  [1] English (Default) | [2] Bahasa Indonesia" -ForegroundColor White
        $choice = Read-Host "Enter choice / Masukkan pilihan (1/2) [Default: 1]"
        if ($choice -eq "2") {
            return "id"
        }
        return "en"
    }

    return "en"
}

function Get-I18nText {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory = $true)]
        [string]$Key,
        [object[]]$Args = @(),
        [string]$Language = ""
    )

    $lang = if (-not [string]::IsNullOrWhiteSpace($Language)) {
        $Language.Trim().ToLowerInvariant()
    } elseif (-not [string]::IsNullOrWhiteSpace($script:CurrentUiLanguage)) {
        $script:CurrentUiLanguage.Trim().ToLowerInvariant()
    } else {
        "en"
    }

    $template = $null
    if ($script:I18nMessages.ContainsKey($lang) -and $script:I18nMessages[$lang].ContainsKey($Key)) {
        $template = $script:I18nMessages[$lang][$Key]
    } elseif ($script:I18nMessages["en"].ContainsKey($Key)) {
        $template = $script:I18nMessages["en"][$Key]
    } else {
        return $Key
    }

    if ($null -ne $Args -and $Args.Count -gt 0) {
        return [string]::Format($template, $Args)
    }
    return $template
}
