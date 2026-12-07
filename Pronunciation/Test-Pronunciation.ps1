param(
    [Parameter(Mandatory)][string] $AudioDirectory,
    [string] $Python,
    [string] $Cases = (Join-Path $PSScriptRoot 'evaluation-cases.json'),
    [string] $RuntimeRoot = (Join-Path $env:LOCALAPPDATA 'QuizApp/Pronunciation'),
    [switch] $RequireAll,
    [switch] $SentenceMode
)

$ErrorActionPreference = 'Stop'
$casesToRun = Get-Content -LiteralPath $Cases -Raw -Encoding UTF8 | ConvertFrom-Json
$available = @($casesToRun | Where-Object { Test-Path -LiteralPath (Join-Path $AudioDirectory ($_.id + '.wav')) -PathType Leaf })
if (!$available.Count) { throw 'No fixture WAVs found. Name each file <id>.wav using evaluation-cases.json.' }
if ($RequireAll -and $available.Count -ne $casesToRun.Count) {
    $missing = $casesToRun.id | Where-Object { $_ -notin $available.id }
    throw "Missing fixture WAVs: $($missing -join ', ')."
}
if (!$Python) { $Python = Join-Path $RuntimeRoot 'venv/Scripts/python.exe' }
if (!(Test-Path -LiteralPath $Python -PathType Leaf)) { throw 'Python environment missing. Run Install-Pronunciation.ps1 or pass -Python.' }

$config = [Diagnostics.ProcessStartInfo]::new($Python)
$config.ArgumentList.Add('-B')
$config.ArgumentList.Add((Join-Path $PSScriptRoot 'assess.py'))
$config.ArgumentList.Add($RuntimeRoot)
$config.UseShellExecute = $false
$config.RedirectStandardInput = $true
$config.RedirectStandardOutput = $true
$config.StandardInputEncoding = [Text.UTF8Encoding]::new($false)
$config.StandardOutputEncoding = [Text.Encoding]::UTF8
$config.Environment['PYTHONIOENCODING'] = 'utf-8'
$worker = [Diagnostics.Process]::Start($config)
$temp = Join-Path ([IO.Path]::GetTempPath()) ("qz-evaluate-" + [guid]::NewGuid() + ".wav")
$results = @()
try {
    function Invoke-Worker($request) {
        $worker.StandardInput.WriteLine(($request | ConvertTo-Json -Compress))
        $worker.StandardInput.Flush()
        do {
            $pending = $worker.StandardOutput.ReadLineAsync()
            if (!$pending.Wait(120000)) { throw 'Pronunciation worker timed out.' }
            $line = $pending.Result
            if ($null -eq $line) { throw 'Pronunciation worker stopped before finishing.' }
            $response = ConvertFrom-Json -InputObject $line
        } while ($response.stage)
        return $response
    }

    foreach ($case in $available) {
        $wav = (Resolve-Path -LiteralPath (Join-Path $AudioDirectory ($case.id + '.wav'))).Path
        $prep = Invoke-Worker @{ wav_path = $wav; output_path = $temp }
        $result = $prep
        if ($prep.status -eq 'ok') {
            $result = Invoke-Worker @{
                wav_path = $temp; original_wav_path = $wav; prepared = $true
                trim_start_seconds = $prep.trim_start_seconds; rumble_dominant = $prep.rumble_dominant
                sentence_mode = [bool]($SentenceMode -or $case.sentence_mode)
                hanzi = $case.hanzi; pinyin = $case.pinyin; transcripts = @($case.transcripts | Where-Object { $_ })
            }
        }
        $referenceRows = @($result.syllables | Where-Object { $_.hanzi })
        $row = if ($case.syllable -and $referenceRows.Count -ge $case.syllable) { $referenceRows[$case.syllable - 1] }
        $ok = switch ($case.expected) {
            'observe' { $result.status -notin @('error', 'timeout') }
            'correct' { $result.status -eq 'ok' -and $referenceRows.Count -gt 0 -and
                @($result.syllables | Where-Object { $_.outcome -ne 'match' }).Count -eq 0 }
            'initial' { $null -ne $row.actual_initial -and $row.actual_initial -ne $row.expected_initial }
            'final' { $null -ne $row.actual_final -and $row.actual_final -ne $row.expected_final }
            'extra' { @($result.syllables | Where-Object { $_.outcome -eq 'extra' }).Count -gt 0 }
            'speech_detected' { $prep.status -eq 'ok' -and $result.status -in @('ok', 'model_disagreement', 'ipa_uncertain') }
            'noise_only' { $result.status -in @('noise_only', 'low_frequency_noise', 'no_speech') }
            default { if ($case.syllable) { $row.outcome -eq $case.expected } else { $result.status -eq $case.expected } }
        }
        $results += [pscustomobject]@{
            Case = $case.id; Expected = $case.expected; Status = $result.status
            Score = $result.total_score; Estimate = $result.estimated_score
            Range = if ($null -ne $result.score_lower) { "$($result.score_lower)-$($result.score_upper)" }
            Deduction = $result.extra_penalty; Passed = [bool]$ok
            Outcome = ($result.syllables.outcome -join ',')
        }
    }

    $results | Format-Table -AutoSize
    $results | Where-Object { $_.Case -match '-correct-' -and $null -ne $_.Score } |
        Group-Object { $_.Case -replace '-[0-9]+$', '' } | ForEach-Object {
            $range = $_.Group.Score | Measure-Object -Minimum -Maximum
            Write-Host "$($_.Name): $($range.Minimum)-$($range.Maximum)/100 ($($range.Count) scored takes)"
        }
    Write-Host "$($available.Count)/$($casesToRun.Count) fixtures available. Missing fixtures were not evaluated."
    if ($results.Passed -contains $false) { exit 1 }
} finally {
    $worker.StandardInput.Close()
    if (!$worker.WaitForExit(2000)) { $worker.Kill($true) }
    $worker.Dispose()
    Remove-Item -LiteralPath $temp -ErrorAction SilentlyContinue
}
