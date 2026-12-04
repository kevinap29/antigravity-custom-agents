<#
.SYNOPSIS
    Shared EN/ID i18n message catalog loader and UI language resolver for Antigravity lifecycle scripts (PowerShell 5.1 & 7+).
#>

$script:CurrentUiLanguage = "en"

$script:I18nRoot = if (-not [string]::IsNullOrWhiteSpace($PSScriptRoot)) {
    $PSScriptRoot
} else {
    Split-Path -Parent $MyInvocation.MyCommand.Path
}
$script:I18nCatalogPath = Join-Path $script:I18nRoot "i18n.catalog.json"

if (-not (Test-Path -LiteralPath $script:I18nCatalogPath)) {
    throw "i18n catalog not found at: $script:I18nCatalogPath"
}

$script:I18nCatalog = Get-Content -LiteralPath $script:I18nCatalogPath -Raw -Encoding UTF8 | ConvertFrom-Json
$script:I18nMessages = @{}
foreach ($langProp in $script:I18nCatalog.PSObject.Properties) {
    $langTable = @{}
    if ($null -ne $langProp.Value) {
        foreach ($msgProp in $langProp.Value.PSObject.Properties) {
            $langTable[$msgProp.Name] = [string]$msgProp.Value
        }
    }
    $script:I18nMessages[$langProp.Name] = $langTable
}

function Resolve-UiLanguage {
    [CmdletBinding()]
    param(
        [string]$ExplicitLanguage = "",
        [string]$AddonsProfilePath = "",
        [bool]$IsInteractive = $false,
        [bool]$AllowSaved = $true
    )

    if (-not [string]::IsNullOrWhiteSpace($ExplicitLanguage)) {
        $norm = $ExplicitLanguage.Trim().ToLowerInvariant()
        if ($norm -eq "en" -or $norm -eq "id") {
            return $norm
        }
        throw "Invalid -UiLanguage value: '$ExplicitLanguage'. Valid options: en, id."
    }

    if ($AllowSaved -and -not [string]::IsNullOrWhiteSpace($AddonsProfilePath) -and (Test-Path -LiteralPath $AddonsProfilePath)) {
        try {
            $saved = Get-Content -LiteralPath $AddonsProfilePath -Raw -Encoding UTF8 | ConvertFrom-Json
            if ($null -ne $saved.uiLanguage) {
                $savedNorm = ([string]$saved.uiLanguage).Trim().ToLowerInvariant()
                if ($savedNorm -eq "en" -or $savedNorm -eq "id") {
                    return $savedNorm
                }
            }
        } catch {
            # Ignore unreadable or legacy .addons.json and fall through
        }
    }

    if ($IsInteractive) {
        Write-Host "Select CLI language / Pilih bahasa CLI:" -ForegroundColor White
        Write-Host "  [1] English (Default) | [2] Bahasa Indonesia" -ForegroundColor White
        $choice = Read-Host "Enter choice / Masukkan pilihan (1/2) [Default: 1]"
        if ($choice -eq "2") {
            return "id"
        }
        return "en"
    }

    return "en"
}

function Get-I18nText {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory = $true)]
        [string]$Key,
        [object[]]$Args = @(),
        [string]$Language = ""
    )

    $lang = if (-not [string]::IsNullOrWhiteSpace($Language)) {
        $Language.Trim().ToLowerInvariant()
    } elseif (-not [string]::IsNullOrWhiteSpace($script:CurrentUiLanguage)) {
        $script:CurrentUiLanguage.Trim().ToLowerInvariant()
    } else {
        "en"
    }

    $winKey = "${Key}__win"
    $template = $null

    if ($script:I18nMessages.ContainsKey($lang)) {
        $langDict = $script:I18nMessages[$lang]
        if ($langDict.ContainsKey($winKey)) {
            $template = $langDict[$winKey]
        } elseif ($langDict.ContainsKey($Key)) {
            $template = $langDict[$Key]
        }
    }

    if ($null -eq $template -and $script:I18nMessages.ContainsKey("en")) {
        $enDict = $script:I18nMessages["en"]
        if ($enDict.ContainsKey($winKey)) {
            $template = $enDict[$winKey]
        } elseif ($enDict.ContainsKey($Key)) {
            $template = $enDict[$Key]
        }
    }

    if ($null -eq $template) {
        return $Key
    }

    if ($null -ne $Args -and $Args.Count -gt 0) {
        return [string]::Format($template, $Args)
    }
    return $template
}
