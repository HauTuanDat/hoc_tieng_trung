using System.Data;
using Microsoft.Data.SqlClient;

namespace MocNgu.Web;

public sealed record WebAccount(int Id, string Username, string PasswordHash);
public sealed record StudyPosition(int Level, int Page, int WordId, bool Quiz);
public sealed record StudyActivity(StudyPosition? LastLearned, IReadOnlyList<DateOnly> Days);
public sealed record Word(int Id, string Hanzi, string Pinyin, string Meaning,
    string? Example, string? Translation, bool Learned);
public sealed record Lesson(int Level, int Page, int Total, IReadOnlyList<Word> Words)
{
    public const int PageSize = 12;
    public int LastPage => Math.Max(1, (Total + PageSize - 1) / PageSize);
}

public interface IStudyStore
{
    Task<WebAccount?> FindAccountAsync(string username, CancellationToken token);
    Task<bool> CreateAccountAsync(string username, string hash, CancellationToken token);
    Task<Lesson> GetLessonAsync(int userId, int level, int page, CancellationToken token);
    Task SaveProgressAsync(int userId, int wordId, int level, bool learned, CancellationToken token);
    Task<StudyActivity> GetActivityAsync(int userId, CancellationToken token);
}

public sealed class StudyStore(IConfiguration configuration) : IStudyStore
{
    private SqlConnection CreateConnection() => new(configuration.GetConnectionString("QuizDb")
        ?? throw new InvalidOperationException("Thiếu cấu hình ConnectionStrings:QuizDb."));

