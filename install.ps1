<#
.SYNOPSIS
    Thin Node.js >= 18 bootstrapper wrapper for Antigravity Custom Agents & Skills Installer (Windows).
.DESCRIPTION
    Validates PowerShell CLI parameters and Node.js >= 18, then delegates full installation logic
    (Core bundle, Stack Packs, RTK, GEMINI.md, Add-on A/B/C, interactive wizard) to scripts/cli.mjs.
.PARAMETER GeminiMdMode
    Handling mode if GEMINI.md already exists: Prompt (default), Overwrite, Merge, or Skip.
.PARAMETER InstallRtk
    If set, automatically installs the 'rtk' CLI binary via winget when not installed.
.PARAMETER WithSecurityTools
    If set, installs gitleaks and trivy via winget (semgrep is auto-skipped on Windows).
.PARAMETER WithMemory
    If set, installs Add-on B (Central Memory MCP & memory rules) if Python 3 is available.
.PARAMETER QdrantMode
    Qdrant mode for Add-on B: Local (default embedded), Localhost (local binary), or Remote (VPS).
.PARAMETER WithTunnel
    If set, installs Add-on C (Windows Qdrant SSH Tunnel scripts, auto-enabled for Remote mode).
.PARAMETER ResponseLanguage
    Default AI response language substituted into GEMINI.md (non-interactive default: English).
.PARAMETER UiLanguage
    CLI output and prompt language: en (English) or id (Bahasa Indonesia).
.PARAMETER NonInteractive
    Runs installation without interactive prompts.
.PARAMETER Lite
    Installs Core Lite profile (7 core agents + SDLC + verify-gate + GEMINI.md).
.PARAMETER Stacks
    Optional stack packs: all (default), none, or comma-separated subset (dotnet,webforms,frontend-mobile,db).
#>

[CmdletBinding()]
param(
    [ValidateSet("Prompt", "Overwrite", "Merge", "Skip")]
    [string]$GeminiMdMode = "Prompt",
    [switch]$InstallRtk,
    [switch]$WithSecurityTools,
    [switch]$WithMemory,
    [ValidateSet("", "Local", "Localhost", "Remote")]
    [string]$QdrantMode = "",
    [switch]$WithTunnel,
    [string]$ResponseLanguage = "",
    [ValidateSet("", "en", "id")]
    [string]$UiLanguage = "",
    [switch]$NonInteractive,
    [switch]$Lite,
    [string]$Stacks = ""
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
    Write-Error "Node.js >= 18 is required to run this installer. Install Node.js LTS via 'winget install OpenJS.NodeJS.LTS' or https://nodejs.org/ and re-run."
    exit 1
}

$nodeMajorRaw = (& $nodeCmd.Source -p "process.versions.node.split('.')[0]" 2>$null | Out-String).Trim()
$nodeMajor = 0
if (-not [int]::TryParse($nodeMajorRaw, [ref]$nodeMajor) -or $nodeMajor -lt 18) {
    Write-Error "Node.js >= 18 is required (detected major version: '$nodeMajorRaw'). Upgrade Node.js via 'winget install OpenJS.NodeJS.LTS' or https://nodejs.org/."
    exit 1
}

$cliArgs = @("install", "--gemini-mode=$($GeminiMdMode.ToLowerInvariant())")
if ($NonInteractive.IsPresent) { $cliArgs += "--non-interactive" }
if ($Lite.IsPresent) { $cliArgs += "--lite" }
if (-not [string]::IsNullOrWhiteSpace($Stacks)) { $cliArgs += "--stacks=$Stacks" }
if (-not [string]::IsNullOrWhiteSpace($ResponseLanguage)) { $cliArgs += "--response-language=$ResponseLanguage" }
if (-not [string]::IsNullOrWhiteSpace($UiLanguage)) { $cliArgs += "--ui-language=$($UiLanguage.ToLowerInvariant())" }
if ($InstallRtk.IsPresent) { $cliArgs += "--install-rtk" }
if ($WithSecurityTools.IsPresent) { $cliArgs += "--with-security-tools" }
if ($WithMemory.IsPresent) { $cliArgs += "--with-memory" }
if (-not [string]::IsNullOrWhiteSpace($QdrantMode)) { $cliArgs += "--qdrant-mode=$($QdrantMode.ToLowerInvariant())" }
if ($WithTunnel.IsPresent) { $cliArgs += "--with-tunnel" }

& $nodeCmd.Source $cliMjs @cliArgs
exit $LASTEXITCODE
