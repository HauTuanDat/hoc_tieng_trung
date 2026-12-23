using System.Data;
using System.IO;
using System.Text;
using ExcelDataReader;
using Microsoft.Data.SqlClient;
using QuizApp.Models;

namespace QuizApp.Services;

public class HskService : IHskService
{
    private readonly IDatabaseService _databaseService;
    private readonly LearningProgressStore _progress;
    private readonly int _userId;

    private const string ScopedVocabulary = """
        (SELECT v.Id, v.Level, v.OrderNumber, v.Word, v.Pinyin, v.Meaning, v.ExampleHanzi,
            v.ExamplePinyin, v.ExampleMeaning, ISNULL(p.IsMastered, CONVERT(bit, 0)) AS IsMastered,
            ISNULL(p.PracticeCount, 0) AS PracticeCount, p.LastPracticed, v.CreatedAt
        FROM dbo.ChineseVocabularies v
        LEFT JOIN dbo.UserWordProgress p ON p.VocabId = v.Id AND p.UserId = @UserId
        WHERE v.Level <> N'Cá nhân' OR v.OwnerUserId = @UserId) AS vocabulary
        """;

    public HskService(IDatabaseService databaseService, int userId = 0)
    {
        _databaseService = databaseService;
        _userId = userId;
        _progress = new LearningProgressStore(databaseService, userId);
        Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
    }

    public async Task<int> GetTotalVocabCountAsync()
    {
        try
        {
            await using var conn = await _progress.OpenAsync();
            string sql = $"SELECT COUNT(*) FROM {ScopedVocabulary}";
            await using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = _userId;
            return Convert.ToInt32(await cmd.ExecuteScalarAsync());
        }
        catch
        {
            return 0;
        }
    }

    public async Task<int> GetLearnedCountByLevelAsync(string level)
    {
        if (Hsk30Catalog.SourceLevelFor(level) is not null)
            return (await GetLearnedVocabulariesAsync(level)).Count;
        try
        {
            await using var conn = await _progress.OpenAsync();
            string sql = $"SELECT COUNT(*) FROM {ScopedVocabulary} WHERE (IsMastered = 1 OR PracticeCount > 0)";
            if (!string.IsNullOrWhiteSpace(level) && !level.Equals("ALL", StringComparison.OrdinalIgnoreCase))
            {
                sql += " AND Level = @Level";
            }

            await using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = _userId;
            if (!string.IsNullOrWhiteSpace(level) && !level.Equals("ALL", StringComparison.OrdinalIgnoreCase))
            {
                cmd.Parameters.AddWithValue("@Level", level);
            }
            return Convert.ToInt32(await cmd.ExecuteScalarAsync());
        }
        catch
        {
            return 0;
        }
    }

    public Task<List<HskLevelProgress>> GetLevelProgressListAsync(bool throwOnError = false) => Task.Run(async () =>
    {
        var meta = new List<HskLevelProgress>
        {
            new() { LevelName = "HSK 1", Title = "HSK 1", Subtitle = "Nhập môn", Description = "150 từ vựng căn bản về chào hỏi, số đếm, gia đình, thời gian và giao tiếp hàng ngày.", Icon = "🌱", GradientStart = "#FF8A00", GradientEnd = "#E52E71", AccentColor = "#FF8A00", LightBgColor = "#FFF7ED" },
            new() { LevelName = "HSK 2", Title = "HSK 2", Subtitle = "Sơ cấp", Description = "150 từ vựng sơ cấp về mua sắm, hỏi đường, ăn uống, thói quen và sở thích sinh hoạt.", Icon = "🚲", GradientStart = "#10B981", GradientEnd = "#059669", AccentColor = "#10B981", LightBgColor = "#ECFDF5" },
            new() { LevelName = "HSK 3", Title = "HSK 3", Subtitle = "Sơ trung cấp", Description = "300 từ vựng sơ trung cấp về công việc, du lịch, cảm xúc và biểu đạt suy nghĩ.", Icon = "🐼", GradientStart = "#00C0FF", GradientEnd = "#0072FF", AccentColor = "#0284C7", LightBgColor = "#F0F9FF" },
            new() { LevelName = "HSK 4", Title = "HSK 4", Subtitle = "Trung cấp", Description = "600 từ vựng trung cấp thảo luận các chủ đề đời sống, xã hội, văn phòng và văn hóa.", Icon = "🧳", GradientStart = "#6C5CE7", GradientEnd = "#5F27CD", AccentColor = "#7C3AED", LightBgColor = "#F5F3FF" },
            new() { LevelName = "HSK 5", Title = "HSK 5", Subtitle = "Trung cao cấp", Description = "1,300 từ vựng trung cao cấp đọc báo chí, xem phim tài liệu, thuyết trình và đàm phán.", Icon = "🚀", GradientStart = "#EC4899", GradientEnd = "#BE185D", AccentColor = "#DB2777", LightBgColor = "#FDF2F8" },
            new() { LevelName = "HSK 6", Title = "HSK 6", Subtitle = "Cao cấp", Description = "2,500 từ vựng cao cấp, học thuật, thành ngữ và biểu đạt tự nhiên như người bản xứ.", Icon = "👑", GradientStart = "#C01538", GradientEnd = "#880E25", AccentColor = "#E11D48", LightBgColor = "#FFF1F2" },
            new() { LevelName = "Kế toán", Title = "Kế toán", Subtitle = "Nâng cao • 会计", Description = "90 từ vựng thực chiến (6 chủ đề) về hóa đơn, chứng từ, khai báo thuế, công nợ, kiểm toán và báo cáo tài chính.", Icon = "🧮", GradientStart = "#1D68EC", GradientEnd = "#0C43B7", AccentColor = "#2563EB", LightBgColor = "#EFF6FF" },
            new() { LevelName = "Xuất nhập khẩu", Title = "Xuất nhập khẩu", Subtitle = "Nâng cao • 进出口", Description = "90 từ vựng thực chiến (6 chủ đề) về logistics, vận tải biển - hàng không, hải quan thông quan và thanh toán L/C.", Icon = "🚢", GradientStart = "#0D9488", GradientEnd = "#0A5C54", AccentColor = "#0D9488", LightBgColor = "#F0FDFA" },
            new() { LevelName = "Công xưởng", Title = "Công xưởng", Subtitle = "Nâng cao • 工厂", Description = "90 từ vựng thực chiến (6 chủ đề) về dây chuyền thiết bị, quy trình sản xuất, an toàn lao động, QC và bàn giao ca.", Icon = "🏭", GradientStart = "#EA580C", GradientEnd = "#9A3412", AccentColor = "#EA580C", LightBgColor = "#FFF7ED" }
        };

        try
        {
            var allWords = await ReadVocabulariesAsync(null, null, null, int.MaxValue, true, importHsk30: true);
            var byLevel = allWords.ToLookup(word => Hsk30Catalog.StudyLevel(word.Level), StringComparer.OrdinalIgnoreCase);
            foreach (var item in meta)
            {
                var words = Hsk30Lessons.MergeWords(item.LevelName, byLevel[item.LevelName].ToList());
                item.TotalWords = words.Count;
                item.MasteredWords = words.Count(word => word.IsMastered || word.PracticeCount > 0);
                item.StudyLessonCount = Hsk30Lessons.Build(item.LevelName, words).Length;
            }
        }
        catch when (!throwOnError)
        {
            // Return defaults if connection issue
        }

        return meta;
    });

