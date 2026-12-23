using System.Diagnostics;
using System.IO;
using System.Text;
using System.Text.Json;

namespace QuizApp.Services;

public sealed record PronunciationSyllable(
    string? Hanzi, string? Pinyin, string? Ipa, int? Tone, string Outcome,
    string? ExpectedInitial, string? ExpectedFinal, string? ActualInitial, string? ActualFinal,
    string? ToneFeedback, double? PitchChange, int? TargetIndex = null, bool TempoChecked = false,
    bool LimitedReference = false, string? Rhotic = null, bool NearInitial = false, bool NearFinal = false)
{
    public string Target => Hanzi is null ? (Outcome == "extra" ? "Âm tiết đọc thêm" : "Âm chưa xác định") : $"{Hanzi}  {Pinyin}";

    public string Feedback => LimitedReference ? "Bộ âm vị chưa hỗ trợ đầy đủ cách đọc này." : Outcome switch
    {
        "match" => "Âm tiết và thanh điệu sát mẫu",
        "tone_mismatch" => "Âm tiết khớp, thanh điệu cần luyện thêm",
        "tone_uncertain" => "Âm tiết khớp, chưa đo rõ thanh điệu",
        "syllable_mismatch" => "Âm tiết khác mẫu",
        "model_disagreement" => "Nhận dạng chữ và phân tích âm đọc cho kết quả khác nhau.",
        "missing" => "Chưa nhận ra âm tiết",
        "extra" => "Nhận dạng thêm âm tiết",
        _ => "Chưa xác định rõ"
    };

    public string Detected => Ipa is null || Outcome is "uncertain" or "model_disagreement" ? string.Empty : (Tone switch
    {
        5 => $"{Ipa} · thanh nhẹ",
        >= 1 and <= 4 => $"{Ipa} · thanh {Tone}",
        _ => Ipa
    });

    public string PracticeTip => LimitedReference ? "Chỉ các phần đo được mới có điểm. Hãy nghe mẫu để đối chiếu phần còn lại." : Outcome switch
    {
        "model_disagreement" when (Hanzi, Pinyin) is ("的", "de") or ("了", "le") or ("着", "zhe") =>
            $"Chưa phân biệt rõ cách đọc của {Hanzi}. Trong câu này, hãy đọc nhẹ và ngắn âm {Pinyin}, rồi nối với phần còn lại.",
        "model_disagreement" or "uncertain" or "tone_uncertain" =>
            "Bộ chấm chưa đủ chắc về âm này. Hãy nghe mẫu rồi đọc lại bằng giọng bình thường.",
        "tone_mismatch" => "Nghe hướng lên xuống của giọng mẫu, bắt chước một lần chậm rồi đọc lại cả từ hoặc câu.",
        "missing" => "Đọc chậm hơn, phát rõ âm này trong cả từ hoặc câu.",
        "extra" => "Đọc đúng một lượt nội dung trên thẻ, tránh lặp từ.",
        "syllable_mismatch" when ExpectedInitial is not null && ActualInitial is not null && ExpectedInitial != ActualInitial =>
            $"Tập âm đầu «{DisplayInitial(ExpectedInitial)}» trước, rồi ghép với phần vần và đọc lại.",
        "syllable_mismatch" when ExpectedFinal is not null && ActualFinal is not null && ExpectedFinal != ActualFinal =>
            $"Tập riêng vần «{DisplayFinal(ExpectedFinal)}», rồi ghép với âm đầu và đọc lại.",
        _ => string.Empty
    };

    public string SegmentFeedback => string.Join(" · ", new[]
    {
        DescribeSegment("Thanh mẫu", ExpectedInitial, ActualInitial, DisplayInitial),
        DescribeSegment("Vận mẫu", ExpectedFinal, ActualFinal, DisplayFinal),
        NearInitial ? "Âm đầu gần mẫu, được nửa điểm thành phần" : null,
        NearFinal ? "Vần gần mẫu, được nửa điểm thành phần" : null
    }.OfType<string>());

    public string ToneDetail => (ToneFeedback, PitchChange) switch
    {
        ("close", double change) => $"Cao độ đầu–cuối: {change:+0.0;-0.0;0.0} bán âm",
        ("partial" or "different", double change) => $"Đường cao độ chưa sát mẫu ({change:+0.0;-0.0;0.0} bán âm đầu–cuối)",
        ("model_only", _) => "Chưa đo rõ F0. Thanh hiển thị do mô hình nhận dạng.",
        ("pitch_conflict", _) => "Mô hình và đường cao độ cho kết quả khác nhau. Hãy thu lại để kiểm tra thanh điệu.",
        ("pitch_uncertain", _) => "Đường cao độ chưa đủ rõ để phân biệt thanh điệu.",
        _ => string.Empty
    };

    private static string? DescribeSegment(string label, string? expected, string? actual, Func<string, string> display)
    {
        if (expected is null) return null;
        if (actual is null) return $"{label} mẫu {display(expected)}";
        if (expected == actual) return $"{label} {display(expected)}";
        return $"{label} nghe gần {display(actual)} → mẫu {display(expected)}";
    }

    private static string DisplayInitial(string initial) => initial.Length == 0 ? "không có" : initial;

    private static string DisplayFinal(string final) => final switch
    {
        "apical" => "i (đầu lưỡi trước)",
        "retroflex" => "i (uốn lưỡi)",
        _ => final
    };
}

