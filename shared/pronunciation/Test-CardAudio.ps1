param(
    [string]$OutputDirectory = (Join-Path $PSScriptRoot '../../artifacts/CardAudioAudit'),
    [switch]$Database
)
$ErrorActionPreference = 'Stop'
$runtime = Join-Path $env:LOCALAPPDATA 'QuizApp/Pronunciation'
$python = Join-Path $runtime 'venv/Scripts/python.exe'
if (!(Test-Path -LiteralPath $python)) { throw 'Run Install-Pronunciation.ps1 first.' }
$project = Join-Path $PSScriptRoot '../../tests/MocNgu.DesktopChecks/MocNgu.DesktopChecks.csproj'
$bin = Join-Path $PSScriptRoot '../../artifacts/bin/CardAudioChecks'
dotnet build $project --output $bin
if ($LASTEXITCODE) { throw 'DesktopChecks build failed.' }
$checks = Join-Path $bin 'DesktopChecks.dll'
$arguments = @('--audit-samples', $OutputDirectory)
if ($Database) { $arguments += '--database' }
dotnet $checks @arguments
if ($LASTEXITCODE) { throw 'Sample generation failed.' }
& $python -B -X utf8 -u (Join-Path $PSScriptRoot 'audit_samples.py') $runtime $OutputDirectory
if ($LASTEXITCODE) { throw 'Audio analysis failed.' }
dotnet $checks --recheck-initials $OutputDirectory
if ($LASTEXITCODE) { throw 'Slow sample generation failed.' }
& $python -B -X utf8 -u (Join-Path $PSScriptRoot 'audit_samples.py') $runtime $OutputDirectory --recheck
if ($LASTEXITCODE) { throw 'Slow audio analysis failed.' }
$manifest = Join-Path $OutputDirectory 'repeated.json'
if (@(Get-Content -LiteralPath $manifest -Raw -Encoding utf8 | ConvertFrom-Json).Count -gt 0) {
    dotnet $checks --sentence-audit $manifest (Join-Path $OutputDirectory 'second-opinion.json')
    if ($LASTEXITCODE) { throw 'Secondary recognition failed.' }
    & $python -B -X utf8 -u (Join-Path $PSScriptRoot 'audit_samples.py') $runtime $OutputDirectory --recheck
    if ($LASTEXITCODE) { throw 'Report generation failed.' }
}
Write-Host "Report saved in $OutputDirectory/report.html"