    public async Task<int> GetOverallStudyProgressAsync()
    {
        var words = await ReadVocabulariesAsync(null, null, null, int.MaxValue, true,
            importHsk30: true, progressOnly: true).ConfigureAwait(false);
        int total = 0;
        int practiced = 0;
        foreach (var level in words.GroupBy(word => Hsk30Catalog.StudyLevel(word.Level), StringComparer.OrdinalIgnoreCase))
        {
            if (Hsk30Catalog.SourceLevelFor(level.Key.ToUpperInvariant()) is not null)
            {
                foreach (var reading in Hsk30Lessons.GroupWords(level))
                {
                    total++;
                    if (reading.Any(word => word.IsMastered || word.PracticeCount > 0)) practiced++;
                }
            }
            else if (level.Key.Equals("Công xưởng", StringComparison.OrdinalIgnoreCase)
                || level.Key.Equals("Kế toán", StringComparison.OrdinalIgnoreCase)
                || level.Key.Equals("Xuất nhập khẩu", StringComparison.OrdinalIgnoreCase))
            {
                total += level.Count();
                practiced += level.Count(word => word.IsMastered || word.PracticeCount > 0);
            }
        }

        return total == 0 ? 0 : (int)Math.Round(100.0 * practiced / total);
    }

    public Task<List<ChineseVocabulary>> GetVocabulariesAsync(string? level = null, string? searchQuery = null, int limit = 5000,
        bool throwOnError = false) => ReadVocabulariesAsync(level, null, searchQuery, limit, throwOnError);

    public Task<VocabularyLesson[]> GetStudyLessonsAsync(string level) => Task.Run(async () =>
    {
        level = Hsk30Catalog.StudyLevel(level);
        string? source = Hsk30Catalog.SourceLevelFor(level);
        var words = await ReadVocabulariesAsync(level, source, null, int.MaxValue, true);
        words = Hsk30Lessons.MergeWords(level, words);
        var lessons = Hsk30Lessons.Build(level, words);
        if (_userId > 0 && level is ("HSK 2" or "HSK 3" or "HSK 4"))
        {
            var folder = GuidedLessonSession.Folder(_userId);
            if (Directory.Exists(folder))
                GuidedLessonMigration.Import(folder, Hsk30Lessons.BuildPrevious(level, words), lessons);
        }
        return lessons;
    });