public sealed record PronunciationCriterion(int? Score, int Maximum, int Evaluated, int Targets, int? PitchEvaluated);

public sealed record PronunciationScores(
    PronunciationCriterion Initials, PronunciationCriterion Finals, PronunciationCriterion Tones,
    PronunciationCriterion Syllables, PronunciationCriterion Naturalness);

public sealed record SentenceProsody(string Kind, double PitchRange, int Observed, int Spoken,
    double? EndingChange = null, double? PhraseChange = null, string? Prominent = null, bool Flat = false)
{
    private static string Direction(double delta) => delta >= 1 ? "đi lên" : delta <= -1 ? "đi xuống" : "khá ngang";

    public string Describe()
    {
        string kind = Kind switch { "question" => "Câu hỏi", "exclamation" => "Câu cảm thán", _ => "Câu đọc" };
        var details = new List<string> { $"{kind} · Đo được {Observed}/{Spoken} âm tiết. Cao độ giữa các âm chênh khoảng {PitchRange:0.0} bán âm." };
        if (PhraseChange is double phrase) details.Add($"Từ đầu đến cuối phần đo được, giọng {Direction(phrase)}.");
        if (EndingChange is double end) details.Add($"Âm cuối {Direction(end)}.");
        if (Prominent is not null) details.Add($"Âm nổi bật nhất là {Prominent}.");
        if (Flat) details.Add("Cao độ và âm lượng ít thay đổi. Hãy thử nhấn rõ từ mang ý chính.");
        if (Kind == "question") details.Add("Giữ thanh của từng chữ khi hỏi. Không cần lên giọng ở mọi câu hỏi.");
        if (Kind == "exclamation") details.Add("Thử nhấn từ thể hiện cảm xúc và giữ rõ thanh điệu.");
        return string.Join(" ", details);
    }
}

public sealed record PronunciationAssessment(
    string Status, IReadOnlyList<PronunciationSyllable>? Syllables = null,
    PronunciationScores? Scores = null, int? TotalScore = null, string? PaceFeedback = null,
    string? Stage = null, double TrimStartSeconds = 0, bool RumbleDominant = false,
    string? PreferredTranscript = null, string? HeardPinyin = null,
    string? AlternateTranscript = null, bool TranscriptUncertain = false, bool PlaybackReady = false,
    bool UsedLessonSpelling = false, bool HasUnscoredRhoticSuffix = false,
    int? EstimatedScore = null, int? ScoreLower = null, int? ScoreUpper = null, int ExtraPenalty = 0,
    SentenceProsody? Prosody = null, bool DiscardedTail = false, bool UncertainTail = false, bool ToneCap = false);

public sealed class LocalPronunciationService
{
    public static LocalPronunciationService Instance { get; } = new();

