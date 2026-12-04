<#
.SYNOPSIS
    Health-check for installed Antigravity Custom Agents, SDLC Plugin, RTK Plugin,
    Deterministic Gate, GEMINI.md, and active Add-ons (~/.gemini/.addons.json).
.DESCRIPTION
    Checks all Core components and Add-on components (Central Memory MCP per qdrantMode
    and Qdrant SSH Tunnel) based on the profile in ~/.gemini/.addons.json.
.PARAMETER UiLanguage
    CLI output language: en (English) or id (Bahasa Indonesia). Defaults to saved preference in .addons.json, prompt if interactive & missing, or en.
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\verify.ps1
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
$configSdlcDir = Join-Path $geminiDir "config\plugins\antigravity-sdlc"
$configRtkDir = Join-Path $geminiDir "config\plugins\rtk"
$scriptsDir = Join-Path $geminiDir "scripts"
$mcpDir = Join-Path $geminiDir "mcp"
$memoryDir = Join-Path $geminiDir "memory"
$binDir = Join-Path $geminiDir "bin"
$geminiMdPath = Join-Path $geminiDir "GEMINI.md"
$addonsProfilePath = Join-Path $geminiDir ".addons.json"

$resolvedUiLanguage = Resolve-UiLanguage -ExplicitLanguage $UiLanguage -AddonsProfilePath $addonsProfilePath -IsInteractive $isInteractive -AllowSaved $true
$script:CurrentUiLanguage = $resolvedUiLanguage