    private async Task<List<ChineseVocabulary>> ReadVocabulariesAsync(string? level, string? secondLevel, string? searchQuery,
        int limit, bool throwOnError, bool importHsk30 = false, bool progressOnly = false)
    {
        var list = new List<ChineseVocabulary>();
        try
        {
            await using var conn = await _progress.OpenAsync().ConfigureAwait(false);

            if (importHsk30)
            {
                foreach (string source in Hsk30Catalog.Levels)
                    await EnsureHsk30ImportedAsync(conn, source).ConfigureAwait(false);
            }
            else if (secondLevel is not null)
                await EnsureHsk30ImportedAsync(conn, secondLevel).ConfigureAwait(false);
            else if (level is not null && Hsk30Catalog.IsLevel(level))
                await EnsureHsk30ImportedAsync(conn, level).ConfigureAwait(false);

            var sb = new StringBuilder(progressOnly ? $"""
            SELECT TOP (@Limit) Id, Level, Word, Pinyin, IsMastered, PracticeCount
            FROM {ScopedVocabulary} WHERE 1=1
            """ : $@"
            SELECT TOP (@Limit) Id, Level, OrderNumber, Word, Pinyin, Meaning, 
                   ExampleHanzi, ExamplePinyin, ExampleMeaning, IsMastered, PracticeCount, 
                   LastPracticed, CreatedAt 
            FROM {ScopedVocabulary}
            WHERE 1=1 ");

            if (!string.IsNullOrWhiteSpace(level) && !level.Equals("ALL", StringComparison.OrdinalIgnoreCase))
            {
                sb.Append(secondLevel is null ? " AND Level = @Level " : " AND Level IN (@Level, @SecondLevel) ");
            }

            if (!string.IsNullOrWhiteSpace(searchQuery))
            {
                sb.Append(" AND (Word LIKE @Query OR Pinyin LIKE @Query OR Meaning LIKE @Query) ");
            }

            sb.Append(" ORDER BY Level ASC, OrderNumber ASC, Id ASC");

            await using var cmd = new SqlCommand(sb.ToString(), conn);
            cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = _userId;
            cmd.Parameters.AddWithValue("@Limit", limit);
            if (!string.IsNullOrWhiteSpace(level) && !level.Equals("ALL", StringComparison.OrdinalIgnoreCase))
            {
                cmd.Parameters.AddWithValue("@Level", level);
            }
            if (secondLevel is not null)
                cmd.Parameters.AddWithValue("@SecondLevel", secondLevel);
            if (!string.IsNullOrWhiteSpace(searchQuery))
            {
                cmd.Parameters.AddWithValue("@Query", $"%{searchQuery}%");
            }

            await using var reader = await cmd.ExecuteReaderAsync().ConfigureAwait(false);
            while (await reader.ReadAsync().ConfigureAwait(false))
            {
                list.Add(progressOnly ? new ChineseVocabulary
                {
                    Id = reader.GetInt32(0), Level = reader.GetString(1), Word = reader.GetString(2),
                    Pinyin = reader.GetString(3), IsMastered = reader.GetBoolean(4), PracticeCount = reader.GetInt32(5)
                } : ReadVocab(reader));
            }
        }
        catch when (!throwOnError)
        {
        }

        return list;
    }

    private sealed class CatalogImport
    {
        public SemaphoreSlim Gate { get; } = new(1);
        public string? ConnectionString { get; set; }
    }

    private readonly Dictionary<string, CatalogImport> _catalogImports = Hsk30Catalog.Levels
        .ToDictionary(level => level, _ => new CatalogImport(), StringComparer.Ordinal);

    private async Task EnsureHsk30ImportedAsync(SqlConnection connection, string level)
    {
        var state = _catalogImports[level];
        await state.Gate.WaitAsync().ConfigureAwait(false);
        try
        {
            if (state.ConnectionString == connection.ConnectionString) return;
            await Hsk30Catalog.EnsureImportedAsync(connection, level).ConfigureAwait(false);
            state.ConnectionString = connection.ConnectionString;
        }
        finally
        {
            state.Gate.Release();
        }
    }

    public async Task<List<ChineseVocabulary>> GetLearnedVocabulariesAsync(string level, string? searchQuery = null)
    {
        var list = new List<ChineseVocabulary>();
        string? secondLevel = Hsk30Catalog.SourceLevelFor(level);
        try
        {
            await using var conn = await _progress.OpenAsync();

            var sb = new StringBuilder($@"
            SELECT Id, Level, OrderNumber, Word, Pinyin, Meaning, 
                   ExampleHanzi, ExamplePinyin, ExampleMeaning, IsMastered, PracticeCount, 
                   LastPracticed, CreatedAt 
            FROM {ScopedVocabulary}
            WHERE (IsMastered = 1 OR PracticeCount > 0) ");

            if (!string.IsNullOrWhiteSpace(level) && !level.Equals("ALL", StringComparison.OrdinalIgnoreCase))
            {
                sb.Append(secondLevel is null ? " AND Level = @Level " : " AND Level IN (@Level, @SecondLevel) ");
            }

            if (!string.IsNullOrWhiteSpace(searchQuery))
            {
                sb.Append(" AND (Word LIKE @Query OR Pinyin LIKE @Query OR Meaning LIKE @Query) ");
            }

            sb.Append(" ORDER BY LastPracticed DESC, OrderNumber ASC");

            await using var cmd = new SqlCommand(sb.ToString(), conn);
            cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = _userId;
            if (!string.IsNullOrWhiteSpace(level) && !level.Equals("ALL", StringComparison.OrdinalIgnoreCase))
            {
                cmd.Parameters.AddWithValue("@Level", level);
            }
            if (secondLevel is not null) cmd.Parameters.AddWithValue("@SecondLevel", secondLevel);
            if (!string.IsNullOrWhiteSpace(searchQuery))
            {
                cmd.Parameters.AddWithValue("@Query", $"%{searchQuery}%");
            }

            await using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                list.Add(ReadVocab(reader));
            }
        }
        catch
        {
        }

        return secondLevel is null ? list :
            Hsk30Lessons.MergeWords(level, list).OrderByDescending(word => word.LastPracticed).ToList();
    }

    public Task MarkMasteredAsync(int id, bool isMastered) => ApplyWordProgressAsync([id], isMastered, false);

    public async Task UnlearnWordAsync(int id)
    {
        if (_userId <= 0) return;
        await using var conn = await _progress.OpenAsync();
        await using var cmd = new SqlCommand("DELETE FROM dbo.UserWordProgress WHERE UserId = @UserId AND VocabId = @Id", conn);
        cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = _userId;
        cmd.Parameters.Add("@Id", SqlDbType.Int).Value = id;
        await cmd.ExecuteNonQueryAsync();
    }

    public async Task ResetLevelProgressAsync(string level)
    {
        if (_userId <= 0) return;
        await using var conn = await _progress.OpenAsync();
        await using var cmd = new SqlCommand("""
            DELETE p FROM dbo.UserWordProgress p JOIN dbo.ChineseVocabularies v ON v.Id = p.VocabId
            WHERE p.UserId = @UserId AND (v.Level = @Level OR v.Level = @SecondLevel)
            """, conn);
        cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = _userId;
        cmd.Parameters.Add("@Level", SqlDbType.NVarChar, 20).Value = level;
        cmd.Parameters.Add("@SecondLevel", SqlDbType.NVarChar, 20).Value =
            (object?)Hsk30Catalog.SourceLevelFor(level) ?? DBNull.Value;
        await cmd.ExecuteNonQueryAsync();
    }

    public Task RecordPracticeAsync(int id, string? typedWord = null, string? typedSentence = null, bool markMastered = true) =>
        ApplyWordProgressAsync([id], markMastered ? true : null, true, typedWord, typedSentence);

    private async Task ApplyWordProgressAsync(IEnumerable<int> ids, bool? mastered, bool increment,
        string? typedWord = null, string? typedSentence = null)
    {
        if (_userId <= 0) return;
        string idList = string.Join(",", ids.Distinct());
        if (idList.Length == 0) return;

        await using var conn = await _progress.OpenAsync();
        const string sql = """
            SET XACT_ABORT ON;
            BEGIN TRANSACTION;
            MERGE dbo.UserWordProgress WITH (HOLDLOCK) AS target
            USING (
                SELECT v.Id FROM dbo.ChineseVocabularies v JOIN STRING_SPLIT(@Ids, ',') ids ON v.Id = TRY_CONVERT(int, ids.value)
                WHERE v.Level <> N'Cá nhân' OR v.OwnerUserId = @UserId
            ) AS source ON target.VocabId = source.Id AND target.UserId = @UserId
            WHEN MATCHED THEN UPDATE SET
                IsMastered = COALESCE(@Mastered, target.IsMastered),
                PracticeCount = CASE WHEN @Increment = 1 THEN target.PracticeCount + 1
                    WHEN @Mastered = 1 AND target.PracticeCount = 0 THEN 1 ELSE target.PracticeCount END,
                LastPracticed = CASE WHEN @Increment = 1 OR @Mastered = 1 THEN GETDATE() ELSE target.LastPracticed END
            WHEN NOT MATCHED THEN INSERT (UserId, VocabId, IsMastered, PracticeCount, LastPracticed)
                VALUES (@UserId, source.Id, ISNULL(@Mastered, 0),
                    CASE WHEN @Increment = 1 OR @Mastered = 1 THEN 1 ELSE 0 END,
                    CASE WHEN @Increment = 1 OR @Mastered = 1 THEN GETDATE() END);

            IF @TypedWord IS NOT NULL
                INSERT dbo.TypingHistory (UserId, VocabId, Level, Word, TypedWord, TypedSentence, IsCorrect, CreatedAt)
                SELECT @UserId, Id, Level, Word, @TypedWord, @TypedSentence, 1, GETDATE()
                FROM dbo.ChineseVocabularies
                WHERE Id = TRY_CONVERT(int, @Ids) AND (Level <> N'Cá nhân' OR OwnerUserId = @UserId);
            COMMIT;
            """;
        await using var cmd = new SqlCommand(sql, conn);
        cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = _userId;
        cmd.Parameters.Add("@Ids", SqlDbType.NVarChar, -1).Value = idList;
        cmd.Parameters.Add("@Mastered", SqlDbType.Bit).Value = (object?)mastered ?? DBNull.Value;
        cmd.Parameters.Add("@Increment", SqlDbType.Bit).Value = increment;
        cmd.Parameters.Add("@TypedWord", SqlDbType.NVarChar, 200).Value =
            string.IsNullOrWhiteSpace(typedWord) ? DBNull.Value : typedWord;
        cmd.Parameters.Add("@TypedSentence", SqlDbType.NVarChar, 1000).Value = (object?)typedSentence ?? DBNull.Value;
        await cmd.ExecuteNonQueryAsync();
    }

    public async Task SaveTypingProgressAsync(string level, int lastIndex, int vocabId)
    {
        if (_userId <= 0 || string.IsNullOrWhiteSpace(level)) return;
        await using var conn = await _progress.OpenAsync();
        const string sql = """
            MERGE dbo.UserTypingProgress WITH (HOLDLOCK) AS target
            USING (SELECT @UserId AS UserId, @Level AS Level) AS source
                ON target.UserId = source.UserId AND target.Level = source.Level
            WHEN MATCHED THEN UPDATE SET LastIndex = @LastIndex, LastVocabId = @LastVocabId, UpdatedAt = GETDATE()
            WHEN NOT MATCHED THEN INSERT (UserId, Level, LastIndex, LastVocabId, UpdatedAt)
                VALUES (@UserId, @Level, @LastIndex, @LastVocabId, GETDATE());
            """;
        await using var cmd = new SqlCommand(sql, conn);
        cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = _userId;
        cmd.Parameters.Add("@Level", SqlDbType.NVarChar, 20).Value = level;
        cmd.Parameters.Add("@LastIndex", SqlDbType.Int).Value = lastIndex;
        cmd.Parameters.Add("@LastVocabId", SqlDbType.Int).Value = vocabId;
        await cmd.ExecuteNonQueryAsync();
    }

    public async Task<(int LastIndex, int LastVocabId)?> GetTypingProgressAsync(string level)
    {
        if (_userId <= 0 || string.IsNullOrWhiteSpace(level)) return null;
        await using var conn = await _progress.OpenAsync();
        const string sql = "SELECT LastIndex, LastVocabId FROM dbo.UserTypingProgress WHERE UserId = @UserId AND Level = @Level";
        await using var cmd = new SqlCommand(sql, conn);
        cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = _userId;
        cmd.Parameters.Add("@Level", SqlDbType.NVarChar, 20).Value = level;
        await using var reader = await cmd.ExecuteReaderAsync();
        return await reader.ReadAsync() ? (reader.GetInt32(0), reader.GetInt32(1)) : null;
    }

    public async Task<(string TypedWord, string? TypedSentence)?> GetLastTypedRecordAsync(int vocabId)
    {
        if (_userId <= 0) return null;
        await using var conn = await _progress.OpenAsync();
        const string sql = """
            SELECT TOP 1 TypedWord, TypedSentence FROM dbo.TypingHistory
            WHERE UserId = @UserId AND VocabId = @VocabId ORDER BY Id DESC
            """;
        await using var cmd = new SqlCommand(sql, conn);
        cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = _userId;
        cmd.Parameters.Add("@VocabId", SqlDbType.Int).Value = vocabId;
        await using var reader = await cmd.ExecuteReaderAsync();
        return await reader.ReadAsync() ? (reader.GetString(0), reader.IsDBNull(1) ? null : reader.GetString(1)) : null;
    }


    public async Task<List<ChineseVocabulary>> GetVocabulariesForTypingAsync(string level, string filterMode = "ALL", int limit = 5000)
    {
        var list = new List<ChineseVocabulary>();
        try
        {
            await using var conn = await _progress.OpenAsync();

            var sb = new StringBuilder($@"
            SELECT TOP (@Limit) Id, Level, OrderNumber, Word, Pinyin, Meaning, 
                   ExampleHanzi, ExamplePinyin, ExampleMeaning, IsMastered, PracticeCount, 
                   LastPracticed, CreatedAt 
            FROM {ScopedVocabulary}
            WHERE 1=1 ");

            if (!string.IsNullOrWhiteSpace(level) && !level.Equals("ALL", StringComparison.OrdinalIgnoreCase))
            {
                sb.Append(" AND Level = @Level ");
            }

            if (string.Equals(filterMode, "Unmastered", StringComparison.OrdinalIgnoreCase))
            {
                sb.Append(" AND (IsMastered = 0 AND PracticeCount = 0) ");
            }
            else if (string.Equals(filterMode, "Mastered", StringComparison.OrdinalIgnoreCase))
            {
                sb.Append(" AND (IsMastered = 1 OR PracticeCount > 0) ");
            }

            sb.Append(" ORDER BY Level ASC, OrderNumber ASC");

            await using var cmd = new SqlCommand(sb.ToString(), conn);
            cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = _userId;
            cmd.Parameters.AddWithValue("@Limit", limit);
            if (!string.IsNullOrWhiteSpace(level) && !level.Equals("ALL", StringComparison.OrdinalIgnoreCase))
            {
                cmd.Parameters.AddWithValue("@Level", level);
            }

            await using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                list.Add(ReadVocab(reader));
            }
        }
        catch { }
        return list;
    }

    public Task MarkBatchCompletedAsync(IEnumerable<int> wordIds, bool isMastered = true) =>
        ApplyWordProgressAsync(wordIds, isMastered ? true : null, true);

    public async Task<(List<Question> Questions, List<int> WordIds, bool IsAllCompleted)> GetNextQuizBatchAsync(
        string level, int batchSize = 20, string mode = "MeaningToHanzi")
    {
        var questions = new List<Question>();
        var wordIds = new List<int>();

        var allLevelWords = await GetQuizVocabularyAsync(level);
        if (allLevelWords.Count < 4)
        {
            allLevelWords = await GetVocabulariesAsync(null, limit: 5000);
        }
        if (allLevelWords.Count < 4) return (questions, wordIds, false);

        // STRICT RULE: Only select words that have NOT been learned yet (IsMastered == 0 and PracticeCount == 0)!
        var unlearnedWords = allLevelWords
            .Where(w => !w.IsMastered && w.PracticeCount == 0)
            .OrderBy(w => w.OrderNumber)
            .Take(batchSize)
            .ToList();

        if (unlearnedWords.Count == 0)
        {
            // ALL words in this HSK level have been completed!
            return (questions, wordIds, true);
        }

        var rng = new Random();
        foreach (var word in unlearnedWords)
        {
            wordIds.Add(word.Id);
            var q = BuildQuestionFromWord(word, allLevelWords, mode, rng);
            questions.Add(q);
        }

        return (questions, wordIds, false);
    }

    public async Task<List<Question>> GenerateReviewQuizForLearnedWordsAsync(string level, int count = 20, string mode = "MeaningToHanzi")
    {
        var questions = new List<Question>();
        var learnedWords = await GetLearnedVocabulariesAsync(level);
        if (learnedWords.Count < 4) return questions;

        var allWords = await GetQuizVocabularyAsync(level);

        var rng = new Random();
        var selected = learnedWords.OrderBy(_ => rng.Next()).Take(count).ToList();

        foreach (var word in selected)
        {
            questions.Add(BuildQuestionFromWord(word, allWords, mode, rng));
        }

        return questions;
    }

    public async Task<List<Question>> GenerateQuizQuestionsAsync(string level, int count = 20, string mode = "MeaningToHanzi")
    {
        var (questions, _, _) = await GetNextQuizBatchAsync(level, batchSize: count, mode: mode);
        return questions;
    }

    private async Task<List<ChineseVocabulary>> GetQuizVocabularyAsync(string level)
    {
        level = Hsk30Catalog.StudyLevel(level);
        string? source = Hsk30Catalog.SourceLevelFor(level);
        var words = await ReadVocabulariesAsync(level, source, null, int.MaxValue, false);
        return Hsk30Lessons.MergeWords(level, words);
    }

    private static Question BuildQuestionFromWord(ChineseVocabulary word, List<ChineseVocabulary> pool, string mode, Random rng)
    {
        var distractors = pool.Where(w => w.Id != word.Id)
                              .OrderBy(_ => rng.Next())
                              .Take(3)
                              .ToList();

        var options = new List<ChineseVocabulary> { word };
        options.AddRange(distractors);
        options = options.OrderBy(_ => rng.Next()).ToList();

        int correctIdx = options.IndexOf(word);
        string correctLetter = correctIdx switch
        {
            0 => "A",
            1 => "B",
            2 => "C",
            _ => "D"
        };

        Question q = new Question
        {
            Id = word.Id,
            Category = word.Level,
            AudioPinyin = word.Pinyin,
            AudioHanzi = word.Word,
            CreatedAt = DateTime.Now
        };

        if (mode is "HanziToMeaning" or "PinyinToMeaning")
        {
            q.Tag = "🔤 NHẬN DIỆN CHỮ HÁN";
            q.Prompt = word.Word;
            q.Explanation = !string.IsNullOrWhiteSpace(word.ExampleHanzi)
                ? $"Ví dụ: {word.ExampleHanzi}"
                : "Chọn nghĩa tiếng Việt chính xác của chữ Hán trên.";
            q.PartOfSpeech = $"{word.Level} • Từ số {word.OrderNumber}";
            q.QuestionText = "Nghĩa tiếng Việt nào phù hợp nhất với chữ Hán trên?";

            if (mode == "PinyinToMeaning")
            {
                q.Prompt = word.Pinyin;
                q.Tag = "ĐỌC PINYIN";
                q.QuestionText = "Phiên âm trên có nghĩa gì?";
                q.Explanation = "Chọn nghĩa tiếng Việt.";
            }
            q.OptionA = options[0].Meaning;
            q.OptionB = options[1].Meaning;
            q.OptionC = options[2].Meaning;
            q.OptionD = options[3].Meaning;
            q.CorrectAnswer = correctLetter;
            q.ExplanationAfterAnswer = $"{word.Word}: {word.Meaning}. " +
                (!string.IsNullOrWhiteSpace(word.ExampleMeaning) ? $"Ví dụ: {word.ExampleMeaning}" : "");
        }
        else
        {
            q.Tag = "✨ NGHĨA TIẾNG TRUNG";
            q.Prompt = word.Meaning;
            q.Explanation = !string.IsNullOrWhiteSpace(word.ExampleMeaning)
                ? $"Ví dụ: {word.ExampleMeaning}"
                : "Hãy chọn chữ Hán đúng mang nghĩa trên.";
            q.PartOfSpeech = $"{word.Level} • Từ vựng HSK";
            q.QuestionText = "Chữ Hán nào phù hợp với nghĩa trên?";

            // KHÔNG CÓ PINYIN: Chỉ hiển thị Chữ Hán thuần túy để người học nhận diện mặt chữ
            q.OptionA = options[0].Word;
            q.OptionB = options[1].Word;
            q.OptionC = options[2].Word;
            q.OptionD = options[3].Word;
            q.CorrectAnswer = correctLetter;
            q.ExplanationAfterAnswer = $"Đáp án đúng là: {word.Word} mang nghĩa \"{word.Meaning}\". " +
                (!string.IsNullOrWhiteSpace(word.ExampleHanzi) ? $"\nCâu mẫu: {word.ExampleHanzi}" : "");
        }

        return q;
    }

    private static ChineseVocabulary ReadVocab(SqlDataReader reader)
    {
        string level = reader.GetString(1);
        int orderNumber = reader.GetInt32(2);
        string word = reader.GetString(3);
        string meaning = reader.GetString(5);
        string? vietnamese = level == Hsk30Catalog.SourceLevelFor("HSK 1")
            ? Hsk30Lessons.LocalizeHsk1Meaning(orderNumber, word, meaning.Trim()) : null;
        if (meaning.Trim() is "" or "Chưa có nghĩa trong bộ dữ liệu" ||
            meaning.TrimStart().StartsWith("[EN] ", StringComparison.Ordinal))
            vietnamese ??= HskVietnameseGlossary.Lookup(level, orderNumber, word);
        return new ChineseVocabulary
        {
            Id = reader.GetInt32(0),
            Level = level,
            OrderNumber = orderNumber,
            Word = word,
            Pinyin = reader.GetString(4),
            Meaning = vietnamese ?? meaning,
            MeaningBeforeLocalization = vietnamese is null ? null : meaning,
            ExampleHanzi = reader.IsDBNull(6) ? null : reader.GetString(6),
            ExamplePinyin = reader.IsDBNull(7) ? null : reader.GetString(7),
            ExampleMeaning = reader.IsDBNull(8) ? null : reader.GetString(8),
            IsMastered = reader.GetBoolean(9),
            PracticeCount = reader.GetInt32(10),
            LastPracticed = reader.IsDBNull(11) ? null : reader.GetDateTime(11),
            CreatedAt = reader.GetDateTime(12)
        };
    }

    public async Task<int> ImportFromExcelAsync(string filePath, IProgress<(int Current, int Total, string Status)>? progress = null)
    {
        return await Task.Run(async () =>
        {
            if (!File.Exists(filePath))
            {
                throw new FileNotFoundException($"Không tìm thấy file Excel tại: {filePath}");
            }

            progress?.Report((0, 100, "Đang mở tệp Excel..."));

            await using var conn = new SqlConnection(_databaseService.ConnectionString);
            await conn.OpenAsync();

            string createTableSql = @"
            IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'ChineseVocabularies')
            BEGIN
                CREATE TABLE ChineseVocabularies (
                    Id INT IDENTITY(1,1) PRIMARY KEY,
                    Level NVARCHAR(20) NOT NULL,
                    OrderNumber INT NOT NULL,
                    Word NVARCHAR(100) NOT NULL,
                    Pinyin NVARCHAR(200) NOT NULL,
                    Meaning NVARCHAR(1000) NOT NULL,
                    ExampleHanzi NVARCHAR(1000) NULL,
                    ExamplePinyin NVARCHAR(1000) NULL,
                    ExampleMeaning NVARCHAR(1000) NULL,
                    IsMastered BIT NOT NULL DEFAULT 0,
                    PracticeCount INT NOT NULL DEFAULT 0,
                    LastPracticed DATETIME NULL,
                    CreatedAt DATETIME NOT NULL DEFAULT GETDATE()
                );
                CREATE INDEX IX_ChineseVocabularies_Level ON ChineseVocabularies(Level);
            END";
            await using (var cmd = new SqlCommand(createTableSql, conn))
            {
                await cmd.ExecuteNonQueryAsync();
            }

            using var stream = File.Open(filePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
            using var reader = ExcelReaderFactory.CreateReader(stream);
            var ds = reader.AsDataSet();

            var dataTable = new DataTable();
            dataTable.Columns.Add("Level", typeof(string));
            dataTable.Columns.Add("OrderNumber", typeof(int));
            dataTable.Columns.Add("Word", typeof(string));
            dataTable.Columns.Add("Pinyin", typeof(string));
            dataTable.Columns.Add("Meaning", typeof(string));
            dataTable.Columns.Add("ExampleHanzi", typeof(string));
            dataTable.Columns.Add("ExamplePinyin", typeof(string));
            dataTable.Columns.Add("ExampleMeaning", typeof(string));
            dataTable.Columns.Add("IsMastered", typeof(bool));
            dataTable.Columns.Add("PracticeCount", typeof(int));
            dataTable.Columns.Add("CreatedAt", typeof(DateTime));

            int totalRows = 0;
            foreach (DataTable sheet in ds.Tables)
            {
                string levelName = sheet.TableName.Trim();
                if (levelName.Equals("Cá nhân", StringComparison.OrdinalIgnoreCase)) continue;
                if (levelName.Equals("HSK1", StringComparison.OrdinalIgnoreCase)) levelName = "HSK 1";
                else if (levelName.Equals("HSK2", StringComparison.OrdinalIgnoreCase)) levelName = "HSK 2";
                else if (levelName.Equals("HSK3", StringComparison.OrdinalIgnoreCase)) levelName = "HSK 3";
                else if (levelName.Equals("HSK4", StringComparison.OrdinalIgnoreCase)) levelName = "HSK 4";
                else if (levelName.Equals("HSK5", StringComparison.OrdinalIgnoreCase)) levelName = "HSK 5";
                else if (levelName.Equals("HSK6", StringComparison.OrdinalIgnoreCase)) levelName = "HSK 6";

                for (int r = 1; r < sheet.Rows.Count; r++)
                {
                    var row = sheet.Rows[r];
                    string word = row[1]?.ToString()?.Trim() ?? "";
                    if (string.IsNullOrEmpty(word)) continue;

                    int orderNum = 0;
                    int.TryParse(row[0]?.ToString()?.Trim(), out orderNum);
                    if (orderNum == 0) orderNum = r;

                    string pinyin = row.ItemArray.Length > 4 ? row[4]?.ToString()?.Trim() ?? "" : "";
                    string meaning = row.ItemArray.Length > 5 ? row[5]?.ToString()?.Trim() ?? "" : "";
                    string exHanzi = row.ItemArray.Length > 6 ? row[6]?.ToString()?.Trim() ?? "" : "";
                    string exPinyin = row.ItemArray.Length > 9 ? row[9]?.ToString()?.Trim() ?? "" : "";
                    string exMeaning = row.ItemArray.Length > 10 ? row[10]?.ToString()?.Trim() ?? "" : "";

                    dataTable.Rows.Add(
                        levelName,
                        orderNum,
                        word,
                        pinyin,
                        meaning,
                        string.IsNullOrWhiteSpace(exHanzi) ? (object)DBNull.Value : exHanzi,
                        string.IsNullOrWhiteSpace(exPinyin) ? (object)DBNull.Value : exPinyin,
                        string.IsNullOrWhiteSpace(exMeaning) ? (object)DBNull.Value : exMeaning,
                        false,
                        0,
                        DateTime.Now
                    );
                    totalRows++;
                }
            }

            progress?.Report((50, 100, $"Đang chuẩn bị {totalRows} từ vựng cho khóa học..."));

            await using (var staging = new SqlCommand("""
                SELECT TOP (0) Level, OrderNumber, Word, Pinyin, Meaning, ExampleHanzi, ExamplePinyin,
                    ExampleMeaning, IsMastered, PracticeCount, CreatedAt
                INTO #VocabularyImport FROM dbo.ChineseVocabularies;
                """, conn))
                await staging.ExecuteNonQueryAsync();

            using var bulkCopy = new SqlBulkCopy(conn);
            bulkCopy.DestinationTableName = "#VocabularyImport";
            bulkCopy.ColumnMappings.Add("Level", "Level");
            bulkCopy.ColumnMappings.Add("OrderNumber", "OrderNumber");
            bulkCopy.ColumnMappings.Add("Word", "Word");
            bulkCopy.ColumnMappings.Add("Pinyin", "Pinyin");
            bulkCopy.ColumnMappings.Add("Meaning", "Meaning");
            bulkCopy.ColumnMappings.Add("ExampleHanzi", "ExampleHanzi");
            bulkCopy.ColumnMappings.Add("ExamplePinyin", "ExamplePinyin");
            bulkCopy.ColumnMappings.Add("ExampleMeaning", "ExampleMeaning");
            bulkCopy.ColumnMappings.Add("IsMastered", "IsMastered");
            bulkCopy.ColumnMappings.Add("PracticeCount", "PracticeCount");
            bulkCopy.ColumnMappings.Add("CreatedAt", "CreatedAt");

            await bulkCopy.WriteToServerAsync(dataTable);
            await using (var merge = new SqlCommand("""
                WITH Incoming AS (
                    SELECT *, ROW_NUMBER() OVER (PARTITION BY Level, Word, Pinyin ORDER BY OrderNumber) AS Pick
                    FROM #VocabularyImport
                )
                MERGE dbo.ChineseVocabularies WITH (HOLDLOCK) AS target
                USING (SELECT * FROM Incoming WHERE Pick = 1) AS source
                ON target.Level = source.Level AND target.Word = source.Word AND target.Pinyin = source.Pinyin
                WHEN MATCHED THEN UPDATE SET OrderNumber = source.OrderNumber, Meaning = source.Meaning,
                    ExampleHanzi = COALESCE(source.ExampleHanzi, target.ExampleHanzi),
                    ExamplePinyin = COALESCE(source.ExamplePinyin, target.ExamplePinyin),
                    ExampleMeaning = COALESCE(source.ExampleMeaning, target.ExampleMeaning)
                WHEN NOT MATCHED THEN INSERT (Level, OrderNumber, Word, Pinyin, Meaning, ExampleHanzi, ExamplePinyin, ExampleMeaning)
                    VALUES (source.Level, source.OrderNumber, source.Word, source.Pinyin, source.Meaning, source.ExampleHanzi,
                        source.ExamplePinyin, source.ExampleMeaning);
                """, conn))
                await merge.ExecuteNonQueryAsync();
            progress?.Report((100, 100, $"Hoàn thành nạp {totalRows} từ vựng!"));

            return totalRows;
        });
    }

    private static Dictionary<string, string>? _wordPinyinDict;
    private static readonly object _dictLock = new();

    private async Task<Dictionary<string, string>> GetWordPinyinDictAsync(SqlConnection conn)
    {
        if (_wordPinyinDict != null) return _wordPinyinDict;

        var dict = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        // Preload common particles & high frequency single characters
        var commons = new Dictionary<string, string>
        {
            ["的"] = "de", ["地"] = "de", ["得"] = "de", ["了"] = "le", ["着"] = "zhe", ["过"] = "guò",
            ["吗"] = "ma", ["呢"] = "ne", ["吧"] = "ba", ["啊"] = "a", ["们"] = "men", ["天"] = "tiān",
            ["名"] = "míng", ["个"] = "gè", ["很"] = "hěn", ["大"] = "dà", ["小"] = "xiǎo", ["有"] = "yǒu",
            ["是"] = "shì", ["在"] = "zài", ["不"] = "bù", ["没"] = "méi", ["好"] = "hǎo", ["人"] = "rén",
            ["这"] = "zhè", ["那"] = "nà", ["去"] = "qù", ["来"] = "lái", ["吃"] = "chī", ["喝"] = "hē",
            ["说"] = "shuō", ["看"] = "kàn", ["听"] = "tīng", ["写"] = "xiě", ["读"] = "dú", ["买"] = "mǎi",
            ["我"] = "wǒ", ["你"] = "nǐ", ["他"] = "tā", ["她"] = "tā", ["它"] = "tā", ["我们"] = "wǒmen",
            ["你们"] = "nǐmen", ["他们"] = "tāmen", ["她们"] = "tāmen", ["老师"] = "lǎoshī", ["学生"] = "xuéshēng",
            ["也"] = "yě", ["都"] = "dōu", ["想"] = "xiǎng", ["要"] = "yào", ["能"] = "néng", ["会"] = "huì",
            ["杯"] = "bēi", ["水"] = "shuǐ", ["中"] = "zhōng", ["需"] = "xū", ["发"] = "fā", ["放"] = "fàng",
            ["优"] = "yōu", ["化"] = "huà", ["传"] = "chuán", ["车"] = "chē", ["站"] = "zhàn", ["开"] = "kāi",
            ["多"] = "duō", ["少"] = "shǎo", ["点"] = "diǎn", ["钱"] = "qián", ["分"] = "fēn", ["上"] = "shàng",
            ["下"] = "xià", ["前"] = "qián", ["后"] = "hòu", ["里"] = "lǐ", ["外"] = "wài", ["家"] = "jiā",
            ["国"] = "guó", ["生"] = "shēng", ["作"] = "zuò", ["工"] = "gōng", ["出"] = "chū", ["入"] = "rù",
            ["进"] = "jìn", ["到"] = "dào", ["问"] = "wèn", ["答"] = "dá", ["请"] = "qǐng", ["见"] = "jiàn",
            ["话"] = "huà", ["字"] = "zì", ["还"] = "hái", ["快"] = "kuài", ["慢"] = "màn", ["真"] = "zhēn"
        };
        foreach (var kv in commons) dict[kv.Key] = kv.Value;

        try
        {
            const string sql = "SELECT Word, Pinyin FROM ChineseVocabularies WHERE Level <> N'Cá nhân' AND Word IS NOT NULL AND Pinyin IS NOT NULL";
            await using var cmd = new SqlCommand(sql, conn);
            await using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                string word = reader.GetString(0).Trim();
                string pinyin = reader.GetString(1).Trim();
                if (!string.IsNullOrEmpty(word) && !dict.ContainsKey(word))
                {
                    dict[word] = pinyin;
                }
            }
        }
        catch { }

        lock (_dictLock)
        {
            _wordPinyinDict = dict;
        }

        return _wordPinyinDict;
    }

