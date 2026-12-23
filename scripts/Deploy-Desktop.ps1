param(
    [switch]$FrameworkDependent = $false
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$projectPath = Join-Path $repoRoot 'src\MocNgu.Desktop\MocNgu.Desktop.csproj'
$publishDir = Join-Path $repoRoot 'artifacts\mocngu-desktop-win64'
$zipOut = Join-Path $repoRoot 'artifacts\MocNgu-Windows-Desktop.zip'

$selfContainedVal = if ($FrameworkDependent) { 'false' } else { 'true' }
Write-Host "1/4 Publishing MocNgu.Desktop (win-x64, SelfContained=$selfContainedVal)..." -ForegroundColor Cyan

if (Test-Path -LiteralPath $publishDir) {
    Remove-Item -LiteralPath $publishDir -Recurse -Force
}

dotnet publish $projectPath `
    -c Release `
    -r win-x64 `
    --self-contained $selfContainedVal `
    -p:DebugType=None `
    -p:DebugSymbols=false `
    -o $publishDir

if ($LASTEXITCODE -ne 0) {
    throw "dotnet publish failed with exit code $LASTEXITCODE"
}

Write-Host "2/4 Writing 1-click launcher & Vietnamese user guide..." -ForegroundColor Cyan

$launcherCmd = @"
@echo off
chcp 65001 >nul
cd /d "%~dp0"
start "" "%~dp0QuizApp.exe"
"@
[System.IO.File]::WriteAllText((Join-Path $publishDir 'Mo-Moc-Ngu-Desktop.cmd'), $launcherCmd, [System.Text.Encoding]::ASCII)

$guideTxt = @"
============================================================
   MỘC NGỮ DESKTOP - HƯỚNG DẪN SỬ DỤNG TRÊN WINDOWS 10/11
============================================================

1. CÁCH MỞ ỨNG DỤNG:
   - Giải nén toàn bộ thư mục này ra máy tính (Chuột phải vào file .zip -> Extract All / Giải nén).
   - Nháy đúp vào tệp: Mo-Moc-Ngu-Desktop.cmd  (hoặc QuizApp.exe) để mở ứng dụng.
   - Bản này ĐÃ TÍCH HỢP SẴN .NET 9 Runtime (64-bit), không cần cài đặt thêm .NET.

2. CƠ SỞ DỮ LIỆU & ĐỒNG BỘ TÀI KHOẢN:
   - Mặc định ứng dụng tự động tìm SQL Server Express (.\SQLEXPRESS) hoặc SQL LocalDB ((localdb)\MSSQLLocalDB) trên máy để lưu tiến độ học.
   - Nếu dùng chung máy chủ SQL nội bộ, mở mục Cài đặt CSDL ngay tại màn hình Đăng nhập để nhập địa chỉ máy chủ.
   - Nếu máy tính của bạn chưa cài SQL Server và muốn học đồng bộ trực tuyến ngay không cần cài đặt gì thêm, hãy mở trình duyệt Chrome / Edge vào Bản Web Máy tính của Mộc Ngữ!

3. TÍNH NĂNG TRONG BỘ CÀI:
   - Trọn bộ từ vựng, tranh minh họa trực quan & âm thanh mẫu HSK 1 - HSK 6.
   - Luyện tập trắc nghiệm, Tập viết Điền Tự Cách, Luyện gõ, Luyện nghe & Ghép câu.
   - Tích hợp sẵn Game Đấu Trường Linh Thú (thư mục Game\PetBattle.exe).
   - Luyện nói AI 5 tiêu chí (chạy Install-Pronunciation.ps1 nếu muốn cài thêm bộ chấm F0 Python chuyên sâu trên máy).
"@
[System.IO.File]::WriteAllText((Join-Path $publishDir 'HUONG-DAN-SU-DUNG.txt'), $guideTxt, (New-Object System.Text.UTF8Encoding($true)))

Write-Host "3/4 Compressing package -> $zipOut ..." -ForegroundColor Cyan
if (Test-Path -LiteralPath $zipOut) {
    Remove-Item -LiteralPath $zipOut -Force
}

Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory(
    $publishDir,
    $zipOut,
    [System.IO.Compression.CompressionLevel]::Fastest,
    $false
)

$zipSizeMB = [Math]::Round((Get-Item -LiteralPath $zipOut).Length / 1MB, 1)
Write-Host "Created $zipOut ($zipSizeMB MB)" -ForegroundColor Green

Write-Host "4/4 Syncing download package into Web Server (/downloads/MocNgu-Windows-Desktop.zip)..." -ForegroundColor Cyan
$webDownloadTargets = @(
    (Join-Path $repoRoot 'src\MocNgu.Web\wwwroot\downloads'),
    (Join-Path $repoRoot 'artifacts\mocngu-deploy\publish-68a9c3b\wwwroot\downloads')
)

foreach ($dir in $webDownloadTargets) {
    $parentWwwroot = Split-Path -Parent $dir
    if (Test-Path -LiteralPath $parentWwwroot) {
        New-Item -ItemType Directory -Force -Path $dir | Out-Null
        $destZip = Join-Path $dir 'MocNgu-Windows-Desktop.zip'
        Copy-Item -LiteralPath $zipOut -Destination $destZip -Force
        Write-Host "  Synced -> $destZip" -ForegroundColor Green
    }
}

Write-Host "DONE! Desktop package is ready." -ForegroundColor Green
