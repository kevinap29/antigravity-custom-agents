<#
.SYNOPSIS
    Sync and update Antigravity Custom Agents, SDLC Plugin, RTK Plugin, Deterministic Gate,
    and active Add-ons (~/.gemini/.addons.json) to ~/.gemini.
.DESCRIPTION
    Runs 'git pull --ff-only' when executed inside a Git repository with a configured remote,
    reads the add-on profile (including uiLanguage, responseLanguage, and qdrantMode) from ~/.gemini/.addons.json,
    re-syncs latest assets via install.ps1, and verifies installation health with verify.ps1.
.PARAMETER GeminiMdMode
    Handling mode if ~/.gemini/GEMINI.md already exists: Skip (default on update), Prompt, Overwrite, or Merge.
.PARAMETER WithSecurityTools
    Forward the -WithSecurityTools flag to install.ps1.
.PARAMETER WithMemory
    Force-enable Central Memory MCP Add-on during update.
.PARAMETER QdrantMode
    Force Qdrant mode (Local, Localhost, Remote) during update.
.PARAMETER WithTunnel
    Force-enable Qdrant SSH Tunnel Add-on during update.
.PARAMETER ResponseLanguage
    AI response language forwarded to install.ps1 (fallback from .addons.json or English).
.PARAMETER UiLanguage
    CLI output and prompt language: en (English) or id (Bahasa Indonesia). Defaults to saved preference in .addons.json, prompt if interactive & missing, or en.
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\update.ps1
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
    [string]$UiLanguage = ""
)

$ErrorActionPreference = "Stop"

$scriptRoot = $PSScriptRoot
if ([string]::IsNullOrWhiteSpace($scriptRoot)) {
    $scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
}

$installScript = Join-Path $scriptRoot "install.ps1"
$verifyScript = Join-Path $scriptRoot "verify.ps1"
$i18nScript = Join-Path $scriptRoot "scripts\i18n.ps1"

if (-not (Test-Path $i18nScript)) {
    throw "i18n helper script not found at $i18nScript"
}
. $i18nScript

$isInteractive = [Environment]::UserInteractive -and (-not [Console]::IsInputRedirected)
$resolvedHome = if (-not [string]::IsNullOrWhiteSpace($env:ANTIGRAVITY_HOME)) {
    $env:ANTIGRAVITY_HOME
} elseif (-not [string]::IsNullOrWhiteSpace($HOME)) {
    $HOME
} else {
    $env:USERPROFILE
}
$addonsProfilePath = Join-Path (Join-Path $resolvedHome ".gemini") ".addons.json"

$resolvedUiLanguage = Resolve-UiLanguage -ExplicitLanguage $UiLanguage -AddonsProfilePath $addonsProfilePath -IsInteractive $isInteractive -AllowSaved $true
$script:CurrentUiLanguage = $resolvedUiLanguage

if (-not (Test-Path $installScript) -or -not (Test-Path $verifyScript)) {
    throw (Get-I18nText -Key "update_err_missing_scripts" -Args @($scriptRoot))
}

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host (Get-I18nText -Key "update_banner_win") -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

$gitDir = Join-Path $scriptRoot ".git"
$gitCmd = Get-Command git -ErrorAction SilentlyContinue
if ((Test-Path $gitDir) -and ($null -ne $gitCmd)) {
    $remotes = & git -C $scriptRoot remote 2>$null
    if (-not [string]::IsNullOrWhiteSpace(($remotes | Out-String))) {
        Write-Host (Get-I18nText -Key "update_git_pull") -ForegroundColor Yellow
        & git -C $scriptRoot pull --ff-only
        if ($LASTEXITCODE -ne 0) {
            throw (Get-I18nText -Key "update_git_pull_fail")
        }
    } else {
        Write-Host (Get-I18nText -Key "update_git_no_remote") -ForegroundColor Gray
    }
} else {
    Write-Host (Get-I18nText -Key "update_no_git") -ForegroundColor Gray
}

# Read existing add-on profile (~/.gemini/.addons.json)
$enableMemory = $WithMemory.IsPresent
$enableTunnel = $WithTunnel.IsPresent
$resolvedQdrantMode = $QdrantMode
$resolvedResponseLanguage = $ResponseLanguage
if (Test-Path $addonsProfilePath) {
    try {
        $savedAddons = Get-Content -Path $addonsProfilePath -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($savedAddons.centralMemory -eq $true) { $enableMemory = $true }
        if ($savedAddons.sshTunnel -eq $true) { $enableTunnel = $true }
        if ([string]::IsNullOrWhiteSpace($resolvedResponseLanguage) -and -not [string]::IsNullOrWhiteSpace([string]$savedAddons.responseLanguage)) {
            $resolvedResponseLanguage = ([string]$savedAddons.responseLanguage).Trim()
        }
        if ([string]::IsNullOrWhiteSpace($resolvedQdrantMode) -and $enableMemory) {
            $savedMode = [string]$savedAddons.qdrantMode
            switch ($savedMode.ToLowerInvariant()) {
                "local" { $resolvedQdrantMode = "Local" }
                "localhost" { $resolvedQdrantMode = "Localhost" }
                "remote" { $resolvedQdrantMode = "Remote" }
                default {
                    if ($enableTunnel) { $resolvedQdrantMode = "Remote" } else { $resolvedQdrantMode = "Local" }
                }
            }
        }
        $summaryParts = "uiLanguage=$resolvedUiLanguage, responseLanguage=$(if ($resolvedResponseLanguage) { $resolvedResponseLanguage } else { 'English' }), centralMemory=$enableMemory, qdrantMode=$resolvedQdrantMode, sshTunnel=$enableTunnel"
        Write-Host (Get-I18nText -Key "update_addons_found" -Args @($summaryParts)) -ForegroundColor Gray
    } catch {
        Write-Host (Get-I18nText -Key "update_addons_warn" -Args @($addonsProfilePath)) -ForegroundColor Yellow
    }
}

if ([string]::IsNullOrWhiteSpace($resolvedResponseLanguage)) {
    $resolvedResponseLanguage = "English"
}

$installArgs = @{
    GeminiMdMode     = $GeminiMdMode
    ResponseLanguage = $resolvedResponseLanguage
    UiLanguage       = $resolvedUiLanguage
    NonInteractive   = $true
}
if ($WithSecurityTools.IsPresent) { $installArgs["WithSecurityTools"] = $true }
if ($enableMemory) {
    $installArgs["WithMemory"] = $true
    if (-not [string]::IsNullOrWhiteSpace($resolvedQdrantMode)) {
        $installArgs["QdrantMode"] = $resolvedQdrantMode
    }
}
if ($enableTunnel) { $installArgs["WithTunnel"] = $true }

Write-Host ("`n" + (Get-I18nText -Key "update_run_install" -Args @($GeminiMdMode))) -ForegroundColor Yellow
$global:LASTEXITCODE = 0
& $installScript @installArgs
if ($LASTEXITCODE -ne 0) {
    throw (Get-I18nText -Key "update_install_fail" -Args @($LASTEXITCODE))
}

Write-Host ("`n" + (Get-I18nText -Key "update_run_verify")) -ForegroundColor Yellow
$global:LASTEXITCODE = 0
& $verifyScript -UiLanguage $resolvedUiLanguage
exit $LASTEXITCODE
