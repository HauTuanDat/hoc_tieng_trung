using System.Data;
using Microsoft.Data.SqlClient;
using QuizApp.Services;

namespace MocNgu.Web;

public sealed partial class StudyStore(IConfiguration configuration) : IStudyStore
{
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

    public async Task<UnifiedUser?> CreateAccountAsync(AccountRegistration input, CancellationToken token)
    {
        string hash = UnifiedPassword.Hash(input.Password);
        await using var connection = CreateConnection();
        await connection.OpenAsync(token);
        var user = await SqlAccountRegistration.InsertAsync(connection, input, hash, token);
        return user is null ? null : new UnifiedUser(
            user.Id, user.Username, user.Email, user.FullName, hash, user.AvatarUrl, user.IsPremium,
            user.WordsLearnedCount, user.ListeningCount, user.WritingCount, user.ReadingCount,
            user.SentenceCount, user.StreakDays, user.CurrentLevel, user.CreatedAt, user.LastLoginAt);
    }

    public async Task<bool> UpgradePasswordAndTouchLoginAsync(
        int userId, string expectedHash, string? upgradedHash, CancellationToken token)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(token);
        using var cmd = new SqlCommand("""
            UPDATE dbo.Users SET LastLoginAt = GETDATE(), PasswordHash = COALESCE(@Hash, PasswordHash)
            WHERE Id = @Id AND PasswordHash COLLATE Latin1_General_100_BIN2 = @ExpectedHash;
            """, connection);
        cmd.Parameters.Add("@Id", SqlDbType.Int).Value = userId;
        cmd.Parameters.Add("@ExpectedHash", SqlDbType.NVarChar, 256).Value = expectedHash;
        cmd.Parameters.Add("@Hash", SqlDbType.NVarChar, 256).Value = (object?)upgradedHash ?? DBNull.Value;
        return await cmd.ExecuteNonQueryAsync(token) == 1;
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
