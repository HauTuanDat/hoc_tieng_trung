using System.Collections.Concurrent;
using System.Data;
using Microsoft.Data.SqlClient;

namespace QuizApp.Services;

internal sealed partial class LearningProgressStore(IDatabaseService database, int userId)
{
    internal const string ListeningWithHint = "ListeningWithHint";
    private static readonly ConcurrentDictionary<string, SemaphoreSlim> SchemaLocks = new();
    private static readonly ConcurrentDictionary<string, byte> ReadySchemas = new();

    private const string Schema = """
        SET XACT_ABORT ON;
        BEGIN TRANSACTION;
        DECLARE @LockResult int;
        EXEC @LockResult = sys.sp_getapplock @Resource = N'MocNgu.AccountLearning.v1',
            @LockMode = 'Exclusive', @LockTimeout = 10000;
        IF @LockResult < 0 THROW 50001, 'Could not initialize account learning data.', 1;

        IF COL_LENGTH(N'dbo.ChineseVocabularies', N'OwnerUserId') IS NULL
            ALTER TABLE dbo.ChineseVocabularies ADD OwnerUserId int NULL REFERENCES dbo.Users(Id);
        IF COL_LENGTH(N'dbo.TypingHistory', N'UserId') IS NULL
            ALTER TABLE dbo.TypingHistory ADD UserId int NULL REFERENCES dbo.Users(Id);
        IF COL_LENGTH(N'dbo.QuizHistory', N'UserId') IS NULL
            ALTER TABLE dbo.QuizHistory ADD UserId int NULL REFERENCES dbo.Users(Id);
        IF COL_LENGTH(N'dbo.QuizHistory', N'Mode') IS NULL
            ALTER TABLE dbo.QuizHistory ADD Mode nvarchar(50) NULL;

        IF OBJECT_ID(N'dbo.UserWordProgress', N'U') IS NULL
            CREATE TABLE dbo.UserWordProgress (
                UserId int NOT NULL REFERENCES dbo.Users(Id),
                VocabId int NOT NULL REFERENCES dbo.ChineseVocabularies(Id) ON DELETE CASCADE,
                IsMastered bit NOT NULL DEFAULT 0,
                PracticeCount int NOT NULL DEFAULT 0,
                LastPracticed datetime2 NULL,
                CONSTRAINT PK_UserWordProgress PRIMARY KEY (UserId, VocabId)
            );
        IF OBJECT_ID(N'dbo.UserTypingProgress', N'U') IS NULL
            CREATE TABLE dbo.UserTypingProgress (
                UserId int NOT NULL REFERENCES dbo.Users(Id),
                Level nvarchar(20) NOT NULL,
                LastIndex int NOT NULL,
                LastVocabId int NOT NULL,
                UpdatedAt datetime2 NOT NULL,
                CONSTRAINT PK_UserTypingProgress PRIMARY KEY (UserId, Level)
            );
        IF OBJECT_ID(N'dbo.UserStudyEvents', N'U') IS NULL
        BEGIN
            CREATE TABLE dbo.UserStudyEvents (
                Id bigint IDENTITY PRIMARY KEY,
                UserId int NOT NULL REFERENCES dbo.Users(Id),
                Skill nvarchar(20) NOT NULL,
                Correct int NULL,
                Total int NULL,
                ItemKey nvarchar(128) NULL,
                CompletedAt datetime2 NOT NULL DEFAULT GETDATE()
            );
            CREATE INDEX IX_UserStudyEvents_Date ON dbo.UserStudyEvents(UserId, CompletedAt);
            CREATE UNIQUE INDEX UX_UserStudyEvents_Item ON dbo.UserStudyEvents(UserId, Skill, ItemKey) WHERE ItemKey IS NOT NULL;
        END;
        IF OBJECT_ID(N'dbo.MocNguIdentity', N'U') IS NULL
        BEGIN
            CREATE TABLE dbo.MocNguIdentity(Id int PRIMARY KEY CHECK(Id=1), InstanceId uniqueidentifier NOT NULL);
            INSERT dbo.MocNguIdentity VALUES(1,NEWID());
        END;
        IF COL_LENGTH(N'dbo.QuizHistory', N'ArenaMatchId') IS NULL
        BEGIN
            ALTER TABLE dbo.QuizHistory ADD ArenaMatchId uniqueidentifier NULL;
            EXEC(N'CREATE UNIQUE INDEX UX_QuizHistory_ArenaMatchId ON dbo.QuizHistory(ArenaMatchId) WHERE ArenaMatchId IS NOT NULL');
        END;
        IF OBJECT_ID(N'dbo.UserDocuments', N'U') IS NULL
            CREATE TABLE dbo.UserDocuments(
                UserId int NOT NULL REFERENCES dbo.Users(Id),
                ItemKey nvarchar(128) NOT NULL,
                Payload nvarchar(max) NOT NULL,
                Revision bigint NOT NULL,
                ModifiedUtc datetime2 NOT NULL,
                CONSTRAINT PK_UserDocuments PRIMARY KEY(UserId,ItemKey)
            );
        COMMIT;
        """;

