using System.Collections.Concurrent;
using System.Data;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Identity;
using Microsoft.Data.SqlClient;

namespace MocNgu.Web;

public sealed record UnifiedUser(
    int Id,
    string Username,
    string Email,
    string FullName,
    string PasswordHash,
    string AvatarUrl,
    bool IsPremium,
    int WordsLearnedCount,
    int ListeningCount,
    int WritingCount,
    int ReadingCount,
    int SentenceCount,
    int StreakDays,
    string CurrentLevel,
    DateTime CreatedAt,
    DateTime? LastLoginAt);

public sealed record StudyPosition(int Level, int Page, int WordId, bool Quiz);
public sealed record StudyActivity(StudyPosition? LastLearned, IReadOnlyList<DateOnly> Days);

public sealed record Word(
    int Id,
    string Hanzi,
    string Pinyin,
    string Meaning,
    string? Example,
    string? Translation,
    bool Learned,
    string Level = "HSK 1",
    int OrderNumber = 0,
    string? ExamplePinyin = null,
    int PracticeCount = 0,
    DateTime? LastPracticed = null);

public sealed record LessonCatalogEntry(
    int Page,
    string Title,
    int TotalWords,
    int LearnedWords);

public sealed record DesktopUserStats(
    int ListeningCount,
    int SpeakingCount,
    int WritingCount,
    int ReadingCount,
    int SentenceCount,
    int TodayWords,
    int TodayExercises,
    int StreakDays);

public sealed record ArenaStandingEntry(
    int Rank,
    string Name,
    long Points,
    int Attempts,
    long Total,
    bool IsMe)
{
    public string Accuracy => Total > 0 ? $"{100.0 * Points / Total:0.#}%" : "—";
}

public sealed record VocabSearchHit(
    Word Word,
    int LevelNum,
    int LessonPage,
    string LessonTitle);

public sealed record Lesson(
    int Level,
    int Page,
    int Total,
    IReadOnlyList<Word> Words,
    int LearnedInLevel = 0,
    int? ExplicitLastPage = null,
    string? Title = null,
    int ActiveLessonPage = 1,
    string? ActiveLessonTitle = null,
    int ActiveLessonLearned = 0,
    int ActiveLessonTotal = 0)
{
    public const int PageSize = DesktopLessonBuilder.WordsPerLesson;
    public int LastPage => ExplicitLastPage ?? Math.Max(1, (Total + PageSize - 1) / PageSize);
}

internal static partial class HskVietnameseDictionary
{
    private const string MissingMeaning = "Chưa có nghĩa trong bộ dữ liệu";

    [GeneratedRegex(@"(?<=[\u3400-\u9fff])[0-9]+$")]
    private static partial Regex TrailingHomographDigits();

    [GeneratedRegex(@"([a-zü]+)([0-5])")]
    private static partial Regex NumberedPinyinSyllable();

    private static readonly Lazy<Dictionary<(int Order, string CleanWord), string>> Glossary = new(LoadAll);

    public static string CleanWord(string raw) =>
        TrailingHomographDigits().Replace((raw ?? "").Trim().Normalize(), "");

    public static bool IsUntranslatedEnglish(string? meaning)
    {
        if (string.IsNullOrWhiteSpace(meaning)) return true;
        string trimmed = meaning.Trim();
        return trimmed == MissingMeaning || trimmed.StartsWith("[EN]", StringComparison.OrdinalIgnoreCase);
    }

    public static string ResolveMeaning(string dbLevel, int orderNumber, string rawWord, string rawMeaning)
    {
        string trimmed = (rawMeaning ?? "").Trim();
        if (!IsUntranslatedEnglish(trimmed))
            return trimmed;

        if (dbLevel.StartsWith("HSK 3.0 - ", StringComparison.Ordinal))
        {
            string clean = CleanWord(rawWord);
            if (Glossary.Value.TryGetValue((orderNumber, clean), out var vi))
                return vi;
        }
        return trimmed;
    }

    public static string ReadingKey(string pinyin, int fallbackId)
    {
        var readings = (pinyin ?? "").Trim().ToLowerInvariant().Normalize()
            .Replace("u:", "ü").Replace('v', 'ü')
            .Split(['/', '／'], StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
            .Select(reading => NumberedPinyinSyllable().Replace(reading, match =>
            {
                string syllable = match.Groups[1].Value;
                int tone = match.Groups[2].Value[0] - '0';
                if (tone is 0 or 5) return syllable;
                int vowel = syllable.IndexOf('a');
                if (vowel < 0) vowel = syllable.IndexOf('e');
                if (vowel < 0) vowel = syllable.IndexOf("ou", StringComparison.Ordinal);
                if (vowel < 0) vowel = syllable.LastIndexOfAny(['i', 'o', 'u', 'ü']);
                return vowel < 0 ? match.Value : syllable.Insert(vowel + 1, "\u0304\u0301\u030C\u0300"[tone - 1].ToString());
            }))
            .Select(reading => string.Concat(reading.Normalize().Where(char.IsLetterOrDigit)))
            .Where(reading => reading.Length > 0)
            .Distinct(StringComparer.Ordinal)
            .Order(StringComparer.Ordinal);

        string key = string.Join("/", readings);
        return key.Length == 0 ? $"#{fallbackId}" : key;
    }

    private static Dictionary<(int Order, string CleanWord), string> LoadAll()
    {
        var dict = new Dictionary<(int Order, string CleanWord), string>();
        LoadResource("MocNgu.Hsk30.Meanings1", dict);
        LoadResource("MocNgu.Hsk30.Meanings234", dict);
        return dict;
    }

    private static void LoadResource(string logicalName, Dictionary<(int, string), string> target)
    {
        using var stream = typeof(HskVietnameseDictionary).Assembly.GetManifestResourceStream(logicalName);
        if (stream is null) return;
        using var reader = new StreamReader(stream, Encoding.UTF8);
        while (reader.ReadLine() is { } line)
        {
            if (string.IsNullOrWhiteSpace(line)) continue;
            var cols = line.Split('\t', 3);
            if (cols.Length == 3 && int.TryParse(cols[0], out int order))
            {
                target[(order, CleanWord(cols[1]))] = cols[2].Trim();
            }
        }
    }
}

public static class UnifiedPassword
{
    private static readonly PasswordHasher<string> LegacyWebHasher = new();