    private static readonly string Root = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "QuizApp", "Pronunciation");
    private static readonly JsonSerializerOptions JsonOptions = new() { PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower };

    private readonly object _workerLock = new();
    private readonly SemaphoreSlim _gate = new(1);
    private Process? _worker;
    private Task? _warmUp;
    private bool _modelReady;
    private bool _isClosing;

    private LocalPronunciationService() { }

    public bool IsWarmingUp
    {
        get { lock (_workerLock) return _warmUp is { IsCompleted: false } && !_modelReady; }
    }

    public void StartWarmUp()
    {
        lock (_workerLock)
        {
            if (_isClosing || _warmUp is { IsCompleted: false } || (_modelReady && _worker is { HasExited: false }))
                return;

            _warmUp = Task.Run(WarmUpAsync);
        }
    }

    private async Task WarmUpAsync()
    {
        try
        {
            await RunAsync(new { warmUp = true }, null, CancellationToken.None).ConfigureAwait(false);
        }
        catch (Exception error)
        {
            // The next assessment can retry initialization if the worker failed.
            Debug.WriteLine(error);
        }
    }

    public Task<PronunciationAssessment> PrepareAudioAsync(string wavPath, string outputPath, CancellationToken cancellationToken,
        string? playbackPath = null) => RunAsync(new { wavPath, outputPath, playbackPath }, null, cancellationToken);

    internal async Task<string?> IsolatedSampleCoreAsync(
        string voice,
        string context,
        string hanzi,
        string pinyin,
        Func<string, string, double, CancellationToken, Task<byte[]?>> synthesizeAsync)
    {
        if (hanzi == "哪" && pinyin.Trim().Normalize().ToLowerInvariant() is "nǎ" or "na3")
        {
            var recording = Path.Combine(AppContext.BaseDirectory, "Assets", "Hsk30", "ReferenceAudio", "131.wav");
            if (File.Exists(recording)) return recording;
        }
        var key = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(
            Encoding.UTF8.GetBytes(string.Join("|", "isolated-v3", voice, context, hanzi, pinyin))));
        string folder = Path.Combine(Root, "samples");
        string file = Path.Combine(folder, key + ".wav");
        string wavPath = Path.Combine(Path.GetTempPath(), Guid.NewGuid() + ".wav");
        string isolatedPath = Path.Combine(folder, Guid.NewGuid() + ".wav");
        try
        {
            if (File.Exists(file)) return file;
            var bytes = await synthesizeAsync(voice, context, 1, CancellationToken.None);
            if (bytes is null) return null;
            Directory.CreateDirectory(folder);
            await File.WriteAllBytesAsync(wavPath, bytes);
            var result = await RunAsync(new { wavPath, isolatedPath, context, hanzi, pinyin }, null, CancellationToken.None);
            if (result.Status != "ok") return null;
            File.Move(isolatedPath, file, overwrite: true);
            return file;
        }
        catch (Exception ex) { Debug.WriteLine(ex); return null; }
        finally
        {
            foreach (var path in new[] { wavPath, isolatedPath })
                try { File.Delete(path); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
    }
    public Task<PronunciationAssessment> AssessAsync(string wavPath, string hanzi, string pinyin,
        IProgress<string> progress, CancellationToken cancellationToken, IReadOnlyList<FunAsrCandidate>? transcripts = null,
        string? originalWavPath = null, double trimStartSeconds = 0, bool rumbleDominant = false,
        bool sentenceMode = false) => AssessCoreAsync(wavPath, hanzi, pinyin, progress, cancellationToken, transcripts,
            originalWavPath, trimStartSeconds, rumbleDominant, sentenceMode, null);

    private Task<PronunciationAssessment> AssessCoreAsync(string wavPath, string hanzi, string pinyin,
        IProgress<string> progress, CancellationToken cancellationToken, IReadOnlyList<FunAsrCandidate>? transcripts,
        string? originalWavPath, double trimStartSeconds, bool rumbleDominant, bool sentenceMode, string? phonemeKey) => RunAsync(new
        {
            wavPath, hanzi, pinyin, transcripts = transcripts ?? [], originalWavPath, trimStartSeconds, rumbleDominant,
            prepared = originalWavPath is not null, sentenceMode, phonemeKey
        }, progress, cancellationToken);

    public async Task<PronunciationAssessment> AssessRecordingAsync(string wavPath, string hanzi, string pinyin,
        Task<FunAsrTranscription> transcription, IProgress<string> progress, CancellationToken token,
        string originalPath, double trimStartSeconds, bool rumbleDominant, bool sentenceMode)
    {
        // The IPA pass and ASR use different engines. Only the final comparison needs both.
        string key = Guid.NewGuid().ToString("N");
        var phonemes = RunAsync(new { wavPath, preparePhonemes = key }, null, token);
        await Task.WhenAll(phonemes, transcription).ConfigureAwait(false);
        token.ThrowIfCancellationRequested();
        var text = await transcription.ConfigureAwait(false);
        if (text.RecordingIssue is string issue) return new(issue);
        var prepared = await phonemes.ConfigureAwait(false);
        if (prepared.Status != "phonemes_ready") return prepared;
        return await AssessCoreAsync(wavPath, hanzi, pinyin, progress, token, text.Candidates, originalPath,
            trimStartSeconds, rumbleDominant, sentenceMode, key).ConfigureAwait(false);
    }

    private async Task<PronunciationAssessment> RunAsync(object payload, IProgress<string>? progress,
        CancellationToken cancellationToken)
    {
        await _gate.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            string python = Path.Combine(Root, "venv", "Scripts", "python.exe");
            if (!File.Exists(python) || !File.Exists(Path.Combine(Root, "model", "base.pt")))
            {
                return new("not_installed");
            }

            cancellationToken.ThrowIfCancellationRequested();
            using var deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            deadline.CancelAfter(TimeSpan.FromMinutes(2));
            var worker = GetWorker(python);
            string request = JsonSerializer.Serialize(payload, JsonOptions);
            await worker.StandardInput.WriteLineAsync(request.AsMemory(), deadline.Token).ConfigureAwait(false);
            while (await worker.StandardOutput.ReadLineAsync(deadline.Token).ConfigureAwait(false) is string response)
            {
                var result = JsonSerializer.Deserialize<PronunciationAssessment>(response, JsonOptions) ?? new("error");
                if (result.Status == "model_ready" || result.Stage == "phonemes")
                {
                    lock (_workerLock)
                    {
                        if (ReferenceEquals(worker, _worker)) _modelReady = true;
                    }
                }
                if (result.Stage is not string stage) return result;
                progress?.Report(stage);
            }
            throw new IOException("The local pronunciation process exited before responding.");
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            StopWorker();
            return new("timeout");
        }
        catch
        {
            StopWorker();
            throw;
        }
        finally
        {
            _gate.Release();
        }
    }

    private Process GetWorker(string python)
    {
        lock (_workerLock)
        {
            if (_isClosing) throw new OperationCanceledException();
            if (_worker is { HasExited: false }) return _worker;
            _worker?.Dispose();
            _worker = null;
            _modelReady = false;

            var start = new ProcessStartInfo(python)
            {
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardInput = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                StandardInputEncoding = new UTF8Encoding(false),
                StandardOutputEncoding = Encoding.UTF8,
                StandardErrorEncoding = Encoding.UTF8
            };
            start.ArgumentList.Add("-u");
            start.ArgumentList.Add("-B");
            start.ArgumentList.Add(Path.Combine(AppContext.BaseDirectory, "Pronunciation", "assess.py"));
            start.ArgumentList.Add(Root);
            start.Environment["PYTHONUTF8"] = "1";

            var worker = new Process { StartInfo = start };
            worker.ErrorDataReceived += (_, args) => Debug.WriteLine(args.Data);
            try
            {
                worker.Start();
                worker.BeginErrorReadLine();
                _worker = worker;
                return worker;
            }
            catch
            {
                worker.Dispose();
                throw;
            }
        }
    }

    public void StopWorker(bool shuttingDown = false)
    {
        lock (_workerLock)
        {
            _isClosing |= shuttingDown;
            _modelReady = false;
            if (_worker is not Process worker) return;
            _worker = null;
            try
            {
                if (!worker.HasExited) worker.Kill(entireProcessTree: true);
            }
            catch (Exception ex) when (ex is InvalidOperationException or System.ComponentModel.Win32Exception)
            {
                Debug.WriteLine(ex);
            }
            finally
            {
                worker.Dispose();
            }
        }
    }
}
