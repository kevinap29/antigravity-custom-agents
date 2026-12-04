<#
.SYNOPSIS
    Modular Installer for Antigravity Custom Agents, SDLC Plugin, Deterministic Gate, and Add-ons (Windows).
.DESCRIPTION
    Runs an OS/Env Preflight Check, installs the Core bundle (11 agents, antigravity-sdlc plugin
    [5 skills, engineering rules, guardrail hook], RTK plugin, plugins/antigravity-sdlc/scripts/verify-gate.mjs & verify-gate.ps1, templates/GEMINI.md),
    and supports 3 optional modular add-ons:
    Add-on A (Security Scanners: gitleaks & trivy), Add-on B (Central Memory MCP / Qdrant
    with Local, Localhost, or Remote mode), and Add-on C (Qdrant SSH Tunnel for Windows).
    Saves the active profile to ~/.gemini/.addons.json.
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
    Runs installation without interactive prompts (defaults to English CLI, declines optional prompts, skips GEMINI.md overwrite).
.PARAMETER Lite
    Installs Core Lite profile (7 core agents, antigravity-sdlc plugin, verify-gate scripts, GEMINI.md; skips optional stack packs unless -Stacks is set, RTK, Central Memory, scanners, SSH tunnel).
.PARAMETER Stacks
    Optional stack packs to install alongside Core: all (default), none, or comma-separated subset (dotnet,webforms,frontend-mobile,db).
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\install.ps1
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\install.ps1 -UiLanguage en -WithMemory -QdrantMode Local -WithSecurityTools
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

$sourceAgents = Join-Path $scriptRoot "agents"
$sourcePluginsSdlc = Join-Path $scriptRoot "plugins\antigravity-sdlc"
$sourcePluginsRtk = Join-Path $scriptRoot "plugins\rtk"
$sourceScripts = Join-Path $scriptRoot "scripts"
$sourceI18nPs1 = Join-Path $sourceScripts "i18n.ps1"
$sourceVerifyGateMjs = Join-Path $sourcePluginsSdlc "scripts\verify-gate.mjs"
$sourceVerifyGatePs1 = Join-Path $sourcePluginsSdlc "scripts\verify-gate.ps1"
$sourceTunnelPs1 = Join-Path $sourceScripts "qdrant-tunnel.ps1"
$sourceTunnelVbs = Join-Path $sourceScripts "qdrant-tunnel-hidden.vbs"
$sourceMcp = Join-Path $scriptRoot "mcp"
$sourceMemory = Join-Path $scriptRoot "memory"
$sourceGeminiMd = Join-Path $scriptRoot "templates\GEMINI.md"

foreach ($requiredPath in @($sourceAgents, $sourcePluginsSdlc, $sourcePluginsRtk, $sourceI18nPs1, $sourceVerifyGateMjs, $sourceVerifyGatePs1, $sourceGeminiMd)) {
    if (-not (Test-Path $requiredPath)) {
        throw "Core bundle asset not found at: $requiredPath"
    }
}

. $sourceI18nPs1

$isInteractive = [Environment]::UserInteractive -and (-not [Console]::IsInputRedirected) -and (-not $NonInteractive.IsPresent)

function Find-Python3Command {
    foreach ($candidate in @("python", "python3", "py")) {
        $cmd = Get-Command $candidate -ErrorAction SilentlyContinue
        if ($null -ne $cmd) {
            try {
                $ver = & $cmd.Source --version 2>$null
                if ($LASTEXITCODE -eq 0 -and ($ver | Out-String) -match 'Python\s+3\.') {
                    return [PSCustomObject]@{
                        Command = $cmd.Source
                        Version = ($ver | Out-String).Trim()
                    }
                }
            } catch {
                # Ignore inactive Windows Store aliases / shims
            }
        }
    }
    $global:LASTEXITCODE = 0
    return $null
}

$resolvedHome = if (-not [string]::IsNullOrWhiteSpace($env:ANTIGRAVITY_HOME)) {
    $env:ANTIGRAVITY_HOME
} elseif (-not [string]::IsNullOrWhiteSpace($HOME)) {
    $HOME
} else {
    $env:USERPROFILE
}
$geminiDir = Join-Path $resolvedHome ".gemini"
$targetConfigAgents = Join-Path $geminiDir "config\agents"
$targetConfigSkills = Join-Path $geminiDir "config\skills"
$targetConfigPluginsSdlc = Join-Path $geminiDir "config\plugins\antigravity-sdlc"
$targetConfigPluginsRtk = Join-Path $geminiDir "config\plugins\rtk"
$targetAntigravityAgents = Join-Path $geminiDir "antigravity\agents"
$targetScripts = Join-Path $geminiDir "scripts"
$targetMcp = Join-Path $geminiDir "mcp"
$targetMemory = Join-Path $geminiDir "memory"
$targetBin = Join-Path $geminiDir "bin"
$targetGeminiMd = Join-Path $geminiDir "GEMINI.md"
$addonsProfilePath = Join-Path $geminiDir ".addons.json"

$resolvedUiLanguage = Resolve-UiLanguage -ExplicitLanguage $UiLanguage -AddonsProfilePath $addonsProfilePath -IsInteractive $isInteractive -AllowSaved $false
$script:CurrentUiLanguage = $resolvedUiLanguage

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
$cliMjs = Join-Path $sourceScripts "cli.mjs"
$canDelegateCli = ($null -ne $nodeCmd) -and (Test-Path -LiteralPath $cliMjs) -and (
    $Lite.IsPresent -or (
        ($NonInteractive.IsPresent -or -not $isInteractive) -and
        (-not $WithMemory.IsPresent) -and
        (-not $WithSecurityTools.IsPresent) -and
        (-not $InstallRtk.IsPresent) -and
        (-not $WithTunnel.IsPresent)
    )
)

