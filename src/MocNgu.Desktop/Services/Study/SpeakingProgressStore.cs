using System.Data;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.Data.SqlClient;
using QuizApp.Models;

namespace QuizApp.Services;

public sealed class SpeakingProgressStore(IDatabaseService database, int userId)
{
    private const string EnsureSchema = """
        SET XACT_ABORT ON;
        IF OBJECT_ID(N'dbo.SpeakingWordProgress', N'U') IS NULL
        BEGIN
            BEGIN TRANSACTION;
            DECLARE @LockResult int;
            EXEC @LockResult = sys.sp_getapplock
                @Resource = N'MocNgu.SpeakingWordProgress', @LockMode = 'Exclusive', @LockTimeout = 5000;
            IF @LockResult < 0
            BEGIN
                ROLLBACK;
                THROW 50001, 'Could not initialize speaking progress.', 1;
            END;
            IF OBJECT_ID(N'dbo.SpeakingWordProgress', N'U') IS NULL
                CREATE TABLE dbo.SpeakingWordProgress (
                    UserId int NOT NULL REFERENCES dbo.Users(Id),
                    WordKey binary(32) NOT NULL,
                    PracticedAt datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
                    CONSTRAINT PK_SpeakingWordProgress PRIMARY KEY (UserId, WordKey)
                );
            COMMIT;
        END;
        """;

    // Importing the vocabulary again can change numeric IDs.
    public static string WordKey(ChineseVocabulary word) =>
        word.SpeakingProgressKeys.FirstOrDefault() ?? SourceWordKey(word);

    internal static string SourceWordKey(ChineseVocabulary word) => Convert.ToHexString(SHA256.HashData(
        JsonSerializer.SerializeToUtf8Bytes(new[] { word.Level.Trim().Normalize(), word.Word.Trim().Normalize(),
            word.Pinyin.Trim().Normalize() })));

    public async Task<HashSet<string>> LoadAsync()
    {
        await using var connection = new SqlConnection(database.ConnectionString);
        await connection.OpenAsync();
        using var command = new SqlCommand(EnsureSchema + """

            SELECT WordKey FROM dbo.SpeakingWordProgress WHERE UserId = @UserId;
            """, connection);
        command.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
        await using var reader = await command.ExecuteReaderAsync();
        var keys = new HashSet<string>(StringComparer.Ordinal);
        while (await reader.ReadAsync())
            keys.Add(Convert.ToHexString(reader.GetFieldValue<byte[]>(0)));
        return keys;
    }

    public async Task SaveAsync(string wordKey)
    {
        await using var connection = new SqlConnection(database.ConnectionString);
        await connection.OpenAsync();
        using var command = new SqlCommand(EnsureSchema + """

            INSERT dbo.SpeakingWordProgress (UserId, WordKey)
            SELECT @UserId, @WordKey
            WHERE NOT EXISTS (
                SELECT 1 FROM dbo.SpeakingWordProgress WITH (UPDLOCK, HOLDLOCK)
                WHERE UserId = @UserId AND WordKey = @WordKey
            );
            """, connection);
        command.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
        command.Parameters.Add("@WordKey", SqlDbType.Binary, 32).Value = Convert.FromHexString(wordKey);
        await command.ExecuteNonQueryAsync();
    }
}
