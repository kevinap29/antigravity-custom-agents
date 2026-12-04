#!/usr/bin/env bash
set -euo pipefail

# Modular Installer for Antigravity Custom Agents, SDLC Plugin, Deterministic Gate, and Add-ons (Unix/macOS).
# Supports Linux and macOS idempotently.

GEMINI_MD_MODE="prompt"
WITH_SECURITY_TOOLS=false
WITH_MEMORY=false
QDRANT_MODE=""
RESPONSE_LANGUAGE=""
UI_LANGUAGE=""
NON_INTERACTIVE=false
LITE=false
STACKS=""
STACKS_SET=false

for arg in "$@"; do
  case "$arg" in
    --gemini-mode=*)
      GEMINI_MD_MODE="${arg#*=}"
      ;;
    --with-security-tools)
      WITH_SECURITY_TOOLS=true
      ;;
    --with-memory)
      WITH_MEMORY=true
      ;;
    --qdrant-mode=*)
      QDRANT_MODE="$(printf '%s' "${arg#*=}" | tr '[:upper:]' '[:lower:]')"
      ;;
    --response-language=*)
      RESPONSE_LANGUAGE="${arg#*=}"
      ;;
    --ui-language=*)
      UI_LANGUAGE="$(printf '%s' "${arg#*=}" | tr '[:upper:]' '[:lower:]')"
      if [[ "${UI_LANGUAGE}" != "en" && "${UI_LANGUAGE}" != "id" ]]; then
        echo "[ERROR] Invalid --ui-language value: '${UI_LANGUAGE}'. Valid options: en, id." >&2
        exit 1
      fi
      ;;
    --lite)
      LITE=true
      ;;
    --stacks=*)
      STACKS="${arg#*=}"
      STACKS_SET=true
      ;;
    --non-interactive)
      NON_INTERACTIVE=true
      ;;
    -h|--help)
      echo "Usage: bash install.sh [--gemini-mode=prompt|overwrite|merge|skip] [--lite] [--stacks=all|none|dotnet,webforms,frontend-mobile,db] [--with-security-tools] [--with-memory] [--qdrant-mode=local|localhost|remote] [--response-language=<lang>] [--ui-language=en|id] [--non-interactive]"
      exit 0
      ;;
    *)
      echo "[ERROR] Unknown argument: $arg" >&2
      exit 1
      ;;
  esac
done

case "${GEMINI_MD_MODE}" in
  prompt|overwrite|merge|skip)
    ;;
  *)
    echo "[ERROR] Invalid --gemini-mode value: '${GEMINI_MD_MODE}'. Valid options: prompt, overwrite, merge, skip." >&2
    exit 1
    ;;
esac

if [[ -n "${QDRANT_MODE}" ]]; then
  case "${QDRANT_MODE}" in
    local|localhost|remote)
      ;;
    *)
      echo "[ERROR] Invalid --qdrant-mode value: '${QDRANT_MODE}'. Valid options: local, localhost, remote." >&2
      exit 1
      ;;
  esac
fi

IS_INTERACTIVE=false
if [[ -t 0 && "${NON_INTERACTIVE}" == "false" ]]; then
  IS_INTERACTIVE=true
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_AGENTS="${SCRIPT_DIR}/agents"
SOURCE_PLUGINS_SDLC="${SCRIPT_DIR}/plugins/antigravity-sdlc"
SOURCE_PLUGINS_RTK="${SCRIPT_DIR}/plugins/rtk"
SOURCE_I18N_SH="${SCRIPT_DIR}/scripts/i18n.sh"
SOURCE_VERIFY_GATE_MJS="${SOURCE_PLUGINS_SDLC}/scripts/verify-gate.mjs"
SOURCE_VERIFY_GATE_PS1="${SOURCE_PLUGINS_SDLC}/scripts/verify-gate.ps1"
SOURCE_MCP="${SCRIPT_DIR}/mcp"
SOURCE_MEMORY="${SCRIPT_DIR}/memory"
SOURCE_GEMINI_MD="${SCRIPT_DIR}/templates/GEMINI.md"

if [[ ! -d "${SOURCE_AGENTS}" || ! -d "${SOURCE_PLUGINS_SDLC}" || ! -d "${SOURCE_PLUGINS_RTK}" || ! -f "${SOURCE_I18N_SH}" || ! -f "${SOURCE_VERIFY_GATE_MJS}" || ! -f "${SOURCE_VERIFY_GATE_PS1}" || ! -f "${SOURCE_GEMINI_MD}" ]]; then
  echo "[ERROR] Incomplete Core bundle folder structure at ${SCRIPT_DIR}." >&2
  exit 1
fi

# shellcheck source=scripts/i18n.sh
. "${SOURCE_I18N_SH}"

