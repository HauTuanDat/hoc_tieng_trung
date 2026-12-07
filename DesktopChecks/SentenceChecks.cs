using System.IO;
using System.Text.Json;
using QuizApp.Services;

// Run the same audio preparation, recognition and scoring services as the desktop.
// The manifest and its WAV files stay together outside the application package.
internal static class SentenceChecks
{
    public static async Task RunAsync(string manifest)
    {
        var directory = Path.GetDirectoryName(Path.GetFullPath(manifest))!;
        using var cases = JsonDocument.Parse(File.ReadAllText(manifest));
        var engine = LocalPronunciationService.Instance;
        var progress = new Progress<string>();
        var temp = Path.Combine(Path.GetTempPath(), $"sentence-{Guid.NewGuid():N}.wav");
        int confirmed = 0, estimated = 0, ranges = 0, failures = 0;
        try
        {
            foreach (var item in cases.RootElement.EnumerateArray())
            {
                string Field(string name) => item.GetProperty(name).GetString()!;
                var id = Field("id");
                var raw = Path.Combine(directory, id + ".wav");
                var prep = await engine.PrepareAudioAsync(raw, temp, default);
                if (prep.Status != "ok") throw new InvalidOperationException($"{id} {prep.Status}");
                var text = await FunAsrTranscriptionService.Instance.TranscribeAsync(temp, progress, default, raw);
                if (text.Candidates.Count == 0) throw new InvalidOperationException($"{id} missing transcription");
                var result = await engine.AssessAsync(temp, Field("hanzi"), Field("pinyin"), progress, default,
                    text.Candidates, raw, prep.TrimStartSeconds, prep.RumbleDominant, sentenceMode: true);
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
                    $"bounds={result.ScoreLower}..{result.ScoreUpper} penalty={result.ExtraPenalty} " +
                    $"conflicts={rows.Count(r => r.ToneFeedback == "pitch_conflict")} {string.Join(",", rows.Select(r => r.Outcome))}");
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
