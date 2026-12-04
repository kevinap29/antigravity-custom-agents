<#
.SYNOPSIS
    Safe and idempotent rollback / uninstall for Antigravity Custom Agents bundle components.
.DESCRIPTION
    Removes only the 11 bundled agents (and legacy bundled agents if still present), antigravity-sdlc plugin
    (including 3 legacy bundled skills if still present), RTK plugin, and deterministic gate scripts
    (verify-gate.mjs & verify-gate.ps1) from ~/.gemini without touching personal files, custom agents/skills, or GEMINI.md.
.PARAMETER UiLanguage
    CLI output language: en (English) or id (Bahasa Indonesia). Defaults to saved preference in .addons.json, prompt if interactive & missing, or en.
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\uninstall.ps1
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
$geminiDir = Join-Path $resolvedHome ".gemini"
$configAgentsDir = Join-Path $geminiDir "config\agents"
$antigravityAgentsDir = Join-Path $geminiDir "antigravity\agents"
$configSkillsDir = Join-Path $geminiDir "config\skills"
$configSdlcDir = Join-Path $geminiDir "config\plugins\antigravity-sdlc"
$configRtkDir = Join-Path $geminiDir "config\plugins\rtk"
$scriptsDir = Join-Path $geminiDir "scripts"
$addonsProfilePath = Join-Path $geminiDir ".addons.json"

$resolvedUiLanguage = Resolve-UiLanguage -ExplicitLanguage $UiLanguage -AddonsProfilePath $addonsProfilePath -IsInteractive $isInteractive -AllowSaved $true
$script:CurrentUiLanguage = $resolvedUiLanguage

$bundleAgents = @(
    "code-explorer.md",
    "db-engineer.md",
    "devops-release.md",
    "dotnet-backend.md",
    "frontend-mobile.md",
    "fullstack-engineer.md",
    "pr-fixer.md",
    "qa-auditor.md",
    "team-lead.md",
    "ui-prototyper.md",
    "webforms-legacy.md"
)

$nodeCmdPre = Get-Command node -ErrorAction SilentlyContinue
$cliMjs = Join-Path $scriptRoot "scripts\cli.mjs"
if (($null -ne $nodeCmdPre) -and (Test-Path -LiteralPath $cliMjs)) {
    & $nodeCmdPre.Source $cliMjs uninstall "--ui-language=$resolvedUiLanguage"
    exit $LASTEXITCODE
}

$legacyBundleAgents = @(
    "db-data-engineer.md",
    "devops-git-ops.md",
    "dotnet-cqrs-dev.md",
    "dotnet-webforms-dev.md",
    "frontend-mobile-dev.md",
    "pr-review-fixer.md",
    "qa-code-reviewer.md",
    "sdlc-team-lead.md"
)

$bundleSkills = @(
    "dotnet-webforms-patterns",
    "frontend-mobile-patterns",
    "portainer-harbor-deploy"
)

$removedCount = 0

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host (Get-I18nText -Key "uninstall_banner_win") -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ((Get-I18nText -Key "common_target_dir" -Args @($geminiDir)) + "`n") -ForegroundColor Gray

Write-Host (Get-I18nText -Key "uninstall_step1") -ForegroundColor Yellow
foreach ($agent in ($bundleAgents + $legacyBundleAgents)) {
    foreach ($dir in @($configAgentsDir, $antigravityAgentsDir)) {
        $targetPath = Join-Path $dir $agent
        $item = Get-Item -LiteralPath $targetPath -Force -ErrorAction SilentlyContinue
        if ($null -ne $item) {
            Remove-Item -LiteralPath $targetPath -Force
            Write-Host (Get-I18nText -Key "uninstall_removed" -Args @($targetPath)) -ForegroundColor Gray
            $removedCount++
        }
    }
}

Write-Host ("`n" + (Get-I18nText -Key "uninstall_step2")) -ForegroundColor Yellow
$sdlcItem = Get-Item -LiteralPath $configSdlcDir -Force -ErrorAction SilentlyContinue
if ($null -ne $sdlcItem) {
    Remove-Item -LiteralPath $configSdlcDir -Recurse -Force
    Write-Host (Get-I18nText -Key "uninstall_removed" -Args @($configSdlcDir)) -ForegroundColor Gray
    $removedCount++
}
foreach ($skill in $bundleSkills) {
    $skillPath = Join-Path $configSkillsDir $skill
    $item = Get-Item -LiteralPath $skillPath -Force -ErrorAction SilentlyContinue
    if ($null -ne $item) {
        Remove-Item -LiteralPath $skillPath -Recurse -Force
        Write-Host (Get-I18nText -Key "uninstall_removed_legacy" -Args @($skillPath)) -ForegroundColor Gray
        $removedCount++
    }
}

Write-Host ("`n" + (Get-I18nText -Key "uninstall_step3")) -ForegroundColor Yellow
$rtkItem = Get-Item -LiteralPath $configRtkDir -Force -ErrorAction SilentlyContinue
if ($null -ne $rtkItem) {
    Remove-Item -LiteralPath $configRtkDir -Recurse -Force
    Write-Host (Get-I18nText -Key "uninstall_removed" -Args @($configRtkDir)) -ForegroundColor Gray
    $removedCount++
}

Write-Host ("`n" + (Get-I18nText -Key "uninstall_step4")) -ForegroundColor Yellow
foreach ($gateScript in @("verify-gate.mjs", "verify-gate.ps1")) {
    $gatePath = Join-Path $scriptsDir $gateScript
    $gateItem = Get-Item -LiteralPath $gatePath -Force -ErrorAction SilentlyContinue
    if ($null -ne $gateItem) {
        Remove-Item -LiteralPath $gatePath -Force
        Write-Host (Get-I18nText -Key "uninstall_removed" -Args @($gatePath)) -ForegroundColor Gray
        $removedCount++
    }
}

Write-Host "`n============================================================" -ForegroundColor Green
Write-Host (Get-I18nText -Key "uninstall_done" -Args @($removedCount)) -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host (Get-I18nText -Key "uninstall_note" -Args @($geminiDir)) -ForegroundColor Cyan
