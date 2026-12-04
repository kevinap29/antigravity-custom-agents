#!/usr/bin/env bash
# Shared EN/ID i18n message catalog loader and UI language resolver (Bash 3.2+ compatible).

UI_LANGUAGE="${UI_LANGUAGE:-}"

_I18N_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
_I18N_CATALOG_POSIX="${_I18N_DIR}/i18n.catalog.json"
_I18N_CATALOG_NODE="${_I18N_CATALOG_POSIX}"
if command -v cygpath >/dev/null 2>&1; then
  _I18N_CATALOG_NODE="$(cygpath -m "${_I18N_CATALOG_POSIX}")"
fi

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

t() {
  local lang="${UI_LANGUAGE:-en}"
  local key="${1:-}"
  if [[ -z "${key}" ]]; then
    return 0
  fi
  shift || true

  if ! command -v node >/dev/null 2>&1 || [[ ! -f "${_I18N_CATALOG_POSIX}" ]]; then
    printf '%s' "${key}"
    return 0
  fi

  node -e '
    const fs = require("fs");
    const catalogPath = process.argv[1];
    const lang = process.argv[2];
    const key = process.argv[3];
    const args = process.argv.slice(4);
    const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
    const has = (obj, prop) => Boolean(obj) && Object.prototype.hasOwnProperty.call(obj, prop);
    const dict = has(catalog, lang) ? catalog[lang] : null;
    const enDict = has(catalog, "en") ? catalog.en : null;
    const unixKey = key + "__unix";
    let tpl = null;
    if (has(dict, unixKey)) tpl = dict[unixKey];
    else if (has(dict, key)) tpl = dict[key];
    else if (has(enDict, unixKey)) tpl = enDict[unixKey];
    else if (has(enDict, key)) tpl = enDict[key];
    if (typeof tpl !== "string") {
      process.stdout.write(key);
      process.exit(0);
    }
    if (args.length > 0) {
      tpl = tpl.replace(/\{(\d+)\}/g, function (match, idxStr) {
        const idx = Number(idxStr);
        return idx < args.length ? args[idx] : match;
      });
    }
    process.stdout.write(tpl);
  ' "${_I18N_CATALOG_NODE}" "${lang}" "${key}" "$@" 2>/dev/null || printf '%s' "${key}"
}
