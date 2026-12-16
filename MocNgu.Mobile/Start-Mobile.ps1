param(
    [switch]$DemoData = $false
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
$mobileDir = $PSScriptRoot

$lanIp = (Get-NetIPAddress -AddressFamily IPv4 |
    Where-Object { $_.InterfaceAlias -notlike "*Loopback*" -and $_.IPAddress -notlike "169.254.*" } |
    Select-Object -First 1 -ExpandProperty IPAddress)

if (-not $lanIp) { $lanIp = "localhost" }

Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "  MOC NGU MOBILE - KHOI DONG SERVER & EXPO" -ForegroundColor Cyan
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "Dia chi Server LAN cho dien thoai: http://${lanIp}:5080" -ForegroundColor Green
Write-Host "Che do du lieu: $(if ($DemoData) { 'Demo RAM (7 tu mau)' } else { 'SQL Server (QuizDb)' })" -ForegroundColor Yellow

$demoVal = if ($DemoData) { "true" } else { "false" }

# Mo cua so PowerShell chay Backend API MocNgu.Web
$backendCmd = "`$env:ASPNETCORE_ENVIRONMENT='Development'; `$env:Study__UseDemoData='$demoVal'; `$env:AllowedHosts='*'; Set-Location '$repoRoot'; dotnet run --project .\MocNgu.Web\MocNgu.Web.csproj --urls http://0.0.0.0:5080"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $backendCmd

Start-Sleep -Seconds 2

# Chay Expo tai cua so hien tai de hien ma QR
Set-Location $mobileDir
npx expo start
