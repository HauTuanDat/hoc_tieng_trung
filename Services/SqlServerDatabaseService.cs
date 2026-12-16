using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.Win32;
using QuizApp.Models;

namespace QuizApp.Services;

public class SqlServerDatabaseService : IDatabaseService
{
    private const string DefaultSqlExpress = @".\SQLEXPRESS";
    private const string DefaultLocalDb = @"(localdb)\MSSQLLocalDB";

    private readonly IReadOnlyList<string> _localCandidates;
    private string _connectionString = string.Empty;
    private bool _isDefaultLocalMode;
    private string _connectionSourceLabel = string.Empty;

    public SqlServerDatabaseService()
    {
        _localCandidates = DetectLocalDataSources();
        LoadInitialConnection();
    }

    private void LoadInitialConnection()
    {
        string? envConfigured = Environment.GetEnvironmentVariable("MOCNGU_SQL_CONNECTION");
        if (envConfigured is { Length: > 0 })
        {
            _connectionString = envConfigured;
            _isDefaultLocalMode = false;
            _connectionSourceLabel = "Biến môi trường (MOCNGU_SQL_CONNECTION)";
            return;
        }

        string? saved = DatabaseConnectionConfig.Load();
        if (saved is { Length: > 0 })
        {
            _connectionString = saved;
            _isDefaultLocalMode = false;
            _connectionSourceLabel = "Máy chủ từ xa đã lưu";
            return;
        }

        _connectionString = BuildLocalConnectionString(_localCandidates[0]);
        _isDefaultLocalMode = true;
        _connectionSourceLabel = "SQL Server cục bộ trên máy";
    }

    public string ConnectionString
    {
        get => _connectionString;
        set
        {
            if (string.Equals(_connectionString, value, StringComparison.Ordinal)) return;
            _connectionString = value;
            _isDefaultLocalMode = false;
            _connectionSourceLabel = "Tùy chỉnh";
        }
    }

    public string ConnectionSourceLabel => _connectionSourceLabel;

    public void ResetToLocalDefault()
    {
        DatabaseConnectionConfig.Clear();
        LoadInitialConnection();
    }

