using Microsoft.AspNetCore.DataProtection;
using QuizApp.Services;

namespace MocNgu.Web;

internal static class MobileStudyAndChatEndpoints
{
    private static readonly ChatService SharedChatService = new();

    internal static void MapStudyAndChatEndpoints(this RouteGroupBuilder group, bool useDemo)
    {
        group.MapGet("/dashboard", async (
            HttpContext http,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            CancellationToken ct) =>
        {
            if (!MobileAuthHelper.TryAuthenticate(http, dataProtection, out var tokenUser))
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
                    ? MobileAuthHelper.ToUserDto(dbUser with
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
            if (!MobileAuthHelper.TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();
            if (!DesktopLessonBuilder.IsValidCourseLevel(level))
                return Results.BadRequest(new { message = "Cấp độ khóa học phải từ 1–6 (HSK) hoặc 101–103 (Chuyên ngành)." });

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
            if (!MobileAuthHelper.TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();
            if (!DesktopLessonBuilder.IsValidCourseLevel(level))
                return Results.BadRequest(new { message = "Cấp độ khóa học phải từ 1–6 (HSK) hoặc 101–103 (Chuyên ngành)." });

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
            if (!MobileAuthHelper.TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();

            var hits = await store.SearchVocabularyAsync(
                user.Id,
                q,
                level is not null && DesktopLessonBuilder.IsValidCourseLevel(level.Value) ? level : null,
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

        group.MapPost("/progress", async (
            MobileProgressRequest input,
            HttpContext http,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            CancellationToken ct) =>
        {
            if (!MobileAuthHelper.TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();
            if (!DesktopLessonBuilder.IsValidCourseLevel(input.Level) || (input.WordId <= 0 && string.IsNullOrWhiteSpace(input.Hanzi)))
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
            if (!MobileAuthHelper.TryAuthenticate(http, dataProtection, out var user))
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
            if (!MobileAuthHelper.TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();

            var prompt = (input.Prompt ?? string.Empty).Trim();
            if (string.IsNullOrWhiteSpace(prompt))
                return Results.BadRequest(new { message = "Bạn hãy nhập câu hỏi cho Trợ lý AI nhé." });

            if (prompt.Length > 4000)
                return Results.BadRequest(new { message = "Nội dung quá dài. Vui lòng chia thành đoạn nhỏ hơn." });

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
                logger.LogInformation("Mobile chat reply delivered");
                return Results.Ok(new
                {
                    status = "ok",
                    reply,
                    timeFormatted = DateTime.Now.ToString("HH:mm")
                });
            }
            catch (ChatServiceException ex)
            {
                logger.LogWarning("Mobile chat unavailable");
                return Results.Ok(new
                {
                    status = "unavailable",
                    message = ex.Message
                });
            }
        });
    }
}