RESOLVED_HOME="${ANTIGRAVITY_HOME:-${HOME}}"
GEMINI_DIR="${RESOLVED_HOME}/.gemini"
TARGET_CONFIG_AGENTS="${GEMINI_DIR}/config/agents"
TARGET_ANTIGRAVITY_AGENTS="${GEMINI_DIR}/antigravity/agents"
TARGET_CONFIG_SKILLS="${GEMINI_DIR}/config/skills"
TARGET_CONFIG_PLUGINS_SDLC="${GEMINI_DIR}/config/plugins/antigravity-sdlc"
TARGET_CONFIG_PLUGINS_RTK="${GEMINI_DIR}/config/plugins/rtk"
TARGET_SCRIPTS="${GEMINI_DIR}/scripts"
TARGET_MCP="${GEMINI_DIR}/mcp"
TARGET_MEMORY="${GEMINI_DIR}/memory"
TARGET_BIN="${GEMINI_DIR}/bin"
TARGET_GEMINI_MD="${GEMINI_DIR}/GEMINI.md"
ADDONS_PROFILE="${GEMINI_DIR}/.addons.json"

resolve_ui_language "${UI_LANGUAGE}" "${ADDONS_PROFILE}" "${IS_INTERACTIVE}" "false"

CLI_MJS="${SCRIPT_DIR}/scripts/cli.mjs"
if command -v node >/dev/null 2>&1 && [[ -f "${CLI_MJS}" ]]; then
  if [[ "${LITE}" == "true" || ( "${IS_INTERACTIVE}" == "false" && "${WITH_MEMORY}" == "false" && "${WITH_SECURITY_TOOLS}" == "false" ) ]]; then
    CLI_ARGS=("install" "--gemini-mode=${GEMINI_MD_MODE}" "--ui-language=${UI_LANGUAGE}")
    if [[ "${IS_INTERACTIVE}" == "false" ]]; then
      CLI_ARGS+=("--non-interactive")
    fi
    if [[ "${LITE}" == "true" ]]; then
      CLI_ARGS+=("--lite")
    fi
    if [[ "${STACKS_SET}" == "true" ]]; then
      CLI_ARGS+=("--stacks=${STACKS}")
    fi
    if [[ -n "${RESPONSE_LANGUAGE}" ]]; then
      CLI_ARGS+=("--response-language=${RESPONSE_LANGUAGE}")
    fi
    cli_mjs_node="${CLI_MJS}"
    if command -v cygpath >/dev/null 2>&1; then
      cli_mjs_node="$(cygpath -m "${CLI_MJS}")"
    fi
    exec node "${cli_mjs_node}" "${CLI_ARGS[@]}"
  fi
fi

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

echo -e "${CYAN}============================================================${NC}"
echo -e "${CYAN}$(t "install_banner_title_unix")${NC}"
echo -e "${CYAN}============================================================${NC}"
echo "$(t "common_target_dir" "${GEMINI_DIR}")"
echo ""

# ------------------------------------------------------------
# 0. OS & Environment Preflight Check
# ------------------------------------------------------------
echo -e "${CYAN}$(t "install_preflight_start")${NC}"
OS_NAME="$(uname -s)"
ARCH_NAME="$(uname -m)"
echo "$(t "install_preflight_os_unix" "${OS_NAME}" "${ARCH_NAME}")"

PKG_MGR="none"
if command -v brew >/dev/null 2>&1; then
  PKG_MGR="brew"
elif command -v apt-get >/dev/null 2>&1; then
  PKG_MGR="apt"
fi
echo "$(t "install_preflight_pkg_mgr" "${PKG_MGR}")"

PYTHON_BIN=""
if command -v python3 >/dev/null 2>&1; then
  PYTHON_BIN="$(command -v python3)"
elif command -v python >/dev/null 2>&1 && python --version 2>&1 | grep -qE 'Python 3\.'; then
  PYTHON_BIN="$(command -v python)"
fi

if [[ -n "${PYTHON_BIN}" ]]; then
  echo -e "  ${GREEN}$(t "install_preflight_python_ok" "$(${PYTHON_BIN} --version 2>&1)" "${PYTHON_BIN}")${NC}"
else
  echo -e "  ${YELLOW}$(t "install_preflight_python_miss")${NC}"
fi

NODE_BIN=""
if command -v node >/dev/null 2>&1; then
  NODE_BIN="$(command -v node)"
  echo -e "  ${GREEN}$(t "install_preflight_node_ok" "${NODE_BIN}")${NC}"
else
  echo -e "  ${YELLOW}$(t "install_preflight_node_miss")${NC}"
fi

if command -v ssh >/dev/null 2>&1; then
  echo -e "  ${GREEN}$(t "install_preflight_ssh_ok" "$(command -v ssh)")${NC}"
else
  echo -e "  ${YELLOW}$(t "install_preflight_ssh_miss")${NC}"