if ($canDelegateCli) {
    $cliArgs = @("install", "--gemini-mode=$($GeminiMdMode.ToLowerInvariant())", "--ui-language=$resolvedUiLanguage")
    if ($NonInteractive.IsPresent -or -not $isInteractive) { $cliArgs += "--non-interactive" }
    if ($Lite.IsPresent) { $cliArgs += "--lite" }
    if (-not [string]::IsNullOrWhiteSpace($Stacks)) { $cliArgs += "--stacks=$Stacks" }
    if (-not [string]::IsNullOrWhiteSpace($ResponseLanguage)) { $cliArgs += "--response-language=$ResponseLanguage" }
    & $nodeCmd.Source $cliMjs @cliArgs
    exit $LASTEXITCODE
}

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host (Get-I18nText -Key "install_banner_title_win") -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host (Get-I18nText -Key "common_target_dir" -Args @($geminiDir)) -ForegroundColor Gray

# ------------------------------------------------------------
# 0. OS & Environment Preflight Check
# ------------------------------------------------------------
Write-Host ("`n" + (Get-I18nText -Key "install_preflight_start")) -ForegroundColor Cyan
$osDesc = [System.Environment]::OSVersion.VersionString
Write-Host (Get-I18nText -Key "install_preflight_os_win" -Args @($osDesc)) -ForegroundColor Gray

$pythonInfo = Find-Python3Command
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
$sshCmd = Get-Command ssh -ErrorAction SilentlyContinue
$wingetCmd = Get-Command winget -ErrorAction SilentlyContinue
$gitleaksCmd = Get-Command gitleaks -ErrorAction SilentlyContinue
$trivyCmd = Get-Command trivy -ErrorAction SilentlyContinue

if ($null -ne $pythonInfo) {
    Write-Host (Get-I18nText -Key "install_preflight_python_ok" -Args @($pythonInfo.Version, $pythonInfo.Command)) -ForegroundColor Green
} else {
    Write-Host (Get-I18nText -Key "install_preflight_python_miss") -ForegroundColor Yellow
}

if ($null -ne $nodeCmd) {
    Write-Host (Get-I18nText -Key "install_preflight_node_ok" -Args @($nodeCmd.Source)) -ForegroundColor Green
} else {
    Write-Host (Get-I18nText -Key "install_preflight_node_miss") -ForegroundColor Yellow
}

if ($null -ne $sshCmd) {
    Write-Host (Get-I18nText -Key "install_preflight_ssh_ok" -Args @($sshCmd.Source)) -ForegroundColor Green
} else {
    Write-Host (Get-I18nText -Key "install_preflight_ssh_miss") -ForegroundColor Yellow
}

if ($null -ne $wingetCmd) {
    Write-Host (Get-I18nText -Key "install_preflight_winget_ok" -Args @($wingetCmd.Source)) -ForegroundColor Green
} else {
    Write-Host (Get-I18nText -Key "install_preflight_winget_miss") -ForegroundColor Yellow
}

if ($null -ne $gitleaksCmd) {
    Write-Host (Get-I18nText -Key "install_preflight_tool_ok" -Args @("gitleaks", $gitleaksCmd.Source)) -ForegroundColor Green
} else {
    Write-Host (Get-I18nText -Key "install_preflight_tool_miss" -Args @("gitleaks")) -ForegroundColor Yellow
}

if ($null -ne $trivyCmd) {
    Write-Host (Get-I18nText -Key "install_preflight_tool_ok" -Args @("trivy   ", $trivyCmd.Source)) -ForegroundColor Green
} else {
    Write-Host (Get-I18nText -Key "install_preflight_tool_miss" -Args @("trivy   ")) -ForegroundColor Yellow
}

Write-Host (Get-I18nText -Key "install_preflight_semgrep_skip") -ForegroundColor DarkYellow

# ------------------------------------------------------------
# CORE INSTALLATION (Always Installed)
# ------------------------------------------------------------
$dirsToCreate = @($targetConfigAgents, $targetConfigPluginsSdlc, $targetConfigPluginsRtk, $targetAntigravityAgents, $targetScripts)
foreach ($dir in $dirsToCreate) {
    if (-not (Test-Path $dir)) {
        New-Item -ItemType Directory -Path $dir -Force | Out-Null
    }
}

$isElevated = $false
try {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    $isElevated = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
} catch {
    $isElevated = $false
}

