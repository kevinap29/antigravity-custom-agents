#!/usr/bin/env bash
set -euo pipefail

# Health-check for installed Antigravity Custom Agents, SDLC Plugin, RTK Plugin,
# Deterministic Gate, GEMINI.md, and active Add-ons (~/.gemini/.addons.json).

UI_LANGUAGE=""

for arg in "$@"; do
  case "$arg" in
    --ui-language=*)
      UI_LANGUAGE="$(printf '%s' "${arg#*=}" | tr '[:upper:]' '[:lower:]')"
      if [[ "${UI_LANGUAGE}" != "en" && "${UI_LANGUAGE}" != "id" ]]; then
        echo "[ERROR] Invalid --ui-language value: '${UI_LANGUAGE}'. Valid options: en, id." >&2
        exit 1
      fi
      ;;
    -h|--help)
      echo "Usage: bash verify.sh [--ui-language=en|id]"
      exit 0
      ;;
    *)
      echo "[ERROR] Unknown argument: $arg" >&2
      exit 1
      ;;
  esac
done

IS_INTERACTIVE=false
if [[ -t 0 ]]; then
  IS_INTERACTIVE=true
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
I18N_SCRIPT="${SCRIPT_DIR}/scripts/i18n.sh"
if [[ ! -f "${I18N_SCRIPT}" ]]; then
  echo "[ERROR] i18n helper script not found at ${I18N_SCRIPT}." >&2
  exit 1
fi
# shellcheck source=scripts/i18n.sh
. "${I18N_SCRIPT}"

RESOLVED_HOME="${ANTIGRAVITY_HOME:-${HOME}}"
GEMINI_DIR="${RESOLVED_HOME}/.gemini"
CONFIG_AGENTS_DIR="${GEMINI_DIR}/config/agents"
ANTIGRAVITY_AGENTS_DIR="${GEMINI_DIR}/antigravity/agents"
CONFIG_SDLC_DIR="${GEMINI_DIR}/config/plugins/antigravity-sdlc"
CONFIG_RTK_DIR="${GEMINI_DIR}/config/plugins/rtk"
SCRIPTS_DIR="${GEMINI_DIR}/scripts"
MCP_DIR="${GEMINI_DIR}/mcp"
MEMORY_DIR="${GEMINI_DIR}/memory"
BIN_DIR="${GEMINI_DIR}/bin"
GEMINI_MD_PATH="${GEMINI_DIR}/GEMINI.md"
ADDONS_PROFILE="${GEMINI_DIR}/.addons.json"

resolve_ui_language "${UI_LANGUAGE}" "${ADDONS_PROFILE}" "${IS_INTERACTIVE}" "true"

EXPECTED_AGENTS=(
  "code-explorer.md"
  "db-engineer.md"
  "devops-release.md"
  "dotnet-backend.md"
  "frontend-mobile.md"
  "fullstack-engineer.md"
  "pr-fixer.md"
  "qa-auditor.md"
  "team-lead.md"
  "ui-prototyper.md"
  "webforms-legacy.md"
)

EXPECTED_SDLC_FILES=(
  "plugin.json"
  "hooks.json"
  "hooks/sdlc-guardrails.mjs"
  "hooks/lib/config.mjs"
  "hooks/lib/parser.mjs"
  "hooks/lib/rules-db.mjs"
  "hooks/lib/rules-git.mjs"
  "hooks/lib/rules-wipe.mjs"
  "rules/ENGINEERING_RULES.md"
  "rules/RATIO_PROFILES.md"
  "rules/TEAM_LEAD_OPTIONAL_GATES.md"
  "rules/UI_STANDARDS.md"
  "scripts/verify-gate.mjs"
  "scripts/verify-gate.ps1"
  "skills/db-sql-patterns/SKILL.md"
  "skills/dotnet-cqrs-patterns/SKILL.md"
  "skills/dotnet-webforms-patterns/SKILL.md"
  "skills/frontend-mobile-patterns/SKILL.md"
  "skills/portainer-harbor-deploy/SKILL.md"
)

EXPECTED_RTK_FILES=(
  "plugin.json"
  "hooks.json"
  "rules/AGENTS.md"
)

CLI_MJS="${SCRIPT_DIR}/scripts/cli.mjs"
if command -v node >/dev/null 2>&1 && [[ -f "${CLI_MJS}" ]]; then
  cli_mjs_node="${CLI_MJS}"
  if command -v cygpath >/dev/null 2>&1; then
    cli_mjs_node="$(cygpath -m "${CLI_MJS}")"
  fi
  exec node "${cli_mjs_node}" verify "--ui-language=${UI_LANGUAGE}"
fi

