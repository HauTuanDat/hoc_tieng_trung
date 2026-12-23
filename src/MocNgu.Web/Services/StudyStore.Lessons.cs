using System.Collections.Concurrent;
using System.Data;
using System.Globalization;
using System.Text;
using Microsoft.Data.SqlClient;

namespace MocNgu.Web;

public sealed partial class StudyStore
{
    private static readonly ConcurrentDictionary<int, DesktopLevelTemplate> SharedTemplateCache = new();
    private static readonly SemaphoreSlim TemplateBuildLock = new(1, 1);
    private static readonly TimeSpan TemplateCacheTtl = TimeSpan.FromMinutes(15);

    public async Task<Lesson> GetLessonAsync(int userId, int level, int page, CancellationToken token)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(token);

        var (mergedWords, lessons) = await LoadDesktopLevelAsync(connection, userId, level, token);
        int total = mergedWords.Count;
        int learnedInLevel = mergedWords.Count(w => w.Learned);
        int lastPage = Math.Max(1, lessons.Length);
        page = Math.Clamp(page, 1, lastPage);

        // Exact match with Desktop DashboardViewModel.BuildStudy: first lesson with an unpracticed word
        int activeIdx = Array.FindIndex(lessons, l => l.Words.Any(w => !w.Learned));
        if (activeIdx < 0) activeIdx = Math.Max(0, lessons.Length - 1);

        var activeLesson = lessons.Length > 0 ? lessons[activeIdx] : new DesktopBuiltLesson("Bài 1", []);
        var selectedLesson = lessons.Length > 0 ? lessons[page - 1] : activeLesson;

