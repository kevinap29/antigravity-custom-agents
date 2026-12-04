const COMMAND_WRAPPERS = new Set(["sudo", "env", "command", "nohup", "time", "rtk"]);
const SHELL_EXECUTABLES = new Set(["sh", "bash", "zsh", "dash", "pwsh", "powershell", "cmd"]);
const DIR_CHANGE_COMMANDS = new Set(["cd", "set-location", "sl", "pushd"]);

function extractCommand(payload) {
  if (!payload || typeof payload !== "object") return null;
  const candidates = [
    payload.tool_input?.CommandLine,
    payload.tool_input?.commandLine,
    payload.tool_input?.command,
    payload.tool_info?.command_line,
    payload.tool_info?.CommandLine,
    payload.input?.CommandLine,
    payload.arguments?.CommandLine,
  ];
  for (const value of candidates) {
    if (typeof value === "string" && value.trim().length > 0) {
      return value;
    }
  }
  return null;
}

function extractCwd(payload) {
  if (!payload || typeof payload !== "object") return undefined;
  const candidates = [
    payload.cwd,
    payload.working_directory,
    payload.tool_input?.cwd,
    payload.tool_info?.cwd,
  ];
  for (const value of candidates) {
    if (typeof value === "string" && value.trim().length > 0) {
      return value.trim();
    }
  }
  return undefined;
}

function hasClosingBacktick(str, startIdx) {
  for (let i = startIdx; i < str.length; i++) {
    if (str[i] === "\\" && i + 1 < str.length) {
      i++;
      continue;
    }
    if (str[i] === "`") {
      return true;
    }
  }
  return false;
}

function splitSegments(commandLine) {
  const segments = [];
  let current = "";
  let quote = null;
  let cmdSubDepth = 0;
  let subQuote = null;
  let inBacktick = false;

  for (let i = 0; i < commandLine.length; i++) {
    const ch = commandLine[i];
    const next = commandLine[i + 1];

    if (cmdSubDepth > 0) {
      if (subQuote === "'") {
        if (ch === "'") {
          subQuote = null;
        }
        current += ch;
        continue;
      }

      if (subQuote === '"') {
        if (ch === "\\" && (next === '"' || next === "\\")) {
          current += ch + next;
          i++;
          continue;
        }
        if (ch === '"') {
          subQuote = null;
        }
        current += ch;
        continue;
      }

      if (ch === "'" || ch === '"') {
        subQuote = ch;
        current += ch;
        continue;
      }

      if (ch === "(") {
        cmdSubDepth++;
        current += ch;
        continue;
      }

      if (ch === ")") {
        cmdSubDepth--;
        current += ch;
        continue;
      }

      current += ch;
      continue;
    }

    if (inBacktick) {
      if (ch === "\\" && i + 1 < commandLine.length) {
        current += ch + next;
        i++;
        continue;
      }
      if (ch === "`") {
        inBacktick = false;
      }
      current += ch;
      continue;
    }

    if (quote === "'") {
      if (ch === "'") {
        quote = null;
      }
      current += ch;
      continue;
    }

    if (quote === '"') {
      if (ch === "\\" && (next === '"' || next === "\\" || next === "$" || next === "`")) {
        current += ch + next;
        i++;
        continue;
      }
      if (ch === "$" && next === "(") {
        cmdSubDepth = 1;
        subQuote = null;
        current += ch + next;
        i++;
        continue;
      }
      if (ch === "`" && hasClosingBacktick(commandLine, i + 1)) {
        inBacktick = true;
        current += ch;
        continue;
      }
      if (ch === '"') {
        quote = null;
      }
      current += ch;
      continue;
    }

    if (ch === "\\" && (next === "$" || next === "`" || next === "'" || next === '"' || next === "\\")) {
      current += ch + next;
      i++;
      continue;
    }

    if (ch === "$" && next === "(") {
      cmdSubDepth = 1;
      subQuote = null;
      current += ch + next;
      i++;
      continue;
    }

    if (ch === "`" && hasClosingBacktick(commandLine, i + 1)) {
      inBacktick = true;
      current += ch;
      continue;
    }

    if (ch === "'" || ch === '"') {
      quote = ch;
      current += ch;
      continue;
    }

    if (ch === ";" || ch === "\n" || ch === "\r") {
      if (current.trim().length > 0) segments.push(current.trim());
      current = "";
      continue;
    }

    if ((ch === "&" && next === "&") || (ch === "|" && next === "|")) {
      if (current.trim().length > 0) segments.push(current.trim());
      current = "";
      i++;
      continue;
    }

    if (ch === "|") {
      if (current.trim().length > 0) segments.push(current.trim());
      current = "";
      continue;
    }

    current += ch;
  }

  if (current.trim().length > 0) {
    segments.push(current.trim());
  }

  return segments;
}

function tokenizeSegment(segment) {
  const tokens = [];
  let current = "";
  let inToken = false;
  let wasQuoted = false;
  let quote = null;

  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i];
    const next = segment[i + 1];

    if (quote === "'") {
      if (ch === "'") {
        quote = null;
      } else {
        current += ch;
      }
      inToken = true;
      continue;
    }

    if (quote === '"') {
      if (ch === "\\" && (next === '"' || next === "\\")) {
        current += next;
        i++;
      } else if (ch === '"') {
        quote = null;
      } else {
        current += ch;
      }
      inToken = true;
      continue;
    }

    if (ch === "'" || ch === '"') {
      quote = ch;
      wasQuoted = true;
      inToken = true;
      continue;
    }

    if (ch === " " || ch === "\t") {
      if (inToken) {
        tokens.push({ text: current, quoted: wasQuoted });
        current = "";
        inToken = false;
        wasQuoted = false;
      }
      continue;
    }

    current += ch;
    inToken = true;
  }

  if (inToken) {
    tokens.push({ text: current, quoted: wasQuoted });
  }

  return tokens;
}