fi

for tool in gitleaks trivy semgrep; do
  if command -v "${tool}" >/dev/null 2>&1; then
    echo -e "  ${GREEN}$(t "install_preflight_tool_ok" "${tool}" "$(command -v "${tool}")")${NC}"
  else
    echo -e "  ${YELLOW}$(t "install_preflight_tool_miss" "${tool}")${NC}"
  fi
done

echo ""

# ------------------------------------------------------------
# CORE INSTALLATION (Always Installed)
# ------------------------------------------------------------
mkdir -p "${TARGET_CONFIG_AGENTS}" "${TARGET_ANTIGRAVITY_AGENTS}" "${TARGET_CONFIG_PLUGINS_SDLC}" "${TARGET_CONFIG_PLUGINS_RTK}" "${TARGET_SCRIPTS}"

SAME_AGENTS_DIR=false
if [ "${TARGET_CONFIG_AGENTS}" -ef "${TARGET_ANTIGRAVITY_AGENTS}" ]; then
  SAME_AGENTS_DIR=true
fi

# 1. Custom Agents
stack_agent_for() {
  case "$1" in
    dotnet) echo "dotnet-backend.md" ;;
    webforms) echo "webforms-legacy.md" ;;
    frontend-mobile) echo "frontend-mobile.md" ;;
    db) echo "db-engineer.md" ;;
    *) return 1 ;;
  esac
}

TARGET_STACKS=()
if [[ "${STACKS_SET}" == "true" ]]; then
  norm_stacks="$(printf '%s' "${STACKS}" | tr '[:upper:]' '[:lower:]' | tr -d '[:space:]')"
  if [[ -z "${norm_stacks}" ]]; then
    echo "[ERROR] Invalid --stacks value: ''." >&2
    exit 1
  elif [[ "${norm_stacks}" == "all" ]]; then
    TARGET_STACKS=("dotnet" "webforms" "frontend-mobile" "db")
  elif [[ "${norm_stacks}" == "none" ]]; then
    TARGET_STACKS=()
  else
    IFS=',' read -r -a _stack_tokens <<< "${norm_stacks}"
    for tok in "${_stack_tokens[@]}"; do
      if ! stack_agent_for "${tok}" >/dev/null 2>&1; then
        echo "[ERROR] Unknown stack pack '${tok}'. Valid options: dotnet, webforms, frontend-mobile, db, all, none." >&2
        exit 1
      fi
      already=false
      for existing in "${TARGET_STACKS[@]+"${TARGET_STACKS[@]}"}"; do
        if [[ "${existing}" == "${tok}" ]]; then already=true; fi
      done
      if [[ "${already}" == "false" ]]; then
        TARGET_STACKS+=("${tok}")
      fi
    done
  fi
elif [[ "${LITE}" == "true" ]]; then
  TARGET_STACKS=()
else
  TARGET_STACKS=("dotnet" "webforms" "frontend-mobile" "db")
fi

SELECTED_AGENTS=("code-explorer.md" "devops-release.md" "fullstack-engineer.md" "pr-fixer.md" "qa-auditor.md" "team-lead.md" "ui-prototyper.md")
for s in "${TARGET_STACKS[@]+"${TARGET_STACKS[@]}"}"; do
  SELECTED_AGENTS+=("$(stack_agent_for "${s}")")
done

is_selected_agent() {
  local name="$1"
  for sel in "${SELECTED_AGENTS[@]}"; do
    if [[ "${sel}" == "${name}" ]]; then
      return 0
    fi
  done
  return 1
}

agent_count=0
echo -e "${YELLOW}$(t "install_core1_start_unix")${NC}"
LEGACY_BUNDLE_AGENTS=(
  "db-data-engineer.md"
  "devops-git-ops.md"
  "dotnet-cqrs-dev.md"
  "dotnet-webforms-dev.md"
  "frontend-mobile-dev.md"
  "pr-review-fixer.md"
  "qa-code-reviewer.md"
  "sdlc-team-lead.md"
)
for legacy_agent in "${LEGACY_BUNDLE_AGENTS[@]}"; do
  for agent_dir in "${TARGET_CONFIG_AGENTS}" "${TARGET_ANTIGRAVITY_AGENTS}"; do
    legacy_agent_path="${agent_dir}/${legacy_agent}"
    if [[ -e "${legacy_agent_path}" || -L "${legacy_agent_path}" ]]; then
      rm -f "${legacy_agent_path}"
      echo "$(t "install_core1_legacy_removed" "${legacy_agent_path}")"
    fi
  done
