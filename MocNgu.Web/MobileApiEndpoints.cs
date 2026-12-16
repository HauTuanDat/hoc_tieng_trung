using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using NAudio.MediaFoundation;
using NAudio.Wave;
using QuizApp.Services;

namespace MocNgu.Web;

public static class MobileApiEndpoints
{
    private const string TokenPurpose = "MocNgu.Mobile.BearerToken.v1";
    private static readonly TimeSpan TokenLifetime = TimeSpan.FromDays(30);
    private static readonly SemaphoreSlim MobileSpeakingSlot = new(1);
    private static readonly ChatService SharedChatService = new();
    private const int MaxAudioBytes = 4_000_000;

    public static void MapMobileApi(this WebApplication app, bool useDemo)
    {
        var group = app.MapGroup("/api/mobile").DisableAntiforgery();

        group.MapGet("/health", () => Results.Ok(new
        {
            status = "ok",
            service = "MocNgu.Mobile.UnifiedApi",
            demoMode = useDemo,
            unifiedWithDesktop = true,
            serverTime = DateTimeOffset.UtcNow
        }));

        group.MapPost("/auth/register", async (
            MobileRegisterRequest input,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            CancellationToken ct) =>
        {
            var usernameOrEmail = (input.Username ?? input.Email ?? "").Trim();
            var password = input.Password ?? "";
            var fullName = (input.FullName ?? "").Trim();

            var (created, error, account) = await store.CreateAccountAsync(usernameOrEmail, password, fullName, ct);
            if (!created || account is null)
                return Results.BadRequest(new { message = error ?? "Không thể tạo tài khoản." });

            var token = IssueToken(dataProtection, account.Id, account.Username);
            return Results.Ok(new
            {
                token,
                user = ToUserDto(account)
            });
        });

        group.MapPost("/auth/login", async (
            MobileAuthRequest input,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            CancellationToken ct) =>
        {
            var usernameOrEmail = (input.Username ?? "").Trim();
            var password = input.Password ?? "";
            if (string.IsNullOrEmpty(usernameOrEmail) || string.IsNullOrEmpty(password))
                return Results.BadRequest(new { message = "Vui lòng nhập Email/Tên đăng nhập và mật khẩu." });

            var account = await store.FindAccountAsync(usernameOrEmail, ct);
            if (account is null || !UnifiedPassword.Verify(account.Username, password, account.PasswordHash, out bool shouldUpgrade))
            {
                return Results.Json(
                    new { message = "Email/Tên đăng nhập hoặc mật khẩu chưa đúng." },
                    statusCode: StatusCodes.Status401Unauthorized);
            }

            await store.UpgradePasswordAndTouchLoginAsync(
                account.Id,
                shouldUpgrade ? UnifiedPassword.Hash(password) : null,
                ct);

            var refreshed = await store.GetUserByIdAsync(account.Id, ct) ?? account;
            int totalLearned = 0;
            for (int lv = 1; lv <= 6; lv++)
            {
                var lp = await store.GetLessonAsync(refreshed.Id, lv, 1, ct);
                totalLearned += lp.LearnedInLevel;
            }
            var stats = await store.SyncAndGetUserStatsAsync(refreshed.Id, totalLearned, ct);
            var syncedUser = refreshed with
            {
                WordsLearnedCount = totalLearned,
                ListeningCount = stats.ListeningCount,
                WritingCount = stats.WritingCount,
                ReadingCount = stats.ReadingCount,
                SentenceCount = stats.SentenceCount,
                StreakDays = stats.StreakDays
            };
            var token = IssueToken(dataProtection, syncedUser.Id, syncedUser.Username);
            return Results.Ok(new
            {
                token,
                user = ToUserDto(syncedUser, stats)
            });
        });

        group.MapGet("/dashboard", async (
            HttpContext http,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            CancellationToken ct) =>
        {
            if (!TryAuthenticate(http, dataProtection, out var tokenUser))
                return Results.Unauthorized();

            var dbUserTask = store.GetUserByIdAsync(tokenUser.Id, ct);
            var activityTask = store.GetActivityAsync(tokenUser.Id, ct);
            var levelTasks = Enumerable.Range(1, 6)
                .Select(lv => store.GetLessonAsync(tokenUser.Id, lv, 1, ct))
                .ToArray();

            await Task.WhenAll(dbUserTask, activityTask, Task.WhenAll(levelTasks));
            var dbUser = await dbUserTask;
            var activity = await activityTask;
            var firstPages = await Task.WhenAll(levelTasks);

            var levels = new List<object>(6);
            int totalLearnedAcrossLevels = 0;

            foreach (var firstPage in firstPages)
            {
                totalLearnedAcrossLevels += firstPage.LearnedInLevel;
                levels.Add(new
                {
                    level = firstPage.Level,
                    title = $"HSK {firstPage.Level}",
                    totalWords = firstPage.Total,
                    totalPages = firstPage.LastPage,
                    learnedWords = firstPage.LearnedInLevel,
                    activeLessonPage = firstPage.ActiveLessonPage,
                    activeLessonTitle = firstPage.ActiveLessonTitle ?? $"Bài {firstPage.ActiveLessonPage}",
                    activeLessonLearned = firstPage.ActiveLessonLearned,
                    activeLessonTotal = firstPage.ActiveLessonTotal
                });
            }

            var stats = await store.SyncAndGetUserStatsAsync(tokenUser.Id, totalLearnedAcrossLevels, ct);
            var todayVn = DateOnly.FromDateTime(DateTime.Today);
            bool learnedToday = activity.Days.Contains(todayVn);

            return Results.Ok(new
            {
                user = dbUser is not null
                    ? ToUserDto(dbUser with
                    {
                        StreakDays = stats.StreakDays,
                        WordsLearnedCount = totalLearnedAcrossLevels,
                        ListeningCount = stats.ListeningCount,
                        WritingCount = stats.WritingCount,
                        ReadingCount = stats.ReadingCount,
                        SentenceCount = stats.SentenceCount
                    }, stats)
                    : new
                    {
                        id = tokenUser.Id,
                        username = tokenUser.Username,
                        email = "",
                        fullName = tokenUser.Username,
                        avatarUrl = "",
                        isPremium = true,
                        wordsLearnedCount = totalLearnedAcrossLevels,
                        listeningCount = stats.ListeningCount,
                        speakingCount = stats.SpeakingCount,
                        writingCount = stats.WritingCount,
                        readingCount = stats.ReadingCount,
                        sentenceCount = stats.SentenceCount,
                        todayWords = stats.TodayWords,
                        todayExercises = stats.TodayExercises,
                        streakDays = stats.StreakDays,
                        currentLevel = "HSK 1"
                    },
                demoMode = useDemo,
                streakDays = stats.StreakDays,
                todayWords = stats.TodayWords,
                todayExercises = stats.TodayExercises,
                learnedToday,
                studiedDates = activity.Days.Select(d => d.ToString("yyyy-MM-dd")),
                lastLearned = activity.LastLearned,
                challengeWord = new
                {
                    hanzi = "家庭",
                    pinyin = "jiātíng",
                    meaning = "Gia đình"
                },
                levels
            });
        });

        group.MapGet("/lessons/{level:int}", async (
            int level,
            int? page,
            HttpContext http,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            CancellationToken ct) =>
        {
            if (!TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();
            if (level is < 1 or > 6)
                return Results.BadRequest(new { message = "Cấp độ HSK phải từ 1 đến 6." });

            var lesson = await store.GetLessonAsync(user.Id, level, Math.Max(1, page ?? 1), ct);
            return Results.Ok(new
            {
                lesson.Level,
                lesson.Page,
                lesson.LastPage,
                lesson.Total,
                lesson.LearnedInLevel,
                lessonTitle = lesson.Title ?? $"Bài {lesson.Page}",
                words = lesson.Words
            });
        });

        group.MapGet("/lessons/{level:int}/catalog", async (
            int level,
            HttpContext http,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            CancellationToken ct) =>
        {
            if (!TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();
            if (level is < 1 or > 6)
                return Results.BadRequest(new { message = "Cấp độ HSK phải từ 1 đến 6." });

            var catalog = await store.GetLessonCatalogAsync(user.Id, level, ct);
            return Results.Ok(new
            {
                level,
                totalLessons = catalog.Count,
                lessons = catalog
            });
        });

        group.MapGet("/vocab/search", async (
            string? q,
            int? level,
            bool? onlyLearned,
            int? limit,
            HttpContext http,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            CancellationToken ct) =>
        {
            if (!TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();

            var hits = await store.SearchVocabularyAsync(
                user.Id,
                q,
                level is >= 1 and <= 6 ? level : null,
                onlyLearned == true,
                limit ?? 40,
                ct);

            return Results.Ok(new
            {
                total = hits.Count,
                items = hits.Select(h => new
                {
                    id = h.Word.Id,
                    hanzi = h.Word.Hanzi,
                    pinyin = h.Word.Pinyin,
                    meaning = h.Word.Meaning,
                    example = h.Word.Example,
                    examplePinyin = h.Word.ExamplePinyin,
                    translation = h.Word.Translation,
                    learned = h.Word.Learned,
                    level = h.Word.Level,
                    levelNum = h.LevelNum,
                    lessonPage = h.LessonPage,
                    lessonTitle = h.LessonTitle
                })
            });
        });

        group.MapPost("/profile/update", async (
            MobileProfileUpdateRequest input,
            HttpContext http,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            CancellationToken ct) =>
        {
            if (!TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();

            var (ok, msg, updated) = await store.UpdateProfileAsync(
                user.Id,
                input.FullName ?? "",
                input.Email,
                ct);
            if (!ok || updated is null)
                return Results.BadRequest(new { message = msg });

            var stats = await store.SyncAndGetUserStatsAsync(updated.Id, null, ct);
            return Results.Ok(new
            {
                message = msg,
                user = ToUserDto(updated, stats)
            });
        });

        group.MapPost("/profile/password", async (
            MobileChangePasswordRequest input,
            HttpContext http,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            CancellationToken ct) =>
        {
            if (!TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();

            var (ok, msg) = await store.ChangePasswordAsync(
                user.Id,
                input.OldPassword ?? "",
                input.NewPassword ?? "",
                ct);
            if (!ok)
                return Results.BadRequest(new { message = msg });

            return Results.Ok(new { message = msg });
        });

        group.MapPost("/progress", async (
            MobileProgressRequest input,
            HttpContext http,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            CancellationToken ct) =>
        {
            if (!TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();
            if (input.Level is < 1 or > 6 || (input.WordId <= 0 && string.IsNullOrWhiteSpace(input.Hanzi)))
                return Results.BadRequest(new { message = "Dữ liệu từ vựng không hợp lệ." });

            await store.SaveProgressAsync(user.Id, input.WordId, input.Level, input.Learned, ct, input.Hanzi);
            return Results.Ok(new { saved = true, input.WordId, input.Level, input.Learned });
        });

        group.MapPost("/activity", async (
            MobileActivityRequest input,
            HttpContext http,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            CancellationToken ct) =>
        {
            if (!TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();
            if (string.IsNullOrWhiteSpace(input.Skill))
                return Results.BadRequest(new { message = "Thiếu loại kỹ năng." });

            await store.RecordSkillActivityAsync(
                user.Id,
                input.Skill.Trim(),
                input.Correct,
                input.Total,
                input.ItemKey,
                null,
                null,
                null,
                ct);
            return Results.Ok(new { recorded = true });
        });

        group.MapPost("/chat", async (
            MobileChatRequest input,
            HttpContext http,
            IDataProtectionProvider dataProtection,
            ILoggerFactory loggerFactory,
            CancellationToken ct) =>
        {
            if (!TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();

            var prompt = (input.Prompt ?? string.Empty).Trim();
            if (string.IsNullOrWhiteSpace(prompt))
                return Results.BadRequest(new { message = "Bạn hãy nhập câu hỏi cho Trợ lý AI nhé." });

            if (prompt.Length > 800)
                prompt = prompt[..800];

            var logger = loggerFactory.CreateLogger("MobileChat");
            var history = (input.History ?? [])
                .Where(h => !string.IsNullOrWhiteSpace(h.Content))
                .TakeLast(6)
                .Select(h => new QuizApp.Models.ChatMessage
                {
                    Sender = string.Equals(h.Sender, "User", StringComparison.OrdinalIgnoreCase) ? "User" : "AI",
                    Content = h.Content!.Trim()
                })
                .ToList();

            try
            {
                string reply = await SharedChatService.SendMessageAsync(history, prompt, ct);
                logger.LogInformation("Mobile AI chat reply delivered for user={User} ({Chars} chars)", user.Username, reply.Length);
                return Results.Ok(new
                {
                    status = "ok",
                    reply,
                    timeFormatted = DateTime.Now.ToString("HH:mm")
                });
            }
            catch (ChatServiceException ex)
            {
                logger.LogWarning("Mobile AI chat warning for user={User}: {Msg}", user.Username, ex.Message);
                return Results.Ok(new
                {
                    status = "unavailable",
                    message = ex.Message
                });
            }
        });

        group.MapGet("/arena/standings", async (
            string? period,
            HttpContext http,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            CancellationToken ct) =>
        {
            if (!TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();

            string cleanPeriod = string.IsNullOrWhiteSpace(period) ? "week" : period.Trim();
            var rows = await store.GetArenaStandingsAsync(user.Id, cleanPeriod, ct);
            var me = rows.FirstOrDefault(r => r.IsMe);

            return Results.Ok(new
            {
                period = cleanPeriod,
                me = new
                {
                    rankText = me is not null ? $"#{me.Rank}" : "—",
                    points = me?.Points ?? 0,
                    matchesPlayed = me?.Attempts ?? 0,
                    accuracyText = me?.Accuracy ?? "—"
                },
                entries = rows.Select(r => new
                {
                    rank = r.Rank,
                    name = r.Name,
                    points = r.Points,
                    attempts = r.Attempts,
                    accuracy = r.Accuracy,
                    isMe = r.IsMe
                })
            });
        });

        group.MapPost("/arena/result", async (
            MobileArenaResultRequest input,
            HttpContext http,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            CancellationToken ct) =>
        {
            if (!TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();

            if (input.TotalQuestions <= 0 || input.TotalQuestions > 100)
                return Results.BadRequest(new { message = "Số câu hỏi trận đấu không hợp lệ." });

            Guid? matchGuid = Guid.TryParse(input.MatchId, out var parsed) ? parsed : Guid.NewGuid();
            if (!input.IsPractice)
            {
                await store.SaveArenaMatchAsync(
                    user.Id,
                    matchGuid,
                    input.Mode ?? "HanziToMeaning",
                    input.TotalQuestions,
                    Math.Clamp(input.CorrectCount, 0, input.TotalQuestions),
                    Math.Max(1, input.DurationSeconds),
                    ct);
            }

            var standings = await store.GetArenaStandingsAsync(user.Id, "week", ct);
            var me = standings.FirstOrDefault(r => r.IsMe);
            return Results.Ok(new
            {
                saved = !input.IsPractice,
                points = me?.Points ?? 0,
                rankText = me is not null ? $"#{me.Rank}" : "—",
                matchesPlayed = me?.Attempts ?? 0,
                accuracyText = me?.Accuracy ?? "—"
            });
        });

        group.MapPost("/pronunciation/assess", async (
            HttpContext http,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            ILoggerFactory loggerFactory,
            CancellationToken ct) =>
        {
            if (!TryAuthenticate(http, dataProtection, out var user))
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
                logger.LogWarning("Rejected mobile recording: hanzi='{Hanzi}', file={File}, len={Len}", hanzi, recording?.FileName, recording?.Length);
                return Results.BadRequest(new { message = "Thiếu chữ Hán mẫu hoặc file thu âm không hợp lệ." });
            }

            logger.LogInformation("Mobile pronunciation request: user={User}, hanzi='{Hanzi}', file='{File}' ({Bytes} bytes), sentenceMode={Sentence}",
                user.Username, hanzi, recording.FileName, recording.Length, sentenceMode);

            if (!await MobileSpeakingSlot.WaitAsync(TimeSpan.FromSeconds(8), ct))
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

                if (!TryEnsureStandardWav(rawPath, wavPath, logger, out var convertError))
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
                    bool rescued = await Task.Run(() => TryHighPassMobileRescue(wavPath, filteredPath), ct);
                    if (rescued && File.Exists(filteredPath))
                    {
                        var retryPrep = await LocalPronunciationService.Instance.PrepareAudioAsync(filteredPath, cleanedPath, ct);
                        if (retryPrep.Status is not ("no_speech" or "too_short" or "too_quiet" or "too_long" or "low_frequency_noise" or "noise_only" or "clipped"))
                        {
                            driftRemoved = true;
                            sourceWav = filteredPath;
                            prep = retryPrep;
                            logger.LogInformation("Mobile pronunciation rescued via 85Hz high-pass filter: hanzi='{Hanzi}'", hanzi);
                        }
                    }
                }

                if (prep.Status is "no_speech" or "too_short" or "too_quiet" or "too_long" or "low_frequency_noise" or "noise_only" or "clipped")
                {
                    logger.LogInformation("Mobile pronunciation prep rejected: hanzi='{Hanzi}', prepStatus={PrepStatus}", hanzi, prep.Status);
                    return Results.Ok(new
                    {
                        status = prep.Status,
                        message = DescribeStatus(prep.Status),
                        totalScore = (int?)null
                    });
                }

                bool prepared = prep.Status == "ok" && File.Exists(cleanedPath);
                string activeWav = prepared ? cleanedPath : sourceWav;
                var progress = new Progress<string>();

                // Run FunASR (Paraformer + Zipformer) in parallel with Mandarin IPA + Praat F0 (exact Desktop pipeline!)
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

                if (finalScore is null && TryEstimatePartialScore(result, out int partialEst, out int? partialLow, out int? partialHigh))
                {
                    finalScore = partialEst;
                    isEstimated = true;
                    scoreLower ??= partialLow;
                    scoreUpper ??= partialHigh;
                }

                string friendlyMessage = BuildAssessmentMessage(result, finalScore, isEstimated);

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

                logger.LogInformation("Mobile pronunciation result: hanzi='{Hanzi}', status={Status}, score={Score} (est={IsEst}), heard='{Transcript}' ({HeardPinyin})",
                    hanzi, result.Status, finalScore, isEstimated, result.PreferredTranscript, result.HeardPinyin);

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
                        initials = ToCriterionDto(result.Scores.Initials),
                        finals = ToCriterionDto(result.Scores.Finals),
                        tones = ToCriterionDto(result.Scores.Tones),
                        syllables = ToCriterionDto(result.Scores.Syllables),
                        naturalness = ToCriterionDto(result.Scores.Naturalness)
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
                        CoachNote = BuildSyllableCoachNote(s)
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
                TryDelete(rawPath);
                TryDelete(wavPath);
                TryDelete(filteredPath);
                TryDelete(cleanedPath);
                MobileSpeakingSlot.Release();
            }
        });
    }

    private static object ToUserDto(UnifiedUser u, DesktopUserStats? stats = null) => new
    {
        id = u.Id,
        username = u.Username,
        email = u.Email,
        fullName = u.FullName,
        avatarUrl = u.AvatarUrl,
        isPremium = u.IsPremium,
        wordsLearnedCount = u.WordsLearnedCount,
        listeningCount = stats?.ListeningCount ?? u.ListeningCount,
        speakingCount = stats?.SpeakingCount ?? 0,
        writingCount = stats?.WritingCount ?? u.WritingCount,
        readingCount = stats?.ReadingCount ?? u.ReadingCount,
        sentenceCount = stats?.SentenceCount ?? u.SentenceCount,
        todayWords = stats?.TodayWords ?? 0,
        todayExercises = stats?.TodayExercises ?? 0,
        streakDays = stats?.StreakDays ?? u.StreakDays,
        currentLevel = u.CurrentLevel
    };

    private static bool TryEnsureStandardWav(string inputPath, string outputWavPath, ILogger logger, out string error)
    {
        error = "";
        try
        {
            if (Path.GetExtension(inputPath).Equals(".wav", StringComparison.OrdinalIgnoreCase))
            {
                try
                {
                    using var waveReader = new WaveFileReader(inputPath);
                    if (waveReader.WaveFormat.Encoding == WaveFormatEncoding.Pcm &&
                        waveReader.WaveFormat.SampleRate == 16000 &&
                        waveReader.WaveFormat.Channels == 1 &&
                        waveReader.WaveFormat.BitsPerSample == 16)
                    {
                        // Write canonical 44-byte RIFF PCM WAV (strips iOS CoreAudio FLLR/JUNK chunks in < 1ms)
                        WaveFileWriter.CreateWaveFile(outputWavPath, waveReader);
                        return true;
                    }
                }
                catch
                {
                    // Fall through to MediaFoundationReader below
                }
            }

            using (var fs = File.OpenRead(inputPath))
            {
                if (IsPcmWave(fs))
                {
                    File.Copy(inputPath, outputWavPath, overwrite: true);
                    return true;
                }
            }

            if (!OperatingSystem.IsWindows())
            {
                error = "Máy chủ không chạy Windows nên chỉ chấp nhận định dạng WAV PCM 16-bit.";
                return false;
            }

            MediaFoundationApi.Startup();
            using var reader = new MediaFoundationReader(inputPath);
            var targetFormat = new WaveFormat(16000, 16, 1);
            using var resampler = new MediaFoundationResampler(reader, targetFormat) { ResamplerQuality = 60 };
            WaveFileWriter.CreateWaveFile(outputWavPath, resampler);
            return true;
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Failed to decode mobile audio file: {InputPath}", inputPath);
            error = "Không đọc được định dạng âm thanh từ thiết bị di động.";
            return false;
        }
    }

    private static bool IsPcmWave(Stream stream)
    {
        if (stream.Length < 44) return false;
        using var reader = new BinaryReader(stream, Encoding.ASCII, leaveOpen: true);
        bool Header(string id) => Encoding.ASCII.GetString(reader.ReadBytes(4)) == id;
        if (!Header("RIFF")) return false;
        reader.ReadUInt32();
        if (!Header("WAVE") || !Header("fmt ")) return false;
        uint fmtLen = reader.ReadUInt32();
        ushort formatTag = reader.ReadUInt16();
        ushort channels = reader.ReadUInt16();
        uint rate = reader.ReadUInt32();
        return fmtLen >= 16 && formatTag == 1 && channels is 1 or 2 && rate is >= 8000 and <= 48000;
    }

    private static object ToCriterionDto(PronunciationCriterion c) => new
    {
        c.Score,
        c.Maximum,
        c.Evaluated,
        c.Targets
    };

    private static bool TryHighPassMobileRescue(string input, string output)
    {
        try
        {
            using var reader = new WaveFileReader(input);
            var format = reader.WaveFormat;
            if (format.Encoding != WaveFormatEncoding.Pcm || format.Channels != 1 ||
                format.BitsPerSample != 16 || format.SampleRate != 16000 ||
                reader.Length < 4800 || reader.Length > 30 * format.AverageBytesPerSecond)
                return false;

            var bytes = new byte[reader.Length];
            reader.ReadExactly(bytes);
            var pcm = MemoryMarshal.Cast<byte, short>(bytes);
            var signal = new double[pcm.Length];
            for (int i = 0; i < pcm.Length; i++)
                signal[i] = pcm[i] / 32768.0;

            // Zero-phase 85Hz 2nd-order Butterworth high-pass filter (removes breath/fan rumble while preserving Mandarin F0 >= 95Hz)
            ApplyButterworthHighPass(signal, format.SampleRate, 85.0);
            Array.Reverse(signal);
            ApplyButterworthHighPass(signal, format.SampleRate, 85.0);
            Array.Reverse(signal);

            double peak = 0;
            foreach (double sample in signal)
                peak = Math.Max(peak, Math.Abs(sample));
            if (peak < 0.002) return false;

            double gain = Math.Min(6.0, 0.65 / peak);
            for (int i = 0; i < pcm.Length; i++)
            {
                double scaled = Math.Clamp(signal[i] * gain * 32768.0, -32767.0, 32767.0);
                pcm[i] = (short)Math.Round(scaled);
            }

            using var writer = new WaveFileWriter(output, format);
            writer.Write(bytes, 0, bytes.Length);
            return true;
        }
        catch
        {
            return false;
        }
    }

    private static void ApplyButterworthHighPass(double[] samples, int rate, double cutoffHz)
    {
        double k = Math.Tan(Math.PI * cutoffHz / rate);
        double scale = 1.0 / (1.0 + Math.Sqrt(2.0) * k + k * k);
        double a1 = 2.0 * (k * k - 1.0) * scale;
        double a2 = (1.0 - Math.Sqrt(2.0) * k + k * k) * scale;
        double x1 = samples[0], x2 = x1, y1 = 0, y2 = 0;
        for (int i = 0; i < samples.Length; i++)
        {
            double x = samples[i];
            double y = scale * (x - 2.0 * x1 + x2) - a1 * y1 - a2 * y2;
            samples[i] = y;
            x2 = x1;
            x1 = x;
            y2 = y1;
            y1 = y;
        }
    }

    private static bool TryEstimatePartialScore(PronunciationAssessment result, out int estimated, out int? lowerBound, out int? upperBound)
    {
        estimated = 0;
        lowerBound = null;
        upperBound = null;

        if (result.ScoreLower is int sLow && result.ScoreUpper is int sHigh)
        {
            estimated = (sLow + sHigh + 1) / 2;
            lowerBound = sLow;
            upperBound = sHigh;
            return true;
        }

        if (result.Status is not ("ok" or "model_disagreement") || result.Scores is not PronunciationScores scores)
            return false;

        var targetRows = (result.Syllables ?? [])
            .Where(r => r.Hanzi is not null)
            .ToArray();
        if (targetRows.Length == 0)
            return false;

        int recognizedRows = targetRows.Count(r =>
            r.Outcome is "match" or "tone_mismatch" or "tone_uncertain" or "syllable_mismatch");
        if (recognizedRows == 0 || recognizedRows * 2 < targetRows.Length)
            return false;

        var applicable = new[]
        {
            (Criterion: scores.Initials, IsTone: false),
            (Criterion: scores.Finals, IsTone: false),
            (Criterion: scores.Tones, IsTone: true),
            (Criterion: scores.Syllables, IsTone: false),
            (Criterion: scores.Naturalness, IsTone: false)
        }.Where(x => x.Criterion.Targets > 0).ToArray();

        int totalMax = applicable.Sum(x => x.Criterion.Maximum);
        int scoredMax = applicable.Where(x => x.Criterion.Score.HasValue).Sum(x => x.Criterion.Maximum);
        if (totalMax <= 0 || scoredMax * 2 < totalMax)
            return false;

        int toneEligibleUnmeasured = targetRows.Count(r => r.Outcome == "tone_uncertain");
        double lowPoints = 0;
        double highPoints = 0;

        foreach (var (c, isTone) in applicable)
        {
            if (c.Score is int cScore && c.Evaluated >= c.Targets)
            {
                lowPoints += cScore;
                highPoints += cScore;
            }
            else if (c.Score is int partialScore && c.Evaluated > 0 && c.Targets > 0)
            {
                double knownRatio = (double)c.Evaluated / c.Targets;
                int unmeasured = Math.Max(0, c.Targets - c.Evaluated);
                int optimisticUnmeasured = isTone ? Math.Min(unmeasured, toneEligibleUnmeasured) : unmeasured;
                double measuredPoints = partialScore * knownRatio;
                lowPoints += measuredPoints;
                highPoints += measuredPoints + c.Maximum * ((double)optimisticUnmeasured / c.Targets);
            }
            else if (c.Targets > 0)
            {
                int optimisticUnmeasured = isTone ? Math.Min(c.Targets, toneEligibleUnmeasured) : c.Targets;
                highPoints += c.Maximum * ((double)optimisticUnmeasured / c.Targets);
            }
        }

        int low = Math.Clamp((int)Math.Round(100.0 * lowPoints / totalMax) - result.ExtraPenalty, 0, 100);
        int high = Math.Clamp((int)Math.Round(100.0 * highPoints / totalMax) - result.ExtraPenalty, low, 100);

        bool hasToneMismatch = result.ToneCap || targetRows.Any(r =>
            r.Outcome == "tone_mismatch" || r.ToneFeedback is "different" or "partial");
        if (hasToneMismatch)
        {
            low = Math.Min(low, 69);
            high = Math.Min(high, 69);
        }

        lowerBound = low;
        upperBound = high;
        estimated = (low + high + 1) / 2;
        return true;
    }

    private static string BuildAssessmentMessage(PronunciationAssessment result, int? finalScore, bool isEstimated)
    {
        var rows = result.Syllables ?? [];
        bool hasSyllableMismatch = rows.Any(s => s.Outcome is "syllable_mismatch" or "missing");
        bool hasToneMismatch = result.ToneCap || rows.Any(s =>
            s.Outcome == "tone_mismatch" || s.ToneFeedback is "different" or "partial");

        if (finalScore is int score)
        {
            if (hasSyllableMismatch)
                return "Một số âm tiết chưa khớp mẫu. Xem chỉ dẫn từng chữ bên dưới để chỉnh lại.";
            if (hasToneMismatch)
                return "Âm tiết đã đúng nhưng thanh điệu cần chỉnh lại (xem chỉ dẫn bên dưới).";
            if (isEstimated)
                return "Phát âm khá rõ! Một âm ngắn/thanh nhẹ được ước tính điểm thanh điệu.";
            if (score >= 85)
                return "Phát âm rất chuẩn và rõ thanh điệu!";
            if (score >= 70)
                return "Phát âm khá tốt! Hãy nghe lại để trau chuốt độ tự nhiên.";
            return "Hãy bấm Nghe mẫu rồi đọc chậm, rõ từng âm hơn nhé.";
        }

        if (result.Status is "ok" or "model_disagreement" && result.Scores is PronunciationScores partial)
        {
            var missing = new[]
            {
                partial.Initials.Targets > 0 && (partial.Initials.Score is null || partial.Initials.Evaluated < partial.Initials.Targets) ? "phụ âm đầu" : null,
                partial.Finals.Targets > 0 && (partial.Finals.Score is null || partial.Finals.Evaluated < partial.Finals.Targets) ? "phần vần" : null,
                partial.Tones.Targets > 0 && (partial.Tones.Score is null || partial.Tones.Evaluated < partial.Tones.Targets) ? "thanh điệu" : null
            }.OfType<string>().ToArray();

            if (missing.Length > 0)
                return $"Chưa đo đủ dữ liệu về {string.Join(", ", missing)}. Hãy đọc rõ và đều giọng hơn.";
        }

        return DescribeStatus(result.Status);
    }

    private static string BuildSyllableCoachNote(PronunciationSyllable s)
    {
        if (s.Outcome == "match") return string.Empty;
        string label = string.IsNullOrWhiteSpace(s.Hanzi)
            ? (s.Pinyin ?? "Âm này")
            : (string.IsNullOrWhiteSpace(s.Pinyin) ? s.Hanzi : $"{s.Hanzi} ({s.Pinyin})");

        int expectedTone = DetectExpectedTone(s.Pinyin);
        return s.Outcome switch
        {
            "tone_mismatch" when s.Tone is int actual && actual != expectedTone =>
                $"Âm {s.Hanzi ?? label} đọc giống {FormatToneName(actual)}, cần {FormatToneAdvice(expectedTone)} ({s.Pinyin}).",
            "tone_mismatch" =>
                $"Âm {label}: cần {FormatToneAdvice(expectedTone)}.",
            "tone_uncertain" when expectedTone == 5 =>
                $"Âm {label} là thanh nhẹ: hãy đọc ngắn, nhẹ và hạ nhỏ giọng hơn chữ đứng trước.",
            "tone_uncertain" =>
                $"Âm {label}: chưa đo rõ đường cao độ, hãy kéo rõ nguyên âm để giữ {FormatToneName(expectedTone)}.",
            "syllable_mismatch" when !string.IsNullOrWhiteSpace(s.SegmentFeedback) =>
                $"Âm {label}: {s.SegmentFeedback}.",
            "syllable_mismatch" =>
                $"Âm {label}: phụ âm đầu hoặc phần vần chưa khớp mẫu.",
            "missing" =>
                $"Chưa nghe rõ âm {label} trong bản thu.",
            "extra" =>
                "Phát hiện âm đọc thừa ngoài nội dung thẻ.",
            _ =>
                $"Âm {label}: tín hiệu chưa thật rõ, hãy nghe mẫu rồi đọc chậm lại."
        };
    }

    private static int DetectExpectedTone(string? pinyin)
    {
        if (string.IsNullOrWhiteSpace(pinyin)) return 5;
        foreach (char ch in pinyin)
        {
            if ("āēīōūǖĀĒĪŌŪǕ".Contains(ch)) return 1;
            if ("áéíóúǘÁÉÍÓÚǗ".Contains(ch)) return 2;
            if ("ǎěǐǒǔǚǍĚǏǑǓǙ".Contains(ch)) return 3;
            if ("àèìòùǜÀÈÌÒÙǛ".Contains(ch)) return 4;
        }
        char last = pinyin.Trim()[^1];
        return last is >= '1' and <= '5' ? last - '0' : 5;
    }

    private static string FormatToneName(int tone) => tone == 5 ? "thanh nhẹ" : $"thanh {tone}";

    private static string FormatToneAdvice(int tone) => tone switch
    {
        1 => "giữ giọng cao đều thanh 1",
        2 => "đưa giọng đi lên rõ thanh 2",
        3 => "hạ thấp giọng tự nhiên thanh 3",
        4 => "nhấn dứt khoát từ cao xuống thấp thanh 4",
        _ => "đọc ngắn và nhẹ ở thanh nhẹ"
    };

    private static string DescribeStatus(string status) => status switch
    {
        "ok" => "Chưa đủ tín hiệu thanh điệu để chấm trọn vẹn, hãy đọc rõ và đều giọng hơn.",
        "model_disagreement" => "Nhận dạng âm vị chưa thống nhất rõ, hãy đọc lại rõ ràng hơn.",
        "ipa_uncertain" => "Chưa tách rõ âm tiết hoặc thanh điệu. Hãy đọc chậm bằng giọng tự nhiên.",
        "no_speech" or "too_short" => "Bản thu quá ngắn hoặc chưa có tiếng nói.",
        "too_quiet" or "noise_only" => "Giọng đọc quá nhỏ hoặc tiếng ồn nền lớn. Hãy đưa mic gần hơn.",
        "low_frequency_noise" => "Có tiếng ù trầm lấn át giọng nói. Hãy thu lại ở nơi yên tĩnh hơn.",
        "clipped" => "Âm lượng bị rè/vỡ tiếng. Hãy để điện thoại cách miệng khoảng 15–20 cm.",
        "too_long" => "Bản thu dài quá 30 giây.",
        "timeout" => "Bộ chấm phản hồi quá lâu, vui lòng thử lại với bản thu ngắn hơn.",
        "not_installed" => "Bộ chấm phát âm AI trên máy chủ hiện chưa sẵn sàng.",
        _ => "Chưa đủ tín hiệu rõ để tính tổng điểm, hãy thử thu âm lại."
    };

    private static int CalculateStreak(IReadOnlyList<DateOnly> days)
    {
        if (days.Count == 0) return 0;
        var set = days.ToHashSet();
        var cursor = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7));
        if (!set.Contains(cursor))
            cursor = cursor.AddDays(-1);

        int streak = 0;
        while (set.Contains(cursor))
        {
            streak++;
            cursor = cursor.AddDays(-1);
        }
        return streak;
    }

    private static string IssueToken(IDataProtectionProvider provider, int userId, string username)
    {
        var protector = provider.CreateProtector(TokenPurpose);
        var payload = JsonSerializer.Serialize(new MobileTokenPayload(userId, username, DateTimeOffset.UtcNow.Add(TokenLifetime)));
        var protectedBytes = Encoding.UTF8.GetBytes(protector.Protect(payload));
        return Convert.ToBase64String(protectedBytes);
    }

    private static bool TryAuthenticate(HttpContext http, IDataProtectionProvider provider, out MobileUser user)
    {
        user = default!;
        var header = http.Request.Headers.Authorization.ToString();
        if (!header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            return false;

        var rawToken = header["Bearer ".Length..].Trim();
        if (string.IsNullOrEmpty(rawToken))
            return false;

        try
        {
            var protectedString = Encoding.UTF8.GetString(Convert.FromBase64String(rawToken));
            var protector = provider.CreateProtector(TokenPurpose);
            var json = protector.Unprotect(protectedString);
            var payload = JsonSerializer.Deserialize<MobileTokenPayload>(json);
            if (payload is null || payload.ExpiresAtUtc <= DateTimeOffset.UtcNow || payload.UserId <= 0)
                return false;

            user = new MobileUser(payload.UserId, payload.Username);
            return true;
        }
        catch
        {
            return false;
        }
    }

    private static void TryDelete(string path)
    {
        try { if (File.Exists(path)) File.Delete(path); } catch { }
    }

    private sealed record MobileTokenPayload(int UserId, string Username, DateTimeOffset ExpiresAtUtc);
    private sealed record MobileUser(int Id, string Username);
}

public sealed record MobileAuthRequest(string? Username, string? Password);
public sealed record MobileRegisterRequest(string? Username, string? Email, string? FullName, string? Password);
public sealed record MobileProgressRequest(int WordId, int Level, bool Learned, string? Hanzi = null);
public sealed record MobileActivityRequest(string? Skill, int? Correct, int? Total, string? ItemKey);
public sealed record MobileChatTurnDto(string? Sender, string? Content);
public sealed record MobileChatRequest(string? Prompt, List<MobileChatTurnDto>? History);
public sealed record MobileArenaResultRequest(
    string? MatchId,
    string? Level,
    string? Mode,
    int TotalQuestions,
    int CorrectCount,
    int DurationSeconds,
    bool IsPractice);
public sealed record MobileProfileUpdateRequest(string? FullName, string? Email);
public sealed record MobileChangePasswordRequest(string? OldPassword, string? NewPassword);