function normalizeExeName(raw) {
  const parts = raw.split(/[/\\]/);
  const base = parts[parts.length - 1] || "";
  return base.toLowerCase().replace(/\.(exe|cmd|bat|ps1)$/i, "");
}

function stripLeadingPrefixes(tokens) {
  let idx = 0;
  const envOverrides = {};
  const recordEnvAssignment = (text) => {
    const eqIdx = text.indexOf("=");
    if (eqIdx > 0) {
      const key = text.slice(0, eqIdx);
      const val = text.slice(eqIdx + 1);
      if (key === "GIT_DIR" || key === "GIT_WORK_TREE") {
        envOverrides[key] = val;
      }
    }
  };

  while (idx < tokens.length) {
    const tok = tokens[idx];
    if (!tok.quoted && tok.text === "&") {
      idx++;
      continue;
    }
    if (!tok.quoted && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tok.text)) {
      recordEnvAssignment(tok.text);
      idx++;
      continue;
    }
    const exe = normalizeExeName(tok.text);
    if (COMMAND_WRAPPERS.has(exe) && idx + 1 < tokens.length) {
      idx++;
      while (
        idx < tokens.length &&
        !tokens[idx].quoted &&
        (tokens[idx].text.startsWith("-") || /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[idx].text))
      ) {
        if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[idx].text)) {
          recordEnvAssignment(tokens[idx].text);
        }
        idx++;
      }
      continue;
    }
    break;
  }
  return { tokens: tokens.slice(idx), envOverrides };
}

function extractDirectoryChangeTarget(tokens) {
  let i = 1;
  while (i < tokens.length) {
    const t = tokens[i].text;
    const lower = t.toLowerCase();
    if (lower === "--") {
      return tokens[i + 1]?.text || null;
    }
    if (lower === "-path" || lower === "-literalpath") {
      return tokens[i + 1]?.text || null;
    }
    if (lower === "/d") {
      i++;
      continue;
    }
    if (t.startsWith("-") && t !== "-") {
      i++;
      continue;
    }
    return t;
  }
  return null;
}

function isPowerShellEncodedFlag(flag) {
  return flag === "-ec" || (flag.startsWith("-e") && "-encodedcommand".startsWith(flag));
}

function decodePowerShellEncodedCommand(rawPayload) {
  if (typeof rawPayload !== "string") {
    return null;
  }
  const trimmed = rawPayload.trim();
  if (!trimmed || trimmed.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(trimmed)) {
    return null;
  }
  try {
    const buf = Buffer.from(trimmed, "base64");
    if (buf.length === 0 || buf.length % 2 !== 0) {
      return null;
    }
    const decoded = buf.toString("utf16le").replace(/\0/g, "").trim();
    return decoded.length > 0 ? decoded : null;
  } catch {
    return null;
  }
}

function extractCommandSubstitutions(segment) {
  const results = [];
  let quote = null;

  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i];
    const next = segment[i + 1];

    if (quote === "'") {
      if (ch === "'") {
        quote = null;
      }
      continue;
    }

    if (quote === '"') {
      if (ch === "\\" && (next === '"' || next === "\\" || next === "$" || next === "`")) {
        i++;
        continue;
      }
      if (ch === '"') {
        quote = null;
        continue;
      }
    } else {
      if (ch === "\\" && (next === "$" || next === "`" || next === "'" || next === '"' || next === "\\")) {
        i++;
        continue;
      }
      if (ch === "'" || ch === '"') {
        quote = ch;
        continue;
      }
    }

    if (ch === "$" && next === "(") {
      let j = i + 2;
      let parenDepth = 1;
      let innerQuote = null;

      while (j < segment.length && parenDepth > 0) {
        const c = segment[j];
        const cn = segment[j + 1];

        if (innerQuote === "'") {
          if (c === "'") {
            innerQuote = null;
          }
          j++;
          continue;
        }

        if (innerQuote === '"') {
          if (c === "\\" && (cn === '"' || cn === "\\")) {
            j += 2;
            continue;
          }
          if (c === '"') {
            innerQuote = null;
          }
          j++;
          continue;
        }

        if (c === "'" || c === '"') {
          innerQuote = c;
        } else if (c === "(") {
          parenDepth++;
        } else if (c === ")") {
          parenDepth--;
        }
        j++;
      }

      if (parenDepth === 0) {
        const inner = segment.slice(i + 2, j - 1).trim();
        if (inner.length > 0) {
          results.push(inner);
        }
        i = j - 1;
      }
      continue;
    }

    if (ch === "`") {
      let j = i + 1;
      while (j < segment.length) {
        if (segment[j] === "\\" && j + 1 < segment.length) {
          j += 2;
          continue;
        }
        if (segment[j] === "`") {
          break;
        }
        j++;
      }

      if (j < segment.length && segment[j] === "`") {
        const inner = segment.slice(i + 1, j).trim();
        if (inner.length > 0) {
          results.push(inner);
        }
        i = j;
      }
    }
  }

  return results;
}

export {
  COMMAND_WRAPPERS,
  SHELL_EXECUTABLES,
  DIR_CHANGE_COMMANDS,
  extractCommand,
  extractCwd,
  splitSegments,
  tokenizeSegment,
  normalizeExeName,
  stripLeadingPrefixes,
  extractDirectoryChangeTarget,
  isPowerShellEncodedFlag,
  decodePowerShellEncodedCommand,
  extractCommandSubstitutions,
};