CENTRAL_MEMORY_ENABLED=false
QDRANT_MODE=""
LITE_MODE=false
ACTIVE_AGENTS=("${EXPECTED_AGENTS[@]}")
if [[ -f "${ADDONS_PROFILE}" ]]; then
  if grep -Eq '"centralMemory"[[:space:]]*:[[:space:]]*true' "${ADDONS_PROFILE}"; then
    CENTRAL_MEMORY_ENABLED=true
  fi
  if grep -Eq '"liteMode"[[:space:]]*:[[:space:]]*true' "${ADDONS_PROFILE}"; then
    LITE_MODE=true
  fi
  if grep -Eq '"qdrantMode"[[:space:]]*:[[:space:]]*"local"' "${ADDONS_PROFILE}"; then
    QDRANT_MODE="local"
  elif grep -Eq '"qdrantMode"[[:space:]]*:[[:space:]]*"localhost"' "${ADDONS_PROFILE}"; then
    QDRANT_MODE="localhost"
  elif grep -Eq '"qdrantMode"[[:space:]]*:[[:space:]]*"remote"' "${ADDONS_PROFILE}"; then
    QDRANT_MODE="remote"
  fi
  if grep -Eq '"installedStacks"[[:space:]]*:' "${ADDONS_PROFILE}"; then
    ACTIVE_AGENTS=("code-explorer.md" "devops-release.md" "fullstack-engineer.md" "pr-fixer.md" "qa-auditor.md" "team-lead.md" "ui-prototyper.md")
    for stack_pair in "dotnet:dotnet-backend.md" "webforms:webforms-legacy.md" "frontend-mobile:frontend-mobile.md" "db:db-engineer.md"; do
      s_key="${stack_pair%%:*}"
      s_file="${stack_pair#*:}"
      if grep -Eq "\"${s_key}\"" "${ADDONS_PROFILE}"; then
        ACTIVE_AGENTS+=("${s_file}")
      fi
    done
  fi
fi

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
NC='\033[0m'