    public async Task<WebAccount?> FindAccountAsync(string username, CancellationToken token)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(token);
        using var command = new SqlCommand(
            "SELECT Id, Username, PasswordHash FROM dbo.WebAccounts WHERE NormalizedUsername = @Name", connection);
        command.Parameters.Add("@Name", SqlDbType.NVarChar, 100).Value = username.ToUpperInvariant();
        await using var reader = await command.ExecuteReaderAsync(token);
        return await reader.ReadAsync(token) ? new(reader.GetInt32(0), reader.GetString(1), reader.GetString(2)) : null;
    }

    public async Task<bool> CreateAccountAsync(string username, string hash, CancellationToken token)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(token);
        using var command = new SqlCommand("""
            INSERT dbo.WebAccounts (Username, NormalizedUsername, PasswordHash)
            VALUES (@Name, @Normalized, @Hash);
            """, connection);
        command.Parameters.Add("@Name", SqlDbType.NVarChar, 100).Value = username;
        command.Parameters.Add("@Normalized", SqlDbType.NVarChar, 100).Value = username.ToUpperInvariant();
        command.Parameters.Add("@Hash", SqlDbType.NVarChar, 256).Value = hash;
        try { await command.ExecuteNonQueryAsync(token); return true; }
        catch (SqlException ex) when (ex.Number is 2601 or 2627) { return false; }
    }

    public async Task<StudyActivity> GetActivityAsync(int userId, CancellationToken token)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(token);
        using var command = new SqlCommand("""
            WITH OrderedWords AS (
                SELECT Id, Level, Word, Pinyin,
                       ROW_NUMBER() OVER (PARTITION BY Level ORDER BY OrderNumber, Id) AS Position
                FROM dbo.ChineseVocabularies
                WHERE Level IN (N'HSK 1', N'HSK 2', N'HSK 3', N'HSK 4', N'HSK 5', N'HSK 6')
            )
            SELECT TOP (1) CONVERT(int, RIGHT(v.Level, 1)),
                   CONVERT(int, (v.Position - 1) / @PageSize + 1), v.Id
            FROM dbo.WebVocabularyProgress p
            JOIN OrderedWords v ON p.Level = v.Level AND p.Word = v.Word AND p.Pinyin = v.Pinyin
            WHERE p.UserId = @UserId
            ORDER BY p.LearnedAt DESC, v.Id;

            SELECT DISTINCT CONVERT(date, DATEADD(hour, 7, LearnedAt))
            FROM dbo.WebVocabularyProgress WHERE UserId = @UserId;
            """, connection);
        command.Parameters.Add("@PageSize", SqlDbType.Int).Value = Lesson.PageSize;
        command.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
        await using var reader = await command.ExecuteReaderAsync(token);
        StudyPosition? last = await reader.ReadAsync(token)
            ? new(reader.GetInt32(0), reader.GetInt32(1), reader.GetInt32(2), false) : null;
        await reader.NextResultAsync(token);
        var days = new List<DateOnly>();
        while (await reader.ReadAsync(token))
            days.Add(DateOnly.FromDateTime(reader.GetDateTime(0)));
        return new(last, days);
    }

    public async Task<Lesson> GetLessonAsync(int userId, int level, int page, CancellationToken token)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(token);
        using var command = new SqlCommand(
            "SELECT COUNT(*) FROM dbo.ChineseVocabularies WHERE Level = @Level", connection);
        command.Parameters.Add("@Level", SqlDbType.NVarChar, 20).Value = $"HSK {level}";
        int total = (int)(await command.ExecuteScalarAsync(token))!;
        page = Math.Clamp(page, 1, Math.Max(1, (total + Lesson.PageSize - 1) / Lesson.PageSize));

        command.CommandText = """
            SELECT v.Id, v.Word, v.Pinyin, v.Meaning, v.ExampleHanzi, v.ExampleMeaning,
                   CONVERT(bit, CASE WHEN p.UserId IS NULL THEN 0 ELSE 1 END)
            FROM dbo.ChineseVocabularies v
            LEFT JOIN dbo.WebVocabularyProgress p
                ON p.UserId = @UserId AND p.Level = v.Level AND p.Word = v.Word AND p.Pinyin = v.Pinyin
            WHERE v.Level = @Level
            ORDER BY v.OrderNumber, v.Id OFFSET @Offset ROWS FETCH NEXT @Size ROWS ONLY;
            """;
        command.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
        command.Parameters.Add("@Offset", SqlDbType.Int).Value = (page - 1) * Lesson.PageSize;
        command.Parameters.Add("@Size", SqlDbType.Int).Value = Lesson.PageSize;
        await using var reader = await command.ExecuteReaderAsync(token);
        var words = new List<Word>();
        while (await reader.ReadAsync(token))
            words.Add(new(reader.GetInt32(0), reader.GetString(1), reader.GetString(2), reader.GetString(3),
                reader.IsDBNull(4) ? null : reader.GetString(4),
                reader.IsDBNull(5) ? null : reader.GetString(5), reader.GetBoolean(6)));

        return new Lesson(level, page, total, words);
    }

    public async Task SaveProgressAsync(int userId, int wordId, int level, bool learned, CancellationToken token)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(token);
        using var command = new SqlCommand(learned ? """
            INSERT dbo.WebVocabularyProgress (UserId, Level, Word, Pinyin)
            SELECT @UserId, v.Level, v.Word, v.Pinyin
            FROM dbo.ChineseVocabularies v
            WHERE v.Id = @WordId AND v.Level = @Level
            AND NOT EXISTS (SELECT 1 FROM dbo.WebVocabularyProgress WITH (UPDLOCK, HOLDLOCK)
                            WHERE UserId = @UserId AND Level = v.Level AND Word = v.Word AND Pinyin = v.Pinyin);
            """ : """
            DELETE p FROM dbo.WebVocabularyProgress p
            JOIN dbo.ChineseVocabularies v ON v.Level = p.Level AND v.Word = p.Word AND v.Pinyin = p.Pinyin
            WHERE p.UserId = @UserId AND v.Id = @WordId AND v.Level = @Level;
            """, connection);
        command.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
        command.Parameters.Add("@WordId", SqlDbType.Int).Value = wordId;
        command.Parameters.Add("@Level", SqlDbType.NVarChar, 20).Value = $"HSK {level}";
        await command.ExecuteNonQueryAsync(token);
    }
}
