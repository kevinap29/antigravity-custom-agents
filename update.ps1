<#
.SYNOPSIS
    Thin Node.js >= 18 bootstrapper wrapper for Antigravity Bundle Updater (Windows).
.DESCRIPTION
    Validates PowerShell CLI parameters and Node.js >= 18, then delegates git pull,
    .addons.json profile sync, and health-check verification to scripts/cli.mjs.
.PARAMETER GeminiMdMode
    Handling mode if ~/.gemini/GEMINI.md already exists: Skip (default on update), Prompt, Overwrite, or Merge.
.PARAMETER WithSecurityTools
    Forward --with-security-tools during update sync.
.PARAMETER WithMemory
    Force-enable Central Memory MCP Add-on during update.
.PARAMETER QdrantMode
    Force Qdrant mode (Local, Localhost, Remote) during update.
.PARAMETER WithTunnel
    Force-enable Qdrant SSH Tunnel Add-on during update.
.PARAMETER ResponseLanguage
    AI response language override for GEMINI.md.
.PARAMETER UiLanguage
    CLI output language: en (English) or id (Bahasa Indonesia).
.PARAMETER Lite
    Switch to or preserve Lite mode.
.PARAMETER Stacks
    Replace installed optional stack packs: all, none, or CSV (dotnet,webforms,frontend-mobile,db).
.PARAMETER AddStacks
    Merge additional optional stack packs into saved installedStacks.
.PARAMETER NonInteractive
    Runs update without interactive prompts.
#>

[CmdletBinding()]
param(
    [ValidateSet("Prompt", "Overwrite", "Merge", "Skip")]
    [string]$GeminiMdMode = "Skip",
    [switch]$WithSecurityTools,
    [switch]$WithMemory,
    [ValidateSet("", "Local", "Localhost", "Remote")]
    [string]$QdrantMode = "",
    [switch]$WithTunnel,
    [string]$ResponseLanguage = "",
    [ValidateSet("", "en", "id")]
    [string]$UiLanguage = "",
    [switch]$Lite,
    [string]$Stacks = "",
    [string]$AddStacks = "",
    [switch]$NonInteractive
)

$ErrorActionPreference = "Stop"

$scriptRoot = $PSScriptRoot
if ([string]::IsNullOrWhiteSpace($scriptRoot)) {
    $scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
}

$cliMjs = Join-Path $scriptRoot "scripts\cli.mjs"
if (-not (Test-Path -LiteralPath $cliMjs)) {
    Write-Error "Core CLI entrypoint not found at: $cliMjs"
    exit 1
}

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if ($null -eq $nodeCmd) {
    Write-Error "Node.js >= 18 is required to run this updater. Install Node.js LTS via 'winget install OpenJS.NodeJS.LTS' or https://nodejs.org/ and re-run."
    exit 1
}

$nodeMajorRaw = (& $nodeCmd.Source -p "process.versions.node.split('.')[0]" 2>$null | Out-String).Trim()
$nodeMajor = 0
if (-not [int]::TryParse($nodeMajorRaw, [ref]$nodeMajor) -or $nodeMajor -lt 18) {
    Write-Error "Node.js >= 18 is required (detected major version: '$nodeMajorRaw'). Upgrade Node.js via 'winget install OpenJS.NodeJS.LTS' or https://nodejs.org/."
    exit 1
}

$cliArgs = @("update", "--gemini-mode=$($GeminiMdMode.ToLowerInvariant())")
if ($NonInteractive.IsPresent) { $cliArgs += "--non-interactive" }
if ($Lite.IsPresent) { $cliArgs += "--lite" }
if (-not [string]::IsNullOrWhiteSpace($Stacks)) { $cliArgs += "--stacks=$Stacks" }
if (-not [string]::IsNullOrWhiteSpace($AddStacks)) { $cliArgs += "--add-stacks=$AddStacks" }
if (-not [string]::IsNullOrWhiteSpace($ResponseLanguage)) { $cliArgs += "--response-language=$ResponseLanguage" }
if (-not [string]::IsNullOrWhiteSpace($UiLanguage)) { $cliArgs += "--ui-language=$($UiLanguage.ToLowerInvariant())" }
if ($WithSecurityTools.IsPresent) { $cliArgs += "--with-security-tools" }
if ($WithMemory.IsPresent) { $cliArgs += "--with-memory" }
if (-not [string]::IsNullOrWhiteSpace($QdrantMode)) { $cliArgs += "--qdrant-mode=$($QdrantMode.ToLowerInvariant())" }
if ($WithTunnel.IsPresent) { $cliArgs += "--with-tunnel" }

& $nodeCmd.Source $cliMjs @cliArgs
exit $LASTEXITCODE
