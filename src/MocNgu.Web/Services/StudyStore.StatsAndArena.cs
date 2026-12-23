using System.Data;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.Data.SqlClient;

namespace MocNgu.Web;

public sealed partial class StudyStore
{
    private static byte[] ComputeSpeakingWordKey(string level, string hanzi, string pinyin) =>
        SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new[]
        {
            level.Trim().Normalize(),
            hanzi.Trim().Normalize(),
            pinyin.Trim().Normalize()
        }));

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
                ComputeSpeakingWordKey(lvlBase, speakingHanzi, speakingPinyin ?? "")
            };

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
                    keysToSave.Add(ComputeSpeakingWordKey(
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

        await EnsureQuizHistoryColumnsAsync(connection, token);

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

        await EnsureQuizHistoryColumnsAsync(connection, token);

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

    private static async Task EnsureQuizHistoryColumnsAsync(SqlConnection connection, CancellationToken token)
    {
        using var ensureCmd = new SqlCommand("""
            IF COL_LENGTH(N'dbo.QuizHistory', N'UserId') IS NULL
                ALTER TABLE dbo.QuizHistory ADD UserId INT NULL;
            IF COL_LENGTH(N'dbo.QuizHistory', N'Mode') IS NULL
                ALTER TABLE dbo.QuizHistory ADD Mode NVARCHAR(50) NULL;
            IF COL_LENGTH(N'dbo.QuizHistory', N'ArenaMatchId') IS NULL
                ALTER TABLE dbo.QuizHistory ADD ArenaMatchId UNIQUEIDENTIFIER NULL;
            """, connection);
        await ensureCmd.ExecuteNonQueryAsync(token);
    }
}
