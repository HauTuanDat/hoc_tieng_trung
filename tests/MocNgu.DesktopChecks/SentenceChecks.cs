using System.IO;
using System.Text.Json;
using QuizApp.Services;

// Run the same audio preparation, recognition and scoring services as the desktop.
// The manifest and its WAV files stay together outside the application package.
internal static class SentenceChecks
{
    internal static async Task ExportAsync(string manifest, string output)
    {
        using var cases = JsonDocument.Parse(File.ReadAllText(manifest));
        var engine = LocalPronunciationService.Instance;
        var progress = new Progress<string>();
        var records = new List<object>();
        var temp = Path.Combine(Path.GetTempPath(), $"audit-{Guid.NewGuid():N}.wav");
        try
        {
            foreach (var item in cases.RootElement.EnumerateArray())
            {
                var id = item.GetProperty("id").GetString()!;
                var hanzi = item.GetProperty("hanzi").GetString()!;
                var raw = Path.Combine(Path.GetDirectoryName(Path.GetFullPath(manifest))!, id + ".wav");
                var result = await engine.PrepareAudioAsync(raw, temp, default);
                if (result.Status == "ok")
                {
                    var recognition = FunAsrTranscriptionService.Instance.TranscribeAsync(temp, progress, default, raw);
                    result = await engine.AssessRecordingAsync(temp, hanzi, item.GetProperty("pinyin").GetString()!,
                        recognition, progress, default, raw, result.TrimStartSeconds, result.RumbleDominant, true);
                }
                if (result.Status is "error" or "not_installed" or "timeout")
                    throw new InvalidOperationException($"{id}: {result.Status}");
                var hash = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(File.ReadAllBytes(raw)));
                records.Add(new { id, hanzi, hash, result.Status, rows = result.Syllables ?? [] });
                Console.WriteLine($"{id} {result.Status}");
            }
            File.WriteAllText(output, JsonSerializer.Serialize(records, new JsonSerializerOptions(JsonSerializerDefaults.Web) { WriteIndented = true }));
        }
        finally { engine.StopWorker(); File.Delete(temp); }
    }

    public static async Task RunAsync(string manifest)
    {
        var directory = Path.GetDirectoryName(Path.GetFullPath(manifest))!;
        using var cases = JsonDocument.Parse(File.ReadAllText(manifest));
        var engine = LocalPronunciationService.Instance;
        var progress = new Progress<string>();
        var temp = Path.Combine(Path.GetTempPath(), $"sentence-{Guid.NewGuid():N}.wav");
        int confirmed = 0, estimated = 0, ranges = 0, failures = 0;
        var coverage = new Dictionary<string, List<int>>();
        try
        {
            foreach (var item in cases.RootElement.EnumerateArray())
            {
                string Field(string name) => item.GetProperty(name).GetString()!;
                var id = Field("id");
                var raw = Path.Combine(directory, id + ".wav");
                var prep = await engine.PrepareAudioAsync(raw, temp, default);
                if (prep.Status != "ok") throw new InvalidOperationException($"{id} {prep.Status}");
                var recognition = FunAsrTranscriptionService.Instance.TranscribeAsync(temp, progress, default, raw);
                var result = await engine.AssessRecordingAsync(temp, Field("hanzi"), Field("pinyin"), recognition,
                    progress, default, raw, prep.TrimStartSeconds, prep.RumbleDominant, sentenceMode: true);
                var text = await recognition;
                if (text.Candidates.Count == 0) throw new InvalidOperationException($"{id} missing transcription");
                var rows = result.Syllables ?? [];
                bool valid = result.Status is "ok" or "model_disagreement";
                if (result.TotalScore is int total)
                {
                    confirmed++;
                    valid &= total is >= 0 and <= 100 && result.EstimatedScore is null && result.ScoreLower is null
                             && rows.All(r => r.Outcome is "match" or "missing" or "extra" or "tone_mismatch" or "syllable_mismatch");
                }
                else if (result.ScoreLower is int low && result.ScoreUpper is int high)
                {
                    valid &= 0 <= low && low <= high && high <= 100;
                    if (result.EstimatedScore is int score)
                    {
                        estimated++;
                        valid &= low <= score && score <= high;
                    }
                    else ranges++;
                }
                else valid = false;
                if (item.TryGetProperty("speed_group", out var group))
                {
                    string key = group.GetString()!;
                    if (!coverage.TryGetValue(key, out var counts)) coverage[key] = counts = [];
                    counts.Add(result.Scores?.Tones.Evaluated ?? 0);
                    valid &= result.Prosody?.Kind == Field("kind") && result.Prosody.Observed >= 2
                             && !rows.Any(r => r.Outcome == "extra");
                    if (item.TryGetProperty("particle", out var particle))
                        valid &= rows.Any(r => r.Hanzi == particle.GetString() && r.Outcome == "match");
                }
                valid &= Field("expected") switch
                {
                    "extra" => rows.Any(r => r.Outcome == "extra") && result.ExtraPenalty >= 12
                               && (result.TotalScore ?? result.ScoreUpper) <= 88,
                    "missing" => rows.Any(r => r.Outcome == "missing" &&
                        r.TargetIndex == item.GetProperty("syllable").GetInt32() - 1),
                    "correct" => result.TotalScore.HasValue && rows.All(r => r.Outcome == "match"),
                    "observe" or "speech_detected" => rows.Count > 0,
                    _ => throw new InvalidDataException($"Unsupported sentence case {id}")
                };
                if (!valid) failures++;
                Console.WriteLine($"{(valid ? "PASS" : "FAIL")} {id} total={result.TotalScore} estimate={result.EstimatedScore} " +
                    $"prosody={result.Prosody?.Kind} tones={result.Scores?.Tones.Evaluated}/{result.Scores?.Tones.Targets} " +
                    $"checked={rows.Count(r => r.TempoChecked)} uncertainTail={result.UncertainTail} heard={result.HeardPinyin} " +
                    $"text={string.Join("/", text.Candidates.Select(c => c.Text).Distinct())} " +
                    $"bounds={result.ScoreLower}..{result.ScoreUpper} penalty={result.ExtraPenalty} " +
                    $"conflicts={rows.Count(r => r.ToneFeedback == "pitch_conflict")} {string.Join(",", rows.Select(r => r.Outcome))}");
            }
            foreach (var (key, counts) in coverage)
            {
                bool stable = counts.Count >= 3 && counts.Min() > 0 && counts.Max() - counts.Min() <= 1;
                if (!stable) failures++;
                Console.WriteLine($"{(stable ? "PASS" : "FAIL")} speed {key} graded tones {string.Join("/", counts)}");
            }
            Console.WriteLine($"Confirmed {confirmed}, estimated {estimated}, ranges {ranges}, failures {failures}");
            if (failures > 0 || confirmed + estimated + ranges == 0)
                throw new InvalidOperationException("Sentence checks failed or no recordings were evaluated.");
        }
        finally
        {
            engine.StopWorker();
            File.Delete(temp);
        }
    }
}