    public async Task<List<SentenceScrambleQuestion>> GetSentenceScrambleBatchAsync(string level, int count = 10)
    {
        var result = new List<SentenceScrambleQuestion>();
        try
        {
            await using var conn = new SqlConnection(_databaseService.ConnectionString);
            await conn.OpenAsync();

            var dict = await GetWordPinyinDictAsync(conn);

            // 1. Fetch candidate sentences
            var candidates = new List<(int Id, string Level, string Word, string Pinyin, string ExHanzi, string ExPinyin, string ExMeaning)>();
            string sqlSentences = @"
                SELECT TOP 120 Id, Level, Word, Pinyin, ExampleHanzi, ExamplePinyin, ExampleMeaning 
                FROM ChineseVocabularies 
                WHERE Level <> N'Cá nhân' AND ExampleHanzi IS NOT NULL AND LEN(ExampleHanzi) >= 4 AND ExampleMeaning IS NOT NULL";

            if (!string.IsNullOrWhiteSpace(level) && !level.Equals("ALL", StringComparison.OrdinalIgnoreCase))
            {
                sqlSentences += " AND Level = @Level";
            }
            sqlSentences += " ORDER BY NEWID()";

            await using (var cmd = new SqlCommand(sqlSentences, conn))
            {
                if (!string.IsNullOrWhiteSpace(level) && !level.Equals("ALL", StringComparison.OrdinalIgnoreCase))
                {
                    cmd.Parameters.Add(new SqlParameter("@Level", SqlDbType.NVarChar, 100) { Value = level });
                }
                await using var reader = await cmd.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    candidates.Add((
                        reader.GetInt32(0),
                        reader.GetString(1),
                        reader.GetString(2),
                        reader.GetString(3),
                        reader.GetString(4),
                        reader.IsDBNull(5) ? string.Empty : reader.GetString(5),
                        reader.IsDBNull(6) ? string.Empty : reader.GetString(6)
                    ));
                }
            }

            // 2. Fetch candidate distractors for the level
            var distractorPool = new List<(string Word, string Pinyin)>();
            string sqlDistractors = @"
                SELECT TOP 120 Word, Pinyin 
                FROM ChineseVocabularies 
                WHERE Level <> N'Cá nhân' AND LEN(Word) <= 4 AND Pinyin IS NOT NULL";

            if (!string.IsNullOrWhiteSpace(level) && !level.Equals("ALL", StringComparison.OrdinalIgnoreCase))
            {
                sqlDistractors += " AND Level = @Level";
            }
            sqlDistractors += " ORDER BY NEWID()";

            await using (var cmdDist = new SqlCommand(sqlDistractors, conn))
            {
                if (!string.IsNullOrWhiteSpace(level) && !level.Equals("ALL", StringComparison.OrdinalIgnoreCase))
                {
                    cmdDist.Parameters.Add(new SqlParameter("@Level", SqlDbType.NVarChar, 100) { Value = level });
                }
                await using var reader = await cmdDist.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    string w = reader.IsDBNull(0) ? string.Empty : reader.GetString(0).Trim();
                    string p = reader.IsDBNull(1) ? string.Empty : reader.GetString(1).Trim();
                    if (!string.IsNullOrEmpty(w) && !distractorPool.Any(x => x.Word == w))
                    {
                        distractorPool.Add((w, p));
                    }
                }
            }

