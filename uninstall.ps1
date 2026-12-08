<#
.SYNOPSIS
    Thin Node.js >= 18 bootstrapper wrapper for Antigravity Bundle Uninstaller (Windows).
.DESCRIPTION
    Validates PowerShell CLI parameters and Node.js >= 18, then delegates safe idempotent
    bundle component removal to scripts/cli.mjs without touching personal files or GEMINI.md.
.PARAMETER UiLanguage
    CLI output language: en (English) or id (Bahasa Indonesia).
#>

[CmdletBinding()]
param(
    [ValidateSet("", "en", "id")]
    [string]$UiLanguage = ""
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
    Write-Error "Node.js >= 18 is required to run uninstaller. Install Node.js LTS via 'winget install OpenJS.NodeJS.LTS' or https://nodejs.org/ and re-run."
    exit 1
}

$nodeMajorRaw = (& $nodeCmd.Source -p "process.versions.node.split('.')[0]" 2>$null | Out-String).Trim()
$nodeMajor = 0
if (-not [int]::TryParse($nodeMajorRaw, [ref]$nodeMajor) -or $nodeMajor -lt 18) {
    Write-Error "Node.js >= 18 is required (detected major version: '$nodeMajorRaw'). Upgrade Node.js via 'winget install OpenJS.NodeJS.LTS' or https://nodejs.org/."
    exit 1
}

$cliArgs = @("uninstall")
if (-not [string]::IsNullOrWhiteSpace($UiLanguage)) {
    $cliArgs += "--ui-language=$($UiLanguage.ToLowerInvariant())"
}

& $nodeCmd.Source $cliMjs @cliArgs
exit $LASTEXITCODE
