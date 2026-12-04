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
LITE=false
LITE_SET=false
STACKS=""
STACKS_SET=false
ADD_STACKS=""
ADD_STACKS_SET=false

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
      LITE_SET=true
      ;;
    --stacks=*)
      STACKS="${arg#*=}"
      STACKS_SET=true
      ;;
    --add-stacks=*)
      ADD_STACKS="${arg#*=}"
      ADD_STACKS_SET=true
      ;;
    -h|--help)
      echo "Usage: bash update.sh [--gemini-mode=skip|prompt|overwrite|merge] [--lite] [--stacks=all|none|dotnet,webforms,frontend-mobile,db] [--add-stacks=dotnet,webforms,frontend-mobile,db] [--with-security-tools] [--with-memory] [--qdrant-mode=local|localhost|remote] [--response-language=<lang>] [--ui-language=en|id]"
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

SAVED_LITE=false
SAVED_STACKS="all"
if [[ -f "${ADDONS_PROFILE}" ]]; then
  if grep -Eq '"centralMemory"[[:space:]]*:[[:space:]]*true' "${ADDONS_PROFILE}"; then
    WITH_MEMORY=true
  fi
  if grep -Eq '"liteMode"[[:space:]]*:[[:space:]]*true' "${ADDONS_PROFILE}"; then
    SAVED_LITE=true
  fi
  if grep -Eq '"installedStacks"[[:space:]]*:' "${ADDONS_PROFILE}" && command -v node >/dev/null 2>&1; then
    addons_node_path="${ADDONS_PROFILE}"
    if command -v cygpath >/dev/null 2>&1; then
      addons_node_path="$(cygpath -m "${ADDONS_PROFILE}")"
    fi
    SAVED_STACKS="$(node -e '
      const fs = require("fs");
      try {
        const d = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
        if (Array.isArray(d.installedStacks)) {
          process.stdout.write(d.installedStacks.length > 0 ? d.installedStacks.join(",") : "none");
        } else {
          process.stdout.write("all");
        }
      } catch { process.stdout.write("all"); }
    ' "${addons_node_path}")"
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
  echo "$(t "update_addons_found" "uiLanguage=${UI_LANGUAGE}, responseLanguage=${RESPONSE_LANGUAGE:-English}, centralMemory=${WITH_MEMORY}, qdrantMode=${QDRANT_MODE:-null}, liteMode=${SAVED_LITE}, stacks=${SAVED_STACKS}")"
fi

if [[ -z "${RESPONSE_LANGUAGE}" ]]; then
  RESPONSE_LANGUAGE="English"
fi

EFFECTIVE_LITE="${LITE}"
if [[ "${STACKS_SET}" == "true" ]]; then
  EFFECTIVE_STACKS="${STACKS}"
elif [[ "${LITE_SET}" == "true" ]]; then
  EFFECTIVE_STACKS="none"
else
  EFFECTIVE_STACKS="${SAVED_STACKS}"
  EFFECTIVE_LITE="${SAVED_LITE}"
fi

if [[ "${ADD_STACKS_SET}" == "true" ]]; then
  if command -v node >/dev/null 2>&1; then
    cli_mjs_path="${SCRIPT_DIR}/scripts/cli.mjs"
    if command -v cygpath >/dev/null 2>&1; then
      cli_mjs_path="$(cygpath -m "${cli_mjs_path}")"
    fi
    EFFECTIVE_STACKS="$(node --input-type=module -e '
      import { pathToFileURL } from "node:url";
      const { parseStacks, ALL_STACKS } = await import(pathToFileURL(process.argv[1]).href);
      const base = parseStacks(process.argv[2]);
      const add = parseStacks(process.argv[3]);
      const merged = new Set([...base, ...add]);
      const out = ALL_STACKS.filter(s => merged.has(s));
      process.stdout.write(out.length > 0 ? out.join(",") : "none");
    ' "${cli_mjs_path}" "${EFFECTIVE_STACKS}" "${ADD_STACKS}")"
  elif [[ "${EFFECTIVE_STACKS}" == "none" || -z "${EFFECTIVE_STACKS}" ]]; then
    EFFECTIVE_STACKS="${ADD_STACKS}"
  elif [[ "${EFFECTIVE_STACKS}" != "all" ]]; then
    EFFECTIVE_STACKS="${EFFECTIVE_STACKS},${ADD_STACKS}"
  fi
fi

INSTALL_ARGS=("--gemini-mode=${GEMINI_MD_MODE}" "--response-language=${RESPONSE_LANGUAGE}" "--ui-language=${UI_LANGUAGE}" "--stacks=${EFFECTIVE_STACKS}" "--non-interactive")
if [[ "${EFFECTIVE_LITE}" == "true" ]]; then
  INSTALL_ARGS+=("--lite")
fi
if [[ "${WITH_SECURITY_TOOLS}" == "true" ]]; then
  INSTALL_ARGS+=("--with-security-tools")
fi
if [[ "${WITH_MEMORY}" == "true" && "${EFFECTIVE_LITE}" != "true" ]]; then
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