            var rng = new Random();
            char[] trimChars = { ' ', '\t', '\r', '\n', '。', '！', '？', '!', '?', '.', ',', '，', '、', '”', '“', '’', '‘', '；', '：' };

            foreach (var item in candidates)
            {
                string cleanHanzi = item.ExHanzi.Trim(trimChars);
                if (cleanHanzi.Length < 3 || cleanHanzi.Length > 30) continue;
                if (string.IsNullOrWhiteSpace(item.ExMeaning)) continue;

                // Forward Maximum Matching Tokenization
                var correctTokens = new List<SentenceWordToken>();
                int idx = 0;
                int tokenId = 1;

                while (idx < cleanHanzi.Length)
                {
                    // Skip punctuation within sentence
                    if (trimChars.Contains(cleanHanzi[idx]))
                    {
                        idx++;
                        continue;
                    }

                    bool matched = false;
                    int maxLen = Math.Min(4, cleanHanzi.Length - idx);
                    for (int len = maxLen; len >= 1; len--)
                    {
                        string sub = cleanHanzi.Substring(idx, len);
                        if (dict.TryGetValue(sub, out var pinyin))
                        {
                            correctTokens.Add(new SentenceWordToken
                            {
                                Id = tokenId++,
                                Hanzi = sub,
                                Pinyin = pinyin,
                                IsDistractor = false
                            });
                            idx += len;
                            matched = true;
                            break;
                        }
                    }

                    if (!matched)
                    {
                        string singleChar = cleanHanzi.Substring(idx, 1);
                        dict.TryGetValue(singleChar, out var p);
                        correctTokens.Add(new SentenceWordToken
                        {
                            Id = tokenId++,
                            Hanzi = singleChar,
                            Pinyin = p ?? string.Empty,
                            IsDistractor = false
                        });
                        idx++;
                    }
                }

                // Ideal token count for Duolingo scramble: 2 to 12 tokens
                if (correctTokens.Count < 2 || correctTokens.Count > 12) continue;

                // Pick 2-3 distractors that don't appear in cleanHanzi
                var chosenDistractors = distractorPool
                    .Where(d => !cleanHanzi.Contains(d.Word) && correctTokens.All(t => t.Hanzi != d.Word))
                    .OrderBy(_ => rng.Next())
                    .Take(Math.Min(3, Math.Max(2, 9 - correctTokens.Count)))
                    .Select(d => new SentenceWordToken
                    {
                        Id = tokenId++,
                        Hanzi = d.Word,
                        Pinyin = d.Pinyin,
                        IsDistractor = true
                    })
                    .ToList();

                // If not enough distractors from level, fallback to general dictionary words
                if (chosenDistractors.Count < 2)
                {
                    var fallbackWords = dict.Keys
                        .Where(w => w.Length >= 1 && w.Length <= 3 && !cleanHanzi.Contains(w) && correctTokens.All(t => t.Hanzi != w))
                        .OrderBy(_ => rng.Next())
                        .Take(2)
                        .ToList();

                    foreach (var fw in fallbackWords)
                    {
                        chosenDistractors.Add(new SentenceWordToken
                        {
                            Id = tokenId++,
                            Hanzi = fw,
                            Pinyin = dict.TryGetValue(fw, out var py) ? py : string.Empty,
                            IsDistractor = true
                        });
                    }
                }

                // Build AvailablePool: mix correct tokens + distractors and shuffle
                var poolList = correctTokens.Concat(chosenDistractors).OrderBy(_ => rng.Next()).ToList();
                var question = new SentenceScrambleQuestion
                {
                    VocabId = item.Id,
                    Level = item.Level,
                    TargetSentence = cleanHanzi,
                    TargetPinyin = item.ExPinyin,
                    VietnameseMeaning = item.ExMeaning,
                    Keyword = item.Word,
                    CorrectTokens = correctTokens,
                    AvailablePool = new System.Collections.ObjectModel.ObservableCollection<SentenceWordToken>(poolList),
                    SelectedTray = new System.Collections.ObjectModel.ObservableCollection<SentenceWordToken>()
                };

                result.Add(question);
                if (result.Count >= count) break;
            }
        }
        catch (Exception ex)
        {
            System.Diagnostics.Debug.WriteLine($"[SentenceScramble Error]: {ex.Message}");
        }

        return result;
    }

    public async Task<ChineseVocabulary?> AddVocabularyAsync(string word, string pinyin, string meaning, string level = "Cá nhân")
    {
        if (level == "Cá nhân" && _userId <= 0) return null;
        try
        {
            await using var conn = await _progress.OpenAsync();

            const string sql = @"
                INSERT INTO ChineseVocabularies (Level, OrderNumber, Word, Pinyin, Meaning, IsMastered, PracticeCount, CreatedAt, OwnerUserId)
                OUTPUT INSERTED.Id, INSERTED.CreatedAt
                VALUES (@Level, ISNULL((SELECT MIN(OrderNumber) FROM ChineseVocabularies WHERE Level = @Level
                    AND (@Level <> N'Cá nhân' OR OwnerUserId = @UserId)), 1) - 1, @Word, @Pinyin, @Meaning, 0, 0, GETDATE(),
                    CASE WHEN @Level = N'Cá nhân' THEN @UserId END);";

            await using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = _userId;
            cmd.Parameters.AddWithValue("@Level", level);
            cmd.Parameters.AddWithValue("@Word", word.Trim());
            cmd.Parameters.AddWithValue("@Pinyin", pinyin.Trim());
            cmd.Parameters.AddWithValue("@Meaning", meaning.Trim());

            await using var reader = await cmd.ExecuteReaderAsync();
            if (await reader.ReadAsync())
            {
                return new ChineseVocabulary
                {
                    Id = reader.GetInt32(0),
                    Level = level,
                    OrderNumber = 0,
                    Word = word.Trim(),
                    Pinyin = pinyin.Trim(),
                    Meaning = meaning.Trim(),
                    IsMastered = false,
                    PracticeCount = 0,
                    CreatedAt = reader.GetDateTime(1)
                };
            }
        }
        catch (Exception ex)
        {
            System.Diagnostics.Debug.WriteLine($"[AddVocabulary Error]: {ex.Message}");
        }

        return null;
    }

    public async Task<bool> DeleteVocabularyAsync(int id)
    {
        if (id <= 0 || _userId <= 0) return false;

        try
        {
            await using var conn = await _progress.OpenAsync();

            const string sql = "DELETE FROM ChineseVocabularies WHERE Id = @Id AND Level = N'Cá nhân' AND OwnerUserId = @UserId";
            await using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = _userId;
            cmd.Parameters.AddWithValue("@Id", id);
            return await cmd.ExecuteNonQueryAsync() > 0;
        }
        catch (Exception ex)
        {
            System.Diagnostics.Debug.WriteLine($"[DeleteVocabulary Error]: {ex.Message}");
            return false;
        }
    }
}
