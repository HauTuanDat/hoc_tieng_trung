using System.Data;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Windows;
using Microsoft.Data.SqlClient;

namespace QuizApp.Services;

internal static class Hsk30Catalog
{
    private const string Prefix = "HSK 3.0 - ";
    public static string[] Levels { get; } = Enumerable.Range(1, 6).Select(n => Prefix + n).ToArray();
    public static bool IsLevel(string level) => Levels.Contains(level, StringComparer.Ordinal);

    internal static string StudyLevel(string level) => IsLevel(level) ? "HSK " + level[Prefix.Length..] : level;

    internal static string? SourceLevelFor(string level)
    {
        const string legacyPrefix = "HSK ";
        return level.Length == legacyPrefix.Length + 1 && level.StartsWith(legacyPrefix, StringComparison.Ordinal)
            && level[^1] is >= '1' and <= '6' ? Levels[level[^1] - '1'] : null;
    }

    public static async Task EnsureImportedAsync(SqlConnection connection, string level)
    {
        var catalog = Words[level].Value;
        if (await IsUpToDateAsync(connection, level, catalog).ConfigureAwait(false)) return;

        await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync().ConfigureAwait(false);
        const string prepareSql = """
            DECLARE @result int;
            EXEC @result = sys.sp_getapplock @Resource = N'MocNgu.HSK30.Import', @LockMode = 'Exclusive',
                @LockOwner = 'Transaction', @LockTimeout = 20000;
            IF @result < 0 THROW 50000, 'Could not lock HSK 3.0 import.', 1;

            CREATE TABLE #Hsk30 (
                Level nvarchar(20) COLLATE DATABASE_DEFAULT NOT NULL, OrderNumber int NOT NULL,
                Word nvarchar(100) COLLATE DATABASE_DEFAULT NOT NULL,
                Pinyin nvarchar(200) COLLATE DATABASE_DEFAULT NOT NULL, Meaning nvarchar(1000) NOT NULL,
                HasVietnameseMeaning bit NOT NULL, PRIMARY KEY (Level, OrderNumber)
            );
            """;
        await using (var prepare = new SqlCommand(prepareSql, connection, transaction))
            await prepare.ExecuteNonQueryAsync().ConfigureAwait(false);

        using (var bulk = new SqlBulkCopy(connection, SqlBulkCopyOptions.Default, transaction))
        {
            bulk.DestinationTableName = "#Hsk30";
            await bulk.WriteToServerAsync(catalog).ConfigureAwait(false);
        }

        const string insertSql = """
            UPDATE currentWord
            SET Meaning = source.Meaning
            FROM dbo.ChineseVocabularies AS currentWord
            INNER JOIN #Hsk30 AS source
                ON currentWord.Level = source.Level AND currentWord.OrderNumber = source.OrderNumber
                AND currentWord.Word COLLATE Latin1_General_100_BIN2 = source.Word
            WHERE source.HasVietnameseMeaning = 1
              AND (currentWord.Meaning LIKE N'[[]EN] %' OR currentWord.Meaning = N'Chưa có nghĩa trong bộ dữ liệu');

            INSERT INTO dbo.ChineseVocabularies (Level, OrderNumber, Word, Pinyin, Meaning, ExampleHanzi, ExamplePinyin, ExampleMeaning)
            SELECT source.Level, source.OrderNumber, source.Word, source.Pinyin,
                   CASE WHEN source.HasVietnameseMeaning = 1 THEN source.Meaning
                        ELSE COALESCE(legacy.Meaning, source.Meaning) END,
                   legacy.ExampleHanzi, legacy.ExamplePinyin, legacy.ExampleMeaning
            FROM #Hsk30 AS source
            OUTER APPLY (
                SELECT TOP (1) existing.Meaning, existing.ExampleHanzi, existing.ExamplePinyin, existing.ExampleMeaning
                FROM dbo.ChineseVocabularies AS existing
                WHERE existing.Level IN (N'HSK 1', N'HSK 2', N'HSK 3', N'HSK 4', N'HSK 5', N'HSK 6')
                  AND existing.Word COLLATE Latin1_General_100_BIN2 = CASE
                      WHEN source.Word LIKE N'%[0-9]' THEN LEFT(source.Word, LEN(source.Word) - 1)
                      ELSE source.Word END COLLATE Latin1_General_100_BIN2
                  AND LTRIM(RTRIM(existing.Meaning)) <> N''
                ORDER BY CASE
                    WHEN LOWER(REPLACE(existing.Pinyin, N' ', N'')) COLLATE Latin1_General_100_BIN2
                       = LOWER(REPLACE(source.Pinyin, N' ', N'')) THEN 0
                    ELSE 1 END, existing.Id
            ) AS legacy
            WHERE NOT EXISTS (
                SELECT 1 FROM dbo.ChineseVocabularies AS currentWord
                WHERE currentWord.Level = source.Level AND currentWord.OrderNumber = source.OrderNumber
            );
            DROP TABLE #Hsk30;
            """;
        await using (var insert = new SqlCommand(insertSql, connection, transaction))
        await insert.ExecuteNonQueryAsync().ConfigureAwait(false);
        await transaction.CommitAsync().ConfigureAwait(false);
    }

