#!/usr/bin/env bash
set -euo pipefail

# Safe and idempotent rollback / uninstall for Antigravity Custom Agents bundle components.
# Removes only the 11 bundled agents (and legacy bundled agents if still present), antigravity-sdlc plugin
# (including 3 legacy bundled skills), RTK plugin, and verify-gate.mjs & verify-gate.ps1 without touching other files in ~/.gemini.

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
      echo "Usage: bash uninstall.sh [--ui-language=en|id]"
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
CONFIG_SKILLS_DIR="${GEMINI_DIR}/config/skills"
CONFIG_SDLC_DIR="${GEMINI_DIR}/config/plugins/antigravity-sdlc"
CONFIG_RTK_DIR="${GEMINI_DIR}/config/plugins/rtk"
SCRIPTS_DIR="${GEMINI_DIR}/scripts"
ADDONS_PROFILE="${GEMINI_DIR}/.addons.json"

resolve_ui_language "${UI_LANGUAGE}" "${ADDONS_PROFILE}" "${IS_INTERACTIVE}" "true"

BUNDLE_AGENTS=(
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

CLI_MJS="${SCRIPT_DIR}/scripts/cli.mjs"
if command -v node >/dev/null 2>&1 && [[ -f "${CLI_MJS}" ]]; then
  cli_mjs_node="${CLI_MJS}"
  if command -v cygpath >/dev/null 2>&1; then
    cli_mjs_node="$(cygpath -m "${CLI_MJS}")"
  fi
  exec node "${cli_mjs_node}" uninstall "--ui-language=${UI_LANGUAGE}"
fi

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

BUNDLE_SKILLS=(
  "dotnet-webforms-patterns"
  "frontend-mobile-patterns"
  "portainer-harbor-deploy"
)

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

removed_count=0

echo -e "${CYAN}============================================================${NC}"
echo -e "${CYAN}$(t "uninstall_banner_unix")${NC}"
echo -e "${CYAN}============================================================${NC}"
echo "$(t "common_target_dir" "${GEMINI_DIR}")"
echo ""

echo -e "${YELLOW}$(t "uninstall_step1")${NC}"
for agent in "${BUNDLE_AGENTS[@]}" "${LEGACY_BUNDLE_AGENTS[@]}"; do
  for dir in "${CONFIG_AGENTS_DIR}" "${ANTIGRAVITY_AGENTS_DIR}"; do
    target_path="${dir}/${agent}"
    if [[ -e "${target_path}" || -L "${target_path}" ]]; then
      rm -f "${target_path}"
      echo "$(t "uninstall_removed" "${target_path}")"
      removed_count=$((removed_count + 1))
    fi
  done
done

echo ""
echo -e "${YELLOW}$(t "uninstall_step2")${NC}"
if [[ -e "${CONFIG_SDLC_DIR}" || -L "${CONFIG_SDLC_DIR}" ]]; then
  rm -rf "${CONFIG_SDLC_DIR}"
  echo "$(t "uninstall_removed" "${CONFIG_SDLC_DIR}")"
  removed_count=$((removed_count + 1))
fi
for skill in "${BUNDLE_SKILLS[@]}"; do
  skill_path="${CONFIG_SKILLS_DIR}/${skill}"
  if [[ -e "${skill_path}" || -L "${skill_path}" ]]; then
    rm -rf "${skill_path}"
    echo "$(t "uninstall_removed_legacy" "${skill_path}")"
    removed_count=$((removed_count + 1))
  fi
done

echo ""
echo -e "${YELLOW}$(t "uninstall_step3")${NC}"
if [[ -e "${CONFIG_RTK_DIR}" || -L "${CONFIG_RTK_DIR}" ]]; then
  rm -rf "${CONFIG_RTK_DIR}"
  echo "$(t "uninstall_removed" "${CONFIG_RTK_DIR}")"
  removed_count=$((removed_count + 1))
fi

echo ""
echo -e "${YELLOW}$(t "uninstall_step4")${NC}"
for gate_script in "verify-gate.mjs" "verify-gate.ps1"; do
  gate_path="${SCRIPTS_DIR}/${gate_script}"
  if [[ -e "${gate_path}" || -L "${gate_path}" ]]; then
    rm -f "${gate_path}"
    echo "$(t "uninstall_removed" "${gate_path}")"
    removed_count=$((removed_count + 1))
  fi
done

echo ""
echo -e "${GREEN}============================================================${NC}"
echo -e "${GREEN}$(t "uninstall_done" "${removed_count}")${NC}"
echo -e "${GREEN}============================================================${NC}"
echo -e "${CYAN}$(t "uninstall_note" "${GEMINI_DIR}")${NC}"
