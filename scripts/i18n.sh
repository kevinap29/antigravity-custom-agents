#!/usr/bin/env bash
# Shared EN/ID i18n message catalog and UI language resolver (Bash 3.2+ compatible).

UI_LANGUAGE="${UI_LANGUAGE:-}"

resolve_ui_language() {
  local explicit_lang="${1:-}"
  local addons_file="${2:-}"
  local is_interactive="${3:-false}"
  local allow_saved="${4:-true}"

  if [[ -n "${explicit_lang}" ]]; then
    local norm
    norm="$(printf '%s' "${explicit_lang}" | tr '[:upper:]' '[:lower:]')"
    if [[ "${norm}" == "en" || "${norm}" == "id" ]]; then
      UI_LANGUAGE="${norm}"
      return 0
    fi
    echo "[ERROR] Invalid --ui-language value: '${explicit_lang}'. Valid options: en, id." >&2
    return 1
  fi

  if [[ "${allow_saved}" == "true" && -n "${addons_file}" && -f "${addons_file}" ]]; then
    local saved_ui
    saved_ui="$(sed -n 's/.*"uiLanguage"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "${addons_file}" | head -n 1 || true)"
    saved_ui="$(printf '%s' "${saved_ui}" | tr '[:upper:]' '[:lower:]')"
    if [[ "${saved_ui}" == "en" || "${saved_ui}" == "id" ]]; then
      UI_LANGUAGE="${saved_ui}"
      return 0
    fi
  fi

  if [[ "${is_interactive}" == "true" ]]; then
    echo "Select CLI language / Pilih bahasa CLI:"
    echo "  [1] English (Default) | [2] Bahasa Indonesia"
    local choice=""
    read -r -p "Enter choice / Masukkan pilihan (1/2) [Default: 1]: " choice || true
    case "${choice}" in
      2) UI_LANGUAGE="id" ;;
      *) UI_LANGUAGE="en" ;;
    esac
    return 0
  fi

  UI_LANGUAGE="en"
  return 0
}

