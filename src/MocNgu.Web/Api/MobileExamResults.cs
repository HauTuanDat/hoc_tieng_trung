using System.Data;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;

namespace MocNgu.Web;

internal sealed record ExamResultRow(long Started, int Level, int Paper, int Elapsed,
    string Mode, int[] Order, int[] Answers, Dictionary<int,string>? Written);

internal static class MobileExamResults
{
    internal static void MapExamResults(this RouteGroupBuilder group)
    {
        group.MapPost("/exam-results/{bank}", [RequestSizeLimit(2097152)] async Task<IResult> (
            string bank, ExamResultRow[] rows, HttpContext http, IStudyStore store,
            IDataProtectionProvider protection, CancellationToken ct) =>
        {
            if (!MobileAuthHelper.TryAuthenticate(http, protection, out var user))
                return Results.Unauthorized();
            if (store is not StudyStore db) return Results.NotFound();
            if (bank.Length != 16 || !bank.All(char.IsAsciiHexDigit) || rows.Length > 100 ||
                rows.Any(row => row is null || !Valid(row))) return Results.BadRequest();
            return Results.Ok(await db.MergeExamResults(user.Id, bank, rows, ct));
        }).RequireRateLimiting("account");
    }

    private static bool Valid(ExamResultRow row)
    {
        int[] counts = [0,40,60,70,70,72,82];
        if (row.Level is < 1 or > 6 || row.Paper is < 2 or > 12 ||
            row.Started is < 1 or > 253402300799999 || row.Elapsed < 0 ||
            row.Mode is not ("free" or "timed" or "simulation")) return false;
        var n = counts[row.Level];
        return row.Order?.Length == n && row.Answers?.Length == n &&
            row.Order.Order().SequenceEqual(Enumerable.Range(0,n)) &&
            row.Answers.All(answer => answer is >= -1 and <= 5) &&
            (row.Written == null || (row.Written.All(pair => pair.Key >= 0 && pair.Key < n && pair.Value is { Length: <= 3000 })
            && row.Written.Values.Sum(s => s.Length) <= 18000));
    }
}

public sealed partial class StudyStore
{
    internal async Task<List<ExamResultRow>> MergeExamResults(int userId, string bank,
        ExamResultRow[] rows, CancellationToken ct)
    {
        await using var connection = CreateConnection();
        await connection.OpenAsync(ct);
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        using var command = new SqlCommand("""
            SELECT Id FROM dbo.Users WITH (UPDLOCK,HOLDLOCK) WHERE Id = @uid;
            WITH Incoming AS (
                SELECT CONVERT(bigint,JSON_VALUE(value,'$.Started')) AS Started, value AS Payload,
                    ROW_NUMBER() OVER(PARTITION BY JSON_VALUE(value,'$.Started') ORDER BY [key]) AS rn
                FROM OPENJSON(@json)
            )
            INSERT dbo.MobileExamResults (UserId, Bank, Started, Payload)
            SELECT @uid,@bank,i.Started,i.Payload FROM Incoming i
            WHERE i.rn = 1 AND NOT EXISTS (
              SELECT 1 FROM dbo.MobileExamResults WHERE UserId=@uid AND Bank=@bank AND Started=i.Started
            );
            WITH Ranked AS (
                SELECT ROW_NUMBER() OVER(ORDER BY Started DESC) AS rn
                FROM dbo.MobileExamResults WHERE UserId=@uid AND Bank=@bank
            )
            DELETE FROM Ranked WHERE rn > 100;
            SELECT Payload FROM dbo.MobileExamResults WHERE UserId=@uid AND Bank=@bank ORDER BY Started DESC;
            """,connection,tx);
        command.Parameters.Add("@uid",SqlDbType.Int).Value=userId;
        command.Parameters.Add("@bank",SqlDbType.VarChar,32).Value=bank;
        var options = new JsonSerializerOptions { Encoder=System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
        command.Parameters.Add("@json",SqlDbType.NVarChar,-1).Value=JsonSerializer.Serialize(rows,options);
        var result = new List<ExamResultRow>();
        await using (var reader = await command.ExecuteReaderAsync(ct))
        {
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct))
                result.Add(JsonSerializer.Deserialize<ExamResultRow>(reader.GetString(0))!);
        }
        await tx.CommitAsync(ct);
        return result;
    }
}
