using System.Data;
using Microsoft.Data.SqlClient;
using QuizApp.Services;

namespace MocNgu.Web;

public sealed partial class StudyStore
{
    public async Task<bool> DeleteAccountAsync(int userId, string password, CancellationToken token)
    {
        var account = await GetUserByIdAsync(userId, token);
        if (account is null || !UnifiedPassword.Verify(account.Username, password, account.PasswordHash, out _))
            return false;

        await using var connection = CreateConnection();
        await connection.OpenAsync(token);
        await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(token);
        using var command = new SqlCommand("""
            IF NOT EXISTS (SELECT 1 FROM dbo.Users WITH (UPDLOCK, HOLDLOCK)
                           WHERE Id = @id AND PasswordHash = @hash)
                THROW 51000, 'Account changed', 1;
            DELETE FROM dbo.UserWordProgress WHERE UserId = @id;
            DELETE FROM dbo.UserStudyEvents WHERE UserId = @id;
            DELETE FROM dbo.SpeakingWordProgress WHERE UserId = @id;
            DELETE FROM dbo.TypingHistory WHERE UserId = @id;
            DELETE FROM dbo.QuizHistory WHERE UserId = @id;
            IF OBJECT_ID('dbo.UserTypingProgress', 'U') IS NOT NULL
                DELETE FROM dbo.UserTypingProgress WHERE UserId = @id;
            IF OBJECT_ID('dbo.UserDocuments', 'U') IS NOT NULL
                DELETE FROM dbo.UserDocuments WHERE UserId = @id;
            DELETE FROM dbo.ChineseVocabularies WHERE OwnerUserId = @id;
            DELETE FROM dbo.Users WHERE Id = @id;
            IF @@ROWCOUNT <> 1 THROW 51001, 'Account not deleted', 1;
            """, connection, transaction);
        command.Parameters.Add("@id", SqlDbType.Int).Value = userId;
        command.Parameters.Add("@hash", SqlDbType.NVarChar, 256).Value = account.PasswordHash;
        await command.ExecuteNonQueryAsync(token);
        await transaction.CommitAsync(token);
        return true;
    }
}
