param(
    [switch]$DemoData = $false,
    [string]$Urls = 'http://0.0.0.0:5080'
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot

$env:ASPNETCORE_ENVIRONMENT = 'Development'
$env:AllowedHosts = '*'
$env:Study__UseDemoData = if ($DemoData) { 'true' } else { 'false' }

Write-Host "Starting MocNgu.Web on $Urls (DemoData=$($env:Study__UseDemoData))..." -ForegroundColor Cyan
dotnet run --project (Join-Path $repoRoot 'src\MocNgu.Web\MocNgu.Web.csproj') --urls $Urls
exit $LASTEXITCODE
