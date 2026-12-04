import { DEFAULT_REPO_SDLC_CONFIG } from "./config.mjs";

const DIRECT_DB_CLIS = new Set([
  "sqlcmd",
  "invoke-sqlcmd",
  "sqlite3",
  "psql",
  "mysql",
  "sqlpackage",
]);

const DOTNET_EF_VALUE_FLAGS = new Set([
  "-p",
  "--project",
  "-s",
  "--startup-project",
  "-c",
  "--context",
  "--configuration",
  "-f",
  "--framework",
  "-r",
  "--runtime",
  "--msbuildprojectextensionspath",
]);

function isDirectDbCliAllowed(exe, repoConfig) {
  if (process.env.SDLC_ALLOW_DB_CLI === "1") {
    return true;
  }
  if (repoConfig?.allowDirectDbCli === true) {
    return true;
  }
  if (Array.isArray(repoConfig?.allowDirectDbCli)) {
    return repoConfig.allowDirectDbCli.includes(exe.toLowerCase());
  }
  return false;
}

function isEfMigrationsAllowed(repoConfig) {
  return process.env.SDLC_ALLOW_EF_MIGRATIONS === "1" || repoConfig?.allowEfMigrations === true;
}

function checkDirectDbCli(exe, repoConfig = DEFAULT_REPO_SDLC_CONFIG) {
  if (DIRECT_DB_CLIS.has(exe) && !isDirectDbCliAllowed(exe, repoConfig)) {
    return `[SDLC Guardrail] Direct database CLI execution ('${exe}') is blocked by DB-first policy.`;
  }
  return null;
}

function checkDotnetEf(tokens, repoConfig = DEFAULT_REPO_SDLC_CONFIG) {
  if (tokens.length < 3 || tokens[1].text.toLowerCase() !== "ef") {
    return null;
  }

  const subcommands = [];
  for (let i = 2; i < tokens.length; i++) {
    const t = tokens[i].text;
    if (DOTNET_EF_VALUE_FLAGS.has(t.toLowerCase())) {
      i++;
      continue;
    }
    if (t.startsWith("-")) {
      continue;
    }
    subcommands.push(t.toLowerCase());
  }

  if (subcommands[0] === "migrations") {
    if (isEfMigrationsAllowed(repoConfig)) {
      return null;
    }
    return "[SDLC Guardrail] EF Core Code-First command 'dotnet ef migrations' is blocked by DB-first policy.";
  }

  if (subcommands[0] === "database" && subcommands[1] === "update") {
    if (isEfMigrationsAllowed(repoConfig)) {
      return null;
    }
    return "[SDLC Guardrail] EF Core Code-First command 'dotnet ef database update' is blocked by DB-first policy.";
  }

  return null;
}

export {
  DIRECT_DB_CLIS,
  isDirectDbCliAllowed,
  isEfMigrationsAllowed,
  checkDirectDbCli,
  checkDotnetEf,
};
