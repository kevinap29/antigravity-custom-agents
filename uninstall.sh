#!/usr/bin/env bash
set -euo pipefail

# Thin Node.js >= 18 bootstrapper wrapper for Antigravity Bundle Uninstaller (Unix/macOS).
# Delegates safe idempotent bundle component removal to scripts/cli.mjs without touching personal files or GEMINI.md.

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

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CLI_MJS="${SCRIPT_DIR}/scripts/cli.mjs"

if [[ ! -f "${CLI_MJS}" ]]; then
  echo "[ERROR] Core CLI entrypoint not found at ${CLI_MJS}." >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js >= 18 is required to run uninstaller. Install Node.js LTS (https://nodejs.org/ or brew/nvm) and re-run." >&2
  exit 1
fi

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
if [[ ! "${NODE_MAJOR}" =~ ^[0-9]+$ ]] || [[ "${NODE_MAJOR}" -lt 18 ]]; then
  echo "[ERROR] Node.js >= 18 is required (detected major version: '${NODE_MAJOR}'). Please upgrade Node.js." >&2
  exit 1
fi

CLI_ARGS=("uninstall")
if [[ -n "${UI_LANGUAGE}" ]]; then CLI_ARGS+=("--ui-language=${UI_LANGUAGE}"); fi

cli_mjs_node="${CLI_MJS}"
if command -v cygpath >/dev/null 2>&1; then
  cli_mjs_node="$(cygpath -m "${CLI_MJS}")"
fi

exec node "${cli_mjs_node}" "${CLI_ARGS[@]}"
