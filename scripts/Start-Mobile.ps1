param(
    [switch]$DemoData = $false,
    [switch]$RestartApi = $false,
    [switch]$Fast = $false
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$mobileStart = Join-Path $repoRoot 'src\MocNgu.Mobile\Start-Mobile.ps1'

& $mobileStart -DemoData:$DemoData -RestartApi:$RestartApi -Fast:$Fast