    private static async Task<bool> IsUpToDateAsync(SqlConnection connection, string level, DataTable catalog)
    {
        var pending = new HashSet<int>();
        var vietnameseWords = new Dictionary<int, string>();
        foreach (DataRow row in catalog.Rows)
        {
            int order = row.Field<int>("OrderNumber");
            pending.Add(order);
            if (row.Field<bool>("HasVietnameseMeaning"))
                vietnameseWords.Add(order, row.Field<string>("Word")!);
        }

        const string sql = """
            SELECT OrderNumber, Word, CONVERT(bit, CASE WHEN Meaning LIKE N'[[]EN] %'
                OR Meaning = N'Chưa có nghĩa trong bộ dữ liệu' THEN 1 ELSE 0 END)
            FROM dbo.ChineseVocabularies WHERE Level = @Level;
            """;
        await using var command = new SqlCommand(sql, connection);
        command.Parameters.Add("@Level", SqlDbType.NVarChar, 20).Value = level;
        await using var reader = await command.ExecuteReaderAsync().ConfigureAwait(false);
        while (await reader.ReadAsync().ConfigureAwait(false))
        {
            int order = reader.GetInt32(0);
            if (reader.GetBoolean(2) && vietnameseWords.TryGetValue(order, out string? word)
                && word.Equals(reader.GetString(1).TrimEnd(' '), StringComparison.Ordinal))
                return false;

            pending.Remove(order);
        }

        return pending.Count == 0;
    }

    private static readonly Dictionary<string, Lazy<DataTable>> Words = Levels
        .Select((level, index) => (level, catalog: new Lazy<DataTable>(() => Load(index))))
        .ToDictionary(entry => entry.level, entry => entry.catalog, StringComparer.Ordinal);

    private static DataTable Load(int index)
    {
        var table = new DataTable();
        table.Columns.Add("Level", typeof(string));
        table.Columns.Add("OrderNumber", typeof(int));
        table.Columns.Add("Word", typeof(string));
        table.Columns.Add("Pinyin", typeof(string));
        table.Columns.Add("Meaning", typeof(string));
        table.Columns.Add("HasVietnameseMeaning", typeof(bool));

        var uri = new Uri($"pack://application:,,,/QuizApp;component/Assets/Hsk30/hsk30-words-{index + 1}.json");
        using var stream = Application.GetResourceStream(uri).Stream;
        var source = JsonSerializer.Deserialize<SourceLevel>(stream)
            ?? throw new InvalidOperationException($"Missing HSK 3.0 level {index + 1}.");
        foreach (var entry in source.Items.OrderBy(item => item.Id))
        {
            var readings = entry.Official.Where(item => !string.IsNullOrWhiteSpace(item.Pinyin)).ToArray();
            if (readings.Length == 0)
                readings = entry.Full.Where(item => !string.IsNullOrWhiteSpace(item.Pinyin)).Take(1).ToArray();
            string pinyin = string.Join(" / ", readings.Select(item => item.Pinyin.Normalize()).Distinct());
            var meanings = entry.Official.Concat(entry.Full).SelectMany(item => item.Meanings)
                .Where(value => !string.IsNullOrWhiteSpace(value)).Distinct().ToArray();
            string meaning = meanings.Length == 0 ? "Chưa có nghĩa trong bộ dữ liệu"
                : $"[EN] {string.Join("; ", meanings)}";
            string? vietnamese = index == 0 ? Hsk30Lessons.VietnameseMeaning(entry.Id) : null;
            table.Rows.Add(Levels[index], entry.Id, entry.Word.Normalize(), pinyin, vietnamese ?? meaning, vietnamese is not null);
        }

        return table;
    }

    private sealed record SourceLevel([property: JsonPropertyName("items")] Entry[] Items);

    private sealed record Entry(
        [property: JsonPropertyName("id")] int Id,
        [property: JsonPropertyName("word")] string Word,
        [property: JsonPropertyName("official_definitions")] Definition[] Official,
        [property: JsonPropertyName("full_definitions")] Definition[] Full);

    private sealed record Definition(
        [property: JsonPropertyName("pinyin")] string Pinyin,
        [property: JsonPropertyName("meanings")] string[] Meanings);
}
