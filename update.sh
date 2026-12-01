#!/usr/bin/env bash
set -euo pipefail

# Sync and update Antigravity Custom Agents, SDLC Plugin, RTK Plugin, Deterministic Gate,
# and active Add-ons (~/.gemini/.addons.json) to ~/.gemini.

GEMINI_MD_MODE="skip"
WITH_SECURITY_TOOLS=false
WITH_MEMORY=false
QDRANT_MODE=""
RESPONSE_LANGUAGE=""
UI_LANGUAGE=""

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
    -h|--help)
      echo "Usage: bash update.sh [--gemini-mode=skip|prompt|overwrite|merge] [--with-security-tools] [--with-memory] [--qdrant-mode=local|localhost|remote] [--response-language=<lang>] [--ui-language=en|id]"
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
INSTALL_SCRIPT="${SCRIPT_DIR}/install.sh"
VERIFY_SCRIPT="${SCRIPT_DIR}/verify.sh"
I18N_SCRIPT="${SCRIPT_DIR}/scripts/i18n.sh"

if [[ ! -f "${I18N_SCRIPT}" ]]; then
  echo "[ERROR] i18n helper script not found at ${I18N_SCRIPT}." >&2
  exit 1
fi
# shellcheck source=scripts/i18n.sh
. "${I18N_SCRIPT}"

RESOLVED_HOME="${ANTIGRAVITY_HOME:-${HOME}}"
ADDONS_PROFILE="${RESOLVED_HOME}/.gemini/.addons.json"

resolve_ui_language "${UI_LANGUAGE}" "${ADDONS_PROFILE}" "${IS_INTERACTIVE}" "true"

if [[ ! -f "${INSTALL_SCRIPT}" || ! -f "${VERIFY_SCRIPT}" ]]; then
  echo "$(t "update_err_missing_scripts" "${SCRIPT_DIR}")" >&2
  exit 1
fi

CYAN='\033[0;36m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${CYAN}============================================================${NC}"
echo -e "${CYAN}$(t "update_banner_unix")${NC}"
echo -e "${CYAN}============================================================${NC}"

if [[ -d "${SCRIPT_DIR}/.git" ]] && command -v git >/dev/null 2>&1; then
  if [[ -n "$(git -C "${SCRIPT_DIR}" remote 2>/dev/null || true)" ]]; then
    echo -e "${YELLOW}$(t "update_git_pull")${NC}"
    git -C "${SCRIPT_DIR}" pull --ff-only
  else
    echo "$(t "update_git_no_remote")"
  fi
else
  echo "$(t "update_no_git")"
fi

if [[ -f "${ADDONS_PROFILE}" ]]; then
  if grep -Eq '"centralMemory"[[:space:]]*:[[:space:]]*true' "${ADDONS_PROFILE}"; then
    WITH_MEMORY=true
  fi
  if [[ -z "${QDRANT_MODE}" && "${WITH_MEMORY}" == "true" ]]; then
    if grep -Eq '"qdrantMode"[[:space:]]*:[[:space:]]*"localhost"' "${ADDONS_PROFILE}"; then
      QDRANT_MODE="localhost"
    elif grep -Eq '"qdrantMode"[[:space:]]*:[[:space:]]*"remote"' "${ADDONS_PROFILE}"; then
      QDRANT_MODE="remote"
    else
      QDRANT_MODE="local"
    fi
  fi
  if [[ -z "${RESPONSE_LANGUAGE}" ]]; then
    saved_lang="$(sed -n 's/.*"responseLanguage"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "${ADDONS_PROFILE}" | head -n 1 || true)"
    if [[ -n "${saved_lang}" ]]; then
      RESPONSE_LANGUAGE="${saved_lang}"
    fi
  fi
  echo "$(t "update_addons_found" "uiLanguage=${UI_LANGUAGE}, responseLanguage=${RESPONSE_LANGUAGE:-English}, centralMemory=${WITH_MEMORY}, qdrantMode=${QDRANT_MODE:-null}")"
fi

if [[ -z "${RESPONSE_LANGUAGE}" ]]; then
  RESPONSE_LANGUAGE="English"
fi

INSTALL_ARGS=("--gemini-mode=${GEMINI_MD_MODE}" "--response-language=${RESPONSE_LANGUAGE}" "--ui-language=${UI_LANGUAGE}" "--non-interactive")
if [[ "${WITH_SECURITY_TOOLS}" == "true" ]]; then
  INSTALL_ARGS+=("--with-security-tools")
fi
if [[ "${WITH_MEMORY}" == "true" ]]; then
  INSTALL_ARGS+=("--with-memory")
  if [[ -n "${QDRANT_MODE}" ]]; then
    INSTALL_ARGS+=("--qdrant-mode=${QDRANT_MODE}")
  fi
fi

echo ""
echo -e "${YELLOW}$(t "update_run_install" "${GEMINI_MD_MODE}")${NC}"
bash "${INSTALL_SCRIPT}" "${INSTALL_ARGS[@]}"

echo ""
echo -e "${YELLOW}$(t "update_run_verify")${NC}"
bash "${VERIFY_SCRIPT}" "--ui-language=${UI_LANGUAGE}"
