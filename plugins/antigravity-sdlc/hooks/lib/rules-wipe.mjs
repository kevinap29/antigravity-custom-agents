const PS_DELETE_COMMANDS = new Set([
  "remove-item",
  "ri",
  "del",
  "erase",
  "rd",
  "rmdir",
]);

const PS_DELETE_IGNORED_VALUE_FLAGS = new Set([
  "-exclude",
  "-include",
  "-filter",
  "-stream",
  "-credential",
  "-erroraction",
  "-ea",
  "-warningaction",
  "-wa",
  "-informationaction",
  "-infa",
  "-outvariable",
  "-ov",
  "-errorvariable",
  "-ev",
]);

const DANGEROUS_WIPE_EXACT_PATHS = new Set([
  ".",
  "..",
  "./",
  ".\\",
  "../",
  "..\\",
  "/",
  "\\",
  "~",
  "~/",
  "~\\",
  "*",
  "/*",
  "\\*",
  "./*",
  ".\\*",
  "../*",
  "..\\*",
  "~/*",
  "~\\*",
  "$home",
  "${home}",
  "$env:userprofile",
]);

function isDangerousWipePath(raw) {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (DANGEROUS_WIPE_EXACT_PATHS.has(lower)) {
    return true;
  }
  // Multiple slashes only (e.g. "//", "\\\")
  if (/^[/\\]+$/.test(trimmed)) {
    return true;
  }
  // Windows drive root (e.g. "C:", "C:\", "C:/", "D:\", "C:\*")
  if (/^[a-zA-Z]:[/\\]*\*?$/.test(trimmed)) {
    return true;
  }
  return false;
}

function checkRmCommand(tokens) {
  let hasRecursive = false;
  let hasForce = false;
  let afterDoubleDash = false;
  const targets = [];

  for (let i = 1; i < tokens.length; i++) {
    const arg = tokens[i].text;
    if (!afterDoubleDash && arg === "--") {
      afterDoubleDash = true;
      continue;
    }
    if (!afterDoubleDash && arg.startsWith("-") && arg !== "-") {
      if (arg === "--recursive") {
        hasRecursive = true;
      } else if (arg === "--force") {
        hasForce = true;
      } else if (/^-[a-zA-Z]+$/.test(arg)) {
        if (arg.includes("r") || arg.includes("R")) hasRecursive = true;
        if (arg.includes("f")) hasForce = true;
      }
      continue;
    }
    targets.push(arg);
  }

  if (hasRecursive && hasForce) {
    for (const target of targets) {
      if (isDangerousWipePath(target)) {
        return `[SDLC Guardrail] Destructive recursive force delete ('rm -rf ${target}') is blocked to prevent catastrophic workspace/filesystem loss.`;
      }
    }
  }

  return null;
}

function checkPowerShellDeleteCommand(tokens) {
  let hasRecursive = false;
  let hasForce = false;
  const rawTargets = [];

  for (let i = 1; i < tokens.length; i++) {
    const arg = tokens[i].text;
    const lower = arg.toLowerCase();

    if (lower === "-path" || lower === "-literalpath") {
      if (i + 1 < tokens.length) {
        rawTargets.push(tokens[++i].text);
      }
      continue;
    }

    if (lower.startsWith("-path:") || lower.startsWith("-literalpath:")) {
      const colonIdx = arg.indexOf(":");
      const boundTarget = arg.slice(colonIdx + 1);
      if (boundTarget.length > 0) {
        rawTargets.push(boundTarget);
      }
      continue;
    }

    if (PS_DELETE_IGNORED_VALUE_FLAGS.has(lower)) {
      i++;
      continue;
    }

    if (arg.startsWith("-") && arg !== "-") {
      const [flagName, flagVal] = lower.split(":");
      const isDisabled = flagVal === "false" || flagVal === "$false";
      if (!isDisabled && flagName.length >= 2) {
        if ("-recurse".startsWith(flagName)) {
          hasRecursive = true;
        } else if ("-force".startsWith(flagName)) {
          hasForce = true;
        }
      }
      continue;
    }

    rawTargets.push(arg);
  }

  if (hasRecursive && hasForce) {
    for (const rawTarget of rawTargets) {
      const parts = rawTarget.split(",");
      for (const part of parts) {
        const candidate = part.trim();
        if (isDangerousWipePath(candidate)) {
          return `[SDLC Guardrail] Destructive recursive force delete ('${tokens[0].text} -Recurse -Force ${candidate}') is blocked to prevent catastrophic workspace/filesystem loss.`;
        }
      }
    }
  }

  return null;
}

export {
  PS_DELETE_COMMANDS,
  isDangerousWipePath,
  checkRmCommand,
  checkPowerShellDeleteCommand,
};
