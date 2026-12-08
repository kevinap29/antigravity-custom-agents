#!/usr/bin/env bash
set -euo pipefail

# Thin Node.js >= 18 bootstrapper wrapper for Antigravity Bundle Updater (Unix/macOS).
# Delegates git pull, .addons.json profile sync, and verification to scripts/cli.mjs.

GEMINI_MD_MODE="skip"
WITH_SECURITY_TOOLS=false
WITH_MEMORY=false
QDRANT_MODE=""
RESPONSE_LANGUAGE=""
UI_LANGUAGE=""
LITE=false
STACKS=""
STACKS_SET=false
ADD_STACKS=""
ADD_STACKS_SET=false
NON_INTERACTIVE=false

for arg in "$@"; do
  case "$arg" in
    --gemini-mode=*)
      GEMINI_MD_MODE="$(printf '%s' "${arg#*=}" | tr '[:upper:]' '[:lower:]')"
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
    --add-stacks=*)
      ADD_STACKS="${arg#*=}"
      ADD_STACKS_SET=true
      ;;
    --non-interactive)
      NON_INTERACTIVE=true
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

case "${GEMINI_MD_MODE}" in
  prompt|overwrite|merge|skip) ;;
  *)
    echo "[ERROR] Invalid --gemini-mode value: '${GEMINI_MD_MODE}'. Valid options: prompt, overwrite, merge, skip." >&2
    exit 1
    ;;
esac

if [[ -n "${QDRANT_MODE}" ]]; then
  case "${QDRANT_MODE}" in
    local|localhost|remote) ;;
    *)
      echo "[ERROR] Invalid --qdrant-mode value: '${QDRANT_MODE}'. Valid options: local, localhost, remote." >&2
      exit 1
      ;;
  esac
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CLI_MJS="${SCRIPT_DIR}/scripts/cli.mjs"

if [[ ! -f "${CLI_MJS}" ]]; then
  echo "[ERROR] Core CLI entrypoint not found at ${CLI_MJS}." >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js >= 18 is required to run this updater. Install Node.js LTS (https://nodejs.org/ or brew/nvm) and re-run." >&2
  exit 1
fi

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
if [[ ! "${NODE_MAJOR}" =~ ^[0-9]+$ ]] || [[ "${NODE_MAJOR}" -lt 18 ]]; then
  echo "[ERROR] Node.js >= 18 is required (detected major version: '${NODE_MAJOR}'). Please upgrade Node.js." >&2
  exit 1
fi

CLI_ARGS=("update" "--gemini-mode=${GEMINI_MD_MODE}")
if [[ "${NON_INTERACTIVE}" == "true" ]]; then CLI_ARGS+=("--non-interactive"); fi
if [[ "${LITE}" == "true" ]]; then CLI_ARGS+=("--lite"); fi
if [[ "${STACKS_SET}" == "true" ]]; then CLI_ARGS+=("--stacks=${STACKS}"); fi
if [[ "${ADD_STACKS_SET}" == "true" ]]; then CLI_ARGS+=("--add-stacks=${ADD_STACKS}"); fi
if [[ -n "${RESPONSE_LANGUAGE}" ]]; then CLI_ARGS+=("--response-language=${RESPONSE_LANGUAGE}"); fi
if [[ -n "${UI_LANGUAGE}" ]]; then CLI_ARGS+=("--ui-language=${UI_LANGUAGE}"); fi
if [[ "${WITH_SECURITY_TOOLS}" == "true" ]]; then CLI_ARGS+=("--with-security-tools"); fi
if [[ "${WITH_MEMORY}" == "true" ]]; then CLI_ARGS+=("--with-memory"); fi
if [[ -n "${QDRANT_MODE}" ]]; then CLI_ARGS+=("--qdrant-mode=${QDRANT_MODE}"); fi

cli_mjs_node="${CLI_MJS}"
if command -v cygpath >/dev/null 2>&1; then
  cli_mjs_node="$(cygpath -m "${CLI_MJS}")"
fi

exec node "${cli_mjs_node}" "${CLI_ARGS[@]}"