_i18n_lookup() {
  _I18N_FMT=""
  case "${1}:${2}" in
    en:common_target_dir) _I18N_FMT="Target directory: %s" ;;
    id:common_target_dir) _I18N_FMT="Direktori target: %s" ;;

    en:install_err_missing_core) _I18N_FMT="[ERROR] Incomplete Core bundle folder structure at %s." ;;
    id:install_err_missing_core) _I18N_FMT="[ERROR] Struktur folder Core bundle tidak lengkap di %s." ;;
    en:install_banner_title_unix) _I18N_FMT="  Antigravity Custom Agents & Skills Installer (Unix/macOS) " ;;
    id:install_banner_title_unix) _I18N_FMT="  Antigravity Custom Agents & Skills Installer (Unix/macOS) " ;;
    en:install_preflight_start) _I18N_FMT="[PREFLIGHT] Checking OS & environment tools..." ;;
    id:install_preflight_start) _I18N_FMT="[PREFLIGHT] Memeriksa OS & tool lingkungan..." ;;
    en:install_preflight_os_unix) _I18N_FMT="  - OS/Arch  : %s (%s)" ;;
    id:install_preflight_os_unix) _I18N_FMT="  - OS/Arch  : %s (%s)" ;;
    en:install_preflight_pkg_mgr) _I18N_FMT="  - Pkg Mgr  : %s" ;;
    id:install_preflight_pkg_mgr) _I18N_FMT="  - Pkg Mgr  : %s" ;;
    en:install_preflight_python_ok) _I18N_FMT="  [OK]   python   : %s (%s)" ;;
    id:install_preflight_python_ok) _I18N_FMT="  [OK]   python   : %s (%s)" ;;
    en:install_preflight_python_miss) _I18N_FMT="  [MISS] python   : Python 3 not found (optional for Central Memory add-on)" ;;
    id:install_preflight_python_miss) _I18N_FMT="  [MISS] python   : Python 3 tidak ditemukan (opsional untuk Add-on Central Memory)" ;;
    en:install_preflight_node_ok) _I18N_FMT="  [OK]   node     : %s" ;;
    id:install_preflight_node_ok) _I18N_FMT="  [OK]   node     : %s" ;;
    en:install_preflight_node_miss) _I18N_FMT="  [MISS] node     : Node.js not found (antigravity-sdlc-guardrails hook will be disabled)" ;;
    id:install_preflight_node_miss) _I18N_FMT="  [MISS] node     : Node.js tidak ditemukan (hook antigravity-sdlc-guardrails akan dinonaktifkan)" ;;
    en:install_preflight_ssh_ok) _I18N_FMT="  [OK]   ssh      : %s" ;;
    id:install_preflight_ssh_ok) _I18N_FMT="  [OK]   ssh      : %s" ;;
    en:install_preflight_ssh_miss) _I18N_FMT="  [MISS] ssh      : ssh client not found" ;;
    id:install_preflight_ssh_miss) _I18N_FMT="  [MISS] ssh      : ssh client belum ditemukan" ;;
    en:install_preflight_tool_ok) _I18N_FMT="  [OK]   %s : %s" ;;
    id:install_preflight_tool_ok) _I18N_FMT="  [OK]   %s : %s" ;;
    en:install_preflight_tool_miss) _I18N_FMT="  [MISS] %s : not installed" ;;
    id:install_preflight_tool_miss) _I18N_FMT="  [MISS] %s : belum terpasang" ;;

    en:install_core1_start_unix) _I18N_FMT="[CORE 1/5] Installing Custom Agents..." ;;
    id:install_core1_start_unix) _I18N_FMT="[CORE 1/5] Menginstal Custom Agents..." ;;
    en:install_core1_legacy_removed) _I18N_FMT="  [~] Removed legacy agent during migration: %s" ;;
    id:install_core1_legacy_removed) _I18N_FMT="  [~] Migrasi legacy agent dihapus: %s" ;;
    en:install_core1_same_dir) _I18N_FMT="  [OK] %s agents installed to %s (antigravity/agents already linked via directory link)." ;;
    id:install_core1_same_dir) _I18N_FMT="  [OK] %s agent terpasang ke %s (antigravity/agents sudah terhubung via directory link)." ;;
    en:install_core1_unix_ok) _I18N_FMT="  [OK] %s agents installed to %s & %s." ;;
    id:install_core1_unix_ok) _I18N_FMT="  [OK] %s agent terpasang ke %s & %s." ;;

    en:install_core2_start) _I18N_FMT="[CORE 2/5] Installing antigravity-sdlc Plugin (Skills, Rules, Guardrails)..." ;;
    id:install_core2_start) _I18N_FMT="[CORE 2/5] Menginstal Plugin antigravity-sdlc (Skills, Rules, Guardrails)..." ;;
    en:install_core2_hook_enabled) _I18N_FMT="  [OK] Guardrail hook active (node: %s)." ;;
    id:install_core2_hook_enabled) _I18N_FMT="  [OK] Hook guardrail aktif (node: %s)." ;;
    en:install_core2_hook_disabled) _I18N_FMT="  [WARN] 'node' CLI not found in PATH; 'antigravity-sdlc-guardrails' hook disabled (enabled: false) to keep run_command safe." ;;
    id:install_core2_hook_disabled) _I18N_FMT="  [WARN] CLI 'node' tidak ditemukan di PATH; hook 'antigravity-sdlc-guardrails' dinonaktifkan (enabled: false) agar run_command tetap aman." ;;
    en:install_core2_legacy_skill_removed) _I18N_FMT="  [~] Removed legacy skill during migration: %s" ;;
    id:install_core2_legacy_skill_removed) _I18N_FMT="  [~] Migrasi legacy skill dihapus: %s" ;;
    en:install_core2_ok) _I18N_FMT="  [OK] antigravity-sdlc plugin installed to %s." ;;
    id:install_core2_ok) _I18N_FMT="  [OK] Plugin antigravity-sdlc terpasang ke %s." ;;

    en:install_core3_start) _I18N_FMT="[CORE 3/5] Installing RTK Plugin (Token Optimizer)..." ;;
    id:install_core3_start) _I18N_FMT="[CORE 3/5] Menginstal Plugin RTK (Token Optimizer)..." ;;
    en:install_core3_ok) _I18N_FMT="  [OK] RTK plugin config copied to %s." ;;
    id:install_core3_ok) _I18N_FMT="  [OK] Konfigurasi plugin RTK disalin ke %s." ;;
    en:install_core3_rtk_found) _I18N_FMT="  [OK] 'rtk' CLI detected (%s)." ;;
    id:install_core3_rtk_found) _I18N_FMT="  [OK] CLI 'rtk' terdeteksi (%s)." ;;
    en:install_core3_rtk_missing) _I18N_FMT="  [!] 'rtk' CLI binary not found in PATH." ;;
    id:install_core3_rtk_missing) _I18N_FMT="  [!] Binary CLI 'rtk' belum ditemukan di PATH." ;;
    en:install_core3_rtk_hint_manual_unix) _I18N_FMT="      Install 'rtk' binary via: brew install rtk / cargo install --git https://github.com/rtk-ai/rtk" ;;
    id:install_core3_rtk_hint_manual_unix) _I18N_FMT="      Pasang binary 'rtk' via: brew install rtk / cargo install --git https://github.com/rtk-ai/rtk" ;;

    en:install_core4_start) _I18N_FMT="[CORE 4/5] Installing Deterministic Gate Scripts (verify-gate.mjs & verify-gate.ps1)..." ;;
    id:install_core4_start) _I18N_FMT="[CORE 4/5] Menginstal Deterministic Gate Scripts (verify-gate.mjs & verify-gate.ps1)..." ;;
    en:install_core4_ok) _I18N_FMT="  [OK] verify-gate.mjs & verify-gate.ps1 copied to %s." ;;
    id:install_core4_ok) _I18N_FMT="  [OK] verify-gate.mjs & verify-gate.ps1 disalin ke %s." ;;

    en:install_core5_start) _I18N_FMT="[CORE 5/5] Configuring Global Profile & Guardrails (GEMINI.md)..." ;;
    id:install_core5_start) _I18N_FMT="[CORE 5/5] Mengatur Global Profile & Guardrails (GEMINI.md)..." ;;
    en:install_core5_lang_prompt) _I18N_FMT="  Select AI response language in GEMINI.md:" ;;
    id:install_core5_lang_prompt) _I18N_FMT="  Pilih bahasa respons AI di GEMINI.md:" ;;
    en:install_core5_lang_options) _I18N_FMT="    [1] English (Default) | [2] Bahasa Indonesia | [3] Custom" ;;
    id:install_core5_lang_options) _I18N_FMT="    [1] English (Default) | [2] Bahasa Indonesia | [3] Custom" ;;
    en:install_core5_lang_ask) _I18N_FMT="  Enter choice (1/2/3) [Default: 1]: " ;;
    id:install_core5_lang_ask) _I18N_FMT="  Masukkan pilihan (1/2/3) [Default: 1]: " ;;
    en:install_core5_lang_custom) _I18N_FMT="  Enter response language (e.g. Japanese): " ;;
    id:install_core5_lang_custom) _I18N_FMT="  Masukkan bahasa respons (contoh: Japanese): " ;;
    en:install_core5_created) _I18N_FMT="  [OK] New GEMINI.md created at %s (ResponseLanguage=%s)." ;;
    id:install_core5_created) _I18N_FMT="  [OK] GEMINI.md baru dibuat di %s (ResponseLanguage=%s)." ;;
    en:install_core5_exists) _I18N_FMT="  [!] File %s already exists." ;;
    id:install_core5_exists) _I18N_FMT="  [!] File %s sudah ada." ;;
    en:install_core5_exists_opt1) _I18N_FMT="      [1] Backup & Overwrite" ;;
    id:install_core5_exists_opt1) _I18N_FMT="      [1] Backup & Timpa (overwrite)" ;;
    en:install_core5_exists_opt2) _I18N_FMT="      [2] Backup & Merge (append)" ;;
    id:install_core5_exists_opt2) _I18N_FMT="      [2] Backup & Gabungkan (merge/append)" ;;
    en:install_core5_exists_opt3) _I18N_FMT="      [3] Skip" ;;
    id:install_core5_exists_opt3) _I18N_FMT="      [3] Lewati (skip)" ;;
    en:install_core5_exists_ask) _I18N_FMT="      Choose (1/2/3) [Default: 3]: " ;;
    id:install_core5_exists_ask) _I18N_FMT="      Pilih (1/2/3) [Default: 3]: " ;;
    en:install_core5_noninteractive_skip) _I18N_FMT="  [!] Non-interactive mode & GEMINI.md already exists; keeping existing file (skip)." ;;
    id:install_core5_noninteractive_skip) _I18N_FMT="  [!] Non-interactive mode & GEMINI.md sudah ada; mempertahankan file eksisting (skip)." ;;
    en:install_core5_backup) _I18N_FMT="  [OK] Backup saved to: %s" ;;
    id:install_core5_backup) _I18N_FMT="  [OK] Backup disimpan ke: %s" ;;
    en:install_core5_overwritten) _I18N_FMT="  [OK] GEMINI.md overwritten successfully (ResponseLanguage=%s)." ;;
    id:install_core5_overwritten) _I18N_FMT="  [OK] GEMINI.md berhasil ditimpa (ResponseLanguage=%s)." ;;
    en:install_core5_merge_dup) _I18N_FMT="  [!] Section 'Global Developer Profile & Rules' already exists. Skipping duplication." ;;
    id:install_core5_merge_dup) _I18N_FMT="  [!] Bagian 'Global Developer Profile & Rules' sudah ada. Melewati duplikasi." ;;
    en:install_core5_merged) _I18N_FMT="  [OK] GEMINI.md content merged successfully (ResponseLanguage=%s)." ;;
    id:install_core5_merged) _I18N_FMT="  [OK] Konten GEMINI.md berhasil digabungkan (ResponseLanguage=%s)." ;;
    en:install_core5_kept) _I18N_FMT="  [SKIP] Existing GEMINI.md preserved." ;;
    id:install_core5_kept) _I18N_FMT="  [SKIP] GEMINI.md eksisting dipertahankan." ;;

    en:install_addona_start_unix) _I18N_FMT="[ADD-ON A] Security Scanners (gitleaks, trivy, optional semgrep)..." ;;
    id:install_addona_start_unix) _I18N_FMT="[ADD-ON A] Security Scanners (gitleaks, trivy, opsional semgrep)..." ;;
    en:install_addona_all_ok_unix) _I18N_FMT="  [OK] gitleaks, trivy, and semgrep are already installed." ;;
    id:install_addona_all_ok_unix) _I18N_FMT="  [OK] gitleaks, trivy, dan semgrep sudah terpasang." ;;
    en:install_addona_prompt_unix) _I18N_FMT="  Install missing security scanners (%s)? (y/N): " ;;
    id:install_addona_prompt_unix) _I18N_FMT="  Install security scanners yang belum ada (%s)? (y/N): " ;;
    en:install_addona_brew_run) _I18N_FMT="  [*] Running: brew install %s" ;;
    id:install_addona_brew_run) _I18N_FMT="  [*] Menjalankan: brew install %s" ;;
    en:install_addona_brew_fail) _I18N_FMT="  [WARN] Failed to install %s via brew." ;;
    id:install_addona_brew_fail) _I18N_FMT="  [WARN] Gagal memasang %s via brew." ;;
    en:install_addona_pkg_manual) _I18N_FMT="  [INFO] Package manager '%s': install manually for your OS:" ;;
    id:install_addona_pkg_manual) _I18N_FMT="  [INFO] Package manager '%s': pasang manual sesuai OS Anda:" ;;
    en:install_addona_semgrep_opt) _I18N_FMT="         - semgrep  : pipx install semgrep (optional)" ;;
    id:install_addona_semgrep_opt) _I18N_FMT="         - semgrep  : pipx install semgrep (opsional)" ;;
    en:install_addona_skipped) _I18N_FMT="  [SKIP] Security scanners installation skipped." ;;
    id:install_addona_skipped) _I18N_FMT="  [SKIP] Instalasi security scanners dilewati." ;;

    en:install_addonb_start) _I18N_FMT="[ADD-ON B] Central Memory MCP (Qdrant)..." ;;
    id:install_addonb_start) _I18N_FMT="[ADD-ON B] Central Memory MCP (Qdrant)..." ;;
    en:install_addonb_prompt) _I18N_FMT="  Install Central Memory MCP Add-on (Qdrant + memory rules)? (y/N): " ;;
    id:install_addonb_prompt) _I18N_FMT="  Pasang Add-on Central Memory MCP (Qdrant + memory rules)? (y/N): " ;;
    en:install_addonb_no_python) _I18N_FMT="  [WARN] Python 3 not found. Central Memory MCP Add-on safely skipped." ;;
    id:install_addonb_no_python) _I18N_FMT="  [WARN] Python 3 tidak ditemukan. Add-on Central Memory MCP dilewati dengan aman." ;;
    en:install_addonb_incomplete_src) _I18N_FMT="  [WARN] Source folder mcp/ or memory/ is incomplete. Central Memory MCP Add-on skipped." ;;
    id:install_addonb_incomplete_src) _I18N_FMT="  [WARN] Folder sumber mcp/ atau memory/ tidak lengkap. Add-on Central Memory MCP dilewati." ;;
    en:install_addonb_qdrant_prompt) _I18N_FMT="  Select Qdrant mode for Central Memory MCP:" ;;
    id:install_addonb_qdrant_prompt) _I18N_FMT="  Pilih mode Qdrant untuk Central Memory MCP:" ;;
    en:install_addonb_qdrant_opt1) _I18N_FMT="    [1] Local Embedded (no external server, stored in ~/.gemini/memory/qdrant_local) [Default]" ;;
    id:install_addonb_qdrant_opt1) _I18N_FMT="    [1] Local Embedded (tanpa server eksternal, simpan di ~/.gemini/memory/qdrant_local) [Default]" ;;
    en:install_addonb_qdrant_opt2) _I18N_FMT="    [2] Localhost Server (download official Qdrant binary to ~/.gemini/bin/, port 6333)" ;;
    id:install_addonb_qdrant_opt2) _I18N_FMT="    [2] Localhost Server (download binary resmi Qdrant ke ~/.gemini/bin/, port 6333)" ;;
    en:install_addonb_qdrant_opt3_unix) _I18N_FMT="    [3] Remote VPS (external QDRANT_URL / HTTPS)" ;;
    id:install_addonb_qdrant_opt3_unix) _I18N_FMT="    [3] Remote VPS (QDRANT_URL eksternal / HTTPS)" ;;
    en:install_addonb_qdrant_ask) _I18N_FMT="  Enter choice (1/2/3) [Default: 1]: " ;;
    id:install_addonb_qdrant_ask) _I18N_FMT="  Masukkan pilihan (1/2/3) [Default: 1]: " ;;
    en:install_addonb_qdrant_selected) _I18N_FMT="  [i] Selected Qdrant mode: %s" ;;
    id:install_addonb_qdrant_selected) _I18N_FMT="  [i] Mode Qdrant terpilih: %s" ;;
    en:install_addonb_files_copied) _I18N_FMT="  [OK] MCP & memory rules copied to %s & %s." ;;
    id:install_addonb_files_copied) _I18N_FMT="  [OK] File MCP & memory rules disalin ke %s & %s." ;;
    en:install_addonb_local_ready) _I18N_FMT="  [OK] Qdrant Local Embedded directory ready at %s." ;;
    id:install_addonb_local_ready) _I18N_FMT="  [OK] Direktori Qdrant Local Embedded siap di %s." ;;
    en:install_addonb_local_hint_unix) _I18N_FMT="  [INFO] Example env in mcp_config.json: \"QDRANT_LOCAL_PATH\": \"%s\"" ;;
    id:install_addonb_local_hint_unix) _I18N_FMT="  [INFO] Contoh env di mcp_config.json: \"QDRANT_LOCAL_PATH\": \"%s\"" ;;
    en:install_addonb_localhost_cfg) _I18N_FMT="  [OK] Local Qdrant config created at %s." ;;
    id:install_addonb_localhost_cfg) _I18N_FMT="  [OK] Konfigurasi Qdrant lokal dibuat di %s." ;;
    en:install_addonb_localhost_bin_exists) _I18N_FMT="  [OK] Qdrant binary already available at %s." ;;
    id:install_addonb_localhost_bin_exists) _I18N_FMT="  [OK] Binary Qdrant sudah tersedia di %s." ;;
    en:install_addonb_localhost_unsupported_arch) _I18N_FMT="  [WARN] OS/Arch combination (%s/%s) has no prebuilt Qdrant binary available." ;;
    id:install_addonb_localhost_unsupported_arch) _I18N_FMT="  [WARN] Kombinasi OS/Arch (%s/%s) tidak memiliki binary Qdrant prebuilt otomatis." ;;
    en:install_addonb_localhost_dl_unix) _I18N_FMT="  [*] Downloading %s to %s..." ;;
    id:install_addonb_localhost_dl_unix) _I18N_FMT="  [*] Mengunduh %s ke %s..." ;;
    en:install_addonb_localhost_no_dl_tool) _I18N_FMT="  [WARN] curl/wget not found to download Qdrant." ;;
    id:install_addonb_localhost_no_dl_tool) _I18N_FMT="  [WARN] curl/wget tidak ditemukan untuk mengunduh Qdrant." ;;
    en:install_addonb_localhost_dl_ok) _I18N_FMT="  [OK] Qdrant binary downloaded to %s." ;;
    id:install_addonb_localhost_dl_ok) _I18N_FMT="  [OK] Binary Qdrant berhasil diunduh ke %s." ;;
    en:install_addonb_localhost_dl_fail_unix) _I18N_FMT="  [WARN] Failed to download/extract Qdrant binary (offline/blocked)." ;;
    id:install_addonb_localhost_dl_fail_unix) _I18N_FMT="  [WARN] Gagal mengunduh/mengekstrak binary Qdrant (offline/diblokir)." ;;
    en:install_addonb_localhost_dl_manual_unix) _I18N_FMT="         Download manually from https://github.com/qdrant/qdrant/releases (%s) and extract to %s." ;;
    id:install_addonb_localhost_dl_manual_unix) _I18N_FMT="         Unduh manual dari https://github.com/qdrant/qdrant/releases (%s) dan ekstrak ke %s." ;;
    en:install_addonb_localhost_run_hint) _I18N_FMT="  [INFO] Run local Qdrant: %s --config-path %s" ;;
    id:install_addonb_localhost_run_hint) _I18N_FMT="  [INFO] Jalankan Qdrant lokal: %s --config-path %s" ;;
    en:install_addonb_localhost_url_hint) _I18N_FMT="         Then set QDRANT_URL=http://127.0.0.1:6333 in mcp_config.json." ;;
    id:install_addonb_localhost_url_hint) _I18N_FMT="         Lalu set QDRANT_URL=http://127.0.0.1:6333 di mcp_config.json." ;;
    en:install_addonb_remote_hint) _I18N_FMT="  [INFO] Remote VPS mode selected. Set QDRANT_URL & QDRANT_API_KEY in mcp_config.json." ;;
    id:install_addonb_remote_hint) _I18N_FMT="  [INFO] Mode Remote VPS dipilih. Set QDRANT_URL & QDRANT_API_KEY di mcp_config.json." ;;
    en:install_addonb_venv_prompt) _I18N_FMT="  Create Python .venv & install dependencies (requirements.txt) at %s? (y/N): " ;;
    id:install_addonb_venv_prompt) _I18N_FMT="  Buat Python .venv & install dependencies (requirements.txt) di %s? (y/N): " ;;
    en:install_addonb_venv_creating) _I18N_FMT="  [*] Creating virtual environment at %s..." ;;
    id:install_addonb_venv_creating) _I18N_FMT="  [*] Membuat virtual environment di %s..." ;;
    en:install_addonb_venv_pip_warn) _I18N_FMT="  [WARN] pip upgrade failed." ;;
    id:install_addonb_venv_pip_warn) _I18N_FMT="  [WARN] Upgrade pip gagal." ;;
    en:install_addonb_venv_req_warn) _I18N_FMT="  [WARN] requirements.txt installation failed." ;;
    id:install_addonb_venv_req_warn) _I18N_FMT="  [WARN] Instalasi requirements.txt gagal." ;;
    en:install_addonb_venv_manual_hint) _I18N_FMT="  [INFO] To set up venv manually later, run:" ;;
    id:install_addonb_venv_manual_hint) _I18N_FMT="  [INFO] Untuk setup venv manual nanti, jalankan:" ;;
    en:install_addonb_venv_exists) _I18N_FMT="  [OK] Virtual environment .venv already exists at %s." ;;
    id:install_addonb_venv_exists) _I18N_FMT="  [OK] Virtual environment .venv sudah ada di %s." ;;
    en:install_addonb_skipped) _I18N_FMT="  [SKIP] Central Memory MCP Add-on not selected." ;;
    id:install_addonb_skipped) _I18N_FMT="  [SKIP] Add-on Central Memory MCP tidak dipilih." ;;

    en:install_addonc_start_unix) _I18N_FMT="[ADD-ON C] Qdrant SSH Tunnel (Windows-only)..." ;;
    id:install_addonc_start_unix) _I18N_FMT="[ADD-ON C] Qdrant SSH Tunnel (Windows-only)..." ;;
    en:install_addonc_unix_info) _I18N_FMT="  [INFO] On Unix/macOS, use: 'ssh -N -L 127.0.0.1:6333:127.0.0.1:6333 <SSH_USER>@<VPS_IP>' if a tunnel is needed." ;;
    id:install_addonc_unix_info) _I18N_FMT="  [INFO] Di Unix/macOS, gunakan: 'ssh -N -L 127.0.0.1:6333:127.0.0.1:6333 <SSH_USER>@<VPS_IP>' bila perlu tunnel." ;;
    en:install_addonc_unix_skip) _I18N_FMT="  [SKIP] .vbs tunnel add-on is Windows-only (and not needed in %s mode)." ;;
    id:install_addonc_unix_skip) _I18N_FMT="  [SKIP] Add-on tunnel .vbs khusus Windows (dan tidak diperlukan pada mode %s)." ;;

    en:install_done_title) _I18N_FMT="  INSTALLATION COMPLETE!                                    " ;;
    id:install_done_title) _I18N_FMT="  INSTALASI SELESAI!                                        " ;;
    en:install_done_summary) _I18N_FMT="Installed locations summary:" ;;
    id:install_done_summary) _I18N_FMT="Ringkasan lokasi terpasang:" ;;
    en:install_done_next) _I18N_FMT="Next steps:" ;;
    id:install_done_next) _I18N_FMT="Langkah berikutnya:" ;;
    en:install_done_next_1) _I18N_FMT="  1. Restart / reopen Antigravity or your Gemini CLI session." ;;
    id:install_done_next_1) _I18N_FMT="  1. Restart / buka ulang Antigravity atau sesi Gemini CLI Anda." ;;
    en:install_done_next_2_unix) _I18N_FMT="  2. Verify installation health with: bash verify.sh" ;;
    id:install_done_next_2_unix) _I18N_FMT="  2. Verifikasi kesehatan instalasi dengan: bash verify.sh" ;;

    en:update_err_missing_scripts) _I18N_FMT="[ERROR] install.sh or verify.sh not found in %s." ;;
    id:update_err_missing_scripts) _I18N_FMT="[ERROR] Skrip install.sh atau verify.sh tidak ditemukan di %s." ;;
    en:update_banner_unix) _I18N_FMT="  Antigravity Bundle Updater (Unix/macOS)                   " ;;
    id:update_banner_unix) _I18N_FMT="  Antigravity Bundle Updater (Unix/macOS)                   " ;;
    en:update_git_pull) _I18N_FMT="[*] Pulling latest updates from Git remote..." ;;
    id:update_git_pull) _I18N_FMT="[*] Menarik pembaruan terbaru dari Git remote..." ;;
    en:update_git_no_remote) _I18N_FMT="[i] Git repository has no remote; skipping git pull." ;;
    id:update_git_no_remote) _I18N_FMT="[i] Repositori Git belum memiliki remote; melewati git pull." ;;
    en:update_no_git) _I18N_FMT="[i] Not a Git repository (archive/ZIP mode); syncing local files directly." ;;
    id:update_no_git) _I18N_FMT="[i] Bukan repositori Git (mode arsip/ZIP); langsung menyinkronkan file lokal." ;;
    en:update_addons_found) _I18N_FMT="[i] .addons.json profile found (%s)." ;;
    id:update_addons_found) _I18N_FMT="[i] Profil .addons.json ditemukan (%s)." ;;
    en:update_run_install) _I18N_FMT="[*] Running sync installer (--gemini-mode=%s)..." ;;
    id:update_run_install) _I18N_FMT="[*] Menjalankan installer sinkronisasi (--gemini-mode=%s)..." ;;
    en:update_run_verify) _I18N_FMT="[*] Running installation health check..." ;;
    id:update_run_verify) _I18N_FMT="[*] Menjalankan verifikasi kesehatan instalasi..." ;;

    en:verify_banner_unix) _I18N_FMT="  Antigravity Bundle Health-Check (Unix/macOS)              " ;;
    id:verify_banner_unix) _I18N_FMT="  Antigravity Bundle Health-Check (Unix/macOS)              " ;;
    en:verify_fail_symlink) _I18N_FMT="  [FAIL] %s -> Broken/dangling symlink (%s)" ;;
    id:verify_fail_symlink) _I18N_FMT="  [FAIL] %s -> Symlink rusak/dangling (%s)" ;;
    en:verify_fail_missing) _I18N_FMT="  [FAIL] %s -> Not found (%s)" ;;
    id:verify_fail_missing) _I18N_FMT="  [FAIL] %s -> Tidak ditemukan (%s)" ;;
    en:verify_fail_dir) _I18N_FMT="  [FAIL] %s -> Directory not found (%s)" ;;
    id:verify_fail_dir) _I18N_FMT="  [FAIL] %s -> Direktori tidak ditemukan (%s)" ;;
    en:verify_step1) _I18N_FMT="[1/6] Checking Agents in config/agents (%s files)..." ;;
    id:verify_step1) _I18N_FMT="[1/6] Memeriksa Agents di config/agents (%s file)..." ;;
    en:verify_step2) _I18N_FMT="[2/6] Checking Agents in antigravity/agents (%s files)..." ;;
    id:verify_step2) _I18N_FMT="[2/6] Memeriksa Agents di antigravity/agents (%s file)..." ;;
    en:verify_step3) _I18N_FMT="[3/6] Checking antigravity-sdlc Plugin (%s files)..." ;;
    id:verify_step3) _I18N_FMT="[3/6] Memeriksa Plugin antigravity-sdlc (%s file)..." ;;
    en:verify_warn_placeholder) _I18N_FMT="  [WARN] hooks.json still contains __HOOK_SCRIPT_PATH__ placeholder (run install.sh / update.sh)" ;;
    id:verify_warn_placeholder) _I18N_FMT="  [WARN] hooks.json masih berisi placeholder __HOOK_SCRIPT_PATH__ (jalankan install.sh / update.sh)" ;;
    en:verify_node_ok) _I18N_FMT="  [OK]   'node' CLI available in PATH (%s)" ;;
    id:verify_node_ok) _I18N_FMT="  [OK]   Binary CLI 'node' tersedia di PATH (%s)" ;;
    en:verify_node_warn) _I18N_FMT="  [WARN] 'node' CLI not found in PATH (antigravity-sdlc-guardrails hook disabled)" ;;
    id:verify_node_warn) _I18N_FMT="  [WARN] Binary CLI 'node' belum ada di PATH (hook antigravity-sdlc-guardrails dinonaktifkan)" ;;
    en:verify_step4) _I18N_FMT="[4/6] Checking RTK Plugin & CLI Binary..." ;;
    id:verify_step4) _I18N_FMT="[4/6] Memeriksa Plugin RTK & Binary CLI..." ;;
    en:verify_rtk_ok) _I18N_FMT="  [OK]   'rtk' CLI available in PATH (%s)" ;;
    id:verify_rtk_ok) _I18N_FMT="  [OK]   Binary CLI 'rtk' tersedia di PATH (%s)" ;;
    en:verify_rtk_warn_unix) _I18N_FMT="  [WARN] 'rtk' CLI not in PATH (optional; install via Homebrew/Cargo/release)" ;;
    id:verify_rtk_warn_unix) _I18N_FMT="  [WARN] Binary CLI 'rtk' belum ada di PATH (opsional; pasang via Homebrew/Cargo/release)" ;;
    en:verify_step5) _I18N_FMT="[5/6] Checking Core Deterministic Gate & Global Rules..." ;;
    id:verify_step5) _I18N_FMT="[5/6] Memeriksa Core Deterministic Gate & Global Rules..." ;;
    en:verify_step6_unix) _I18N_FMT="[6/6] Checking Central Memory MCP Add-on & Security Scanners..." ;;
    id:verify_step6_unix) _I18N_FMT="[6/6] Memeriksa Add-on Central Memory MCP & Security Scanners..." ;;
    en:verify_qdrant_bin_ok) _I18N_FMT="  [OK]   bin/qdrant available (%s)" ;;
    id:verify_qdrant_bin_ok) _I18N_FMT="  [OK]   bin/qdrant tersedia (%s)" ;;
    en:verify_qdrant_bin_warn) _I18N_FMT="  [WARN] bin/qdrant not available at %s (download manually if mode=localhost)" ;;
    id:verify_qdrant_bin_warn) _I18N_FMT="  [WARN] bin/qdrant belum tersedia di %s (unduh manual jika mode=localhost)" ;;
    en:verify_qdrant_remote_ok) _I18N_FMT="  [OK]   Qdrant mode: remote (use QDRANT_URL / QDRANT_API_KEY)" ;;
    id:verify_qdrant_remote_ok) _I18N_FMT="  [OK]   Mode Qdrant: remote (gunakan QDRANT_URL / QDRANT_API_KEY)" ;;
    en:verify_qdrant_legacy_info) _I18N_FMT="  [INFO] qdrantMode not set in .addons.json (legacy profile)" ;;
    id:verify_qdrant_legacy_info) _I18N_FMT="  [INFO] qdrantMode belum diset di .addons.json (profil lama)" ;;
    en:verify_venv_ok) _I18N_FMT="  [OK]   Python .venv available (%s)" ;;
    id:verify_venv_ok) _I18N_FMT="  [OK]   Python .venv tersedia (%s)" ;;
    en:verify_venv_warn) _I18N_FMT="  [WARN] Python .venv not created yet at %s/.venv (optional)" ;;
    id:verify_venv_warn) _I18N_FMT="  [WARN] Python .venv belum dibuat di %s/.venv (opsional)" ;;
    en:verify_memory_skip) _I18N_FMT="  [SKIP] Central Memory MCP Add-on not enabled in .addons.json" ;;
    id:verify_memory_skip) _I18N_FMT="  [SKIP] Add-on Central Memory MCP tidak aktif di .addons.json" ;;
    en:verify_scanner_ok) _I18N_FMT="  [OK]   Scanner '%s' available (%s)" ;;
    id:verify_scanner_ok) _I18N_FMT="  [OK]   Scanner '%s' tersedia (%s)" ;;
    en:verify_scanner_info) _I18N_FMT="  [INFO] Scanner '%s' not installed (optional)" ;;
    id:verify_scanner_info) _I18N_FMT="  [INFO] Scanner '%s' belum terpasang (opsional)" ;;
    en:verify_result_all_ok) _I18N_FMT="  RESULT: %s / %s required components OK (All healthy!)" ;;
    id:verify_result_all_ok) _I18N_FMT="  HASIL: %s / %s komponen wajib OK (Semua sehat!)" ;;
    en:verify_result_warn) _I18N_FMT="  RESULT: %s / %s required components OK (%s warnings)" ;;
    id:verify_result_warn) _I18N_FMT="  HASIL: %s / %s komponen wajib OK (%s peringatan)" ;;
    en:verify_result_fail) _I18N_FMT="  RESULT: %s / %s required components OK (%s failed, %s warnings)" ;;
    id:verify_result_fail) _I18N_FMT="  HASIL: %s / %s komponen wajib OK (%s gagal, %s peringatan)" ;;

    en:uninstall_banner_unix) _I18N_FMT="  Antigravity Bundle Uninstaller (Unix/macOS)               " ;;
    id:uninstall_banner_unix) _I18N_FMT="  Antigravity Bundle Uninstaller (Unix/macOS)               " ;;
    en:uninstall_step1) _I18N_FMT="[1/4] Removing 10 bundled Custom Agents..." ;;
    id:uninstall_step1) _I18N_FMT="[1/4] Menghapus 10 Custom Agents bundle..." ;;
    en:uninstall_removed) _I18N_FMT="  [-] Removed: %s" ;;
    id:uninstall_removed) _I18N_FMT="  [-] Dihapus: %s" ;;
    en:uninstall_removed_legacy) _I18N_FMT="  [-] Removed (legacy): %s" ;;
    id:uninstall_removed_legacy) _I18N_FMT="  [-] Dihapus (legacy): %s" ;;
    en:uninstall_step2) _I18N_FMT="[2/4] Removing antigravity-sdlc Plugin & legacy bundled skills..." ;;
    id:uninstall_step2) _I18N_FMT="[2/4] Menghapus Plugin antigravity-sdlc & legacy skills bundle..." ;;
    en:uninstall_step3) _I18N_FMT="[3/4] Removing bundled RTK Plugin..." ;;
    id:uninstall_step3) _I18N_FMT="[3/4] Menghapus Plugin RTK bundle..." ;;
    en:uninstall_step4) _I18N_FMT="[4/4] Removing bundled Deterministic Gate scripts..." ;;
    id:uninstall_step4) _I18N_FMT="[4/4] Menghapus Deterministic Gate scripts bundle..." ;;
    en:uninstall_done) _I18N_FMT="  UNINSTALL COMPLETE (%s items removed)" ;;
    id:uninstall_done) _I18N_FMT="  UNINSTALL SELESAI (%s item dihapus)" ;;
    en:uninstall_note) _I18N_FMT="Note: File %s/GEMINI.md and your personal agents/skills remain intact." ;;
    id:uninstall_note) _I18N_FMT="Catatan: File %s/GEMINI.md serta agent/skill pribadi Anda tetap dipertahankan." ;;
  esac
}

t() {
  local lang="${UI_LANGUAGE:-en}"
  local key="$1"
  shift || true
  _i18n_lookup "${lang}" "${key}"
  if [[ -z "${_I18N_FMT}" && "${lang}" != "en" ]]; then
    _i18n_lookup "en" "${key}"
  fi
  if [[ -z "${_I18N_FMT}" ]]; then
    printf '%s' "${key}"
    return 0
  fi
  if [[ $# -gt 0 ]]; then
    printf "${_I18N_FMT}" "$@"
  else
    printf '%s' "${_I18N_FMT}"
  fi
}