    public static string Hash(string password)
    {
        byte[] salt = RandomNumberGenerator.GetBytes(16);
        byte[] hash = Derive(password, salt);
        return $"pbkdf2-sha256-600000:{Convert.ToBase64String(salt)}:{Convert.ToBase64String(hash)}";
    }

    public static bool Verify(string username, string password, string stored, out bool shouldUpgrade)
    {
        shouldUpgrade = false;
        if (string.IsNullOrEmpty(stored) || string.IsNullOrEmpty(password)) return false;

        try
        {
            var parts = stored.Split(':');
            if (parts.Length == 3 && parts[0] == "pbkdf2-sha256-600000")
            {
                return CryptographicOperations.FixedTimeEquals(
                    Derive(password, Convert.FromBase64String(parts[1])),
                    Convert.FromBase64String(parts[2]));
            }

            if (stored.Length == 64)
            {
                bool ok = CryptographicOperations.FixedTimeEquals(
                    SHA256.HashData(Encoding.UTF8.GetBytes(password)),
                    Convert.FromHexString(stored));
                shouldUpgrade = ok;
                return ok;
            }

            var webResult = LegacyWebHasher.VerifyHashedPassword(username, stored, password);
            if (webResult != PasswordVerificationResult.Failed)
            {
                shouldUpgrade = true;
                return true;
            }
        }
        catch
        {
            return false;
        }
        return false;
    }

    public static byte[] ComputeSpeakingWordKey(string level, string hanzi, string pinyin) =>
        SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new[]
        {
            level.Trim().Normalize(),
            hanzi.Trim().Normalize(),
            pinyin.Trim().Normalize()
        }));

    private static byte[] Derive(string password, byte[] salt) =>
        Rfc2898DeriveBytes.Pbkdf2(password, salt, 600000, HashAlgorithmName.SHA256, 32);
}

public interface IStudyStore
{
    Task<UnifiedUser?> FindAccountAsync(string usernameOrEmail, CancellationToken token);
    Task<UnifiedUser?> GetUserByIdAsync(int userId, CancellationToken token);
    Task<(bool Created, string? Error, UnifiedUser? User)> CreateAccountAsync(
        string usernameOrEmail, string password, string? fullName, CancellationToken token);
    Task UpgradePasswordAndTouchLoginAsync(int userId, string? upgradedHash, CancellationToken token);
    Task<Lesson> GetLessonAsync(int userId, int level, int page, CancellationToken token);
    Task<IReadOnlyList<LessonCatalogEntry>> GetLessonCatalogAsync(int userId, int level, CancellationToken token);
    Task SaveProgressAsync(int userId, int wordId, int level, bool learned, CancellationToken token, string? hanzi = null);
    Task RecordSkillActivityAsync(int userId, string skill, int? correct, int? total,
        string? itemKey, string? speakingLevel, string? speakingHanzi, string? speakingPinyin, CancellationToken token);
    Task<StudyActivity> GetActivityAsync(int userId, CancellationToken token);
    Task<DesktopUserStats> SyncAndGetUserStatsAsync(int userId, int? totalLearnedWords, CancellationToken token);
    Task<IReadOnlyList<ArenaStandingEntry>> GetArenaStandingsAsync(int userId, string period, CancellationToken token);
    Task SaveArenaMatchAsync(int userId, Guid? matchId, string mode, int totalQuestions, int correctCount, int durationSeconds, CancellationToken token);
    Task<IReadOnlyList<VocabSearchHit>> SearchVocabularyAsync(int userId, string? query, int? levelFilter, bool onlyLearned, int limit, CancellationToken token);
    Task<(bool Ok, string Message, UnifiedUser? User)> UpdateProfileAsync(int userId, string fullName, string? email, CancellationToken token);
    Task<(bool Ok, string Message)> ChangePasswordAsync(int userId, string oldPassword, string newPassword, CancellationToken token);
}

public sealed class StudyStore(IConfiguration configuration) : IStudyStore
{
    private static readonly ConcurrentDictionary<int, DesktopLevelTemplate> SharedTemplateCache = new();
    private static readonly SemaphoreSlim TemplateBuildLock = new(1, 1);
    private static readonly TimeSpan TemplateCacheTtl = TimeSpan.FromMinutes(15);
    private sealed record RawVocabRow(
        int Id,
        string DbLevel,
        int OrderNumber,
        string RawWord,
        string Pinyin,
        string RawMeaning,
        string? ExampleHanzi,
        string? ExamplePinyin,
        string? ExampleMeaning,
        bool IsMastered,
        int PracticeCount,
        DateTime? LastPracticed);

    private static string? s_resolvedConnString;
    private static readonly object ConnResolveLock = new();

    private SqlConnection CreateConnection()
    {
        if (s_resolvedConnString is null)
        {
            lock (ConnResolveLock)
            {
                if (s_resolvedConnString is null)
                {
                    string raw = configuration.GetConnectionString("QuizDb")
                        ?? throw new InvalidOperationException("Thiếu cấu hình ConnectionStrings:QuizDb.");
                    s_resolvedConnString = OptimizeLocalNamedInstancePipe(raw);
                }
            }
        }
        return new SqlConnection(s_resolvedConnString);
    }

