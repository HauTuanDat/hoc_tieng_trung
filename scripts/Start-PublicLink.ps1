param([switch]$RestartApi)

$ErrorActionPreference = 'Stop'

# Self-elevate to Administrator if Tailscale Windows Service needs a restart
$isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
    [Security.Principal.WindowsBuiltInRole]::Administrator
)

$ts = 'C:\Program Files\Tailscale\tailscale.exe'

if (-not (Test-Path -LiteralPath $ts)) {
    Write-Error "Không tìm thấy Tailscale tại $ts"
    exit 1
}

$statusOut = (& $ts status 2>&1 | Out-String)
if ($statusOut -match 'NoState|starting|Stopped') {
    if (-not $isAdmin) {
        Write-Host "Đang xin quyền Administrator để khởi động lại dịch vụ Tailscale..." -ForegroundColor Yellow
        $restartFlag = if ($RestartApi) { ' -RestartApi' } else { '' }
        Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`"$restartFlag"
        exit 0
    }
    Write-Host "Khởi động lại dịch vụ Tailscale..." -ForegroundColor Cyan
    Restart-Service -Name Tailscale -Force
    Start-Sleep -Seconds 4
}

& (Join-Path $PSScriptRoot 'Start-AccountBackend.ps1') -Public -RestartApi:$RestartApi

Write-Host "Bật cổng HTTPS công khai (Tailscale Funnel) trỏ vào MocNgu.Web (https://127.0.0.1:5081)..." -ForegroundColor Cyan
& $ts funnel --bg https+insecure://127.0.0.1:5081
if ($LASTEXITCODE -ne 0) { throw 'Không bật được Tailscale Funnel.' }
Write-Host ""
& $ts funnel status
Write-Host ""
Write-Host "Hoàn tất! Người dùng có thể vào:" -ForegroundColor Green
Write-Host "  - Cổng Máy tính (Web & Tải bản cài .zip): https://desktop-qahgffv.tail0a38d5.ts.net/desktop/" -ForegroundColor Green
Write-Host "  - Vào thẳng Bản Web Máy tính:             https://desktop-qahgffv.tail0a38d5.ts.net/" -ForegroundColor Green
Write-Host "  - Bản Điện thoại (Mobile):                https://desktop-qahgffv.tail0a38d5.ts.net/mobile/" -ForegroundColor Green
Read-Host "Nhấn Enter để đóng cửa sổ"
