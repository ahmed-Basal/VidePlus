<#
.SYNOPSIS
    Scaffolds a new numbered feature directory inside .specify/specs/ from the Spec Kit templates.
.EXAMPLE
    .\.specify\scripts\new-feature.ps1 -Name "live-streaming-chat"
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^[a-z0-9]+(-[a-z0-9]+)*$')]
    [string]$Name
)

$ErrorActionPreference = 'Stop'

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$specsDir = Join-Path $repoRoot '.specify\specs'
$templatesDir = Join-Path $repoRoot '.specify\templates'

if (-not (Test-Path $specsDir)) {
    New-Item -ItemType Directory -Path $specsDir | Out-Null
}

$maxNum = 0
Get-ChildItem -Path $specsDir -Directory | ForEach-Object {
    if ($_.Name -match '^(\d{3})-') {
        $n = [int]$Matches[1]
        if ($n -gt $maxNum) { $maxNum = $n }
    }
}

$nextNum = '{0:D3}' -f ($maxNum + 1)
$featureId = "$nextNum-$Name"
$targetDir = Join-Path $specsDir $featureId

New-Item -ItemType Directory -Path $targetDir -Force | Out-Null

$title = ($Name -split '-' | ForEach-Object { $_.Substring(0,1).ToUpper() + $_.Substring(1) }) -join ' '

foreach ($pair in @(
    @{ Src = 'spec-template.md';  Dst = 'spec.md' },
    @{ Src = 'plan-template.md';  Dst = 'plan.md' },
    @{ Src = 'tasks-template.md'; Dst = 'tasks.md' }
)) {
    $srcPath = Join-Path $templatesDir $pair.Src
    $dstPath = Join-Path $targetDir $pair.Dst
    $content = Get-Content -Path $srcPath -Raw
    $content = $content.Replace('[FEATURE NAME]', $title).Replace('NNN-feature-slug', $featureId)
    Set-Content -Path $dstPath -Value $content -Encoding UTF8
}

Write-Host "Created Spec Kit feature folder: .specify/specs/$featureId" -ForegroundColor Green
Write-Host "  - spec.md"
Write-Host "  - plan.md"
Write-Host "  - tasks.md"
