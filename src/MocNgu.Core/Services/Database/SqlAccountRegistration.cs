using System.Data;
using Microsoft.Data.SqlClient;
using QuizApp.Models;

namespace QuizApp.Services;

internal static class SqlAccountRegistration
{
    internal static async Task<User?> InsertAsync(
        SqlConnection connection, AccountRegistration input, string passwordHash, CancellationToken token = default)
    {
        const string avatar = "Assets/avatar_minhdat.png";
        await using var command = new SqlCommand("""
            INSERT INTO dbo.Users (
                Username, Email, FullName, PasswordHash, AvatarUrl, IsPremium,
                WordsLearnedCount, ListeningCount, WritingCount, ReadingCount, SentenceCount,
                StreakDays, CurrentLevel, CreatedAt, LastLoginAt)
            OUTPUT INSERTED.Id, INSERTED.CreatedAt, INSERTED.LastLoginAt
            SELECT @Username, @Email, @FullName, @Hash, @Avatar, 1, 0, 0, 0, 0, 0, 0, N'HSK 1', GETDATE(), GETDATE()
            WHERE NOT EXISTS (
                SELECT 1 FROM dbo.Users WITH (UPDLOCK, HOLDLOCK)
                WHERE LOWER(Username) IN (LOWER(@Username), LOWER(@Email))
                   OR LOWER(Email) IN (LOWER(@Username), LOWER(@Email))
            );
            """, connection);
        command.Parameters.Add("@Username", SqlDbType.NVarChar, AccountRegistration.UsernameLimit).Value = input.Username;
        command.Parameters.Add("@Email", SqlDbType.NVarChar, AccountRegistration.EmailLimit).Value = input.Email;
        command.Parameters.Add("@FullName", SqlDbType.NVarChar, 200).Value = input.DisplayName;
        command.Parameters.Add("@Hash", SqlDbType.NVarChar, 256).Value = passwordHash;
        command.Parameters.Add("@Avatar", SqlDbType.NVarChar, 300).Value = avatar;
        try
        {
            await using var reader = await command.ExecuteReaderAsync(token);
            if (!await reader.ReadAsync(token)) return null;
            return new User
            {
                Id = reader.GetInt32(0),
                Username = input.Username,
                Email = input.Email,
                FullName = input.DisplayName,
                AvatarUrl = avatar,
                CreatedAt = reader.GetDateTime(1),
                LastLoginAt = reader.GetDateTime(2)
            };
        }
        catch (SqlException ex) when (ex.Number is 2601 or 2627)
        {
            return null;
        }
    }
}
