$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$chatRuntime = Join-Path $repoRoot 'artifacts\chat-runtime'
$chatOllama = Join-Path $chatRuntime 'ollama\ollama.exe'

if (Test-Path -LiteralPath $chatOllama -PathType Leaf) {
    try {
        Invoke-RestMethod -Uri 'http://127.0.0.1:11434/api/version' -TimeoutSec 2 | Out-Null
    }
    catch {
        try {
            $chatStart = @{
                FilePath               = $chatOllama
                ArgumentList           = 'serve'
                WorkingDirectory       = $chatRuntime
                WindowStyle            = 'Hidden'
                RedirectStandardOutput = (Join-Path $chatRuntime 'server.out.log')
                RedirectStandardError  = (Join-Path $chatRuntime 'server.err.log')
                ErrorAction            = 'Stop'
            }
            $chatPreviousEnv = @{
                OLLAMA_HOST     = $env:OLLAMA_HOST
                OLLAMA_MODELS   = $env:OLLAMA_MODELS
                OLLAMA_NO_CLOUD = $env:OLLAMA_NO_CLOUD
            }
            try {
                $env:OLLAMA_HOST = '127.0.0.1:11434'
                $env:OLLAMA_MODELS = Join-Path $chatRuntime 'models'
                $env:OLLAMA_NO_CLOUD = '1'
                Start-Process @chatStart
            }
            finally {
                foreach ($name in $chatPreviousEnv.Keys) {
                    [Environment]::SetEnvironmentVariable($name, $chatPreviousEnv[$name], 'Process')
                }
            }
        }
        catch {
            Write-Warning 'Không khởi động được Ollama. Các màn hình học tập vẫn mở bình thường.'
        }
    }
}

dotnet run --project (Join-Path $repoRoot 'src\MocNgu.Desktop\MocNgu.Desktop.csproj')
exit $LASTEXITCODE
