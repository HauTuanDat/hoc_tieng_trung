param(
    [switch]$DemoData = $false,
    [switch]$RestartApi = $false,
    [switch]$Fast = $false
)

$ErrorActionPreference = "Stop"
$mobileDir = $PSScriptRoot
$repoRoot = Split-Path -Parent (Split-Path -Parent $mobileDir)

$lanIp = Get-NetIPConfiguration -ErrorAction SilentlyContinue |
    Where-Object { $_.IPv4DefaultGateway -and $_.IPv4Address } |
    Select-Object -First 1 -ExpandProperty IPv4Address |
    Select-Object -First 1 -ExpandProperty IPAddress

Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "  MOC NGU MOBILE - KHOI DONG SERVER & EXPO" -ForegroundColor Cyan
Write-Host "====================================================" -ForegroundColor Cyan
if ($Fast -and !$DemoData) {
    & (Join-Path $repoRoot 'scripts\Start-AccountBackend.ps1') -Public -RestartApi:$RestartApi
} else {
    & (Join-Path $repoRoot 'scripts\Start-AccountBackend.ps1') -DemoData:$DemoData -RestartApi:$RestartApi
    if ($lanIp) {
        Write-Host "Dia chi Server LAN cho dien thoai: http://${lanIp}:5080" -ForegroundColor Green
        if (!$env:EXPO_PUBLIC_API_URL) { $env:EXPO_PUBLIC_API_URL = "http://${lanIp}:5080" }
    }
}

# Chay Expo tai cua so hien tai de hien ma QR
Set-Location $mobileDir
if ($Fast -and !$DemoData) {
    Write-Host "Che do Fast dung dia chi HTTPS cua may chu cong khai." -ForegroundColor Magenta
    npx expo start --no-dev --minify
} else {
    npx expo start
}
exit $LASTEXITCODE