        return new Lesson(
            Level: level,
            Page: page,
            Total: total,
            Words: selectedLesson.Words,
            LearnedInLevel: learnedInLevel,
            ExplicitLastPage: lastPage,
            Title: selectedLesson.Title,
            ActiveLessonPage: activeIdx + 1,
            ActiveLessonTitle: activeLesson.Title,
            ActiveLessonLearned: activeLesson.Words.Count(w => w.Learned),
            ActiveLessonTotal: activeLesson.Words.Length);
    }

    public async Task<IReadOnlyList<LessonCatalogEntry>> GetLessonCatalogAsync(int userId, int level, CancellationToken token)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(token);

        var (_, lessons) = await LoadDesktopLevelAsync(connection, userId, level, token);
        return lessons
            .Select((l, idx) => new LessonCatalogEntry(
                Page: idx + 1,
                Title: l.Title,
                TotalWords: l.Words.Length,
                LearnedWords: l.Words.Count(w => w.Learned)))
            .ToArray();
    }

    private static async Task<(List<Word> MergedWords, DesktopBuiltLesson[] Lessons)> LoadDesktopLevelAsync(
        SqlConnection connection, int userId, int level, CancellationToken token)
    {
        var (legacyLevel, hsk30Level) = DesktopLessonBuilder.ResolveDbLevels(level);

        bool hasCustomWords;
        using (var customCheckCmd = new SqlCommand("""
            SELECT TOP (1) 1
            FROM dbo.ChineseVocabularies
            WHERE OwnerUserId = @UserId AND Level IN (@LegacyLevel, @Hsk30Level);
            """, connection))
        {
            customCheckCmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
            customCheckCmd.Parameters.Add("@LegacyLevel", SqlDbType.NVarChar, 40).Value = legacyLevel;
            customCheckCmd.Parameters.Add("@Hsk30Level", SqlDbType.NVarChar, 40).Value = hsk30Level;
            hasCustomWords = await customCheckCmd.ExecuteScalarAsync(token) is not null;
        }

        if (!hasCustomWords)
        {
            var template = await GetOrBuildSharedTemplateAsync(connection, level, legacyLevel, hsk30Level, token);

            var progressByVocabId = new Dictionary<int, (bool IsMastered, int PracticeCount, DateTime? LastPracticed)>();
            using (var progCmd = new SqlCommand("""
                SELECT p.VocabId, p.IsMastered, p.PracticeCount, p.LastPracticed
                FROM dbo.UserWordProgress p
                JOIN dbo.ChineseVocabularies v ON v.Id = p.VocabId
                WHERE p.UserId = @UserId
                  AND v.Level IN (@LegacyLevel, @Hsk30Level);
                """, connection))
            {
                progCmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
                progCmd.Parameters.Add("@LegacyLevel", SqlDbType.NVarChar, 40).Value = legacyLevel;
                progCmd.Parameters.Add("@Hsk30Level", SqlDbType.NVarChar, 40).Value = hsk30Level;

                await using var progReader = await progCmd.ExecuteReaderAsync(token);
                while (await progReader.ReadAsync(token))
                {
                    progressByVocabId[progReader.GetInt32(0)] = (
                        progReader.GetBoolean(1),
                        progReader.GetInt32(2),
                        progReader.IsDBNull(3) ? null : progReader.GetDateTime(3));
                }
            }

            if (progressByVocabId.Count == 0)
            {
                return (template.BaseWords.ToList(), template.BaseLessons);
            }

            Word OverlayProgress(Word w)
            {
                if (!template.SiblingIdsByPrimaryId.TryGetValue(w.Id, out var siblings))
                    siblings = [w.Id];

                bool learned = false;
                int maxPractice = 0;
                DateTime? latest = null;
                foreach (int sid in siblings)
                {
                    if (progressByVocabId.TryGetValue(sid, out var st))
                    {
                        if (st.IsMastered || st.PracticeCount > 0) learned = true;
                        if (st.PracticeCount > maxPractice) maxPractice = st.PracticeCount;
                        if (st.LastPracticed.HasValue && (!latest.HasValue || st.LastPracticed > latest))
                            latest = st.LastPracticed;
                    }
                }

                return (learned || maxPractice > 0 || latest.HasValue)
                    ? w with { Learned = learned, PracticeCount = maxPractice, LastPracticed = latest }
                    : w;
            }

            var overlaidLessons = template.BaseLessons
                .Select(l => new DesktopBuiltLesson(l.Title, l.Words.Select(OverlayProgress).ToArray()))
                .ToArray();
            var overlaidWords = overlaidLessons.SelectMany(l => l.Words).ToList();
            return (overlaidWords, overlaidLessons);
        }

        return await LoadDesktopLevelUncachedAsync(connection, userId, level, legacyLevel, hsk30Level, token);
    }

    private static async Task<DesktopLevelTemplate> GetOrBuildSharedTemplateAsync(
        SqlConnection connection, int level, string legacyLevel, string hsk30Level, CancellationToken token)
    {
        if (SharedTemplateCache.TryGetValue(level, out var cached) &&
            DateTime.UtcNow - cached.CachedAtUtc < TemplateCacheTtl)
        {
            return cached;
        }

        await TemplateBuildLock.WaitAsync(token);
        try
        {
            if (SharedTemplateCache.TryGetValue(level, out cached) &&
                DateTime.UtcNow - cached.CachedAtUtc < TemplateCacheTtl)
            {
                return cached;
            }

            using var cmd = new SqlCommand("""
                SELECT v.Id, v.Level, v.OrderNumber, v.Word, v.Pinyin, v.Meaning,
                       v.ExampleHanzi, v.ExamplePinyin, v.ExampleMeaning
                FROM dbo.ChineseVocabularies v
                WHERE v.Level IN (@LegacyLevel, @Hsk30Level)
                  AND v.OwnerUserId IS NULL
                ORDER BY v.Level ASC, v.OrderNumber ASC, v.Id ASC;
                """, connection);
            cmd.Parameters.Add("@LegacyLevel", SqlDbType.NVarChar, 40).Value = legacyLevel;
            cmd.Parameters.Add("@Hsk30Level", SqlDbType.NVarChar, 40).Value = hsk30Level;

            var baseRows = new List<DesktopRawRow>(600);
            await using (var reader = await cmd.ExecuteReaderAsync(token))
            {
                while (await reader.ReadAsync(token))
                {
                    baseRows.Add(new DesktopRawRow(
                        Id: reader.GetInt32(0),
                        DbLevel: reader.GetString(1),
                        OrderNumber: reader.GetInt32(2),
                        RawWord: reader.GetString(3),
                        Pinyin: reader.GetString(4),
                        RawMeaning: reader.GetString(5),
                        ExampleHanzi: reader.IsDBNull(6) ? null : reader.GetString(6),
                        ExamplePinyin: reader.IsDBNull(7) ? null : reader.GetString(7),
                        ExampleMeaning: reader.IsDBNull(8) ? null : reader.GetString(8),
                        IsMastered: false,
                        PracticeCount: 0,
                        LastPracticed: null));
                }
            }

            var built = DesktopLessonBuilder.BuildTemplate(level, baseRows);
            SharedTemplateCache[level] = built;
            return built;
        }
        finally
        {
            TemplateBuildLock.Release();
        }
    }

    private static async Task<(List<Word> MergedWords, DesktopBuiltLesson[] Lessons)> LoadDesktopLevelUncachedAsync(
        SqlConnection connection, int userId, int level, string legacyLevel, string hsk30Level, CancellationToken token)
    {
        using var command = new SqlCommand("""
            SELECT v.Id, v.Level, v.OrderNumber, v.Word, v.Pinyin, v.Meaning,
                   v.ExampleHanzi, v.ExamplePinyin, v.ExampleMeaning,
                   ISNULL(p.IsMastered, CONVERT(bit, 0)) AS IsMastered,
                   ISNULL(p.PracticeCount, 0) AS PracticeCount,
                   p.LastPracticed
            FROM dbo.ChineseVocabularies v
            LEFT JOIN dbo.UserWordProgress p ON p.UserId = @UserId AND p.VocabId = v.Id
            WHERE v.Level IN (@LegacyLevel, @Hsk30Level)
              AND (v.OwnerUserId IS NULL OR v.OwnerUserId = @UserId)
            ORDER BY v.Level ASC, v.OrderNumber ASC, v.Id ASC;
            """, connection);
        command.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
        command.Parameters.Add("@LegacyLevel", SqlDbType.NVarChar, 40).Value = legacyLevel;
        command.Parameters.Add("@Hsk30Level", SqlDbType.NVarChar, 40).Value = hsk30Level;

        var rawRows = new List<DesktopRawRow>(600);
        await using (var reader = await command.ExecuteReaderAsync(token))
        {
            while (await reader.ReadAsync(token))
            {
                rawRows.Add(new DesktopRawRow(
                    Id: reader.GetInt32(0),
                    DbLevel: reader.GetString(1),
                    OrderNumber: reader.GetInt32(2),
                    RawWord: reader.GetString(3),
                    Pinyin: reader.GetString(4),
                    RawMeaning: reader.GetString(5),
                    ExampleHanzi: reader.IsDBNull(6) ? null : reader.GetString(6),
                    ExamplePinyin: reader.IsDBNull(7) ? null : reader.GetString(7),
                    ExampleMeaning: reader.IsDBNull(8) ? null : reader.GetString(8),
                    IsMastered: reader.GetBoolean(9),
                    PracticeCount: reader.GetInt32(10),
                    LastPracticed: reader.IsDBNull(11) ? null : reader.GetDateTime(11)));
            }
        }

        return DesktopLessonBuilder.BuildLevel(level, rawRows);
    }

    public async Task SaveProgressAsync(int userId, int wordId, int level, bool learned, CancellationToken token, string? hanzi = null)
    {
        var (legacyLevel, hsk30Level) = DesktopLessonBuilder.ResolveDbLevels(level);
        bool isHskLevel = level is >= 1 and <= 6;
        string cleanHanzi = string.IsNullOrWhiteSpace(hanzi) ? string.Empty : HskVietnameseDictionary.CleanWord(hanzi);

        await using var connection = CreateConnection();
        await connection.OpenAsync(token);

        using var command = new SqlCommand("""
            SET XACT_ABORT ON;
            BEGIN TRANSACTION;

            DECLARE @CleanTarget nvarchar(100) = NULLIF(@ExplicitHanzi, N'');
            IF @CleanTarget IS NULL
            BEGIN
                SELECT @CleanTarget = CASE
                    WHEN Word LIKE N'%[0-9]' THEN LEFT(Word, LEN(Word) - 1)
                    ELSE Word END
                FROM dbo.ChineseVocabularies
                WHERE Id = @WordId AND (OwnerUserId IS NULL OR OwnerUserId = @UserId);
            END

            IF @CleanTarget IS NOT NULL
            BEGIN
                IF @Learned = 1
                BEGIN
                    MERGE dbo.UserWordProgress WITH (HOLDLOCK) AS target
                    USING (
                        SELECT Id FROM dbo.ChineseVocabularies
                        WHERE Level IN (@LegacyLevel, @Hsk30Level)
                          AND (OwnerUserId IS NULL OR OwnerUserId = @UserId)
                          AND (CASE WHEN Word LIKE N'%[0-9]' THEN LEFT(Word, LEN(Word) - 1) ELSE Word END) = @CleanTarget
                    ) AS source ON target.VocabId = source.Id AND target.UserId = @UserId
                    WHEN MATCHED THEN UPDATE SET
                        IsMastered = 1,
                        PracticeCount = CASE WHEN target.PracticeCount = 0 THEN 1 ELSE target.PracticeCount + 1 END,
                        LastPracticed = GETDATE()
                    WHEN NOT MATCHED THEN
                        INSERT (UserId, VocabId, IsMastered, PracticeCount, LastPracticed)
                        VALUES (@UserId, source.Id, 1, 1, GETDATE());
                END
                ELSE
                BEGIN
                    DELETE p
                    FROM dbo.UserWordProgress p
                    JOIN dbo.ChineseVocabularies v ON v.Id = p.VocabId
                    WHERE p.UserId = @UserId
                      AND v.Level IN (@LegacyLevel, @Hsk30Level)
                      AND (v.OwnerUserId IS NULL OR v.OwnerUserId = @UserId)
                      AND (CASE WHEN v.Word LIKE N'%[0-9]' THEN LEFT(v.Word, LEN(v.Word) - 1) ELSE v.Word END) = @CleanTarget;
                END
            END

            IF @Learned = 1
            BEGIN
                INSERT dbo.UserStudyEvents (UserId, Skill, Correct, Total, ItemKey, CompletedAt)
                SELECT @UserId, N'Vocabulary', 1, 1, @ItemKey, GETDATE()
                WHERE NOT EXISTS (
                    SELECT 1 FROM dbo.UserStudyEvents WITH (UPDLOCK, HOLDLOCK)
                    WHERE UserId = @UserId AND Skill = N'Vocabulary' AND ItemKey = @ItemKey
                );
            END

            IF @IsHskLevel = 1
            BEGIN
                UPDATE dbo.Users SET CurrentLevel = @LegacyLevel WHERE Id = @UserId;
            END

            COMMIT;
            """, connection);
        command.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
        command.Parameters.Add("@WordId", SqlDbType.Int).Value = wordId;
        command.Parameters.Add("@ExplicitHanzi", SqlDbType.NVarChar, 100).Value = cleanHanzi;
        command.Parameters.Add("@Learned", SqlDbType.Bit).Value = learned;
        command.Parameters.Add("@IsHskLevel", SqlDbType.Bit).Value = isHskLevel;
        command.Parameters.Add("@LegacyLevel", SqlDbType.NVarChar, 40).Value = legacyLevel;
        command.Parameters.Add("@Hsk30Level", SqlDbType.NVarChar, 40).Value = hsk30Level;
        string itemIdentity = cleanHanzi.Length > 0 ? cleanHanzi : wordId.ToString();
        command.Parameters.Add("@ItemKey", SqlDbType.NVarChar, 128).Value = $"vocab:{itemIdentity}:{DateTime.Now:yyyyMMdd}";
        await command.ExecuteNonQueryAsync(token);

        int totalLearned = 0;
        foreach (int lv in new[] { 1, 2, 3, 4, 5, 6, 101, 102, 103 })
        {
            var (merged, _) = await LoadDesktopLevelAsync(connection, userId, lv, token);
            totalLearned += merged.Count(w => w.Learned);
        }
        await SyncAndGetUserStatsInternalAsync(connection, userId, totalLearned, token);
    }

    public async Task<IReadOnlyList<VocabSearchHit>> SearchVocabularyAsync(
        int userId, string? query, int? levelFilter, bool onlyLearned, int limit, CancellationToken token)
    {
        int maxResults = Math.Clamp(limit, 1, 80);
        string rawQuery = (query ?? "").Trim();
        string foldedQuery = FoldSearchText(rawQuery);
        string compactQuery = foldedQuery.Replace(" ", "");

        if (rawQuery.Length == 0 && !onlyLearned)
            return [];

        int[] levelsToScan = levelFilter is not null && DesktopLessonBuilder.IsValidCourseLevel(levelFilter.Value)
            ? [levelFilter.Value]
            : [1, 2, 3, 4, 5, 6, 101, 102, 103];

        await using var connection = CreateConnection();
        await connection.OpenAsync(token);

        var scoredHits = new List<(int Score, VocabSearchHit Hit)>();

        foreach (int lv in levelsToScan)
        {
            var (_, lessons) = await LoadDesktopLevelAsync(connection, userId, lv, token);
            for (int pageIdx = 0; pageIdx < lessons.Length; pageIdx++)
            {
                var lesson = lessons[pageIdx];
                foreach (var w in lesson.Words)
                {
                    if (onlyLearned && !w.Learned) continue;

                    if (rawQuery.Length == 0)
                    {
                        scoredHits.Add((w.Learned ? 50 : 10, new VocabSearchHit(w, lv, pageIdx + 1, lesson.Title)));
                        continue;
                    }

                    int rankScore = ScoreVocabMatch(w, rawQuery, foldedQuery, compactQuery);
                    if (rankScore > 0)
                    {
                        scoredHits.Add((rankScore, new VocabSearchHit(w, lv, pageIdx + 1, lesson.Title)));
                    }
                }
            }
        }

        return scoredHits
            .OrderByDescending(x => x.Score)
            .ThenBy(x => x.Hit.LevelNum)
            .ThenBy(x => x.Hit.LessonPage)
            .Take(maxResults)
            .Select(x => x.Hit)
            .ToArray();
    }

    private static int ScoreVocabMatch(Word w, string rawQuery, string foldedQuery, string compactQuery)
    {
        if (string.Equals(w.Hanzi, rawQuery, StringComparison.Ordinal))
            return 1000;
        if (w.Hanzi.StartsWith(rawQuery, StringComparison.Ordinal))
            return 850;
        if (w.Hanzi.Contains(rawQuery, StringComparison.Ordinal))
            return 720;

        string foldedPinyin = FoldSearchText(w.Pinyin);
        string compactPinyin = foldedPinyin.Replace(" ", "");
        if (compactQuery.Length > 0)
        {
            if (compactPinyin == compactQuery || foldedPinyin == foldedQuery)
                return 900;
            if (compactPinyin.StartsWith(compactQuery, StringComparison.Ordinal))
                return 700;
        }

        string foldedMeaning = FoldSearchText(w.Meaning);
        if (foldedQuery.Length > 0)
        {
            if (foldedMeaning == foldedQuery)
                return 880;
            if (foldedMeaning.StartsWith(foldedQuery, StringComparison.Ordinal))
                return 660;
            if (foldedMeaning.Contains(foldedQuery, StringComparison.Ordinal))
                return 540;
        }

        if (compactQuery.Length >= 2 && compactPinyin.Contains(compactQuery, StringComparison.Ordinal))
            return 450;

        return 0;
    }

    private static string FoldSearchText(string? input)
    {
        if (string.IsNullOrWhiteSpace(input)) return string.Empty;
        string normalized = input.Trim().Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(normalized.Length);
        foreach (char c in normalized)
        {
            var cat = CharUnicodeInfo.GetUnicodeCategory(c);
            if (cat == UnicodeCategory.NonSpacingMark) continue;
            char mapped = c switch
            {
                'đ' or 'Đ' => 'd',
                'ü' or 'Ü' => 'u',
                _ => char.ToLowerInvariant(c)
            };
            sb.Append(mapped);
        }
        return sb.ToString().Normalize(NormalizationForm.FormC);
    }
}
