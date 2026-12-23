[CmdletBinding()]
param(
    [switch]$Public,
    [switch]$DemoData,
    [switch]$RestartApi
)

$ErrorActionPreference = 'Stop'
if ($Public -and $DemoData) { throw 'The public API requires the SQL account store.' }

$repoRoot = Split-Path -Parent $PSScriptRoot
$webRoot = Join-Path $repoRoot 'src\MocNgu.Web'
$projectPath = Join-Path $webRoot 'MocNgu.Web.csproj'
$profile = if ($Public) { 'public' } else { 'lan' }
$port = if ($Public) { 5081 } else { 5080 }
$listenUrl = if ($Public) { "https://127.0.0.1:$port" } else { "http://0.0.0.0:$port" }
$readyUrl = "$(if ($Public) { 'https' } else { 'http' })://127.0.0.1:$port/api/mobile/health/ready"
$runtimeDir = Join-Path $repoRoot "artifacts\mocngu-api\$profile"
$buildDir = Join-Path $runtimeDir 'build'
$assembly = Join-Path $buildDir 'bin\MocNgu.Web\debug\MocNgu.Web.dll'
$stdout = Join-Path $runtimeDir 'server.out.log'
$stderr = Join-Path $runtimeDir 'server.err.log'

function Get-AccountApiReadiness {
    $requestArgs = @('--silent', '--connect-timeout', '1', '--max-time', '6')
    # The public Funnel already terminates TLS and forwards to this loopback development certificate.
    if ($Public) { $requestArgs += '--insecure' }
    $response = & curl.exe @requestArgs $readyUrl
    if ($LASTEXITCODE -ne 0 -or !$response) { return $null }
    try { return ($response | ConvertFrom-Json -ErrorAction Stop) }
    catch { return $null }
}

function Test-AccountApiReady($status) {
    return $status -and $status.status -eq 'ok' -and
        $status.service -eq 'MocNgu.Mobile.UnifiedApi' -and [bool]$status.demoMode -eq [bool]$DemoData
}

$listener = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -First 1
$initialReadiness = Get-AccountApiReadiness
if ((Test-AccountApiReady $initialReadiness) -and !$RestartApi) {
    Write-Host "Dich vu tai khoan da san sang tren cong $port." -ForegroundColor Green
    return
}

if ($listener) {
    if (!$RestartApi) {
        if ($initialReadiness.service -eq 'MocNgu.Mobile.UnifiedApi' -and $initialReadiness.message) {
            throw $initialReadiness.message
        }
        throw "Cong $port dang duoc su dung, nhung dich vu tai khoan chua san sang hoac sai che do du lieu. Kiem tra may chu hoac chay lai voi -RestartApi."
    }

    $owner = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
    $projectExecutable = [string]$owner.ExecutablePath
    $runningOwnApi = $projectExecutable.StartsWith("$webRoot\", [StringComparison]::OrdinalIgnoreCase) -and $owner.Name -eq 'MocNgu.Web.exe'
    $legacyAssembly = Join-Path $webRoot 'bin\Debug\net9.0\MocNgu.Web.dll'
    $commandLine = [string]$owner.CommandLine
    $runningOwnDll = $owner.Name -eq 'dotnet.exe' -and (
        $commandLine.IndexOf($assembly, [StringComparison]::OrdinalIgnoreCase) -ge 0 -or
        $commandLine.IndexOf($legacyAssembly, [StringComparison]::OrdinalIgnoreCase) -ge 0)
    Write-Verbose "Listener PID $($listener.OwningProcess), process $($owner.Name), project $webRoot, recognized $($runningOwnApi -or $runningOwnDll)."
    if (!$runningOwnApi -and !$runningOwnDll) {
        throw "Cong $port dang do tien trinh khac quan ly (PID $($listener.OwningProcess)). Hay dung tien trinh do truoc khi khoi dong lai."
    }
    Stop-Process -Id $listener.OwningProcess -ErrorAction Stop
    Wait-Process -Id $listener.OwningProcess -Timeout 6 -ErrorAction SilentlyContinue
}

[void][IO.Directory]::CreateDirectory($runtimeDir)
& dotnet build $projectPath --artifacts-path $buildDir --nologo -v minimal
if ($LASTEXITCODE -ne 0) { throw 'Khong bien dich duoc MocNgu.Web.' }

$runtimeEnvironment = @{
    ASPNETCORE_ENVIRONMENT = if ($Public) { 'Production' } else { 'Development' }
    AllowedHosts = if ($Public) { 'localhost;127.0.0.1;desktop-qahgffv.tail0a38d5.ts.net' } else { '*' }
    Study__UseDemoData = "$([bool]$DemoData)"
}
$oldEnvironment = @{}
try {
    foreach ($key in $runtimeEnvironment.Keys) {
        $oldEnvironment[$key] = [Environment]::GetEnvironmentVariable($key)
        [Environment]::SetEnvironmentVariable($key, $runtimeEnvironment[$key])
    }
    $server = Start-Process dotnet -ArgumentList ('"{0}" --urls "{1}"' -f $assembly, $listenUrl) `
        -WorkingDirectory $webRoot -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru
} finally {
    foreach ($key in $oldEnvironment.Keys) { [Environment]::SetEnvironmentVariable($key, $oldEnvironment[$key]) }
}

$deadline = [DateTime]::UtcNow.AddSeconds(25)
do {
    if ($server.HasExited) { break }
    if (Test-AccountApiReady (Get-AccountApiReadiness)) {
        Write-Host "Dich vu tai khoan da san sang tren cong $port (PID $($server.Id))." -ForegroundColor Green
        return
    }
    Start-Sleep -Milliseconds 350
} while ([DateTime]::UtcNow -lt $deadline)

if (!$server.HasExited) { Stop-Process -Id $server.Id -ErrorAction SilentlyContinue }
throw "Dich vu tai khoan cong $port chua san sang. Kiem tra SQL QuizDb va nhat ky $stdout, $stderr."