$expectedAgents = @(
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

$expectedSdlcFiles = @(
    "plugin.json",
    "hooks.json",
    "hooks\sdlc-guardrails.mjs",
    "hooks\lib\config.mjs",
    "hooks\lib\parser.mjs",
    "hooks\lib\rules-db.mjs",
    "hooks\lib\rules-git.mjs",
    "hooks\lib\rules-wipe.mjs",
    "rules\ENGINEERING_RULES.md",
    "rules\RATIO_PROFILES.md",
    "rules\TEAM_LEAD_OPTIONAL_GATES.md",
    "rules\UI_STANDARDS.md",
    "scripts\verify-gate.mjs",
    "scripts\verify-gate.ps1",
    "skills\db-sql-patterns\SKILL.md",
    "skills\dotnet-cqrs-patterns\SKILL.md",
    "skills\dotnet-webforms-patterns\SKILL.md",
    "skills\frontend-mobile-patterns\SKILL.md",
    "skills\portainer-harbor-deploy\SKILL.md"
)

$nodeCmdPre = Get-Command node -ErrorAction SilentlyContinue
$cliMjs = Join-Path $scriptRoot "scripts\cli.mjs"
if (($null -ne $nodeCmdPre) -and (Test-Path -LiteralPath $cliMjs)) {
    & $nodeCmdPre.Source $cliMjs verify "--ui-language=$resolvedUiLanguage"
    exit $LASTEXITCODE
}

$expectedRtkFiles = @(
    "plugin.json",
    "hooks.json",
    "rules\AGENTS.md"
)

$centralMemoryEnabled = $false
$sshTunnelEnabled = $false
$qdrantMode = ""
$liteMode = $false
$stackAgentByPack = @{
    "dotnet"          = "dotnet-backend.md"
    "webforms"        = "webforms-legacy.md"
    "frontend-mobile" = "frontend-mobile.md"
    "db"              = "db-engineer.md"
}
$activeAgents = @($expectedAgents)
if (Test-Path $addonsProfilePath) {
    try {
        $addons = Get-Content -Path $addonsProfilePath -Raw -Encoding UTF8 | ConvertFrom-Json
        $centralMemoryEnabled = ($addons.centralMemory -eq $true)
        $sshTunnelEnabled = ($addons.sshTunnel -eq $true)
        $liteMode = ($addons.liteMode -eq $true)
        if ($null -ne $addons.installedStacks) {
            $coreSet = @("code-explorer.md", "devops-release.md", "fullstack-engineer.md", "pr-fixer.md", "qa-auditor.md", "team-lead.md", "ui-prototyper.md")
            $filtered = @($coreSet)
            foreach ($s in @($addons.installedStacks)) {
                $sn = ([string]$s).Trim().ToLowerInvariant()
                if ($stackAgentByPack.ContainsKey($sn)) { $filtered += $stackAgentByPack[$sn] }
            }
            $activeAgents = @($filtered | Sort-Object -Unique)
        }
        if ($null -ne $addons.qdrantMode) {
            $qdrantMode = ([string]$addons.qdrantMode).ToLowerInvariant()
        } elseif ($centralMemoryEnabled -and $sshTunnelEnabled) {
            $qdrantMode = "remote"
        }
    } catch {
        Write-Host (Get-I18nText -Key "verify_addons_warn" -Args @($addonsProfilePath)) -ForegroundColor Yellow
    }
}

$okCount = 0
$warnCount = 0
$failCount = 0
$rtkRequired = if ($liteMode) { 0 } else { $expectedRtkFiles.Count }
$totalRequired = ($activeAgents.Count * 2) + $expectedSdlcFiles.Count + $rtkRequired + 3
if ($centralMemoryEnabled) {
    $totalRequired += 4
    if ($qdrantMode -eq "local" -or $qdrantMode -eq "localhost") {
        $totalRequired += 1
    }
}
if ($sshTunnelEnabled) { $totalRequired += 2 }

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host (Get-I18nText -Key "verify_banner_win") -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ((Get-I18nText -Key "common_target_dir" -Args @($geminiDir)) + "`n") -ForegroundColor Gray

function Test-BundleFile {
    param(
        [string]$Path,
        [string]$Label
    )
    $item = Get-Item -LiteralPath $Path -Force -ErrorAction SilentlyContinue
    if ($null -eq $item) {
        Write-Host (Get-I18nText -Key "verify_fail_missing" -Args @($Label, $Path)) -ForegroundColor Red
        return $false
    }
    if (-not (Test-Path -LiteralPath $Path)) {
        Write-Host (Get-I18nText -Key "verify_fail_symlink" -Args @($Label, $Path)) -ForegroundColor Red
        return $false
    }
    Write-Host "  [OK]   $Label" -ForegroundColor Green
    return $true
}

function Test-BundleDir {
    param(
        [string]$Path,
        [string]$Label
    )
    if (-not (Test-Path -LiteralPath $Path -PathType Container)) {
        Write-Host (Get-I18nText -Key "verify_fail_dir" -Args @($Label, $Path)) -ForegroundColor Red
        return $false
    }
    Write-Host "  [OK]   $Label" -ForegroundColor Green
    return $true
}

Write-Host (Get-I18nText -Key "verify_step1" -Args @($activeAgents.Count)) -ForegroundColor Cyan
foreach ($agent in $activeAgents) {
    $path = Join-Path $configAgentsDir $agent
    if (Test-BundleFile -Path $path -Label "config\agents\$agent") { $okCount++ } else { $failCount++ }
}

Write-Host ("`n" + (Get-I18nText -Key "verify_step2" -Args @($activeAgents.Count))) -ForegroundColor Cyan
foreach ($agent in $activeAgents) {
    $path = Join-Path $antigravityAgentsDir $agent
    if (Test-BundleFile -Path $path -Label "antigravity\agents\$agent") { $okCount++ } else { $failCount++ }
}

Write-Host ("`n" + (Get-I18nText -Key "verify_step3" -Args @($expectedSdlcFiles.Count))) -ForegroundColor Cyan
foreach ($sdlcFile in $expectedSdlcFiles) {
    $path = Join-Path $configSdlcDir $sdlcFile
    if (Test-BundleFile -Path $path -Label "config\plugins\antigravity-sdlc\$sdlcFile") { $okCount++ } else { $failCount++ }
}

$sdlcHooksPath = Join-Path $configSdlcDir "hooks.json"
if (Test-Path -LiteralPath $sdlcHooksPath) {
    $sdlcHooksRaw = Get-Content -LiteralPath $sdlcHooksPath -Raw -Encoding UTF8
    if ($sdlcHooksRaw -match '__HOOK_SCRIPT_PATH__') {
        Write-Host (Get-I18nText -Key "verify_warn_placeholder") -ForegroundColor Yellow
        $warnCount++
    }
}

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if ($null -ne $nodeCmd) {
    Write-Host (Get-I18nText -Key "verify_node_ok" -Args @($nodeCmd.Source)) -ForegroundColor Green
} else {
    Write-Host (Get-I18nText -Key "verify_node_warn") -ForegroundColor Yellow
    $warnCount++
}

Write-Host ("`n" + (Get-I18nText -Key "verify_step4")) -ForegroundColor Cyan
if ($liteMode) {
    Write-Host (Get-I18nText -Key "verify_rtk_lite_skip") -ForegroundColor DarkYellow
} else {
foreach ($rtkFile in $expectedRtkFiles) {
    $path = Join-Path $configRtkDir $rtkFile
    if (Test-BundleFile -Path $path -Label "config\plugins\rtk\$rtkFile") { $okCount++ } else { $failCount++ }
}

$rtkCmd = Get-Command rtk -ErrorAction SilentlyContinue
if ($null -ne $rtkCmd) {
    Write-Host (Get-I18nText -Key "verify_rtk_ok" -Args @($rtkCmd.Source)) -ForegroundColor Green
} else {
    Write-Host (Get-I18nText -Key "verify_rtk_warn_win") -ForegroundColor Yellow
    $warnCount++
}
}

Write-Host ("`n" + (Get-I18nText -Key "verify_step5")) -ForegroundColor Cyan
if (Test-BundleFile -Path (Join-Path $scriptsDir "verify-gate.mjs") -Label "scripts\verify-gate.mjs") { $okCount++ } else { $failCount++ }
if (Test-BundleFile -Path (Join-Path $scriptsDir "verify-gate.ps1") -Label "scripts\verify-gate.ps1") { $okCount++ } else { $failCount++ }
if (Test-BundleFile -Path $geminiMdPath -Label "GEMINI.md") { $okCount++ } else { $failCount++ }

Write-Host ("`n" + (Get-I18nText -Key "verify_step6_win")) -ForegroundColor Cyan
if ($centralMemoryEnabled) {
    if (Test-BundleFile -Path (Join-Path $mcpDir "central_memory_mcp.py") -Label "mcp\central_memory_mcp.py") { $okCount++ } else { $failCount++ }
    if (Test-BundleFile -Path (Join-Path $mcpDir "requirements.txt") -Label "mcp\requirements.txt") { $okCount++ } else { $failCount++ }
    if (Test-BundleFile -Path (Join-Path $memoryDir "GLOBAL_RULES.md") -Label "memory\GLOBAL_RULES.md") { $okCount++ } else { $failCount++ }
    if (Test-BundleFile -Path (Join-Path $memoryDir "ARCHITECTURE_NOTES.md") -Label "memory\ARCHITECTURE_NOTES.md") { $okCount++ } else { $failCount++ }

    switch ($qdrantMode) {
        "local" {
            if (Test-BundleDir -Path (Join-Path $memoryDir "qdrant_local") -Label "memory\qdrant_local (mode=local)") { $okCount++ } else { $failCount++ }
        }
        "localhost" {
            if (Test-BundleFile -Path (Join-Path $binDir "qdrant-config.yaml") -Label "bin\qdrant-config.yaml (mode=localhost)") { $okCount++ } else { $failCount++ }
            $qdrantExe = Join-Path $binDir "qdrant.exe"
            if (Test-Path $qdrantExe) {
                Write-Host (Get-I18nText -Key "verify_qdrant_bin_ok" -Args @($qdrantExe)) -ForegroundColor Green
            } else {
                Write-Host (Get-I18nText -Key "verify_qdrant_bin_warn" -Args @($binDir)) -ForegroundColor Yellow
                $warnCount++
            }
        }
        "remote" {
            Write-Host (Get-I18nText -Key "verify_qdrant_remote_ok") -ForegroundColor Green
        }
        default {
            Write-Host (Get-I18nText -Key "verify_qdrant_legacy_info") -ForegroundColor Gray
        }
    }

    $venvPython = Join-Path $mcpDir ".venv\Scripts\python.exe"
    if (Test-Path $venvPython) {
        Write-Host (Get-I18nText -Key "verify_venv_ok" -Args @($venvPython)) -ForegroundColor Green
    } else {
        Write-Host (Get-I18nText -Key "verify_venv_warn" -Args @($mcpDir)) -ForegroundColor Yellow
        $warnCount++
    }
} else {
    Write-Host (Get-I18nText -Key "verify_memory_skip") -ForegroundColor DarkYellow
}

Write-Host ("`n" + (Get-I18nText -Key "verify_step7_win")) -ForegroundColor Cyan
if ($sshTunnelEnabled) {
    if (Test-BundleFile -Path (Join-Path $scriptsDir "qdrant-tunnel.ps1") -Label "scripts\qdrant-tunnel.ps1") { $okCount++ } else { $failCount++ }
    if (Test-BundleFile -Path (Join-Path $scriptsDir "qdrant-tunnel-hidden.vbs") -Label "scripts\qdrant-tunnel-hidden.vbs") { $okCount++ } else { $failCount++ }

    if (Get-Command ssh -ErrorAction SilentlyContinue) {
        Write-Host (Get-I18nText -Key "verify_ssh_ok") -ForegroundColor Green
    } else {
        Write-Host (Get-I18nText -Key "verify_ssh_warn") -ForegroundColor Yellow
        $warnCount++
    }

    $sshHostEnv = [Environment]::GetEnvironmentVariable("QDRANT_SSH_HOST", "User")
    if ([string]::IsNullOrWhiteSpace($sshHostEnv)) {
        $sshHostEnv = $env:QDRANT_SSH_HOST
    }
    $sshPortEnv = [Environment]::GetEnvironmentVariable("QDRANT_SSH_PORT", "User")
    if ([string]::IsNullOrWhiteSpace($sshPortEnv)) {
        $sshPortEnv = $env:QDRANT_SSH_PORT
    }
    if ([string]::IsNullOrWhiteSpace($sshPortEnv)) {
        $sshPortEnv = "22"
    }

    if (-not [string]::IsNullOrWhiteSpace($sshHostEnv) -and ($sshHostEnv -notmatch '<SSH_USER>|<VPS_IP>')) {
        Write-Host (Get-I18nText -Key "verify_ssh_env_ok" -Args @($sshHostEnv, $sshPortEnv)) -ForegroundColor Green
    } else {
        Write-Host (Get-I18nText -Key "verify_ssh_env_warn") -ForegroundColor Yellow
        $warnCount++
    }
} else {
    Write-Host (Get-I18nText -Key "verify_tunnel_skip") -ForegroundColor DarkYellow
}

foreach ($tool in @("gitleaks", "trivy")) {
    $cmd = Get-Command $tool -ErrorAction SilentlyContinue
    if ($null -ne $cmd) {
        Write-Host (Get-I18nText -Key "verify_scanner_ok" -Args @($tool, $cmd.Source)) -ForegroundColor Green
    } else {
        Write-Host (Get-I18nText -Key "verify_scanner_info" -Args @($tool)) -ForegroundColor Gray
    }
}
Write-Host (Get-I18nText -Key "verify_semgrep_skip") -ForegroundColor DarkYellow

Write-Host "`n============================================================" -ForegroundColor Cyan
if ($failCount -eq 0 -and $warnCount -eq 0) {
    Write-Host (Get-I18nText -Key "verify_result_all_ok" -Args @($okCount, $totalRequired)) -ForegroundColor Green
} elseif ($failCount -eq 0) {
    Write-Host (Get-I18nText -Key "verify_result_warn" -Args @($okCount, $totalRequired, $warnCount)) -ForegroundColor Yellow
} else {
    Write-Host (Get-I18nText -Key "verify_result_fail" -Args @($okCount, $totalRequired, $failCount, $warnCount)) -ForegroundColor Red
}
Write-Host "============================================================" -ForegroundColor Cyan

if ($failCount -gt 0) {
    exit 1
}
exit 0