    internal async Task<SqlConnection> OpenAsync()
    {
        string connectionString = database.ConnectionString;
        var connection = new SqlConnection(connectionString);
        try
        {
            await connection.OpenAsync().ConfigureAwait(false);
            if (ReadySchemas.ContainsKey(connectionString)) return connection;
            var gate = SchemaLocks.GetOrAdd(connectionString, _ => new SemaphoreSlim(1));
            await gate.WaitAsync().ConfigureAwait(false);
            try
            {
                if (!ReadySchemas.ContainsKey(connectionString))
                {
                    await using var command = new SqlCommand(Schema, connection);
                    await command.ExecuteNonQueryAsync().ConfigureAwait(false);
                    ReadySchemas.TryAdd(connectionString, 0);
                }
            }
            finally
            {
                gate.Release();
            }
            return connection;
        }
        catch
        {
            await connection.DisposeAsync().ConfigureAwait(false);
            throw;
        }
    }

    internal async Task RecordAsync(string skill, int? correct = null, int? total = null, string? key = null)
    {
        if (userId <= 0) return;
        try
        {
            await using var connection = await OpenAsync();
            const string sql = """
                INSERT dbo.UserStudyEvents (UserId, Skill, Correct, Total, ItemKey)
                SELECT @UserId, @Skill, @Correct, @Total, @ItemKey
                WHERE @ItemKey IS NULL OR NOT EXISTS (
                    SELECT 1 FROM dbo.UserStudyEvents WITH (UPDLOCK, HOLDLOCK)
                    WHERE UserId = @UserId AND Skill = @Skill AND ItemKey = @ItemKey);
                """;
            await using var command = new SqlCommand(sql, connection);
            command.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
            command.Parameters.Add("@Skill", SqlDbType.NVarChar, 20).Value = skill;
            command.Parameters.Add("@Correct", SqlDbType.Int).Value = (object?)correct ?? DBNull.Value;
            command.Parameters.Add("@Total", SqlDbType.Int).Value = (object?)total ?? DBNull.Value;
            command.Parameters.Add("@ItemKey", SqlDbType.NVarChar, 128).Value = (object?)key ?? DBNull.Value;
            await command.ExecuteNonQueryAsync();
        }
        catch (SqlException error)
        {
            System.Diagnostics.Debug.WriteLine(error);
        }
    }

    internal async Task<(int Streak, int Words, int Exercises)> GetDailyAsync()
    {
        if (userId <= 0) return default;
        await using var connection = await OpenAsync();
        const string sql = """
            SELECT
                (SELECT COUNT(*) FROM dbo.UserWordProgress WHERE UserId = @UserId AND LastPracticed >= @Today),
                (SELECT COUNT(*) FROM dbo.UserStudyEvents
                     WHERE UserId = @UserId AND CompletedAt >= @Today AND Skill IN (N'Listening', @ListeningWithHint, N'Typing', N'Sentence', N'Speaking', N'Reading', N'Handwriting', N'Vocabulary'))
                + (SELECT COUNT(*) FROM dbo.QuizHistory WHERE UserId = @UserId AND CompletedAt >= @Today);
            SELECT CONVERT(date, CompletedAt) FROM dbo.UserStudyEvents WHERE UserId = @UserId
            UNION
            SELECT CONVERT(date, CompletedAt) FROM dbo.QuizHistory WHERE UserId = @UserId
            UNION
            SELECT CONVERT(date, LastPracticed) FROM dbo.UserWordProgress WHERE UserId = @UserId AND LastPracticed IS NOT NULL;
            """;
        await using var command = new SqlCommand(sql, connection);
        command.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
        command.Parameters.Add("@Today", SqlDbType.Date).Value = DateTime.Today;
        command.Parameters.Add("@ListeningWithHint", SqlDbType.NVarChar, 20).Value = ListeningWithHint;
        await using var reader = await command.ExecuteReaderAsync();
        if (!await reader.ReadAsync()) return default;
        int words = reader.GetInt32(0);
        int exercises = reader.GetInt32(1);
        var days = new HashSet<DateTime>();
        if (await reader.NextResultAsync())
            while (await reader.ReadAsync()) days.Add(reader.GetDateTime(0));
        return (CountStreak(days), words, exercises);
    }

    internal async Task<Dictionary<string, int>> GetPracticeCountsAsync()
    {
        var counts = new Dictionary<string, int>(StringComparer.Ordinal);
        if (userId <= 0) return counts;
        await using var connection = await OpenAsync();
        const string sql = """
            SELECT Skill, COUNT(*) FROM dbo.UserStudyEvents WHERE UserId = @UserId GROUP BY Skill
            UNION ALL
            SELECT N'Quiz', COUNT(*) FROM dbo.QuizHistory WHERE UserId = @UserId;
            """;
        await using var command = new SqlCommand(sql, connection);
        command.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
        await using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync()) counts[reader.GetString(0)] = reader.GetInt32(1);
        return counts;
    }

    internal static int CountStreak(HashSet<DateTime> days)
    {
        var day = DateTime.Today;
        if (!days.Contains(day)) day = day.AddDays(-1);
        int count = 0;
        while (days.Contains(day))
        {
            count++;
            day = day.AddDays(-1);
        }
        return count;
    }
}