ok_count=0
warn_count=0
fail_count=0
rtk_required=${#EXPECTED_RTK_FILES[@]}
if [[ "${LITE_MODE}" == "true" ]]; then
  rtk_required=0
fi
total_required=$(( (${#ACTIVE_AGENTS[@]} * 2) + ${#EXPECTED_SDLC_FILES[@]} + rtk_required + 3 ))
if [[ "${CENTRAL_MEMORY_ENABLED}" == "true" ]]; then
  total_required=$((total_required + 4))
  if [[ "${QDRANT_MODE}" == "local" || "${QDRANT_MODE}" == "localhost" ]]; then
    total_required=$((total_required + 1))
  fi
fi

echo -e "${CYAN}============================================================${NC}"
echo -e "${CYAN}$(t "verify_banner_unix")${NC}"
echo -e "${CYAN}============================================================${NC}"
echo "$(t "common_target_dir" "${GEMINI_DIR}")"
echo ""

check_file() {
  local path="$1"
  local label="$2"
  if [[ -L "${path}" && ! -e "${path}" ]]; then
    echo -e "  ${RED}$(t "verify_fail_symlink" "${label}" "${path}")${NC}"
    fail_count=$((fail_count + 1))
    return 1
  elif [[ ! -f "${path}" ]]; then
    echo -e "  ${RED}$(t "verify_fail_missing" "${label}" "${path}")${NC}"
    fail_count=$((fail_count + 1))
    return 1
  else
    echo -e "  ${GREEN}[OK]   ${label}${NC}"
    ok_count=$((ok_count + 1))
    return 0
  fi
}

check_dir() {
  local path="$1"
  local label="$2"
  if [[ ! -d "${path}" ]]; then
    echo -e "  ${RED}$(t "verify_fail_dir" "${label}" "${path}")${NC}"
    fail_count=$((fail_count + 1))
    return 1
  else
    echo -e "  ${GREEN}[OK]   ${label}${NC}"
    ok_count=$((ok_count + 1))
    return 0
  fi
}

echo -e "${CYAN}$(t "verify_step1" "${#ACTIVE_AGENTS[@]}")${NC}"
for agent in "${ACTIVE_AGENTS[@]}"; do
  check_file "${CONFIG_AGENTS_DIR}/${agent}" "config/agents/${agent}" || true
done

echo ""
echo -e "${CYAN}$(t "verify_step2" "${#ACTIVE_AGENTS[@]}")${NC}"
for agent in "${ACTIVE_AGENTS[@]}"; do
  check_file "${ANTIGRAVITY_AGENTS_DIR}/${agent}" "antigravity/agents/${agent}" || true
done

echo ""
echo -e "${CYAN}$(t "verify_step3" "${#EXPECTED_SDLC_FILES[@]}")${NC}"
for sdlc_file in "${EXPECTED_SDLC_FILES[@]}"; do
  check_file "${CONFIG_SDLC_DIR}/${sdlc_file}" "config/plugins/antigravity-sdlc/${sdlc_file}" || true
done

if [[ -f "${CONFIG_SDLC_DIR}/hooks.json" ]] && grep -q '__HOOK_SCRIPT_PATH__' "${CONFIG_SDLC_DIR}/hooks.json"; then
  echo -e "  ${YELLOW}$(t "verify_warn_placeholder")${NC}"
  warn_count=$((warn_count + 1))
fi

if command -v node >/dev/null 2>&1; then
  echo -e "  ${GREEN}$(t "verify_node_ok" "$(command -v node)")${NC}"
else
  echo -e "  ${YELLOW}$(t "verify_node_warn")${NC}"
  warn_count=$((warn_count + 1))
fi

echo ""
echo -e "${CYAN}$(t "verify_step4")${NC}"
if [[ "${LITE_MODE}" == "true" ]]; then
  echo -e "  ${YELLOW}$(t "verify_rtk_lite_skip")${NC}"
else
for rtk_file in "${EXPECTED_RTK_FILES[@]}"; do
  check_file "${CONFIG_RTK_DIR}/${rtk_file}" "config/plugins/rtk/${rtk_file}" || true
done

if command -v rtk >/dev/null 2>&1; then
  echo -e "  ${GREEN}$(t "verify_rtk_ok" "$(command -v rtk)")${NC}"
else
  echo -e "  ${YELLOW}$(t "verify_rtk_warn_unix")${NC}"
  warn_count=$((warn_count + 1))
fi
fi

echo ""
echo -e "${CYAN}$(t "verify_step5")${NC}"
check_file "${SCRIPTS_DIR}/verify-gate.mjs" "scripts/verify-gate.mjs" || true
check_file "${SCRIPTS_DIR}/verify-gate.ps1" "scripts/verify-gate.ps1" || true
check_file "${GEMINI_MD_PATH}" "GEMINI.md" || true

echo ""
echo -e "${CYAN}$(t "verify_step6_unix")${NC}"
if [[ "${CENTRAL_MEMORY_ENABLED}" == "true" ]]; then
  check_file "${MCP_DIR}/central_memory_mcp.py" "mcp/central_memory_mcp.py" || true
  check_file "${MCP_DIR}/requirements.txt" "mcp/requirements.txt" || true
  check_file "${MEMORY_DIR}/GLOBAL_RULES.md" "memory/GLOBAL_RULES.md" || true
  check_file "${MEMORY_DIR}/ARCHITECTURE_NOTES.md" "memory/ARCHITECTURE_NOTES.md" || true

  case "${QDRANT_MODE}" in
    local)
      check_dir "${MEMORY_DIR}/qdrant_local" "memory/qdrant_local (mode=local)" || true
      ;;
    localhost)
      check_file "${BIN_DIR}/qdrant-config.yaml" "bin/qdrant-config.yaml (mode=localhost)" || true
      if [[ -x "${BIN_DIR}/qdrant" ]]; then
        echo -e "  ${GREEN}$(t "verify_qdrant_bin_ok" "${BIN_DIR}/qdrant")${NC}"
      else
        echo -e "  ${YELLOW}$(t "verify_qdrant_bin_warn" "${BIN_DIR}")${NC}"
        warn_count=$((warn_count + 1))
      fi
      ;;
    remote)
      echo -e "  ${GREEN}$(t "verify_qdrant_remote_ok")${NC}"
      ;;
    *)
      echo "$(t "verify_qdrant_legacy_info")"
      ;;
  esac

  if [[ -x "${MCP_DIR}/.venv/bin/python" ]]; then
    echo -e "  ${GREEN}$(t "verify_venv_ok" "${MCP_DIR}/.venv/bin/python")${NC}"
  else
    echo -e "  ${YELLOW}$(t "verify_venv_warn" "${MCP_DIR}")${NC}"
    warn_count=$((warn_count + 1))
  fi
else
  echo -e "  ${YELLOW}$(t "verify_memory_skip")${NC}"
fi

for tool in gitleaks trivy semgrep; do
  if command -v "${tool}" >/dev/null 2>&1; then
    echo -e "  ${GREEN}$(t "verify_scanner_ok" "${tool}" "$(command -v "${tool}")")${NC}"
  else
    echo "$(t "verify_scanner_info" "${tool}")"
  fi
done

echo ""
echo -e "${CYAN}============================================================${NC}"
if [[ ${fail_count} -eq 0 && ${warn_count} -eq 0 ]]; then
  echo -e "${GREEN}$(t "verify_result_all_ok" "${ok_count}" "${total_required}")${NC}"
elif [[ ${fail_count} -eq 0 ]]; then
  echo -e "${YELLOW}$(t "verify_result_warn" "${ok_count}" "${total_required}" "${warn_count}")${NC}"
else
  echo -e "${RED}$(t "verify_result_fail" "${ok_count}" "${total_required}" "${fail_count}" "${warn_count}")${NC}"
fi
echo -e "${CYAN}============================================================${NC}"

if [[ ${fail_count} -gt 0 ]]; then
  exit 1
fi
exit 0