    private static string BuildLocalConnectionString(string dataSource)
    {
        if (dataSource.StartsWith(@".\", StringComparison.Ordinal))
        {
            string instance = dataSource[2..];
            foreach (string pipeDs in new[] { $@"np:\\.\pipe\SQLLocal\{instance}", $@"np:\\.\pipe\MSSQL${instance}\sql\query" })
            {
                try
                {
                    using var probe = new SqlConnection(
                        $"Server={pipeDs};Database=master;Trusted_Connection=True;TrustServerCertificate=True;Connect Timeout=1;");
                    probe.Open();
                    dataSource = pipeDs;
                    break;
                }
                catch
                {
                    // Try next candidate
                }
            }
        }
        return $"Server={dataSource};Database=QuizDb;Trusted_Connection=True;TrustServerCertificate=True;";
    }

    private static IReadOnlyList<string> DetectLocalDataSources()
    {
        var candidates = new List<string>();
        var installedInstances = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        bool hasLocalDb = false;

        foreach (RegistryView view in new[] { RegistryView.Registry64, RegistryView.Registry32 })
        {
            try
            {
                using RegistryKey baseKey = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, view);
                using RegistryKey? sqlInstances = baseKey.OpenSubKey(@"SOFTWARE\Microsoft\Microsoft SQL Server\Instance Names\SQL");
                if (sqlInstances != null)
                {
                    foreach (string name in sqlInstances.GetValueNames())
                        installedInstances.Add(name);
                }

                if (!hasLocalDb)
                {
                    using RegistryKey? localDbVersions = baseKey.OpenSubKey(@"SOFTWARE\Microsoft\Microsoft SQL Server Local DB\Installed Versions");
                    hasLocalDb = localDbVersions is { SubKeyCount: > 0 };
                }
            }
            catch
            {
                // Ignore inaccessible registry hives.
            }
        }

        if (installedInstances.Contains("SQLEXPRESS"))
            candidates.Add(DefaultSqlExpress);
        if (installedInstances.Contains("MSSQLSERVER"))
            candidates.Add(".");
        if (hasLocalDb)
            candidates.Add(DefaultLocalDb);

        if (candidates.Count == 0)
            candidates.Add(DefaultSqlExpress);

        return candidates;
    }

    private static string ConnectionError(Exception ex)
    {
        System.Diagnostics.Debug.WriteLine(ex);
        string message = ex.Message;
        if (message.Contains("encryption", StringComparison.OrdinalIgnoreCase) ||
            message.Contains("SSL Provider", StringComparison.OrdinalIgnoreCase))
            return "Chưa thiết lập được kết nối bảo mật tới dịch vụ dữ liệu. Vui lòng thử lại sau.";
        if (message.Contains("SSPI", StringComparison.OrdinalIgnoreCase))
            return "Chưa xác thực được quyền truy cập dịch vụ dữ liệu trên máy.";
        return "Dịch vụ dữ liệu tạm thời không phản hồi. Vui lòng thử lại sau giây lát.";
    }

    public async Task<(bool Success, string Message)> TestConnectionAsync(string? connectionString = null)
    {
        string target = string.IsNullOrWhiteSpace(connectionString) ? _connectionString : connectionString.Trim();
        try
        {
            await using var connection = new SqlConnection(target);
            await connection.OpenAsync();
            return (true, "Kết nối đồng bộ dữ liệu hoạt động ổn định!");
        }
        catch (Exception ex)
        {
            return (false, ConnectionError(ex));
        }
    }

    private static async Task EnsureDatabaseExistsAsync(string targetConnectionString, int? connectTimeoutSeconds = null)
    {
        var builder = new SqlConnectionStringBuilder(targetConnectionString) { InitialCatalog = "master" };
        if (connectTimeoutSeconds is { } timeout)
            builder.ConnectTimeout = timeout;

        string databaseName = new SqlConnectionStringBuilder(targetConnectionString).InitialCatalog;
        if (string.IsNullOrWhiteSpace(databaseName))
            databaseName = "QuizDb";

        string escapedBracketName = databaseName.Replace("]", "]]");
        await using var master = new SqlConnection(builder.ConnectionString);
        await master.OpenAsync();
        await using var cmd = new SqlCommand($"IF DB_ID(@DbName) IS NULL CREATE DATABASE [{escapedBracketName}] COLLATE Vietnamese_CI_AS", master);
        cmd.Parameters.Add("@DbName", SqlDbType.NVarChar, 128).Value = databaseName;
        await cmd.ExecuteNonQueryAsync();
    }

    public async Task SaveAndInitializeAsync(string connectionString)
    {
        if (string.IsNullOrWhiteSpace(connectionString))
            throw new ArgumentException("Vui lòng nhập chuỗi kết nối SQL Server.", nameof(connectionString));

        string normalized = new SqlConnectionStringBuilder(connectionString.Trim()).ConnectionString;

        try
        {
            await InitializeTablesAsync(normalized);
        }
        catch (SqlException ex) when (ex.Number == 4060)
        {
            // Target database may not exist yet on a self-hosted SQL Server; try creating it via master.
            await EnsureDatabaseExistsAsync(normalized);
            await InitializeTablesAsync(normalized);
        }

        _connectionString = normalized;
        _isDefaultLocalMode = false;
        _connectionSourceLabel = "Máy chủ từ xa đã lưu";
        DatabaseConnectionConfig.Save(normalized);
    }

    public async Task InitializeDatabaseAsync()
    {
        // Shared installations use an existing database. Only bootstrap the default local catalog.
        if (_isDefaultLocalMode)
        {
            Exception? lastError = null;
            int? probeTimeout = _localCandidates.Count > 1 ? 5 : null;

            foreach (string candidate in _localCandidates)
            {
                string candidateConnectionString = BuildLocalConnectionString(candidate);
                try
                {
                    await EnsureDatabaseExistsAsync(candidateConnectionString, probeTimeout);
                    _connectionString = candidateConnectionString;
                    lastError = null;
                    break;
                }
                catch (SqlException ex)
                {
                    lastError = ex;
                }
            }

            if (lastError != null)
                throw lastError;
        }

        await InitializeTablesAsync(_connectionString);
    }

    private async Task InitializeTablesAsync(string targetConnectionString)
    {
        await using var conn = new SqlConnection(targetConnectionString);
        await conn.OpenAsync();

        string createQuestionsTableSql = @"
                IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Questions')
                BEGIN
                    CREATE TABLE Questions (
                        Id INT IDENTITY(1,1) PRIMARY KEY,
                        Category NVARCHAR(100) NOT NULL DEFAULT N'CƠ BẢN',
                        Tag NVARCHAR(100) NOT NULL DEFAULT N'✨ NGHĨA CỦA TỪ',
                        Prompt NVARCHAR(500) NOT NULL,
                        Explanation NVARCHAR(1000) NOT NULL,
                        PartOfSpeech NVARCHAR(200) NOT NULL,
                        QuestionText NVARCHAR(500) NOT NULL DEFAULT N'Từ tiếng Anh nào phù hợp với nghĩa trên?',
                        OptionA NVARCHAR(200) NOT NULL,
                        OptionB NVARCHAR(200) NOT NULL,
                        OptionC NVARCHAR(200) NOT NULL,
                        OptionD NVARCHAR(200) NOT NULL,
                        CorrectAnswer NVARCHAR(10) NOT NULL,
                        ExplanationAfterAnswer NVARCHAR(1000) NULL,
                        CreatedAt DATETIME NOT NULL DEFAULT GETDATE()
                    );
                END

                IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'QuizHistory')
                BEGIN
                    CREATE TABLE QuizHistory (
                        Id INT IDENTITY(1,1) PRIMARY KEY,
                        TotalQuestions INT NOT NULL,
                        CorrectCount INT NOT NULL,
                        ScorePercentage FLOAT NOT NULL,
                        TimeTakenSeconds INT NOT NULL,
                        CompletedAt DATETIME NOT NULL DEFAULT GETDATE()
                    );
                END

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
                END
                ELSE
                BEGIN
                    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('ChineseVocabularies') AND name = 'LastPracticed')
                    BEGIN
                        ALTER TABLE ChineseVocabularies ADD LastPracticed DATETIME NULL;
                    END
                END

                IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'TypingProgress')
                BEGIN
                    CREATE TABLE TypingProgress (
                        Level NVARCHAR(20) PRIMARY KEY,
                        LastIndex INT NOT NULL DEFAULT 0,
                        LastVocabId INT NOT NULL DEFAULT 0,
                        UpdatedAt DATETIME NOT NULL DEFAULT GETDATE()
                    );
                END

                IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'TypingHistory')
                BEGIN
                    CREATE TABLE TypingHistory (
                        Id INT IDENTITY(1,1) PRIMARY KEY,
                        VocabId INT NOT NULL,
                        Level NVARCHAR(20) NOT NULL,
                        Word NVARCHAR(100) NOT NULL,
                        TypedWord NVARCHAR(200) NOT NULL,
                        TypedSentence NVARCHAR(1000) NULL,
                        IsCorrect BIT NOT NULL,
                        CreatedAt DATETIME NOT NULL DEFAULT GETDATE()
                    );
                    CREATE INDEX IX_TypingHistory_VocabId ON TypingHistory(VocabId);
                    CREATE INDEX IX_TypingHistory_Level ON TypingHistory(Level);
                END

                IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Users')
                BEGIN
                    CREATE TABLE Users (
                        Id INT IDENTITY(1,1) PRIMARY KEY,
                        Username NVARCHAR(100) NOT NULL UNIQUE,
                        Email NVARCHAR(200) NOT NULL UNIQUE,
                        FullName NVARCHAR(200) NOT NULL,
                        PasswordHash NVARCHAR(256) NOT NULL,
                        AvatarUrl NVARCHAR(500) NULL,
                        IsPremium BIT NOT NULL DEFAULT 1,
                        WordsLearnedCount INT NOT NULL DEFAULT 0,
                        ListeningCount INT NOT NULL DEFAULT 0,
                        WritingCount INT NOT NULL DEFAULT 0,
                        ReadingCount INT NOT NULL DEFAULT 0,
                        SentenceCount INT NOT NULL DEFAULT 0,
                        StreakDays INT NOT NULL DEFAULT 0,
                        CurrentLevel NVARCHAR(50) NOT NULL DEFAULT N'HSK 1',
                        CreatedAt DATETIME NOT NULL DEFAULT GETDATE(),
                        LastLoginAt DATETIME NULL
                    );
                    CREATE INDEX IX_Users_Username ON Users(Username);
                    CREATE INDEX IX_Users_Email ON Users(Email);
                END

                ";

                await using var createCmd = new SqlCommand(createQuestionsTableSql, conn);
                await createCmd.ExecuteNonQueryAsync();

                // Check if any question exists; if not, seed defaults
                string countSql = "SELECT COUNT(*) FROM Questions";
                await using var countCmd = new SqlCommand(countSql, conn);
                int count = Convert.ToInt32(await countCmd.ExecuteScalarAsync());

                if (count == 0)
                {
                    await SeedDefaultQuestionsAsync(conn);
                }
    }

    private async Task SeedDefaultQuestionsAsync(SqlConnection conn)
    {
        string seedSql = @"
        INSERT INTO Questions (Category, Tag, Prompt, Explanation, PartOfSpeech, QuestionText, OptionA, OptionB, OptionC, OptionD, CorrectAnswer, ExplanationAfterAnswer)
        VALUES
        (N'CƠ BẢN', N'✨ NGHĨA CỦA TỪ', N'Tò mò, ham học hỏi', N'Muốn tìm hiểu, khám phá những điều mới lạ xung quanh.', N'Tính từ • Mô tả tính cách', N'Từ tiếng Anh nào phù hợp với nghĩa trên?', N'Curious', N'Bored', N'Careless', N'Anxious', N'A', N'""Curious"" nghĩa là tò mò, ham học hỏi.'),
        (N'CƠ BẢN', N'✨ NGHĨA CỦA TỪ', N'Hào phóng, rộng lượng', N'Sẵn lòng cho đi, chia sẻ tiền bạc, thời gian hoặc sự giúp đỡ cho người khác.', N'Tính từ • Mô tả tính cách', N'Từ tiếng Anh nào phù hợp với nghĩa trên?', N'Selfish', N'Generous', N'Greedy', N'Strict', N'B', N'""Generous"" nghĩa là hào phóng, rộng lượng.'),
        (N'CƠ BẢN', N'✨ NGHĨA CỦA TỪ', N'Tự tin, quyết đoán', N'Có niềm tin mạnh mẽ vào khả năng và giá trị của bản thân.', N'Tính từ • Mô tả tính cách', N'Từ tiếng Anh nào phù hợp với nghĩa trên?', N'Shy', N'Hesitant', N'Confident', N'Fearful', N'C', N'""Confident"" nghĩa là tự tin, tin tưởng vào bản thân.'),
        (N'CƠ BẢN', N'✨ NGHĨA CỦA TỪ', N'Chăm chỉ, siêng năng', N'Luôn nỗ lực và cẩn thận trong công việc hoặc học tập.', N'Tính từ • Mô tả tính cách', N'Từ tiếng Anh nào phù hợp với nghĩa trên?', N'Curious', N'Diligent', N'Generous', N'Confident', N'B', N'""Diligent"" nghĩa là chăm chỉ, siêng năng, cần mẫn.'),
        (N'CƠ BẢN', N'✨ NGHĨA CỦA TỪ', N'Kiên nhẫn, nhẫn nại', N'Khả năng chờ đợi hoặc đối mặt với khó khăn mà không tức giận hay nản lòng.', N'Tính từ • Phẩm chất cá nhân', N'Từ tiếng Anh nào phù hợp với nghĩa trên?', N'Patient', N'Aggressive', N'Stubborn', N'Impatient', N'A', N'""Patient"" mang nghĩa kiên nhẫn, nhẫn nại.'),
        (N'CƠ BẢN', N'✨ NGHĨA CỦA TỪ', N'Đáng tin cậy, trung thực', N'Luôn nói sự thật, không lừa dối và có thể tin cậy được.', N'Tính từ • Đạo đức & Tính cách', N'Từ tiếng Anh nào phù hợp với nghĩa trên?', N'Deceitful', N'Sly', N'Honest', N'Boastful', N'C', N'""Honest"" nghĩa là trung thực, chân thật.'),
        (N'CƠ BẢN', N'✨ NGHĨA CỦA TỪ', N'Lạc quan, yêu đời', N'Luôn nhìn vào mặt tích cực và hy vọng những điều tốt đẹp trong tương lai.', N'Tính từ • Thái độ sống', N'Từ tiếng Anh nào phù hợp với nghĩa trên?', N'Pessimistic', N'Depressed', N'Cynical', N'Optimistic', N'D', N'""Optimistic"" nghĩa là lạc quan, tích cực.'),
        (N'CƠ BẢN', N'✨ NGHĨA CỦA TỪ', N'Sáng tạo, đổi mới', N'Có nhiều ý tưởng độc đáo và khả năng tạo ra những điều mới mẻ.', N'Tính từ • Năng lực tư duy', N'Từ tiếng Anh nào phù hợp với nghĩa trên?', N'Creative', N'Ordinary', N'Dull', N'Repetitive', N'A', N'""Creative"" nghĩa là có óc sáng tạo.'),
        (N'CƠ BẢN', N'✨ NGHĨA CỦA TỪ', N'Lịch sự, nhã nhặn', N'Cư xử đúng mực, tôn trọng người khác trong giao tiếp và hành vi.', N'Tính từ • Ứng xử xã hội', N'Từ tiếng Anh nào phù hợp với nghĩa trên?', N'Rude', N'Impolite', N'Polite', N'Harsh', N'C', N'""Polite"" nghĩa là lịch sự, tao nhã.'),
        (N'CƠ BẢN', N'✨ NGHĨA CỦA TỪ', N'Dũng cảm, can đảm', N'Sẵn sàng đối mặt với nguy hiểm, nỗi sợ hãi hoặc đau đớn mà không lùi bước.', N'Tính từ • Phẩm chất cá nhân', N'Từ tiếng Anh nào phù hợp với nghĩa trên?', N'Cowardly', N'Brave', N'Timid', N'Anxious', N'B', N'""Brave"" nghĩa là dũng cảm, can trường.')
        ";

        await using var cmd = new SqlCommand(seedSql, conn);
        await cmd.ExecuteNonQueryAsync();
    }

    public async Task<List<Question>> GetAllQuestionsAsync()
    {
        var list = new List<Question>();
        await using var conn = new SqlConnection(_connectionString);
        await conn.OpenAsync();

        string sql = @"
        SELECT Id, Category, Tag, Prompt, Explanation, PartOfSpeech, QuestionText, 
               OptionA, OptionB, OptionC, OptionD, CorrectAnswer, ExplanationAfterAnswer, CreatedAt
        FROM Questions
        ORDER BY Id ASC";

        await using var cmd = new SqlCommand(sql, conn);
        await using var reader = await cmd.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            list.Add(ReadQuestion(reader));
        }

        return list;
    }

    public async Task<Question?> GetQuestionByIdAsync(int id)
    {
        await using var conn = new SqlConnection(_connectionString);
        await conn.OpenAsync();

        string sql = @"
        SELECT Id, Category, Tag, Prompt, Explanation, PartOfSpeech, QuestionText, 
               OptionA, OptionB, OptionC, OptionD, CorrectAnswer, ExplanationAfterAnswer, CreatedAt
        FROM Questions
        WHERE Id = @Id";

        await using var cmd = new SqlCommand(sql, conn);
        cmd.Parameters.AddWithValue("@Id", id);

        await using var reader = await cmd.ExecuteReaderAsync();
        if (await reader.ReadAsync())
        {
            return ReadQuestion(reader);
        }

        return null;
    }

    public async Task<int> AddQuestionAsync(Question question)
    {
        await using var conn = new SqlConnection(_connectionString);
        await conn.OpenAsync();

        string sql = @"
        INSERT INTO Questions (Category, Tag, Prompt, Explanation, PartOfSpeech, QuestionText, OptionA, OptionB, OptionC, OptionD, CorrectAnswer, ExplanationAfterAnswer)
        OUTPUT INSERTED.Id
        VALUES (@Category, @Tag, @Prompt, @Explanation, @PartOfSpeech, @QuestionText, @OptionA, @OptionB, @OptionC, @OptionD, @CorrectAnswer, @ExplanationAfterAnswer)";

        await using var cmd = new SqlCommand(sql, conn);
        AddParameters(cmd, question);

        int newId = Convert.ToInt32(await cmd.ExecuteScalarAsync());
        question.Id = newId;
        return newId;
    }

    public async Task<bool> UpdateQuestionAsync(Question question)
    {
        await using var conn = new SqlConnection(_connectionString);
        await conn.OpenAsync();

        string sql = @"
        UPDATE Questions
        SET Category = @Category,
            Tag = @Tag,
            Prompt = @Prompt,
            Explanation = @Explanation,
            PartOfSpeech = @PartOfSpeech,
            QuestionText = @QuestionText,
            OptionA = @OptionA,
            OptionB = @OptionB,
            OptionC = @OptionC,
            OptionD = @OptionD,
            CorrectAnswer = @CorrectAnswer,
            ExplanationAfterAnswer = @ExplanationAfterAnswer
        WHERE Id = @Id";

        await using var cmd = new SqlCommand(sql, conn);
        cmd.Parameters.AddWithValue("@Id", question.Id);
        AddParameters(cmd, question);

        int rows = await cmd.ExecuteNonQueryAsync();
        return rows > 0;
    }

    public async Task<bool> DeleteQuestionAsync(int id)
    {
        await using var conn = new SqlConnection(_connectionString);
        await conn.OpenAsync();

        string sql = "DELETE FROM Questions WHERE Id = @Id";
        await using var cmd = new SqlCommand(sql, conn);
        cmd.Parameters.AddWithValue("@Id", id);

        int rows = await cmd.ExecuteNonQueryAsync();
        return rows > 0;
    }

    public async Task SaveQuizResultAsync(QuizResult result, int userId)
    {
        if (userId <= 0 || result.TotalQuestions <= 0) return;
        try
        {
            await using var conn = await new LearningProgressStore(this, userId).OpenAsync();

            string sql = @"
            INSERT INTO QuizHistory (UserId, Mode, TotalQuestions, CorrectCount, ScorePercentage, TimeTakenSeconds, CompletedAt, ArenaMatchId)
            SELECT @UserId, @Mode, @TotalQuestions, @CorrectCount, @ScorePercentage, @TimeTakenSeconds, @CompletedAt, @Match
            WHERE @Match IS NULL OR NOT EXISTS
                (SELECT 1 FROM dbo.QuizHistory WITH (UPDLOCK, HOLDLOCK) WHERE ArenaMatchId = @Match)";

            await using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
            cmd.Parameters.Add("@Mode", SqlDbType.NVarChar, 50).Value = result.Mode;
            cmd.Parameters.Add("@Match", SqlDbType.UniqueIdentifier).Value = (object?)result.ArenaMatchId ?? DBNull.Value;
            cmd.Parameters.AddWithValue("@TotalQuestions", result.TotalQuestions);
            cmd.Parameters.AddWithValue("@CorrectCount", result.CorrectCount);
            cmd.Parameters.AddWithValue("@ScorePercentage", result.ScorePercentage);
            cmd.Parameters.AddWithValue("@TimeTakenSeconds", (int)result.Duration.TotalSeconds);
            cmd.Parameters.AddWithValue("@CompletedAt", result.CompletedAt);

            await cmd.ExecuteNonQueryAsync();
        }
        catch (SqlException ex)
        {
            throw new InvalidOperationException("Không lưu được kết quả trắc nghiệm.", ex);
        }
    }

    private static Question ReadQuestion(SqlDataReader reader)
    {
        return new Question
        {
            Id = reader.GetInt32(reader.GetOrdinal("Id")),
            Category = reader.GetString(reader.GetOrdinal("Category")),
            Tag = reader.GetString(reader.GetOrdinal("Tag")),
            Prompt = reader.GetString(reader.GetOrdinal("Prompt")),
            Explanation = reader.GetString(reader.GetOrdinal("Explanation")),
            PartOfSpeech = reader.GetString(reader.GetOrdinal("PartOfSpeech")),
            QuestionText = reader.GetString(reader.GetOrdinal("QuestionText")),
            OptionA = reader.GetString(reader.GetOrdinal("OptionA")),
            OptionB = reader.GetString(reader.GetOrdinal("OptionB")),
            OptionC = reader.GetString(reader.GetOrdinal("OptionC")),
            OptionD = reader.GetString(reader.GetOrdinal("OptionD")),
            CorrectAnswer = reader.GetString(reader.GetOrdinal("CorrectAnswer")),
            ExplanationAfterAnswer = reader.IsDBNull(reader.GetOrdinal("ExplanationAfterAnswer"))
                ? null
                : reader.GetString(reader.GetOrdinal("ExplanationAfterAnswer")),
            CreatedAt = reader.GetDateTime(reader.GetOrdinal("CreatedAt"))
        };
    }

    private static void AddParameters(SqlCommand cmd, Question q)
    {
        cmd.Parameters.AddWithValue("@Category", (object?)q.Category ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@Tag", (object?)q.Tag ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@Prompt", (object?)q.Prompt ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@Explanation", (object?)q.Explanation ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@PartOfSpeech", (object?)q.PartOfSpeech ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@QuestionText", (object?)q.QuestionText ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@OptionA", (object?)q.OptionA ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@OptionB", (object?)q.OptionB ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@OptionC", (object?)q.OptionC ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@OptionD", (object?)q.OptionD ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@CorrectAnswer", (object?)q.CorrectAnswer ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@ExplanationAfterAnswer", (object?)q.ExplanationAfterAnswer ?? DBNull.Value);
    }

    // ==========================================
    // Authentication & User Management Implementation
    // ==========================================

    public static string HashPassword(string password)
    {
        byte[] salt = System.Security.Cryptography.RandomNumberGenerator.GetBytes(16);
        byte[] hash = Derive(password, salt);
        return $"pbkdf2-sha256-600000:{Convert.ToBase64String(salt)}:{Convert.ToBase64String(hash)}";
    }

    private static byte[] Derive(string password, byte[] salt) =>
        System.Security.Cryptography.Rfc2898DeriveBytes.Pbkdf2(password, salt, 600000,
            System.Security.Cryptography.HashAlgorithmName.SHA256, 32);

    internal static bool MatchesPassword(string password, string stored)
    {
        try
        {
            var parts = stored.Split(':');
            if (parts.Length == 3 && parts[0] == "pbkdf2-sha256-600000")
                return System.Security.Cryptography.CryptographicOperations.FixedTimeEquals(
                    Derive(password, Convert.FromBase64String(parts[1])), Convert.FromBase64String(parts[2]));
            return stored.Length == 64 && System.Security.Cryptography.CryptographicOperations.FixedTimeEquals(
                System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(password)), Convert.FromHexString(stored));
        }
        catch (FormatException) { return false; }
    }

    public async Task<(bool Success, string Message, User? User)> LoginAsync(string usernameOrEmail, string password)
    {
        try
        {
            await InitializeDatabaseAsync();
            await using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            string cleanInput = (usernameOrEmail ?? string.Empty).Trim();
            const string sql = "SELECT TOP 1 * FROM Users WHERE LOWER(Username)=LOWER(@Input) OR LOWER(Email)=LOWER(@Input) ORDER BY CASE WHEN LOWER(Email)=LOWER(@Input) THEN 0 ELSE 1 END";
            await using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Input", cleanInput);

            await using var reader = await cmd.ExecuteReaderAsync();
            if (await reader.ReadAsync())
            {
                var user = ReadUser(reader);
                await reader.CloseAsync();

                if (!await Task.Run(() => MatchesPassword(password, user.PasswordHash)))
                    return (false, "Tên đăng nhập hoặc mật khẩu không đúng.", null);
                string upgraded = user.PasswordHash.Length == 64 ? await Task.Run(() => HashPassword(password)) : user.PasswordHash;
                await using var updateCmd = new SqlCommand("UPDATE Users SET LastLoginAt=GETDATE(), PasswordHash=@New WHERE Id=@Id AND PasswordHash=@Old", conn);
                updateCmd.Parameters.AddWithValue("@Id", user.Id);
                updateCmd.Parameters.AddWithValue("@Old", user.PasswordHash);
                updateCmd.Parameters.AddWithValue("@New", upgraded);
                if (await updateCmd.ExecuteNonQueryAsync() != 1) return (false, "Hãy đăng nhập lại.", null);
                user.PasswordHash = string.Empty;

                return (true, "Đăng nhập thành công!", user);
            }

            return (false, "Mật khẩu không chính xác! Vui lòng kiểm tra lại.", null);
        }
        catch (Exception ex)
        {
            return (false, ConnectionError(ex), null);
        }
    }

    public async Task<(bool Success, string Message, User? User)> RegisterAsync(string fullName, string emailOrUsername, string password)
    {
        try
        {
            await InitializeDatabaseAsync();
            await using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            string cleanName = (fullName ?? string.Empty).Trim();
            string cleanInput = (emailOrUsername ?? string.Empty).Trim();

            if (string.IsNullOrWhiteSpace(cleanName))
            {
                return (false, "Vui lòng nhập họ và tên của bạn!", null);
            }

            if (string.IsNullOrWhiteSpace(cleanInput))
            {
                return (false, "Vui lòng nhập Email hoặc Tên tài khoản!", null);
            }

            if (string.IsNullOrWhiteSpace(password) || password.Length < 6)
            {
                return (false, "Mật khẩu phải có độ dài tối thiểu 6 ký tự!", null);
            }

            // Check if username or email already exists
            string checkSql = "SELECT COUNT(*) FROM Users WHERE LOWER(Username) = LOWER(@Input) OR LOWER(Email) = LOWER(@Input)";
            await using (var checkCmd = new SqlCommand(checkSql, conn))
            {
                checkCmd.Parameters.AddWithValue("@Input", cleanInput);
                int count = Convert.ToInt32(await checkCmd.ExecuteScalarAsync());
                if (count > 0)
                {
                    return (false, "Tài khoản hoặc email này đã tồn tại trên hệ thống!", null);
                }
            }

            string username = cleanInput.Contains('@') ? cleanInput.Split('@')[0] : cleanInput;
            string email = cleanInput.Contains('@') ? cleanInput : $"{cleanInput}@mocngu.edu.vn";
            string hash = await Task.Run(() => HashPassword(password));

            string insertSql = @"
            INSERT INTO Users (Username, Email, FullName, PasswordHash, AvatarUrl, IsPremium, WordsLearnedCount, ListeningCount, WritingCount, ReadingCount, SentenceCount, StreakDays, CurrentLevel, CreatedAt, LastLoginAt)
            OUTPUT INSERTED.Id
            VALUES (@Username, @Email, @FullName, @PasswordHash, @AvatarUrl, 1, 0, 0, 0, 0, 0, 0, N'HSK 1', GETDATE(), GETDATE())";

            await using var insertCmd = new SqlCommand(insertSql, conn);
            insertCmd.Parameters.AddWithValue("@Username", username);
            insertCmd.Parameters.AddWithValue("@Email", email);
            insertCmd.Parameters.AddWithValue("@FullName", cleanName);
            insertCmd.Parameters.AddWithValue("@PasswordHash", hash);
            insertCmd.Parameters.AddWithValue("@AvatarUrl", "Assets/avatar_minhdat.png");

            int newId = Convert.ToInt32(await insertCmd.ExecuteScalarAsync());

            var newUser = new User
            {
                Id = newId,
                Username = username,
                Email = email,
                FullName = cleanName,
                PasswordHash = string.Empty,
                AvatarUrl = "Assets/avatar_minhdat.png",
                IsPremium = true,
                WordsLearnedCount = 0,
                ListeningCount = 0,
                WritingCount = 0,
                ReadingCount = 0,
                SentenceCount = 0,
                StreakDays = 0,
                CurrentLevel = "HSK 1",
                CreatedAt = DateTime.Now,
                LastLoginAt = DateTime.Now
            };

            return (true, "Đăng ký tài khoản thành công!", newUser);
        }
        catch (Exception ex)
        {
            return (false, ConnectionError(ex), null);
        }
    }

    public async Task<User?> GetUserByIdAsync(int id)
    {
        try
        {
            await using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            string sql = "SELECT TOP 1 * FROM Users WHERE Id = @Id";
            await using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Id", id);

            await using var reader = await cmd.ExecuteReaderAsync();
            if (await reader.ReadAsync())
            {
                return ReadUser(reader);
            }
        }
        catch
        {
            // Ignore
        }
        return null;
    }

    public async Task<bool> UpdateUserProfileAsync(User user)
    {
        try
        {
            await using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            string sql = @"
            UPDATE Users SET 
                FullName = @FullName,
                Email = @Email
            WHERE Id = @Id";

            await using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Id", user.Id);
            cmd.Parameters.AddWithValue("@FullName", user.FullName);
            cmd.Parameters.AddWithValue("@Email", user.Email);
            return await cmd.ExecuteNonQueryAsync() > 0;
        }
        catch
        {
            return false;
        }
    }

    public async Task<bool> ChangePasswordAsync(int userId, string oldPassword, string newPassword)
    {
        try
        {
            await using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            await using var check = new SqlCommand("SELECT PasswordHash FROM Users WHERE Id=@Id", conn);
            check.Parameters.AddWithValue("@Id", userId);
            if (await check.ExecuteScalarAsync() is not string stored || !await Task.Run(() => MatchesPassword(oldPassword, stored))) return false;
            string newHash = await Task.Run(() => HashPassword(newPassword));
            const string updateSql = "UPDATE Users SET PasswordHash=@NewHash WHERE Id=@Id AND PasswordHash=@Old";
            await using (var updateCmd = new SqlCommand(updateSql, conn))
            {
                updateCmd.Parameters.AddWithValue("@Old", stored);
                updateCmd.Parameters.AddWithValue("@Id", userId);
                updateCmd.Parameters.AddWithValue("@NewHash", newHash);
                return await updateCmd.ExecuteNonQueryAsync() > 0;
            }
        }
        catch
        {
            return false;
        }
    }

    private static User ReadUser(SqlDataReader reader)
    {
        return new User
        {
            Id = reader.GetInt32(reader.GetOrdinal("Id")),
            Username = reader.GetString(reader.GetOrdinal("Username")),
            Email = reader.GetString(reader.GetOrdinal("Email")),
            FullName = reader.GetString(reader.GetOrdinal("FullName")),
            PasswordHash = reader.GetString(reader.GetOrdinal("PasswordHash")),
            AvatarUrl = reader.IsDBNull(reader.GetOrdinal("AvatarUrl")) ? string.Empty : reader.GetString(reader.GetOrdinal("AvatarUrl")),
            IsPremium = reader.GetBoolean(reader.GetOrdinal("IsPremium")),
            WordsLearnedCount = reader.GetInt32(reader.GetOrdinal("WordsLearnedCount")),
            ListeningCount = reader.GetInt32(reader.GetOrdinal("ListeningCount")),
            WritingCount = reader.GetInt32(reader.GetOrdinal("WritingCount")),
            ReadingCount = reader.GetInt32(reader.GetOrdinal("ReadingCount")),
            SentenceCount = reader.GetInt32(reader.GetOrdinal("SentenceCount")),
            StreakDays = reader.GetInt32(reader.GetOrdinal("StreakDays")),
            CurrentLevel = reader.GetString(reader.GetOrdinal("CurrentLevel")),
            CreatedAt = reader.GetDateTime(reader.GetOrdinal("CreatedAt")),
            LastLoginAt = reader.IsDBNull(reader.GetOrdinal("LastLoginAt")) ? null : reader.GetDateTime(reader.GetOrdinal("LastLoginAt"))
        };
    }
}
