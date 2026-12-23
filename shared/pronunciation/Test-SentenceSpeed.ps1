param([string] $Voice = 'Microsoft Yaoyao')

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$speaker = [System.Speech.Synthesis.SpeechSynthesizer]::new()
$folder = [IO.Directory]::CreateTempSubdirectory('MocNgu-SentenceSpeed-').FullName
Write-Host "WAV and test manifest saved in $folder"
try {
    $speaker.SelectVoice($Voice)
    $cases = foreach ($line in @(
        'de|这是我的书。|zhè shì wǒ de shū|statement|的',
        'le|我买了面包。|wǒ mǎi le miànbāo|statement|了',
        'zhe|他看着我。|tā kàn zhe wǒ|statement|着',
        'third|我想买水果。|wǒ xiǎng mǎi shuǐguǒ|statement',
        'question|你好吗？|nǐ hǎo ma|question',
        'exclaim|太好了！|tài hǎo le|exclamation',
        'yi|我有一个妹妹。|wǒ yǒu yí ge mèimei|statement',
        'bu|他不是学生。|tā bú shì xuésheng|statement',
        'student|我是学生。|wǒ shì xuésheng|statement'
    )) {
        $group, $hanzi, $pinyin, $kind, $particle = $line.Split('|')
        foreach ($rate in -2, 0, 2) {
            $id = "$group-$rate"
            $speaker.Rate = $rate
            $speaker.SetOutputToWaveFile((Join-Path $folder "$id.wav"))
            $speaker.Speak($hanzi)
            $speaker.SetOutputToNull()
            $case = @{ id = $id; hanzi = $hanzi; pinyin = $pinyin; expected = 'observe'
                       sentence_mode = $true; speed_group = $group; kind = $kind }
            if ($particle) { $case.particle = $particle }
            $case
        }
    }
} finally {
    $speaker.Dispose()
}
$manifest = Join-Path $folder 'cases.json'
$cases | ConvertTo-Json | Set-Content -LiteralPath $manifest -Encoding utf8
$project = Join-Path $PSScriptRoot '../../tests/MocNgu.DesktopChecks/MocNgu.DesktopChecks.csproj'
dotnet run --project $project -- --sentences $manifest
exit $LASTEXITCODE
