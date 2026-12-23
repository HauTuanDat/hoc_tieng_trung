using Microsoft.AspNetCore.DataProtection;
using QuizApp.Services;

namespace MocNgu.Web;

internal static class MobilePronunciationEndpoints
{
    private static readonly SemaphoreSlim MobileSpeakingSlot = new(1);
    private const int MaxAudioBytes = 4_000_000;

    internal static void MapPronunciationEndpoints(this RouteGroupBuilder group)
    {
        group.MapPost("/pronunciation/assess", async (
            HttpContext http,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            ILoggerFactory loggerFactory,
            CancellationToken ct) =>
        {
            if (!MobileAuthHelper.TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();

            if (!http.Request.HasFormContentType)
                return Results.BadRequest(new { message = "Yêu cầu gửi định dạng multipart/form-data." });

            var logger = loggerFactory.CreateLogger("MobilePronunciation");
            var form = await http.Request.ReadFormAsync(ct);
            var hanzi = form["hanzi"].ToString().Trim();
            var pinyin = form["pinyin"].ToString().Trim();
            var level = form["level"].ToString().Trim();
            bool sentenceMode = string.Equals(form["sentenceMode"].ToString().Trim(), "true", StringComparison.OrdinalIgnoreCase);
            if (string.IsNullOrEmpty(level)) level = "HSK 1";
            var recording = form.Files.GetFile("recording");

            if (string.IsNullOrWhiteSpace(hanzi) || recording is null || recording.Length is < 46 or > MaxAudioBytes)
            {
                logger.LogWarning("Rejected mobile recording of length {Len}", recording?.Length);
                return Results.BadRequest(new { message = "Thiếu chữ Hán mẫu hoặc file thu âm không hợp lệ." });
            }

            logger.LogInformation("Mobile pronunciation request ({Bytes} bytes), sentenceMode={Sentence}", recording.Length, sentenceMode);

            if (!await MobileSpeakingSlot.WaitAsync(TimeSpan.FromSeconds(25), ct))
                return Results.Json(new { message = "Bộ chấm đang bận xử lý bản thu khác. Vui lòng thử lại sau giây lát." }, statusCode: StatusCodes.Status429TooManyRequests);

            var ext = Path.GetExtension(recording.FileName);
            if (string.IsNullOrWhiteSpace(ext)) ext = ".bin";
            var rawPath = Path.Combine(Path.GetTempPath(), $"mocngu-mob-raw-{Guid.NewGuid():N}{ext}");
            var wavPath = Path.Combine(Path.GetTempPath(), $"mocngu-mob-pcm-{Guid.NewGuid():N}.wav");
            var filteredPath = Path.Combine(Path.GetTempPath(), $"mocngu-mob-drift-{Guid.NewGuid():N}.wav");
            var cleanedPath = Path.Combine(Path.GetTempPath(), $"mocngu-mob-clean-{Guid.NewGuid():N}.wav");

            try
            {
                await using (var rawStream = new FileStream(rawPath, FileMode.CreateNew, FileAccess.Write))
                {
                    await recording.CopyToAsync(rawStream, ct);
                }

                if (!MobilePronunciationAudioHelper.TryEnsureStandardWav(rawPath, wavPath, logger, out var convertError))
                    return Results.BadRequest(new { message = convertError });

                bool driftRemoved = false;
                try
                {
                    driftRemoved = await Task.Run(() => MicrophoneSignal.TryRemoveDrift(wavPath, filteredPath), ct);
                }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or InvalidDataException)
                {
                    logger.LogDebug(ex, "Microphone drift removal skipped.");
                }

                string sourceWav = driftRemoved && File.Exists(filteredPath) ? filteredPath : wavPath;
                var prep = await LocalPronunciationService.Instance.PrepareAudioAsync(sourceWav, cleanedPath, ct);

                if (!driftRemoved && prep.Status is "noise_only" or "low_frequency_noise")
                {
                    bool rescued = await Task.Run(() => MobilePronunciationAudioHelper.TryHighPassMobileRescue(wavPath, filteredPath), ct);
                    if (rescued && File.Exists(filteredPath))
                    {
                        var retryPrep = await LocalPronunciationService.Instance.PrepareAudioAsync(filteredPath, cleanedPath, ct);
                        if (retryPrep.Status is not ("no_speech" or "too_short" or "too_quiet" or "too_long" or "low_frequency_noise" or "noise_only" or "clipped"))
                        {
                            driftRemoved = true;
                            sourceWav = filteredPath;
                            prep = retryPrep;
                            logger.LogInformation("Mobile pronunciation rescued via high-pass filter");
                        }
                    }
                }

                if (prep.Status is "no_speech" or "too_short" or "too_quiet" or "too_long" or "low_frequency_noise" or "noise_only" or "clipped")
                {
                    logger.LogInformation("Mobile pronunciation prep rejected, status={PrepStatus}", prep.Status);
                    return Results.Ok(new
                    {
                        status = prep.Status,
                        message = MobilePronunciationAudioHelper.DescribeStatus(prep.Status),
                        totalScore = (int?)null
                    });
                }

                bool prepared = prep.Status == "ok" && File.Exists(cleanedPath);
                string activeWav = prepared ? cleanedPath : sourceWav;
                var progress = new Progress<string>();

                var asrTask = FunAsrTranscriptionService.Instance.TranscribeAsync(
                    activeWav,
                    progress,
                    ct,
                    originalWavPath: prepared ? sourceWav : null,
                    checkShortWord: !sentenceMode);

                var result = await LocalPronunciationService.Instance.AssessRecordingAsync(
                    activeWav,
                    hanzi,
                    pinyin,
                    asrTask,
                    progress,
                    ct,
                    originalPath: sourceWav,
                    trimStartSeconds: prep.TrimStartSeconds,
                    rumbleDominant: driftRemoved || prep.RumbleDominant,
                    sentenceMode: sentenceMode);

                int? finalScore = result.TotalScore ?? result.EstimatedScore;
                bool isEstimated = result.TotalScore is null && result.EstimatedScore is not null;
                int? scoreLower = result.ScoreLower;
                int? scoreUpper = result.ScoreUpper;

                if (finalScore is null && MobilePronunciationAudioHelper.TryEstimatePartialScore(result, out int partialEst, out int? partialLow, out int? partialHigh))
                {
                    finalScore = partialEst;
                    isEstimated = true;
                    scoreLower ??= partialLow;
                    scoreUpper ??= partialHigh;
                }

                string friendlyMessage = MobilePronunciationAudioHelper.BuildAssessmentMessage(result, finalScore, isEstimated);

                if (result.Status == "ok" || finalScore is not null)
                {
                    await store.RecordSkillActivityAsync(
                        user.Id,
                        "Speaking",
                        finalScore,
                        100,
                        $"speak:{hanzi}:{DateTime.Now:yyyyMMddHHmm}",
                        level,
                        hanzi,
                        pinyin,
                        ct);
                }

                logger.LogInformation("Mobile pronunciation status={Status}, estimated={IsEst}", result.Status, isEstimated);

                return Results.Ok(new
                {
                    status = result.Status,
                    message = friendlyMessage,
                    totalScore = finalScore,
                    estimatedScore = result.EstimatedScore ?? (isEstimated ? finalScore : null),
                    isEstimated,
                    scoreLower,
                    scoreUpper,
                    toneCap = result.ToneCap,
                    preferredTranscript = result.PreferredTranscript,
                    heardPinyin = result.HeardPinyin,
                    paceFeedback = result.PaceFeedback,
                    prosodyText = result.Prosody?.Describe(),
                    scores = result.Scores is null ? null : new
                    {
                        initials = MobilePronunciationAudioHelper.ToCriterionDto(result.Scores.Initials),
                        finals = MobilePronunciationAudioHelper.ToCriterionDto(result.Scores.Finals),
                        tones = MobilePronunciationAudioHelper.ToCriterionDto(result.Scores.Tones),
                        syllables = MobilePronunciationAudioHelper.ToCriterionDto(result.Scores.Syllables),
                        naturalness = MobilePronunciationAudioHelper.ToCriterionDto(result.Scores.Naturalness)
                    },
                    syllables = result.Syllables?.Select(s => new
                    {
                        s.Hanzi,
                        s.Pinyin,
                        s.Target,
                        s.Outcome,
                        s.Tone,
                        s.ToneFeedback,
                        s.Feedback,
                        s.Detected,
                        s.SegmentFeedback,
                        s.ToneDetail,
                        s.PracticeTip,
                        CoachNote = MobilePronunciationAudioHelper.BuildSyllableCoachNote(s)
                    })
                });
            }
            catch (System.ComponentModel.Win32Exception ex)
            {
                logger.LogWarning(ex, "Python pronunciation worker unavailable.");
                return Results.Ok(new
                {
                    status = "engine_unavailable",
                    message = "Bộ chấm phát âm AI trên máy chủ hiện chưa sẵn sàng. Vui lòng thử lại sau."
                });
            }
            finally
            {
                MobilePronunciationAudioHelper.TryDelete(rawPath);
                MobilePronunciationAudioHelper.TryDelete(wavPath);
                MobilePronunciationAudioHelper.TryDelete(filteredPath);
                MobilePronunciationAudioHelper.TryDelete(cleanedPath);
                MobileSpeakingSlot.Release();
            }
        });

        // Pure Mandarin Speech-to-Text endpoint (FunASR ONNX without fixed-phrase scoring cutoff)
        group.MapPost("/speech/transcribe", async (
            HttpContext http,
            IDataProtectionProvider dataProtection,
            ILoggerFactory loggerFactory,
            CancellationToken ct) =>
        {
            if (!MobileAuthHelper.TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();

            if (!http.Request.HasFormContentType)
                return Results.BadRequest(new { message = "Yêu cầu gửi định dạng multipart/form-data." });

            var logger = loggerFactory.CreateLogger("MobileSpeechTranscribe");
            var form = await http.Request.ReadFormAsync(ct);
            var recording = form.Files.GetFile("recording");
            if (recording is null || recording.Length is < 46 or > MaxAudioBytes)
                return Results.BadRequest(new { message = "File thu âm không hợp lệ hoặc quá dung lượng." });

            var ext = Path.GetExtension(recording.FileName);
            if (string.IsNullOrWhiteSpace(ext)) ext = ".bin";
            var rawPath = Path.Combine(Path.GetTempPath(), $"mocngu-stt-raw-{Guid.NewGuid():N}{ext}");
            var wavPath = Path.Combine(Path.GetTempPath(), $"mocngu-stt-pcm-{Guid.NewGuid():N}.wav");
            var filteredPath = Path.Combine(Path.GetTempPath(), $"mocngu-stt-hp-{Guid.NewGuid():N}.wav");

            try
            {
                await using (var rawStream = new FileStream(rawPath, FileMode.CreateNew, FileAccess.Write))
                {
                    await recording.CopyToAsync(rawStream, ct);
                }

                if (!MobilePronunciationAudioHelper.TryEnsureStandardWav(rawPath, wavPath, logger, out var convertError))
                    return Results.BadRequest(new { message = convertError });

                string activeWav = wavPath;
                if (await Task.Run(() => MobilePronunciationAudioHelper.TryHighPassMobileRescue(wavPath, filteredPath), ct)
                    && File.Exists(filteredPath))
                {
                    activeWav = filteredPath;
                }

                var asr = await FunAsrTranscriptionService.Instance.TranscribeAsync(
                    activeWav,
                    new Progress<string>(),
                    ct,
                    originalWavPath: activeWav != wavPath ? wavPath : null,
                    checkShortWord: true);

                var transcript = (asr.BestAvailableText ?? string.Empty).Trim();
                var status = !string.IsNullOrWhiteSpace(transcript)
                    ? "ok"
                    : (asr.RecordingIssue ?? "no_speech");

                logger.LogInformation("Mobile free STT status={Status}", status);

                return Results.Ok(new
                {
                    status,
                    transcript,
                    message = status == "ok" ? null : MobilePronunciationAudioHelper.DescribeStatus(status),
                    candidates = asr.Candidates.Select(c => c.Text).Distinct().ToArray()
                });
            }
            finally
            {
                MobilePronunciationAudioHelper.TryDelete(rawPath);
                MobilePronunciationAudioHelper.TryDelete(wavPath);
                MobilePronunciationAudioHelper.TryDelete(filteredPath);
            }
        });
    }
}