# 1. Custom Agents
function Resolve-DirectoryLinkTarget {
    param([string]$Path)
    $item = Get-Item -LiteralPath $Path -Force -ErrorAction SilentlyContinue
    if ($null -eq $item) { return $null }
    if ($item.LinkType -and $item.Target) {
        $rawTarget = @($item.Target)[0]
        if (-not [System.IO.Path]::IsPathRooted($rawTarget)) {
            $parent = Split-Path -Path $Path -Parent
            $rawTarget = Join-Path $parent $rawTarget
        }
        return [System.IO.Path]::GetFullPath($rawTarget).TrimEnd('\', '/')
    }
    return [System.IO.Path]::GetFullPath($item.FullName).TrimEnd('\', '/')
}

$resolvedConfigAgents = Resolve-DirectoryLinkTarget -Path $targetConfigAgents
$resolvedAntigravityAgents = Resolve-DirectoryLinkTarget -Path $targetAntigravityAgents
$sameAgentsDir = ($null -ne $resolvedConfigAgents) -and ($null -ne $resolvedAntigravityAgents) -and ($resolvedConfigAgents -ieq $resolvedAntigravityAgents)

$coreAgentNames = @(
    "code-explorer.md",
    "devops-release.md",
    "fullstack-engineer.md",
    "pr-fixer.md",
    "qa-auditor.md",
    "team-lead.md",
    "ui-prototyper.md"
)
$stackPackMap = [ordered]@{
    "dotnet"          = "dotnet-backend.md"
    "webforms"        = "webforms-legacy.md"
    "frontend-mobile" = "frontend-mobile.md"
    "db"              = "db-engineer.md"
}
$allStackNames = @($stackPackMap.Keys)

function Resolve-StackSelection {
    param([string]$RawStacks, [bool]$IsLite)
    if ([string]::IsNullOrWhiteSpace($RawStacks)) {
        if ($IsLite) { return @() }
        return @($allStackNames)
    }
    $norm = $RawStacks.Trim().ToLowerInvariant()
    if ($norm -eq "all") { return @($allStackNames) }
    if ($norm -eq "none") { return @() }
    $selectedSet = @{}
    foreach ($part in ($norm -split ",")) {
        $tok = $part.Trim()
        if ([string]::IsNullOrWhiteSpace($tok)) { continue }
        if (-not $stackPackMap.Contains($tok)) {
            throw "Unknown stack pack '$tok'. Valid options: $($allStackNames -join ', '), all, none."
        }
        $selectedSet[$tok] = $true
    }
    $result = @()
    foreach ($s in $allStackNames) {
        if ($selectedSet.ContainsKey($s)) { $result += $s }
    }
    return @($result)
}

$targetStacks = Resolve-StackSelection -RawStacks $Stacks -IsLite $Lite.IsPresent
$selectedAgentSet = @{}
foreach ($c in $coreAgentNames) { $selectedAgentSet[$c] = $true }
foreach ($s in $targetStacks) { $selectedAgentSet[$stackPackMap[$s]] = $true }
$unselectedStackAgents = @()
foreach ($s in $allStackNames) {
    if ($targetStacks -notcontains $s) { $unselectedStackAgents += $stackPackMap[$s] }
}

$agentFiles = Get-ChildItem -Path $sourceAgents -Filter "*.md" -File | Where-Object { $selectedAgentSet.ContainsKey($_.Name) }
$linkedCount = 0
$copiedCount = 0

Write-Host ("`n" + (Get-I18nText -Key "install_core1_start" -Args @($agentFiles.Count))) -ForegroundColor Yellow
if ($Lite.IsPresent) {
    Write-Host (Get-I18nText -Key "install_core1_lite" -Args @($agentFiles.Count)) -ForegroundColor Cyan
} else {
    $stackLabel = if ($targetStacks.Count -gt 0) { $targetStacks -join ", " } else { "none" }
    Write-Host (Get-I18nText -Key "install_core1_stacks" -Args @($stackLabel)) -ForegroundColor Gray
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
foreach ($legacyAgent in $legacyBundleAgents) {
    foreach ($agentDir in @($targetConfigAgents, $targetAntigravityAgents)) {
        $legacyAgentPath = Join-Path $agentDir $legacyAgent
        $existingLegacy = Get-Item -LiteralPath $legacyAgentPath -Force -ErrorAction SilentlyContinue
        if ($null -ne $existingLegacy) {
            Remove-Item -LiteralPath $legacyAgentPath -Force
            Write-Host (Get-I18nText -Key "install_core1_legacy_removed" -Args @($legacyAgentPath)) -ForegroundColor DarkCyan
        }
    }
}
foreach ($unselectedAgent in $unselectedStackAgents) {
    foreach ($agentDir in @($targetConfigAgents, $targetAntigravityAgents)) {
        $unselectedPath = Join-Path $agentDir $unselectedAgent
        $existingUnselected = Get-Item -LiteralPath $unselectedPath -Force -ErrorAction SilentlyContinue
        if ($null -ne $existingUnselected) {
            Remove-Item -LiteralPath $unselectedPath -Force
            Write-Host (Get-I18nText -Key "install_core1_stack_removed" -Args @($unselectedPath)) -ForegroundColor DarkCyan
        }
    }
}

foreach ($agent in $agentFiles) {
    $destConfigPath = Join-Path $targetConfigAgents $agent.Name
    $destAntigravityPath = Join-Path $targetAntigravityAgents $agent.Name

    $existingConfigItem = Get-Item -LiteralPath $destConfigPath -Force -ErrorAction SilentlyContinue
    if ($null -ne $existingConfigItem) {
        Remove-Item -LiteralPath $destConfigPath -Force
    }
    Copy-Item -LiteralPath $agent.FullName -Destination $destConfigPath -Force

    if (-not $sameAgentsDir) {
        $existingAntigravityItem = Get-Item -LiteralPath $destAntigravityPath -Force -ErrorAction SilentlyContinue
        if ($null -ne $existingAntigravityItem) {
            Remove-Item -LiteralPath $destAntigravityPath -Force
        }

        $symlinkCreated = $false
        if ($isElevated) {
            try {
                New-Item -ItemType SymbolicLink -Path $destAntigravityPath -Target $destConfigPath -ErrorAction Stop | Out-Null
                $symlinkCreated = $true
                $linkedCount++
            } catch {
                $symlinkCreated = $false
            }
        }

        if (-not $symlinkCreated) {
            Copy-Item -Path $destConfigPath -Destination $destAntigravityPath -Force
            $copiedCount++
        }
    }

    Write-Host "  - $($agent.Name)" -ForegroundColor Gray
}

if ($sameAgentsDir) {
    Write-Host (Get-I18nText -Key "install_core1_same_dir" -Args @($agentFiles.Count)) -ForegroundColor Green
} else {
    if ($linkedCount -gt 0) {
        Write-Host (Get-I18nText -Key "install_core1_linked" -Args @($linkedCount)) -ForegroundColor Green
    }
    if ($copiedCount -gt 0) {
        Write-Host (Get-I18nText -Key "install_core1_copied" -Args @($copiedCount)) -ForegroundColor Green
    }
}

# 2. Plugin antigravity-sdlc (Skills, Engineering Rules & Command Guardrails)
Write-Host ("`n" + (Get-I18nText -Key "install_core2_start")) -ForegroundColor Yellow
if (Test-Path -LiteralPath $targetConfigPluginsSdlc) {
    Remove-Item -LiteralPath $targetConfigPluginsSdlc -Recurse -Force
}
New-Item -ItemType Directory -Path $targetConfigPluginsSdlc -Force | Out-Null
Copy-Item -Path "$sourcePluginsSdlc\*" -Destination $targetConfigPluginsSdlc -Recurse -Force

$installedHookScriptPath = (Join-Path $targetConfigPluginsSdlc "hooks\sdlc-guardrails.mjs") -replace '\\', '/'
$installedHooksJsonPath = Join-Path $targetConfigPluginsSdlc "hooks.json"
$hooksRaw = Get-Content -LiteralPath $installedHooksJsonPath -Raw -Encoding UTF8
$hooksRaw = $hooksRaw.Replace("__HOOK_SCRIPT_PATH__", $installedHookScriptPath)
if ($null -eq $nodeCmd) {
    $hooksRaw = $hooksRaw -replace '"enabled"\s*:\s*true', '"enabled": false'
    Write-Host (Get-I18nText -Key "install_core2_hook_disabled") -ForegroundColor Yellow
} else {
    Write-Host (Get-I18nText -Key "install_core2_hook_enabled" -Args @($nodeCmd.Source)) -ForegroundColor Green
}
$null = $hooksRaw | ConvertFrom-Json
[System.IO.File]::WriteAllText($installedHooksJsonPath, $hooksRaw, (New-Object System.Text.UTF8Encoding $false))

$legacyBundleSkills = @("dotnet-webforms-patterns", "frontend-mobile-patterns", "portainer-harbor-deploy")
foreach ($legacySkill in $legacyBundleSkills) {
    $legacySkillPath = Join-Path $targetConfigSkills $legacySkill
    if (Test-Path -LiteralPath $legacySkillPath) {
        Remove-Item -LiteralPath $legacySkillPath -Recurse -Force
        Write-Host (Get-I18nText -Key "install_core2_legacy_skill_removed" -Args @($legacySkillPath)) -ForegroundColor DarkCyan
    }
}
Write-Host (Get-I18nText -Key "install_core2_ok" -Args @($targetConfigPluginsSdlc)) -ForegroundColor Green

# 3. Plugin RTK
Write-Host ("`n" + (Get-I18nText -Key "install_core3_start")) -ForegroundColor Yellow
if ($Lite.IsPresent) {
    Write-Host (Get-I18nText -Key "install_core3_rtk_lite_skip") -ForegroundColor DarkYellow
} else {
Copy-Item -Path "$sourcePluginsRtk\*" -Destination $targetConfigPluginsRtk -Recurse -Force
Write-Host (Get-I18nText -Key "install_core3_ok" -Args @($targetConfigPluginsRtk)) -ForegroundColor Green

$rtkCmd = Get-Command rtk -ErrorAction SilentlyContinue
if ($null -ne $rtkCmd) {
    Write-Host (Get-I18nText -Key "install_core3_rtk_found" -Args @($rtkCmd.Source)) -ForegroundColor Green
} else {
    Write-Host (Get-I18nText -Key "install_core3_rtk_missing") -ForegroundColor Yellow
    if ($null -ne $wingetCmd) {
        $shouldInstallRtk = $InstallRtk.IsPresent
        if (-not $shouldInstallRtk -and $isInteractive -and ($GeminiMdMode -eq "Prompt")) {
            $rtkAnswer = Read-Host (Get-I18nText -Key "install_core3_rtk_prompt")
            if ($rtkAnswer -match '^(y|yes)$') {
                $shouldInstallRtk = $true
            }
        }
        if ($shouldInstallRtk) {
            Write-Host (Get-I18nText -Key "install_core3_rtk_running") -ForegroundColor Cyan
            & winget install --id rtk-ai.rtk -e
            if ($LASTEXITCODE -ne 0) {
                Write-Host (Get-I18nText -Key "install_core3_rtk_fail" -Args @($LASTEXITCODE)) -ForegroundColor Yellow
            }
        } else {
            Write-Host (Get-I18nText -Key "install_core3_rtk_hint_winget") -ForegroundColor White
            Write-Host "      winget install --id rtk-ai.rtk -e" -ForegroundColor Cyan
        }
    } else {
        Write-Host (Get-I18nText -Key "install_core3_rtk_hint_manual_win") -ForegroundColor White
    }
}
}

# 4. Core Scripts: verify-gate.mjs & verify-gate.ps1
Write-Host ("`n" + (Get-I18nText -Key "install_core4_start")) -ForegroundColor Yellow
Copy-Item -LiteralPath $sourceVerifyGateMjs -Destination (Join-Path $targetScripts "verify-gate.mjs") -Force
Copy-Item -LiteralPath $sourceVerifyGatePs1 -Destination (Join-Path $targetScripts "verify-gate.ps1") -Force
Write-Host (Get-I18nText -Key "install_core4_ok" -Args @($targetScripts)) -ForegroundColor Green

# 5. GEMINI.md
Write-Host ("`n" + (Get-I18nText -Key "install_core5_start")) -ForegroundColor Yellow

$resolvedResponseLanguage = "English"
if (-not [string]::IsNullOrWhiteSpace($ResponseLanguage)) {
    $resolvedResponseLanguage = $ResponseLanguage.Trim()
} elseif ($isInteractive) {
    Write-Host (Get-I18nText -Key "install_core5_lang_prompt") -ForegroundColor White
    Write-Host (Get-I18nText -Key "install_core5_lang_options") -ForegroundColor White
    $langChoice = Read-Host (Get-I18nText -Key "install_core5_lang_ask")
    switch ($langChoice) {
        "2" { $resolvedResponseLanguage = "Bahasa Indonesia" }
        "3" {
            $customLang = Read-Host (Get-I18nText -Key "install_core5_lang_custom")
            if (-not [string]::IsNullOrWhiteSpace($customLang)) {
                $resolvedResponseLanguage = $customLang.Trim()
            }
        }
        default { $resolvedResponseLanguage = "English" }
    }
}

$incomingGeminiContent = (Get-Content -Path $sourceGeminiMd -Raw -Encoding UTF8) -replace 'Always respond to the user in English\.', "Always respond to the user in $resolvedResponseLanguage."

if (-not (Test-Path $targetGeminiMd)) {
    Set-Content -Path $targetGeminiMd -Value $incomingGeminiContent -Encoding UTF8 -NoNewline
    Write-Host (Get-I18nText -Key "install_core5_created" -Args @($targetGeminiMd, $resolvedResponseLanguage)) -ForegroundColor Green
} else {
    $selectedMode = $GeminiMdMode
    if ($selectedMode -eq "Prompt") {
        if ($isInteractive) {
            Write-Host (Get-I18nText -Key "install_core5_exists" -Args @($targetGeminiMd)) -ForegroundColor Yellow
            Write-Host (Get-I18nText -Key "install_core5_exists_action") -ForegroundColor White
            Write-Host (Get-I18nText -Key "install_core5_exists_opt1") -ForegroundColor White
            Write-Host (Get-I18nText -Key "install_core5_exists_opt2") -ForegroundColor White
            Write-Host (Get-I18nText -Key "install_core5_exists_opt3") -ForegroundColor White
            $choice = Read-Host (Get-I18nText -Key "install_core5_exists_ask")
            switch ($choice) {
                "1" { $selectedMode = "Overwrite" }
                "2" { $selectedMode = "Merge" }
                default { $selectedMode = "Skip" }
            }
        } else {
            Write-Host (Get-I18nText -Key "install_core5_noninteractive_skip") -ForegroundColor DarkYellow
            $selectedMode = "Skip"
        }
    }

    if ($selectedMode -eq "Overwrite") {
        $timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
        $backupPath = "$targetGeminiMd.bak.$timestamp"
        Copy-Item -Path $targetGeminiMd -Destination $backupPath -Force
        Set-Content -Path $targetGeminiMd -Value $incomingGeminiContent -Encoding UTF8 -NoNewline
        Write-Host (Get-I18nText -Key "install_core5_backup" -Args @($backupPath)) -ForegroundColor DarkCyan
        Write-Host (Get-I18nText -Key "install_core5_overwritten" -Args @($resolvedResponseLanguage)) -ForegroundColor Green
    } elseif ($selectedMode -eq "Merge") {
        $existingContent = Get-Content -Path $targetGeminiMd -Raw -Encoding UTF8
        if ($null -eq $existingContent) { $existingContent = "" }
        if ($existingContent -match "Global Developer Profile & Rules") {
            Write-Host (Get-I18nText -Key "install_core5_merge_dup") -ForegroundColor Yellow
        } else {
            $timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
            $backupPath = "$targetGeminiMd.bak.$timestamp"
            Copy-Item -Path $targetGeminiMd -Destination $backupPath -Force
            $merged = $existingContent.TrimEnd() + "`r`n`r`n---`r`n`r`n" + $incomingGeminiContent
            Set-Content -Path $targetGeminiMd -Value $merged -Encoding UTF8 -NoNewline
            Write-Host (Get-I18nText -Key "install_core5_backup" -Args @($backupPath)) -ForegroundColor DarkCyan
            Write-Host (Get-I18nText -Key "install_core5_merged" -Args @($resolvedResponseLanguage)) -ForegroundColor Green
        }
    } else {
        Write-Host (Get-I18nText -Key "install_core5_kept") -ForegroundColor DarkYellow
    }
}

if ($Lite.IsPresent) {
    $enableMemory = $false
    $resolvedQdrantMode = $null
    $enableTunnel = $false
    Write-Host ("`n" + (Get-I18nText -Key "install_addona_lite_skip")) -ForegroundColor DarkYellow
    Write-Host (Get-I18nText -Key "install_addonb_lite_skip") -ForegroundColor DarkYellow
    Write-Host (Get-I18nText -Key "install_addonc_lite_skip") -ForegroundColor DarkYellow
} else {
# ------------------------------------------------------------
# ADD-ON A: Security Scanners (gitleaks & trivy; skip semgrep)
# ------------------------------------------------------------
Write-Host ("`n" + (Get-I18nText -Key "install_addona_start_win")) -ForegroundColor Yellow
Write-Host (Get-I18nText -Key "install_addona_semgrep_skip_win") -ForegroundColor DarkYellow

$missingSecTools = @()
if ($null -eq $gitleaksCmd) { $missingSecTools += "Gitleaks.Gitleaks" }
if ($null -eq $trivyCmd) { $missingSecTools += "AquaSecurity.Trivy" }

if ($missingSecTools.Count -eq 0) {
    Write-Host (Get-I18nText -Key "install_addona_all_ok_win") -ForegroundColor Green
} else {
    $wantSecTools = $WithSecurityTools.IsPresent
    if (-not $wantSecTools -and $isInteractive) {
        $secAnswer = Read-Host (Get-I18nText -Key "install_addona_prompt_win" -Args @($missingSecTools -join ', '))
        if ($secAnswer -match '^(y|yes)$') {
            $wantSecTools = $true
        }
    }

    if ($wantSecTools) {
        if ($null -ne $wingetCmd) {
            foreach ($pkgId in $missingSecTools) {
                Write-Host (Get-I18nText -Key "install_addona_winget_run" -Args @($pkgId)) -ForegroundColor Cyan
                & winget install --id $pkgId -e
                if ($LASTEXITCODE -ne 0) {
                    Write-Host (Get-I18nText -Key "install_addona_winget_fail" -Args @($pkgId, $LASTEXITCODE)) -ForegroundColor Yellow
                }
            }
        } else {
            Write-Host (Get-I18nText -Key "install_addona_winget_missing") -ForegroundColor Yellow
        }
    } else {
        Write-Host (Get-I18nText -Key "install_addona_skipped") -ForegroundColor DarkYellow
    }
}

# ------------------------------------------------------------
# ADD-ON B: Central Memory MCP (Qdrant: Local / Localhost / Remote)
# ------------------------------------------------------------
Write-Host ("`n" + (Get-I18nText -Key "install_addonb_start")) -ForegroundColor Yellow
$enableMemory = $WithMemory.IsPresent
if (-not $enableMemory -and $isInteractive) {
    $memAnswer = Read-Host (Get-I18nText -Key "install_addonb_prompt")
    if ($memAnswer -match '^(y|yes)$') {
        $enableMemory = $true
    }
}

$resolvedQdrantMode = $null

if ($enableMemory) {
    if ($null -eq $pythonInfo) {
        Write-Host (Get-I18nText -Key "install_addonb_no_python") -ForegroundColor Yellow
        $enableMemory = $false
    } elseif (-not (Test-Path (Join-Path $sourceMcp "central_memory_mcp.py")) -or -not (Test-Path $sourceMemory)) {
        Write-Host (Get-I18nText -Key "install_addonb_incomplete_src") -ForegroundColor Yellow
        $enableMemory = $false
    } else {
        if (-not [string]::IsNullOrWhiteSpace($QdrantMode)) {
            $resolvedQdrantMode = $QdrantMode.ToLowerInvariant()
        } elseif ($WithTunnel.IsPresent) {
            $resolvedQdrantMode = "remote"
        } elseif ($isInteractive) {
            Write-Host (Get-I18nText -Key "install_addonb_qdrant_prompt") -ForegroundColor White
            Write-Host (Get-I18nText -Key "install_addonb_qdrant_opt1") -ForegroundColor White
            Write-Host (Get-I18nText -Key "install_addonb_qdrant_opt2") -ForegroundColor White
            Write-Host (Get-I18nText -Key "install_addonb_qdrant_opt3_win") -ForegroundColor White
            $qChoice = Read-Host (Get-I18nText -Key "install_addonb_qdrant_ask")
            switch ($qChoice) {
                "2" { $resolvedQdrantMode = "localhost" }
                "3" { $resolvedQdrantMode = "remote" }
                default { $resolvedQdrantMode = "local" }
            }
        } else {
            $resolvedQdrantMode = "local"
        }

        Write-Host (Get-I18nText -Key "install_addonb_qdrant_selected" -Args @($resolvedQdrantMode)) -ForegroundColor Cyan

        foreach ($dir in @($targetMcp, $targetMemory)) {
            if (-not (Test-Path $dir)) {
                New-Item -ItemType Directory -Path $dir -Force | Out-Null
            }
        }
        Copy-Item -LiteralPath (Join-Path $sourceMcp "central_memory_mcp.py") -Destination (Join-Path $targetMcp "central_memory_mcp.py") -Force
        Copy-Item -LiteralPath (Join-Path $sourceMcp "requirements.txt") -Destination (Join-Path $targetMcp "requirements.txt") -Force
        Copy-Item -Path (Join-Path $sourceMemory "*.md") -Destination $targetMemory -Force
        $canonicalRules = Join-Path $sourcePluginsSdlc "rules\ENGINEERING_RULES.md"
        if (Test-Path -LiteralPath $canonicalRules) {
            Copy-Item -LiteralPath $canonicalRules -Destination (Join-Path $targetMemory "GLOBAL_RULES.md") -Force
        }
        Write-Host (Get-I18nText -Key "install_addonb_files_copied" -Args @($targetMcp, $targetMemory)) -ForegroundColor Green

        if ($resolvedQdrantMode -eq "local") {
            $qdrantLocalDir = Join-Path $targetMemory "qdrant_local"
            if (-not (Test-Path $qdrantLocalDir)) {
                New-Item -ItemType Directory -Path $qdrantLocalDir -Force | Out-Null
            }
            Write-Host (Get-I18nText -Key "install_addonb_local_ready" -Args @($qdrantLocalDir)) -ForegroundColor Green
            Write-Host (Get-I18nText -Key "install_addonb_local_hint") -ForegroundColor Cyan
            Write-Host "         `"QDRANT_LOCAL_PATH`": `"$($qdrantLocalDir -replace '\\', '/')`"" -ForegroundColor White
        } elseif ($resolvedQdrantMode -eq "localhost") {
            $qdrantStorageDir = Join-Path $targetMemory "qdrant_storage"
            foreach ($dir in @($targetBin, $qdrantStorageDir)) {
                if (-not (Test-Path $dir)) {
                    New-Item -ItemType Directory -Path $dir -Force | Out-Null
                }
            }

            $qdrantConfigPath = Join-Path $targetBin "qdrant-config.yaml"
            $storageYamlPath = $qdrantStorageDir -replace '\\', '/'
            $qdrantConfigYaml = @"
service:
  host: 127.0.0.1
  http_port: 6333
storage:
  storage_path: $storageYamlPath
"@
            Set-Content -Path $qdrantConfigPath -Value $qdrantConfigYaml -Encoding UTF8
            Write-Host (Get-I18nText -Key "install_addonb_localhost_cfg" -Args @($qdrantConfigPath)) -ForegroundColor Green

            $qdrantExePath = Join-Path $targetBin "qdrant.exe"
            if (Test-Path $qdrantExePath) {
                Write-Host (Get-I18nText -Key "install_addonb_localhost_bin_exists" -Args @($qdrantExePath)) -ForegroundColor Green
            } else {
                Write-Host (Get-I18nText -Key "install_addonb_localhost_dl_win" -Args @($targetBin)) -ForegroundColor Cyan
                $tempZip = Join-Path ([System.IO.Path]::GetTempPath()) "qdrant-windows-msvc.zip"
                try {
                    $downloadUrl = "https://github.com/qdrant/qdrant/releases/latest/download/qdrant-x86_64-pc-windows-msvc.zip"
                    try {
                        $release = Invoke-RestMethod -Uri "https://api.github.com/repos/qdrant/qdrant/releases/latest" -Headers @{ "User-Agent" = "Antigravity-Installer" } -TimeoutSec 20
                        $asset = $release.assets | Where-Object { $_.name -match '^qdrant-x86_64-pc-windows-msvc\.zip$' } | Select-Object -First 1
                        if ($null -ne $asset -and -not [string]::IsNullOrWhiteSpace($asset.browser_download_url)) {
                            $downloadUrl = $asset.browser_download_url
                        }
                    } catch {
                        # Fallback to direct latest/download URL
                    }
                    Invoke-WebRequest -Uri $downloadUrl -OutFile $tempZip -TimeoutSec 120
                    Expand-Archive -Path $tempZip -DestinationPath $targetBin -Force
                    if (Test-Path $qdrantExePath) {
                        Write-Host (Get-I18nText -Key "install_addonb_localhost_dl_ok" -Args @($qdrantExePath)) -ForegroundColor Green
                    } else {
                        Write-Host (Get-I18nText -Key "install_addonb_localhost_extract_miss" -Args @($targetBin)) -ForegroundColor Yellow
                    }
                } catch {
                    Write-Host (Get-I18nText -Key "install_addonb_localhost_dl_fail" -Args @($_)) -ForegroundColor Yellow
                    Write-Host (Get-I18nText -Key "install_addonb_localhost_dl_manual_win" -Args @($targetBin)) -ForegroundColor White
                } finally {
                    if (Test-Path $tempZip) {
                        Remove-Item -LiteralPath $tempZip -Force -ErrorAction SilentlyContinue
                    }
                }
            }
            Write-Host (Get-I18nText -Key "install_addonb_localhost_run_hint" -Args @($qdrantExePath, $qdrantConfigPath)) -ForegroundColor Cyan
            Write-Host (Get-I18nText -Key "install_addonb_localhost_url_hint") -ForegroundColor White
        } else {
            Write-Host (Get-I18nText -Key "install_addonb_remote_hint") -ForegroundColor Cyan
        }

        $venvDir = Join-Path $targetMcp ".venv"
        $venvPython = Join-Path $venvDir "Scripts\python.exe"
        if (-not (Test-Path $venvPython)) {
            $wantVenv = $false
            if ($isInteractive) {
                $venvAnswer = Read-Host (Get-I18nText -Key "install_addonb_venv_prompt" -Args @($venvDir))
                if ($venvAnswer -match '^(y|yes)$') {
                    $wantVenv = $true
                }
            }
            if ($wantVenv) {
                Write-Host (Get-I18nText -Key "install_addonb_venv_creating" -Args @($venvDir)) -ForegroundColor Cyan
                & $pythonInfo.Command -m venv $venvDir
                if ($LASTEXITCODE -eq 0 -and (Test-Path $venvPython)) {
                    Write-Host (Get-I18nText -Key "install_addonb_venv_installing") -ForegroundColor Cyan
                    & $venvPython -m pip install --upgrade pip
                    if ($LASTEXITCODE -ne 0) {
                        Write-Host (Get-I18nText -Key "install_addonb_venv_pip_warn" -Args @($LASTEXITCODE)) -ForegroundColor Yellow
                    }
                    & $venvPython -m pip install -r (Join-Path $targetMcp "requirements.txt")
                    if ($LASTEXITCODE -ne 0) {
                        Write-Host (Get-I18nText -Key "install_addonb_venv_req_warn" -Args @($LASTEXITCODE)) -ForegroundColor Yellow
                    }
                } else {
                    Write-Host (Get-I18nText -Key "install_addonb_venv_fail") -ForegroundColor Yellow
                }
            } else {
                Write-Host (Get-I18nText -Key "install_addonb_venv_manual_hint") -ForegroundColor Cyan
                Write-Host "         python -m venv `"$venvDir`"; `"$venvPython`" -m pip install -r `"$targetMcp\requirements.txt`"" -ForegroundColor White
            }
        } else {
            Write-Host (Get-I18nText -Key "install_addonb_venv_exists" -Args @($venvDir)) -ForegroundColor Green
        }
    }
} else {
    Write-Host (Get-I18nText -Key "install_addonb_skipped") -ForegroundColor DarkYellow
}

# ------------------------------------------------------------
# ADD-ON C: Qdrant SSH Tunnel Auto-Start (Windows & Remote Mode Only)
# ------------------------------------------------------------
Write-Host ("`n" + (Get-I18nText -Key "install_addonc_start_win")) -ForegroundColor Yellow
$enableTunnel = $false
if ($enableMemory -and ($resolvedQdrantMode -in @("local", "localhost"))) {
    Write-Host (Get-I18nText -Key "install_addonc_skip_mode" -Args @($resolvedQdrantMode)) -ForegroundColor DarkYellow
} else {
    if ($WithTunnel.IsPresent) {
        $enableTunnel = $true
    } elseif ($enableMemory -and $resolvedQdrantMode -eq "remote" -and $isInteractive) {
        $tunnelAnswer = Read-Host (Get-I18nText -Key "install_addonc_prompt")
        if ($tunnelAnswer -match '^(y|yes)$') {
            $enableTunnel = $true
        }
    }

    if ($enableTunnel) {
        if ((Test-Path $sourceTunnelPs1) -and (Test-Path $sourceTunnelVbs)) {
            Copy-Item -LiteralPath $sourceTunnelPs1 -Destination (Join-Path $targetScripts "qdrant-tunnel.ps1") -Force
            Copy-Item -LiteralPath $sourceTunnelVbs -Destination (Join-Path $targetScripts "qdrant-tunnel-hidden.vbs") -Force
            Write-Host (Get-I18nText -Key "install_addonc_copied" -Args @($targetScripts)) -ForegroundColor Green

            $existingSshHost = [Environment]::GetEnvironmentVariable("QDRANT_SSH_HOST", "User")
            if ([string]::IsNullOrWhiteSpace($existingSshHost)) {
                $existingSshHost = $env:QDRANT_SSH_HOST
            }
            $existingSshPort = [Environment]::GetEnvironmentVariable("QDRANT_SSH_PORT", "User")
            if ([string]::IsNullOrWhiteSpace($existingSshPort)) {
                $existingSshPort = $env:QDRANT_SSH_PORT
            }
            if ([string]::IsNullOrWhiteSpace($existingSshPort)) {
                $existingSshPort = "22"
            }

            if (-not [string]::IsNullOrWhiteSpace($existingSshHost) -and ($existingSshHost -notmatch '<SSH_USER>|<VPS_IP>')) {
                Write-Host (Get-I18nText -Key "install_addonc_ssh_exists" -Args @($existingSshHost, $existingSshPort)) -ForegroundColor Green
            } elseif ($isInteractive) {
                $inputSshHost = Read-Host (Get-I18nText -Key "install_addonc_ssh_host_prompt")
                if (-not [string]::IsNullOrWhiteSpace($inputSshHost)) {
                    $cleanSshHost = $inputSshHost.Trim()
                    [Environment]::SetEnvironmentVariable("QDRANT_SSH_HOST", $cleanSshHost, "User")
                    $env:QDRANT_SSH_HOST = $cleanSshHost

                    $inputSshPort = Read-Host (Get-I18nText -Key "install_addonc_ssh_port_prompt")
                    $cleanSshPort = if ([string]::IsNullOrWhiteSpace($inputSshPort)) { "22" } else { $inputSshPort.Trim() }
                    [Environment]::SetEnvironmentVariable("QDRANT_SSH_PORT", $cleanSshPort, "User")
                    $env:QDRANT_SSH_PORT = $cleanSshPort

                    Write-Host (Get-I18nText -Key "install_addonc_ssh_saved" -Args @($cleanSshHost, $cleanSshPort)) -ForegroundColor Green
                } else {
                    Write-Host (Get-I18nText -Key "install_addonc_ssh_info") -ForegroundColor Cyan
                }
            } else {
                Write-Host (Get-I18nText -Key "install_addonc_ssh_warn") -ForegroundColor Yellow
            }
        } else {
            Write-Host (Get-I18nText -Key "install_addonc_src_missing") -ForegroundColor Yellow
            $enableTunnel = $false
        }
    } else {
        Write-Host (Get-I18nText -Key "install_addonc_skipped") -ForegroundColor DarkYellow
    }
}
}

# ------------------------------------------------------------
# Save Add-on Profile to ~/.gemini/.addons.json
# ------------------------------------------------------------
$addonsProfile = [ordered]@{
    uiLanguage       = $resolvedUiLanguage
    responseLanguage = $resolvedResponseLanguage
    centralMemory    = [bool]$enableMemory
    qdrantMode       = $resolvedQdrantMode
    sshTunnel        = [bool]$enableTunnel
    liteMode         = [bool]$Lite.IsPresent
    installedStacks  = @($targetStacks)
}
[System.IO.File]::WriteAllText($addonsProfilePath, ($addonsProfile | ConvertTo-Json), (New-Object System.Text.UTF8Encoding $false))

Write-Host "`n============================================================" -ForegroundColor Green
Write-Host (Get-I18nText -Key "install_done_title") -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host (Get-I18nText -Key "install_done_summary") -ForegroundColor Green
Write-Host "  - Agents (Config)      : $targetConfigAgents" -ForegroundColor Green
Write-Host "  - Agents (Antigravity) : $targetAntigravityAgents" -ForegroundColor Green
Write-Host "  - Plugin (SDLC)        : $targetConfigPluginsSdlc" -ForegroundColor Green
Write-Host "  - Plugin (RTK)         : $targetConfigPluginsRtk" -ForegroundColor Green
Write-Host "  - Deterministic Gate   : $targetScripts\verify-gate.mjs & verify-gate.ps1" -ForegroundColor Green
Write-Host "  - Global Rules         : $targetGeminiMd" -ForegroundColor Green
Write-Host "  - Add-ons Profile      : $addonsProfilePath (uiLanguage=$resolvedUiLanguage, responseLanguage=$resolvedResponseLanguage, centralMemory=$enableMemory, qdrantMode=$resolvedQdrantMode, sshTunnel=$enableTunnel)" -ForegroundColor Green
if ($enableMemory) {
    Write-Host "  - Central Memory MCP   : $targetMcp & $targetMemory" -ForegroundColor Green
}
if ($enableTunnel) {
    Write-Host "  - Qdrant SSH Tunnel    : $targetScripts\qdrant-tunnel.ps1" -ForegroundColor Green
}
Write-Host ("`n" + (Get-I18nText -Key "install_done_next")) -ForegroundColor Cyan
Write-Host (Get-I18nText -Key "install_done_next_1") -ForegroundColor White
Write-Host (Get-I18nText -Key "install_done_next_2_win") -ForegroundColor White
exit 0