    private static string OptimizeLocalNamedInstancePipe(string rawConnectionString)
    {
        if (!OperatingSystem.IsWindows()) return rawConnectionString;
        try
        {
            var builder = new SqlConnectionStringBuilder(rawConnectionString);
            string ds = (builder.DataSource ?? "").Trim();
            if (ds.StartsWith("np:", StringComparison.OrdinalIgnoreCase) ||
                ds.StartsWith("tcp:", StringComparison.OrdinalIgnoreCase) ||
                ds.Contains(','))
            {
                return rawConnectionString;
            }

            int slash = ds.IndexOf('\\');
            if (slash <= 0) return rawConnectionString;

            string host = ds[..slash].Trim();
            string instance = ds[(slash + 1)..].Trim();
            if (instance.Length == 0) return rawConnectionString;

            bool isLocal = host is "." or "(local)" ||
                           host.Equals("localhost", StringComparison.OrdinalIgnoreCase) ||
                           host.Equals(Environment.MachineName, StringComparison.OrdinalIgnoreCase);
            if (!isLocal) return rawConnectionString;

            string[] fastPipeCandidates =
            [
                $@"np:\\.\pipe\SQLLocal\{instance}",
                $@"np:\\.\pipe\MSSQL${instance}\sql\query"
            ];

            foreach (string pipeDs in fastPipeCandidates)
            {
                try
                {
                    var probeBuilder = new SqlConnectionStringBuilder(rawConnectionString)
                    {
                        DataSource = pipeDs,
                        ConnectTimeout = 1
                    };
                    using var probe = new SqlConnection(probeBuilder.ConnectionString);
                    probe.Open();

                    var finalBuilder = new SqlConnectionStringBuilder(rawConnectionString)
                    {
                        DataSource = pipeDs
                    };
                    return finalBuilder.ConnectionString;
                }
                catch
                {
                    // Try next candidate
                }
            }
        }
        catch
        {
            // Keep original connection string
        }
        return rawConnectionString;
    }

    public async Task<UnifiedUser?> FindAccountAsync(string usernameOrEmail, CancellationToken token)
    {
        string clean = (usernameOrEmail ?? "").Trim();
        if (clean.Length == 0) return null;

        await using var connection = CreateConnection();
        await connection.OpenAsync(token);
        using var command = new SqlCommand("""
            SELECT TOP (1) Id, Username, Email, FullName, PasswordHash, AvatarUrl, IsPremium,
                   WordsLearnedCount, ListeningCount, WritingCount, ReadingCount, SentenceCount,
                   StreakDays, CurrentLevel, CreatedAt, LastLoginAt
            FROM dbo.Users
            WHERE LOWER(Username) = LOWER(@Input) OR LOWER(Email) = LOWER(@Input)
            ORDER BY CASE WHEN LOWER(Email) = LOWER(@Input) THEN 0 ELSE 1 END;
            """, connection);
        command.Parameters.Add("@Input", SqlDbType.NVarChar, 200).Value = clean;
        await using var reader = await command.ExecuteReaderAsync(token);
        return await reader.ReadAsync(token) ? ReadUser(reader) : null;
    }