done
for opt_stack in "dotnet" "webforms" "frontend-mobile" "db"; do
  opt_file="$(stack_agent_for "${opt_stack}")"
  if ! is_selected_agent "${opt_file}"; then
    for agent_dir in "${TARGET_CONFIG_AGENTS}" "${TARGET_ANTIGRAVITY_AGENTS}"; do
      opt_path="${agent_dir}/${opt_file}"
      if [[ -e "${opt_path}" || -L "${opt_path}" ]]; then
        rm -f "${opt_path}"
        echo "$(t "install_core1_stack_removed" "${opt_path}")"
      fi
    done
  fi
done
shopt -s nullglob
for agent_file in "${SOURCE_AGENTS}"/*.md; do
  filename="$(basename "${agent_file}")"
  if ! is_selected_agent "${filename}"; then
    continue
  fi
  cp -f "${agent_file}" "${TARGET_CONFIG_AGENTS}/${filename}"
  if [ "${SAME_AGENTS_DIR}" = false ]; then
    ln -sfn "${TARGET_CONFIG_AGENTS}/${filename}" "${TARGET_ANTIGRAVITY_AGENTS}/${filename}" || \
      cp -f "${TARGET_CONFIG_AGENTS}/${filename}" "${TARGET_ANTIGRAVITY_AGENTS}/${filename}"
  fi
  echo "  - ${filename}"
  agent_count=$((agent_count + 1))
done
shopt -u nullglob
if [ "${SAME_AGENTS_DIR}" = true ]; then
  echo -e "  ${GREEN}$(t "install_core1_same_dir" "${agent_count}" "${TARGET_CONFIG_AGENTS}")${NC}"
else
  echo -e "  ${GREEN}$(t "install_core1_unix_ok" "${agent_count}" "${TARGET_CONFIG_AGENTS}" "${TARGET_ANTIGRAVITY_AGENTS}")${NC}"
fi

# 2. Plugin antigravity-sdlc (Skills, Engineering Rules & Command Guardrails)
echo ""
echo -e "${YELLOW}$(t "install_core2_start")${NC}"
rm -rf "${TARGET_CONFIG_PLUGINS_SDLC}"
mkdir -p "${TARGET_CONFIG_PLUGINS_SDLC}"
cp -R "${SOURCE_PLUGINS_SDLC}/." "${TARGET_CONFIG_PLUGINS_SDLC}/"

installed_hook_script="${TARGET_CONFIG_PLUGINS_SDLC}/hooks/sdlc-guardrails.mjs"
installed_hooks_json="${TARGET_CONFIG_PLUGINS_SDLC}/hooks.json"
escaped_hook_script="${installed_hook_script//\\/\\\\}"
escaped_hook_script="${escaped_hook_script//\"/\\\"}"

if [[ -n "${NODE_BIN}" ]]; then
  hook_enabled="true"
  echo -e "  ${GREEN}$(t "install_core2_hook_enabled" "${NODE_BIN}")${NC}"
else
  hook_enabled="false"
  echo -e "  ${YELLOW}$(t "install_core2_hook_disabled")${NC}"
fi

hooks_tmp="$(mktemp)"
while IFS= read -r line || [[ -n "${line}" ]]; do
  if [[ "${line}" == *"__HOOK_SCRIPT_PATH__"* ]]; then
    line="${line%%__HOOK_SCRIPT_PATH__*}${escaped_hook_script}${line#*__HOOK_SCRIPT_PATH__}"
  fi
  if [[ "${hook_enabled}" == "false" ]]; then
    line="$(printf '%s' "${line}" | sed -E 's/"enabled"[[:space:]]*:[[:space:]]*true/"enabled": false/')"
  fi
  printf '%s\n' "${line}"
done < "${installed_hooks_json}" > "${hooks_tmp}"
mv "${hooks_tmp}" "${installed_hooks_json}"

for legacy_skill in "dotnet-webforms-patterns" "frontend-mobile-patterns" "portainer-harbor-deploy"; do
  legacy_skill_path="${TARGET_CONFIG_SKILLS}/${legacy_skill}"
  if [[ -e "${legacy_skill_path}" || -L "${legacy_skill_path}" ]]; then
    rm -rf "${legacy_skill_path}"
    echo "$(t "install_core2_legacy_skill_removed" "${legacy_skill_path}")"
  fi
done
echo -e "  ${GREEN}$(t "install_core2_ok" "${TARGET_CONFIG_PLUGINS_SDLC}")${NC}"

# 3. Plugin RTK
echo ""
echo -e "${YELLOW}$(t "install_core3_start")${NC}"
if [[ "${LITE}" == "true" ]]; then
  echo -e "  ${YELLOW}$(t "install_core3_rtk_lite_skip")${NC}"
else
rm -rf "${TARGET_CONFIG_PLUGINS_RTK}"
mkdir -p "${TARGET_CONFIG_PLUGINS_RTK}"
cp -R "${SOURCE_PLUGINS_RTK}/." "${TARGET_CONFIG_PLUGINS_RTK}/"
echo -e "  ${GREEN}$(t "install_core3_ok" "${TARGET_CONFIG_PLUGINS_RTK}")${NC}"

if command -v rtk >/dev/null 2>&1; then
  echo -e "  ${GREEN}$(t "install_core3_rtk_found" "$(command -v rtk)")${NC}"
else
  echo -e "  ${YELLOW}$(t "install_core3_rtk_missing")${NC}"
  echo "$(t "install_core3_rtk_hint_manual_unix")"
fi
fi

# 4. Core Scripts: verify-gate.mjs & verify-gate.ps1
echo ""
echo -e "${YELLOW}$(t "install_core4_start")${NC}"
cp -f "${SOURCE_VERIFY_GATE_MJS}" "${TARGET_SCRIPTS}/verify-gate.mjs"
cp -f "${SOURCE_VERIFY_GATE_PS1}" "${TARGET_SCRIPTS}/verify-gate.ps1"
chmod +x "${TARGET_SCRIPTS}/verify-gate.mjs" "${TARGET_CONFIG_PLUGINS_SDLC}/scripts/verify-gate.mjs" 2>/dev/null || true
echo -e "  ${GREEN}$(t "install_core4_ok" "${TARGET_SCRIPTS}")${NC}"

# 5. GEMINI.md
echo ""
echo -e "${YELLOW}$(t "install_core5_start")${NC}"

resolved_response_language="English"
if [[ -n "${RESPONSE_LANGUAGE}" ]]; then
  resolved_response_language="${RESPONSE_LANGUAGE}"
elif [[ "${IS_INTERACTIVE}" == "true" ]]; then
  echo "$(t "install_core5_lang_prompt")"
  echo "$(t "install_core5_lang_options")"
  read -r -p "$(t "install_core5_lang_ask")" lang_choice
  case "${lang_choice}" in
    2) resolved_response_language="Bahasa Indonesia" ;;
    3)
      read -r -p "$(t "install_core5_lang_custom")" custom_lang
      if [[ -n "${custom_lang}" ]]; then
        resolved_response_language="${custom_lang}"
      fi
      ;;
    *) resolved_response_language="English" ;;
  esac
fi

incoming_gemini_content="$(cat "${SOURCE_GEMINI_MD}")"
incoming_gemini_content="${incoming_gemini_content//Always respond to the user in English./Always respond to the user in ${resolved_response_language}.}"

if [[ ! -f "${TARGET_GEMINI_MD}" ]]; then
  printf '%s\n' "${incoming_gemini_content}" > "${TARGET_GEMINI_MD}"
  echo -e "  ${GREEN}$(t "install_core5_created" "${TARGET_GEMINI_MD}" "${resolved_response_language}")${NC}"
else
  mode="${GEMINI_MD_MODE}"
  if [[ "${mode}" == "prompt" ]]; then
    if [[ "${IS_INTERACTIVE}" == "true" ]]; then
      echo "$(t "install_core5_exists" "${TARGET_GEMINI_MD}")"
      echo "$(t "install_core5_exists_opt1")"
      echo "$(t "install_core5_exists_opt2")"
      echo "$(t "install_core5_exists_opt3")"
      read -r -p "$(t "install_core5_exists_ask")" choice
      case "${choice}" in
        1) mode="overwrite" ;;
        2) mode="merge" ;;
        *) mode="skip" ;;
      esac
    else
      echo "$(t "install_core5_noninteractive_skip")"
      mode="skip"
    fi
  fi

  timestamp="$(date +%Y%m%d-%H%M%S)"
  backup_file="${TARGET_GEMINI_MD}.bak.${timestamp}"

  case "${mode}" in
    overwrite)
      cp -f "${TARGET_GEMINI_MD}" "${backup_file}"
      printf '%s\n' "${incoming_gemini_content}" > "${TARGET_GEMINI_MD}"
      echo "$(t "install_core5_backup" "${backup_file}")"
      echo -e "  ${GREEN}$(t "install_core5_overwritten" "${resolved_response_language}")${NC}"
      ;;
    merge)
      if grep -q "Global Developer Profile & Rules" "${TARGET_GEMINI_MD}"; then
        echo -e "  ${YELLOW}$(t "install_core5_merge_dup")${NC}"
      else
        cp -f "${TARGET_GEMINI_MD}" "${backup_file}"
        {
          echo ""
          echo "---"
          echo ""
          printf '%s\n' "${incoming_gemini_content}"
        } >> "${TARGET_GEMINI_MD}"
        echo "$(t "install_core5_backup" "${backup_file}")"
        echo -e "  ${GREEN}$(t "install_core5_merged" "${resolved_response_language}")${NC}"
      fi
      ;;
    *)
      echo -e "  ${YELLOW}$(t "install_core5_kept")${NC}"
      ;;
  esac
fi

enable_memory=false
resolved_qdrant_mode=""
if [[ "${LITE}" == "true" ]]; then
  echo ""
  echo -e "  ${YELLOW}$(t "install_addona_lite_skip")${NC}"
  echo -e "  ${YELLOW}$(t "install_addonb_lite_skip")${NC}"
  echo -e "  ${YELLOW}$(t "install_addonc_lite_skip")${NC}"
else
# ------------------------------------------------------------
# ADD-ON A: Security Scanners (gitleaks, trivy, optional semgrep)
# ------------------------------------------------------------
echo ""
echo -e "${YELLOW}$(t "install_addona_start_unix")${NC}"
missing_tools=()
for tool in gitleaks trivy semgrep; do
  if ! command -v "${tool}" >/dev/null 2>&1; then
    missing_tools+=("${tool}")
  fi
done

if [[ ${#missing_tools[@]} -eq 0 ]]; then
  echo -e "  ${GREEN}$(t "install_addona_all_ok_unix")${NC}"
else
  want_sec="${WITH_SECURITY_TOOLS}"
  if [[ "${want_sec}" == "false" && "${IS_INTERACTIVE}" == "true" ]]; then
    read -r -p "$(t "install_addona_prompt_unix" "${missing_tools[*]}")" sec_ans
    if [[ "${sec_ans}" =~ ^([yY]|[yY][eE][sS])$ ]]; then
      want_sec=true
    fi
  fi

  if [[ "${want_sec}" == "true" ]]; then
    if [[ "${PKG_MGR}" == "brew" ]]; then
      for tool in "${missing_tools[@]}"; do
        echo -e "  ${CYAN}$(t "install_addona_brew_run" "${tool}")${NC}"
        brew install "${tool}" || echo -e "  ${YELLOW}$(t "install_addona_brew_fail" "${tool}")${NC}"
      done
    else
      echo -e "  ${YELLOW}$(t "install_addona_pkg_manual" "${PKG_MGR}")${NC}"
      echo "         - gitleaks : https://github.com/gitleaks/gitleaks/releases"
      echo "         - trivy    : https://aquasecurity.github.io/trivy/latest/getting-started/installation/"
      echo "$(t "install_addona_semgrep_opt")"
    fi
  else
    echo -e "  ${YELLOW}$(t "install_addona_skipped")${NC}"
  fi
fi

# ------------------------------------------------------------
# ADD-ON B: Central Memory MCP (Qdrant: Local / Localhost / Remote)
# ------------------------------------------------------------
echo ""
echo -e "${YELLOW}$(t "install_addonb_start")${NC}"
enable_memory="${WITH_MEMORY}"
if [[ "${enable_memory}" == "false" && "${IS_INTERACTIVE}" == "true" ]]; then
  read -r -p "$(t "install_addonb_prompt")" mem_ans
  if [[ "${mem_ans}" =~ ^([yY]|[yY][eE][sS])$ ]]; then
    enable_memory=true
  fi
fi

resolved_qdrant_mode=""

if [[ "${enable_memory}" == "true" ]]; then
  if [[ -z "${PYTHON_BIN}" ]]; then
    echo -e "  ${YELLOW}$(t "install_addonb_no_python")${NC}"
    enable_memory=false
  elif [[ ! -f "${SOURCE_MCP}/central_memory_mcp.py" || ! -d "${SOURCE_MEMORY}" ]]; then
    echo -e "  ${YELLOW}$(t "install_addonb_incomplete_src")${NC}"
    enable_memory=false
  else
    if [[ -n "${QDRANT_MODE}" ]]; then
      resolved_qdrant_mode="${QDRANT_MODE}"
    elif [[ "${IS_INTERACTIVE}" == "true" ]]; then
      echo "$(t "install_addonb_qdrant_prompt")"
      echo "$(t "install_addonb_qdrant_opt1")"
      echo "$(t "install_addonb_qdrant_opt2")"
      echo "$(t "install_addonb_qdrant_opt3_unix")"
      read -r -p "$(t "install_addonb_qdrant_ask")" q_choice
      case "${q_choice}" in
        2) resolved_qdrant_mode="localhost" ;;
        3) resolved_qdrant_mode="remote" ;;
        *) resolved_qdrant_mode="local" ;;
      esac
    else
      resolved_qdrant_mode="local"
    fi

    echo -e "  ${CYAN}$(t "install_addonb_qdrant_selected" "${resolved_qdrant_mode}")${NC}"

    mkdir -p "${TARGET_MCP}" "${TARGET_MEMORY}"
    cp -f "${SOURCE_MCP}/central_memory_mcp.py" "${TARGET_MCP}/central_memory_mcp.py"
    cp -f "${SOURCE_MCP}/requirements.txt" "${TARGET_MCP}/requirements.txt"
    cp -f "${SOURCE_MEMORY}"/*.md "${TARGET_MEMORY}/"
    if [[ -f "${SOURCE_PLUGINS_SDLC}/rules/ENGINEERING_RULES.md" ]]; then
      cp -f "${SOURCE_PLUGINS_SDLC}/rules/ENGINEERING_RULES.md" "${TARGET_MEMORY}/GLOBAL_RULES.md"
    fi
    echo -e "  ${GREEN}$(t "install_addonb_files_copied" "${TARGET_MCP}" "${TARGET_MEMORY}")${NC}"

    case "${resolved_qdrant_mode}" in
      local)
        qdrant_local_dir="${TARGET_MEMORY}/qdrant_local"
        mkdir -p "${qdrant_local_dir}"
        echo -e "  ${GREEN}$(t "install_addonb_local_ready" "${qdrant_local_dir}")${NC}"
        echo -e "  ${CYAN}$(t "install_addonb_local_hint_unix" "${qdrant_local_dir}")${NC}"
        ;;
      localhost)
        qdrant_storage_dir="${TARGET_MEMORY}/qdrant_storage"
        mkdir -p "${TARGET_BIN}" "${qdrant_storage_dir}"
        qdrant_config_path="${TARGET_BIN}/qdrant-config.yaml"
        cat > "${qdrant_config_path}" <<YAML
service:
  host: 127.0.0.1
  http_port: 6333
storage:
  storage_path: ${qdrant_storage_dir}
YAML
        echo -e "  ${GREEN}$(t "install_addonb_localhost_cfg" "${qdrant_config_path}")${NC}"

        qdrant_bin_path="${TARGET_BIN}/qdrant"
        if [[ -x "${qdrant_bin_path}" ]]; then
          echo -e "  ${GREEN}$(t "install_addonb_localhost_bin_exists" "${qdrant_bin_path}")${NC}"
        else
          asset_name=""
          case "${OS_NAME}:${ARCH_NAME}" in
            Linux:x86_64|Linux:amd64)
              asset_name="qdrant-x86_64-unknown-linux-musl.tar.gz"
              ;;
            Linux:aarch64|Linux:arm64)
              asset_name="qdrant-aarch64-unknown-linux-musl.tar.gz"
              ;;
            Darwin:arm64|Darwin:aarch64)
              asset_name="qdrant-aarch64-apple-darwin.tar.gz"
              ;;
            Darwin:x86_64)
              asset_name="qdrant-x86_64-apple-darwin.tar.gz"
              ;;
          esac

          if [[ -z "${asset_name}" ]]; then
            echo -e "  ${YELLOW}$(t "install_addonb_localhost_unsupported_arch" "${OS_NAME}" "${ARCH_NAME}")${NC}"
          else
            download_url="https://github.com/qdrant/qdrant/releases/latest/download/${asset_name}"
            tmp_archive="$(mktemp "/tmp/qdrant-XXXXXX.tar.gz")"
            echo -e "  ${CYAN}$(t "install_addonb_localhost_dl_unix" "${asset_name}" "${TARGET_BIN}")${NC}"
            download_ok=false
            if command -v curl >/dev/null 2>&1; then
              if curl -fsSL "${download_url}" -o "${tmp_archive}"; then
                download_ok=true
              fi
            elif command -v wget >/dev/null 2>&1; then
              if wget -qO "${tmp_archive}" "${download_url}"; then
                download_ok=true
              fi
            else
              echo -e "  ${YELLOW}$(t "install_addonb_localhost_no_dl_tool")${NC}"
            fi

            if [[ "${download_ok}" == "true" ]] && tar -xzf "${tmp_archive}" -C "${TARGET_BIN}"; then
              chmod +x "${qdrant_bin_path}" 2>/dev/null || true
              echo -e "  ${GREEN}$(t "install_addonb_localhost_dl_ok" "${qdrant_bin_path}")${NC}"
            else
              echo -e "  ${YELLOW}$(t "install_addonb_localhost_dl_fail_unix")${NC}"
              echo "$(t "install_addonb_localhost_dl_manual_unix" "${asset_name}" "${TARGET_BIN}")"
            fi
            rm -f "${tmp_archive}"
          fi
        fi
        echo -e "  ${CYAN}$(t "install_addonb_localhost_run_hint" "${qdrant_bin_path}" "${qdrant_config_path}")${NC}"
        echo "$(t "install_addonb_localhost_url_hint")"
        ;;
      remote)
        echo -e "  ${CYAN}$(t "install_addonb_remote_hint")${NC}"
        ;;
    esac

    VENV_DIR="${TARGET_MCP}/.venv"
    VENV_PYTHON="${VENV_DIR}/bin/python"
    if [[ ! -x "${VENV_PYTHON}" ]]; then
      want_venv=false
      if [[ "${IS_INTERACTIVE}" == "true" ]]; then
        read -r -p "$(t "install_addonb_venv_prompt" "${VENV_DIR}")" venv_ans
        if [[ "${venv_ans}" =~ ^([yY]|[yY][eE][sS])$ ]]; then
          want_venv=true
        fi
      fi
      if [[ "${want_venv}" == "true" ]]; then
        echo -e "  ${CYAN}$(t "install_addonb_venv_creating" "${VENV_DIR}")${NC}"
        "${PYTHON_BIN}" -m venv "${VENV_DIR}"
        "${VENV_PYTHON}" -m pip install --upgrade pip || echo -e "  ${YELLOW}$(t "install_addonb_venv_pip_warn")${NC}"
        "${VENV_PYTHON}" -m pip install -r "${TARGET_MCP}/requirements.txt" || echo -e "  ${YELLOW}$(t "install_addonb_venv_req_warn")${NC}"
      else
        echo -e "  ${CYAN}$(t "install_addonb_venv_manual_hint")${NC}"
        echo "         ${PYTHON_BIN} -m venv \"${VENV_DIR}\" && \"${VENV_PYTHON}\" -m pip install -r \"${TARGET_MCP}/requirements.txt\""
      fi
    else
      echo -e "  ${GREEN}$(t "install_addonb_venv_exists" "${VENV_DIR}")${NC}"
    fi
  fi
else
  echo -e "  ${YELLOW}$(t "install_addonb_skipped")${NC}"
fi

# ------------------------------------------------------------
# ADD-ON C: Qdrant SSH Tunnel (Windows-only -- Skip on Unix/macOS)
# ------------------------------------------------------------
echo ""
echo -e "${YELLOW}$(t "install_addonc_start_unix")${NC}"
if [[ "${enable_memory}" == "true" && "${resolved_qdrant_mode}" == "remote" ]]; then
  echo "$(t "install_addonc_unix_info")"
else
  echo "$(t "install_addonc_unix_skip" "${resolved_qdrant_mode:-non-remote}")"
fi
fi

# ------------------------------------------------------------
# Save Add-on Profile to ~/.gemini/.addons.json
# ------------------------------------------------------------
if [[ "${enable_memory}" == "true" ]]; then
  qdrant_mode_json="\"${resolved_qdrant_mode}\""
else
  qdrant_mode_json="null"
fi

stacks_json="[]"
if [[ ${#TARGET_STACKS[@]} -gt 0 ]]; then
  stacks_json="["
  first_s=true
  for s in "${TARGET_STACKS[@]}"; do
    if [[ "${first_s}" == "true" ]]; then
      stacks_json="${stacks_json}\"${s}\""
      first_s=false
    else
      stacks_json="${stacks_json}, \"${s}\""
    fi
  done
  stacks_json="${stacks_json}]"
fi

escaped_lang="${resolved_response_language//\"/\\\"}"

cat > "${ADDONS_PROFILE}" <<EOF
{
  "uiLanguage": "${UI_LANGUAGE}",
  "responseLanguage": "${escaped_lang}",
  "centralMemory": ${enable_memory},
  "qdrantMode": ${qdrant_mode_json},
  "sshTunnel": false,
  "liteMode": ${LITE},
  "installedStacks": ${stacks_json}
}
EOF

echo ""
echo -e "${GREEN}============================================================${NC}"
echo -e "${GREEN}$(t "install_done_title")${NC}"
echo -e "${GREEN}============================================================${NC}"
echo -e "${GREEN}$(t "install_done_summary")${NC}"
echo -e "${GREEN}  - Agents (Config)      : ${TARGET_CONFIG_AGENTS}${NC}"
echo -e "${GREEN}  - Agents (Antigravity) : ${TARGET_ANTIGRAVITY_AGENTS}${NC}"
echo -e "${GREEN}  - Plugin (SDLC)        : ${TARGET_CONFIG_PLUGINS_SDLC}${NC}"
echo -e "${GREEN}  - Plugin (RTK)         : ${TARGET_CONFIG_PLUGINS_RTK}${NC}"
echo -e "${GREEN}  - Deterministic Gate   : ${TARGET_SCRIPTS}/verify-gate.mjs & verify-gate.ps1${NC}"
echo -e "${GREEN}  - Global Rules         : ${TARGET_GEMINI_MD}${NC}"
echo -e "${GREEN}  - Add-ons Profile      : ${ADDONS_PROFILE} (uiLanguage=${UI_LANGUAGE}, responseLanguage=${resolved_response_language}, centralMemory=${enable_memory}, qdrantMode=${resolved_qdrant_mode:-null}, sshTunnel=false)${NC}"
echo ""
echo -e "${CYAN}$(t "install_done_next")${NC}"
echo "$(t "install_done_next_1")"
echo "$(t "install_done_next_2_unix")"