    public async Task<UnifiedUser?> GetUserByIdAsync(int userId, CancellationToken token)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(token);
        using var command = new SqlCommand("""
            SELECT TOP (1) Id, Username, Email, FullName, PasswordHash, AvatarUrl, IsPremium,
                   WordsLearnedCount, ListeningCount, WritingCount, ReadingCount, SentenceCount,
                   StreakDays, CurrentLevel, CreatedAt, LastLoginAt
            FROM dbo.Users
            WHERE Id = @Id;
            """, connection);
        command.Parameters.Add("@Id", SqlDbType.Int).Value = userId;
        await using var reader = await command.ExecuteReaderAsync(token);
        return await reader.ReadAsync(token) ? ReadUser(reader) : null;
    }

    public async Task<(bool Created, string? Error, UnifiedUser? User)> CreateAccountAsync(
        string usernameOrEmail, string password, string? fullName, CancellationToken token)
    {
        string cleanInput = (usernameOrEmail ?? "").Trim();
        if (cleanInput.Length < 3)
            return (false, "Tên đăng nhập hoặc Email cần tối thiểu 3 ký tự.", null);
        if (string.IsNullOrWhiteSpace(password) || password.Length < 6)
            return (false, "Mật khẩu phải có độ dài tối thiểu 6 ký tự.", null);

        string username = cleanInput.Contains('@') ? cleanInput.Split('@')[0] : cleanInput;
        string email = cleanInput.Contains('@') ? cleanInput : $"{cleanInput}@mocngu.edu.vn";
        string displayName = string.IsNullOrWhiteSpace(fullName) ? username : fullName.Trim();
        string hash = UnifiedPassword.Hash(password);

        await using var connection = CreateConnection();
        await connection.OpenAsync(token);

        using (var checkCmd = new SqlCommand(
            "SELECT COUNT(*) FROM dbo.Users WHERE LOWER(Username) = LOWER(@U) OR LOWER(Email) = LOWER(@E)", connection))
        {
            checkCmd.Parameters.Add("@U", SqlDbType.NVarChar, 100).Value = username;
            checkCmd.Parameters.Add("@E", SqlDbType.NVarChar, 200).Value = email;
            int exists = Convert.ToInt32(await checkCmd.ExecuteScalarAsync(token));
            if (exists > 0)
                return (false, "Tài khoản hoặc Email này đã tồn tại trên hệ thống!", null);
        }

        using var insertCmd = new SqlCommand("""
            INSERT INTO dbo.Users (
                Username, Email, FullName, PasswordHash, AvatarUrl, IsPremium,
                WordsLearnedCount, ListeningCount, WritingCount, ReadingCount, SentenceCount,
                StreakDays, CurrentLevel, CreatedAt, LastLoginAt
            )
            OUTPUT INSERTED.Id
            VALUES (
                @Username, @Email, @FullName, @PasswordHash, N'Assets/avatar_minhdat.png', 1,
                0, 0, 0, 0, 0,
                0, N'HSK 1', GETDATE(), GETDATE()
            );
            """, connection);
        insertCmd.Parameters.Add("@Username", SqlDbType.NVarChar, 100).Value = username;
        insertCmd.Parameters.Add("@Email", SqlDbType.NVarChar, 200).Value = email;
        insertCmd.Parameters.Add("@FullName", SqlDbType.NVarChar, 200).Value = displayName;
        insertCmd.Parameters.Add("@PasswordHash", SqlDbType.NVarChar, 256).Value = hash;

        try
        {
            int newId = Convert.ToInt32(await insertCmd.ExecuteScalarAsync(token));
            var created = await GetUserByIdAsync(newId, token);
            return (true, null, created);
        }
        catch (SqlException ex) when (ex.Number is 2601 or 2627)
        {
            return (false, "Tài khoản hoặc Email này đã tồn tại trên hệ thống!", null);
        }
    }

    public async Task UpgradePasswordAndTouchLoginAsync(int userId, string? upgradedHash, CancellationToken token)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(token);
        using var cmd = new SqlCommand(upgradedHash is not null
            ? "UPDATE dbo.Users SET LastLoginAt = GETDATE(), PasswordHash = @Hash WHERE Id = @Id"
            : "UPDATE dbo.Users SET LastLoginAt = GETDATE() WHERE Id = @Id", connection);
        cmd.Parameters.Add("@Id", SqlDbType.Int).Value = userId;
        if (upgradedHash is not null)
            cmd.Parameters.Add("@Hash", SqlDbType.NVarChar, 256).Value = upgradedHash;
        await cmd.ExecuteNonQueryAsync(token);
    }

    public async Task<StudyActivity> GetActivityAsync(int userId, CancellationToken token)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(token);

        using var command = new SqlCommand("""
            SELECT TOP (1)
                   CASE WHEN v.Level LIKE N'HSK 3.0 - %' THEN TRY_CONVERT(int, RIGHT(v.Level, 1))
                        WHEN v.Level LIKE N'HSK %' THEN TRY_CONVERT(int, RIGHT(v.Level, 1))
                        ELSE 1 END AS LevelNum,
                   v.Id
            FROM dbo.UserWordProgress p
            JOIN dbo.ChineseVocabularies v ON p.VocabId = v.Id
            WHERE p.UserId = @UserId AND p.IsMastered = 1 AND v.Level LIKE N'HSK%'
            ORDER BY p.LastPracticed DESC, v.Id;

            SELECT CONVERT(date, CompletedAt) FROM dbo.UserStudyEvents WHERE UserId = @UserId
            UNION
            SELECT CONVERT(date, CompletedAt) FROM dbo.QuizHistory WHERE UserId = @UserId
            UNION
            SELECT CONVERT(date, LastPracticed) FROM dbo.UserWordProgress WHERE UserId = @UserId AND LastPracticed IS NOT NULL;
            """, connection);
        command.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;

        int? lastLevel = null;
        int? lastVocabId = null;
        var days = new List<DateOnly>();

        await using (var reader = await command.ExecuteReaderAsync(token))
        {
            if (await reader.ReadAsync(token) && !reader.IsDBNull(0))
            {
                lastLevel = reader.GetInt32(0);
                lastVocabId = reader.GetInt32(1);
            }
            await reader.NextResultAsync(token);
            while (await reader.ReadAsync(token))
            {
                if (!reader.IsDBNull(0))
                    days.Add(DateOnly.FromDateTime(reader.GetDateTime(0)));
            }
        }

        StudyPosition? lastPos = null;
        if (lastLevel is >= 1 and <= 6 && lastVocabId is int vid)
        {
            var (_, lessons) = await LoadDesktopLevelAsync(connection, userId, lastLevel.Value, token);
            int lessonIdx = Array.FindIndex(lessons, l => l.Words.Any(w => w.Id == vid));
            int page = lessonIdx >= 0 ? lessonIdx + 1 : 1;
            int resolvedId = lessonIdx >= 0 ? vid : (lessons.FirstOrDefault()?.Words.FirstOrDefault()?.Id ?? vid);
            lastPos = new StudyPosition(lastLevel.Value, page, resolvedId, false);
        }

        return new StudyActivity(lastPos, days);
    }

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
        string legacyLevel = $"HSK {level}";
        string hsk30Level = $"HSK 3.0 - {level}";

        // Check whether this user has any custom user-owned vocabulary rows in this level
        bool hasCustomWords;
        using (var customCheckCmd = new SqlCommand("""
            SELECT TOP (1) 1
            FROM dbo.ChineseVocabularies
            WHERE OwnerUserId = @UserId AND Level IN (@LegacyLevel, @Hsk30Level);
            """, connection))
        {
            customCheckCmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
            customCheckCmd.Parameters.Add("@LegacyLevel", SqlDbType.NVarChar, 20).Value = legacyLevel;
            customCheckCmd.Parameters.Add("@Hsk30Level", SqlDbType.NVarChar, 20).Value = hsk30Level;
            hasCustomWords = await customCheckCmd.ExecuteScalarAsync(token) is not null;
        }

        if (!hasCustomWords)
        {
            var template = await GetOrBuildSharedTemplateAsync(connection, level, legacyLevel, hsk30Level, token);

            // Fast indexed lookup of ONLY this user's practiced/mastered words in this level (< 2ms!)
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
                progCmd.Parameters.Add("@LegacyLevel", SqlDbType.NVarChar, 20).Value = legacyLevel;
                progCmd.Parameters.Add("@Hsk30Level", SqlDbType.NVarChar, 20).Value = hsk30Level;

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
            cmd.Parameters.Add("@LegacyLevel", SqlDbType.NVarChar, 20).Value = legacyLevel;
            cmd.Parameters.Add("@Hsk30Level", SqlDbType.NVarChar, 20).Value = hsk30Level;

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
        command.Parameters.Add("@LegacyLevel", SqlDbType.NVarChar, 20).Value = legacyLevel;
        command.Parameters.Add("@Hsk30Level", SqlDbType.NVarChar, 20).Value = hsk30Level;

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
        string legacyLevel = $"HSK {level}";
        string hsk30Level = $"HSK 3.0 - {level}";
        string cleanHanzi = string.IsNullOrWhiteSpace(hanzi) ? string.Empty : HskVietnameseDictionary.CleanWord(hanzi);

        await using var connection = CreateConnection();
        await connection.OpenAsync(token);

        // Apply mastery or unlearn across ALL duplicate sibling rows (both HSK X and HSK 3.0 - X) identically to Desktop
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

            UPDATE dbo.Users SET CurrentLevel = @LegacyLevel WHERE Id = @UserId;

            COMMIT;
            """, connection);
        command.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
        command.Parameters.Add("@WordId", SqlDbType.Int).Value = wordId;
        command.Parameters.Add("@ExplicitHanzi", SqlDbType.NVarChar, 100).Value = cleanHanzi;
        command.Parameters.Add("@Learned", SqlDbType.Bit).Value = learned;
        command.Parameters.Add("@LegacyLevel", SqlDbType.NVarChar, 20).Value = legacyLevel;
        command.Parameters.Add("@Hsk30Level", SqlDbType.NVarChar, 20).Value = hsk30Level;
        string itemIdentity = cleanHanzi.Length > 0 ? cleanHanzi : wordId.ToString();
        command.Parameters.Add("@ItemKey", SqlDbType.NVarChar, 128).Value = $"vocab:{itemIdentity}:{DateTime.Now:yyyyMMdd}";
        await command.ExecuteNonQueryAsync(token);

        int totalLearned = 0;
        for (int lv = 1; lv <= 6; lv++)
        {
            var (merged, _) = await LoadDesktopLevelAsync(connection, userId, lv, token);
            totalLearned += merged.Count(w => w.Learned);
        }
        await SyncAndGetUserStatsInternalAsync(connection, userId, totalLearned, token);
    }

    public async Task RecordSkillActivityAsync(int userId, string skill, int? correct, int? total,
        string? itemKey, string? speakingLevel, string? speakingHanzi, string? speakingPinyin, CancellationToken token)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(token);

        using (var cmd = new SqlCommand("""
            INSERT dbo.UserStudyEvents (UserId, Skill, Correct, Total, ItemKey, CompletedAt)
            SELECT @UserId, @Skill, @Correct, @Total, @ItemKey, GETDATE()
            WHERE @ItemKey IS NULL OR NOT EXISTS (
                SELECT 1 FROM dbo.UserStudyEvents WITH (UPDLOCK, HOLDLOCK)
                WHERE UserId = @UserId AND Skill = @Skill AND ItemKey = @ItemKey
            );
            """, connection))
        {
            cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
            cmd.Parameters.Add("@Skill", SqlDbType.NVarChar, 20).Value = skill;
            cmd.Parameters.Add("@Correct", SqlDbType.Int).Value = (object?)correct ?? DBNull.Value;
            cmd.Parameters.Add("@Total", SqlDbType.Int).Value = (object?)total ?? DBNull.Value;
            cmd.Parameters.Add("@ItemKey", SqlDbType.NVarChar, 128).Value = (object?)itemKey ?? DBNull.Value;
            await cmd.ExecuteNonQueryAsync(token);
        }

        if (string.Equals(skill, "Quiz", StringComparison.OrdinalIgnoreCase) && total is >= 5)
        {
            double pct = Math.Round((correct ?? 0) * 100.0 / total.Value, 1);
            using var quizCmd = new SqlCommand("""
                INSERT dbo.QuizHistory (TotalQuestions, CorrectCount, ScorePercentage, TimeTakenSeconds, CompletedAt, UserId, Mode)
                VALUES (@Total, @Correct, @Pct, 0, GETDATE(), @UserId, N'Mobile');
                """, connection);
            quizCmd.Parameters.Add("@Total", SqlDbType.Int).Value = total.Value;
            quizCmd.Parameters.Add("@Correct", SqlDbType.Int).Value = correct ?? 0;
            quizCmd.Parameters.Add("@Pct", SqlDbType.Float).Value = pct;
            quizCmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
            await quizCmd.ExecuteNonQueryAsync(token);
        }

        if (string.Equals(skill, "Speaking", StringComparison.OrdinalIgnoreCase) &&
            !string.IsNullOrWhiteSpace(speakingHanzi))
        {
            string lvlBase = (speakingLevel ?? "HSK 1").Trim();
            string hsk30Base = lvlBase.StartsWith("HSK ", StringComparison.OrdinalIgnoreCase) && lvlBase.Length == 5
                ? $"HSK 3.0 - {lvlBase[^1]}"
                : lvlBase;

            var keysToSave = new List<byte[]>
            {
                UnifiedPassword.ComputeSpeakingWordKey(lvlBase, speakingHanzi, speakingPinyin ?? "")
            };

            // Also compute exact SourceWordKeys for every sibling row in ChineseVocabularies (HSK X and HSK 3.0 - X)
            using (var sibCmd = new SqlCommand("""
                SELECT Level, Word, Pinyin FROM dbo.ChineseVocabularies
                WHERE Level IN (@L1, @L2)
                  AND (CASE WHEN Word LIKE N'%[0-9]' THEN LEFT(Word, LEN(Word) - 1) ELSE Word END) = @CleanHanzi
                """, connection))
            {
                sibCmd.Parameters.Add("@L1", SqlDbType.NVarChar, 20).Value = lvlBase;
                sibCmd.Parameters.Add("@L2", SqlDbType.NVarChar, 20).Value = hsk30Base;
                sibCmd.Parameters.Add("@CleanHanzi", SqlDbType.NVarChar, 100).Value = speakingHanzi.Trim();
                await using var sibReader = await sibCmd.ExecuteReaderAsync(token);
                while (await sibReader.ReadAsync(token))
                {
                    keysToSave.Add(UnifiedPassword.ComputeSpeakingWordKey(
                        sibReader.GetString(0), sibReader.GetString(1), sibReader.GetString(2)));
                }
            }

            foreach (var keyBytes in keysToSave.DistinctBy(Convert.ToHexString))
            {
                using var spkCmd = new SqlCommand("""
                    INSERT dbo.SpeakingWordProgress (UserId, WordKey)
                    SELECT @UserId, @WordKey
                    WHERE NOT EXISTS (
                        SELECT 1 FROM dbo.SpeakingWordProgress WITH (UPDLOCK, HOLDLOCK)
                        WHERE UserId = @UserId AND WordKey = @WordKey
                    );
                    """, connection);
                spkCmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
                spkCmd.Parameters.Add("@WordKey", SqlDbType.Binary, 32).Value = keyBytes;
                await spkCmd.ExecuteNonQueryAsync(token);
            }
        }

        await SyncAndGetUserStatsInternalAsync(connection, userId, null, token);
    }

    public async Task<DesktopUserStats> SyncAndGetUserStatsAsync(int userId, int? totalLearnedWords, CancellationToken token)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(token);
        return await SyncAndGetUserStatsInternalAsync(connection, userId, totalLearnedWords, token);
    }

    private static async Task<DesktopUserStats> SyncAndGetUserStatsInternalAsync(
        SqlConnection connection, int userId, int? totalLearnedWords, CancellationToken token)
    {
        // Exact match with Desktop's LearningProgressStore.GetPracticeCountsAsync() + GetDailyAsync()
        using var cmd = new SqlCommand("""
            SELECT Skill, COUNT(*) FROM dbo.UserStudyEvents WHERE UserId = @UserId GROUP BY Skill;
            SELECT COUNT(*) FROM dbo.QuizHistory WHERE UserId = @UserId;
            SELECT
                (SELECT COUNT(*) FROM dbo.UserWordProgress WHERE UserId = @UserId AND LastPracticed >= @Today),
                (SELECT COUNT(*) FROM dbo.UserStudyEvents
                     WHERE UserId = @UserId AND CompletedAt >= @Today
                       AND Skill IN (N'Listening', N'ListeningWithHint', N'Typing', N'Sentence', N'Speaking', N'Reading', N'Handwriting', N'Vocabulary'))
                + (SELECT COUNT(*) FROM dbo.QuizHistory WHERE UserId = @UserId AND CompletedAt >= @Today);
            SELECT CONVERT(date, CompletedAt) FROM dbo.UserStudyEvents WHERE UserId = @UserId
            UNION
            SELECT CONVERT(date, CompletedAt) FROM dbo.QuizHistory WHERE UserId = @UserId
            UNION
            SELECT CONVERT(date, LastPracticed) FROM dbo.UserWordProgress WHERE UserId = @UserId AND LastPracticed IS NOT NULL;
            """, connection);
        cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
        cmd.Parameters.Add("@Today", SqlDbType.Date).Value = DateTime.Today;

        var skillCounts = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        int quizHistoryCount = 0;
        int todayWords = 0;
        int todayExercises = 0;
        var days = new HashSet<DateOnly>();

        await using (var reader = await cmd.ExecuteReaderAsync(token))
        {
            while (await reader.ReadAsync(token))
                skillCounts[reader.GetString(0)] = reader.GetInt32(1);

            if (await reader.NextResultAsync(token) && await reader.ReadAsync(token))
                quizHistoryCount = reader.GetInt32(0);

            if (await reader.NextResultAsync(token) && await reader.ReadAsync(token))
            {
                todayWords = reader.GetInt32(0);
                todayExercises = reader.GetInt32(1);
            }

            if (await reader.NextResultAsync(token))
            {
                while (await reader.ReadAsync(token))
                {
                    if (!reader.IsDBNull(0))
                        days.Add(DateOnly.FromDateTime(reader.GetDateTime(0)));
                }
            }
        }

        int streak = 0;
        if (days.Count > 0)
        {
            var cursor = DateOnly.FromDateTime(DateTime.Today);
            if (!days.Contains(cursor)) cursor = cursor.AddDays(-1);
            while (days.Contains(cursor))
            {
                streak++;
                cursor = cursor.AddDays(-1);
            }
        }

        int listening = skillCounts.GetValueOrDefault("Listening") + skillCounts.GetValueOrDefault("ListeningWithHint");
        int speaking = skillCounts.GetValueOrDefault("Speaking");
        int writing = skillCounts.GetValueOrDefault("Typing") + skillCounts.GetValueOrDefault("Handwriting");
        int quizEvents = skillCounts.GetValueOrDefault("Quiz");
        int reading = Math.Max(quizHistoryCount, quizEvents) + skillCounts.GetValueOrDefault("Reading");
        int sentence = skillCounts.GetValueOrDefault("Sentence");

        // Heal & synchronize dbo.Users summary columns so SQL, Desktop, and Mobile are 100% consistent
        using var updateCmd = new SqlCommand(totalLearnedWords is not null
            ? """
              UPDATE dbo.Users
              SET WordsLearnedCount = @Words,
                  ListeningCount = @Listening,
                  WritingCount = @Writing,
                  ReadingCount = @Reading,
                  SentenceCount = @Sentence,
                  StreakDays = @Streak
              WHERE Id = @UserId;
              """
            : """
              UPDATE dbo.Users
              SET ListeningCount = @Listening,
                  WritingCount = @Writing,
                  ReadingCount = @Reading,
                  SentenceCount = @Sentence,
                  StreakDays = @Streak
              WHERE Id = @UserId;
              """, connection);
        if (totalLearnedWords is int wl)
            updateCmd.Parameters.Add("@Words", SqlDbType.Int).Value = wl;
        updateCmd.Parameters.Add("@Listening", SqlDbType.Int).Value = listening;
        updateCmd.Parameters.Add("@Writing", SqlDbType.Int).Value = writing;
        updateCmd.Parameters.Add("@Reading", SqlDbType.Int).Value = reading;
        updateCmd.Parameters.Add("@Sentence", SqlDbType.Int).Value = sentence;
        updateCmd.Parameters.Add("@Streak", SqlDbType.Int).Value = streak;
        updateCmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
        await updateCmd.ExecuteNonQueryAsync(token);

        return new DesktopUserStats(
            ListeningCount: listening,
            SpeakingCount: speaking,
            WritingCount: writing,
            ReadingCount: reading,
            SentenceCount: sentence,
            TodayWords: todayWords,
            TodayExercises: todayExercises,
            StreakDays: streak);
    }

    public async Task<IReadOnlyList<ArenaStandingEntry>> GetArenaStandingsAsync(int userId, string period, CancellationToken token)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(token);

        using (var ensureCmd = new SqlCommand("""
            IF COL_LENGTH(N'dbo.QuizHistory', N'UserId') IS NULL
                ALTER TABLE dbo.QuizHistory ADD UserId INT NULL;
            IF COL_LENGTH(N'dbo.QuizHistory', N'Mode') IS NULL
                ALTER TABLE dbo.QuizHistory ADD Mode NVARCHAR(50) NULL;
            IF COL_LENGTH(N'dbo.QuizHistory', N'ArenaMatchId') IS NULL
                ALTER TABLE dbo.QuizHistory ADD ArenaMatchId UNIQUEIDENTIFIER NULL;
            """, connection))
        {
            await ensureCmd.ExecuteNonQueryAsync(token);
        }

        DateTime today = DateTime.Today;
        DateTime start = period?.Trim().ToLowerInvariant() switch
        {
            "week" or "tuần này" => today.AddDays(-((int)today.DayOfWeek + 6) % 7),
            "month" or "tháng này" => new DateTime(today.Year, today.Month, 1),
            _ => new DateTime(1753, 1, 1)
        };

        using var cmd = new SqlCommand("""
            WITH totals AS (
                SELECT q.UserId,
                       SUM(CONVERT(bigint, q.CorrectCount)) AS Points,
                       COUNT(*) AS Attempts,
                       SUM(CONVERT(bigint, q.TotalQuestions)) AS Total
                FROM dbo.QuizHistory q
                WHERE q.UserId IS NOT NULL
                  AND q.CompletedAt >= @Start
                  AND q.TotalQuestions > 0
                GROUP BY q.UserId
            ),
            ranked AS (
                SELECT t.UserId,
                       t.Points,
                       t.Attempts,
                       t.Total,
                       RANK() OVER (ORDER BY t.Points DESC) AS Position,
                       ROW_NUMBER() OVER (ORDER BY t.Points DESC, t.UserId) AS RowNo
                FROM totals t
            )
            SELECT r.Position, r.UserId, COALESCE(NULLIF(u.FullName, N''), u.Username), r.Points, r.Attempts, r.Total
            FROM ranked r
            LEFT JOIN dbo.Users u ON u.Id = r.UserId
            WHERE r.RowNo <= 10 OR r.UserId = @UserId
            ORDER BY r.RowNo;
            """, connection);
        cmd.Parameters.Add("@Start", SqlDbType.DateTime).Value = start;
        cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;

        var rows = new List<ArenaStandingEntry>();
        await using var reader = await cmd.ExecuteReaderAsync(token);
        while (await reader.ReadAsync(token))
        {
            int rank = Convert.ToInt32(reader.GetInt64(0));
            int uid = reader.GetInt32(1);
            string rawName = reader.IsDBNull(2) ? $"Học viên {uid}" : reader.GetString(2);
            bool isMe = uid == userId;
            rows.Add(new ArenaStandingEntry(
                Rank: rank,
                Name: isMe ? $"{rawName} (Bạn)" : rawName,
                Points: reader.GetInt64(3),
                Attempts: reader.GetInt32(4),
                Total: reader.GetInt64(5),
                IsMe: isMe));
        }
        return rows;
    }

    public async Task SaveArenaMatchAsync(int userId, Guid? matchId, string mode, int totalQuestions, int correctCount, int durationSeconds, CancellationToken token)
    {
        if (userId <= 0 || totalQuestions <= 0) return;
        int clampedCorrect = Math.Clamp(correctCount, 0, totalQuestions);
        double pct = Math.Round(100.0 * clampedCorrect / totalQuestions, 1);

        await using var connection = CreateConnection();
        await connection.OpenAsync(token);

        using (var ensureCmd = new SqlCommand("""
            IF COL_LENGTH(N'dbo.QuizHistory', N'UserId') IS NULL
                ALTER TABLE dbo.QuizHistory ADD UserId INT NULL;
            IF COL_LENGTH(N'dbo.QuizHistory', N'Mode') IS NULL
                ALTER TABLE dbo.QuizHistory ADD Mode NVARCHAR(50) NULL;
            IF COL_LENGTH(N'dbo.QuizHistory', N'ArenaMatchId') IS NULL
                ALTER TABLE dbo.QuizHistory ADD ArenaMatchId UNIQUEIDENTIFIER NULL;
            """, connection))
        {
            await ensureCmd.ExecuteNonQueryAsync(token);
        }

        using (var insertCmd = new SqlCommand("""
            INSERT INTO dbo.QuizHistory (UserId, Mode, TotalQuestions, CorrectCount, ScorePercentage, TimeTakenSeconds, CompletedAt, ArenaMatchId)
            SELECT @UserId, @Mode, @Total, @Correct, @Pct, @Duration, GETDATE(), @MatchId
            WHERE @MatchId IS NULL OR NOT EXISTS (
                SELECT 1 FROM dbo.QuizHistory WITH (UPDLOCK, HOLDLOCK) WHERE ArenaMatchId = @MatchId
            );
            """, connection))
        {
            insertCmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
            insertCmd.Parameters.Add("@Mode", SqlDbType.NVarChar, 50).Value = string.IsNullOrWhiteSpace(mode) ? "HanziToMeaning" : mode.Trim();
            insertCmd.Parameters.Add("@Total", SqlDbType.Int).Value = totalQuestions;
            insertCmd.Parameters.Add("@Correct", SqlDbType.Int).Value = clampedCorrect;
            insertCmd.Parameters.Add("@Pct", SqlDbType.Float).Value = pct;
            insertCmd.Parameters.Add("@Duration", SqlDbType.Int).Value = Math.Max(1, durationSeconds);
            insertCmd.Parameters.Add("@MatchId", SqlDbType.UniqueIdentifier).Value = (object?)matchId ?? DBNull.Value;
            await insertCmd.ExecuteNonQueryAsync(token);
        }

        await RecordSkillActivityAsync(
            userId,
            "Quiz",
            clampedCorrect,
            totalQuestions,
            matchId.HasValue ? $"arena:{matchId.Value:N}" : null,
            null,
            null,
            null,
            token);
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

        int[] levelsToScan = levelFilter is >= 1 and <= 6
            ? [levelFilter.Value]
            : [1, 2, 3, 4, 5, 6];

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

    public async Task<(bool Ok, string Message, UnifiedUser? User)> UpdateProfileAsync(
        int userId, string fullName, string? email, CancellationToken token)
    {
        string cleanName = (fullName ?? "").Trim();
        if (cleanName.Length < 2)
            return (false, "Họ và tên cần có ít nhất 2 ký tự.", null);

        await using var connection = CreateConnection();
        await connection.OpenAsync(token);

        var current = await GetUserByIdAsync(userId, token);
        if (current is null)
            return (false, "Không tìm thấy hồ sơ người học.", null);

        string targetEmail = string.IsNullOrWhiteSpace(email) ? current.Email : email.Trim();
        if (!string.Equals(targetEmail, current.Email, StringComparison.OrdinalIgnoreCase))
        {
            using var checkCmd = new SqlCommand(
                "SELECT COUNT(*) FROM dbo.Users WHERE LOWER(Email) = LOWER(@E) AND Id <> @Id", connection);
            checkCmd.Parameters.Add("@E", SqlDbType.NVarChar, 200).Value = targetEmail;
            checkCmd.Parameters.Add("@Id", SqlDbType.Int).Value = userId;
            if (Convert.ToInt32(await checkCmd.ExecuteScalarAsync(token)) > 0)
                return (false, "Email này đã được sử dụng bởi tài khoản khác.", null);
        }

        using var updateCmd = new SqlCommand(
            "UPDATE dbo.Users SET FullName = @Name, Email = @Email WHERE Id = @Id", connection);
        updateCmd.Parameters.Add("@Name", SqlDbType.NVarChar, 200).Value = cleanName;
        updateCmd.Parameters.Add("@Email", SqlDbType.NVarChar, 200).Value = targetEmail;
        updateCmd.Parameters.Add("@Id", SqlDbType.Int).Value = userId;
        await updateCmd.ExecuteNonQueryAsync(token);

        var updated = await GetUserByIdAsync(userId, token);
        return (true, "Đã lưu cập nhật hồ sơ thành công!", updated);
    }

    public async Task<(bool Ok, string Message)> ChangePasswordAsync(
        int userId, string oldPassword, string newPassword, CancellationToken token)
    {
        if (string.IsNullOrEmpty(oldPassword))
            return (false, "Vui lòng nhập mật khẩu hiện tại.");
        if (string.IsNullOrWhiteSpace(newPassword) || newPassword.Length < 6)
            return (false, "Mật khẩu mới cần tối thiểu 6 ký tự.");

        var current = await GetUserByIdAsync(userId, token);
        if (current is null)
            return (false, "Không tìm thấy tài khoản.");

        if (!UnifiedPassword.Verify(current.Username, oldPassword, current.PasswordHash, out _))
            return (false, "Mật khẩu hiện tại chưa chính xác.");

        string newHash = UnifiedPassword.Hash(newPassword);
        await using var connection = CreateConnection();
        await connection.OpenAsync(token);
        using var cmd = new SqlCommand(
            "UPDATE dbo.Users SET PasswordHash = @Hash WHERE Id = @Id", connection);
        cmd.Parameters.Add("@Hash", SqlDbType.NVarChar, 256).Value = newHash;
        cmd.Parameters.Add("@Id", SqlDbType.Int).Value = userId;
        await cmd.ExecuteNonQueryAsync(token);

        return (true, "Đổi mật khẩu thành công!");
    }

    private static UnifiedUser ReadUser(SqlDataReader reader) => new(
        Id: reader.GetInt32(0),
        Username: reader.GetString(1),
        Email: reader.GetString(2),
        FullName: reader.GetString(3),
        PasswordHash: reader.GetString(4),
        AvatarUrl: reader.IsDBNull(5) ? "" : reader.GetString(5),
        IsPremium: reader.GetBoolean(6),
        WordsLearnedCount: reader.GetInt32(7),
        ListeningCount: reader.GetInt32(8),
        WritingCount: reader.GetInt32(9),
        ReadingCount: reader.GetInt32(10),
        SentenceCount: reader.GetInt32(11),
        StreakDays: reader.GetInt32(12),
        CurrentLevel: reader.GetString(13),
        CreatedAt: reader.GetDateTime(14),
        LastLoginAt: reader.IsDBNull(15) ? null : reader.GetDateTime(15));
}
