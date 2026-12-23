using System.Data;
using Microsoft.Data.SqlClient;

namespace QuizApp.Services;

public sealed record QuizStanding(int Rank, string Name, long Points, int Attempts, long Total, bool IsMe)
{
    public string ScoreText => $"{Points:N0} điểm";
    public string Accuracy => Total > 0 ? $"{100.0 * Points / Total:0.#}%" : "—";
    public string AvatarKind => "panda";
    public string RankColor => Rank switch { 1 => "#976009", 2 => "#536780", 3 => "#984732", _ => "#39574D" };
    public string RankBadgeBg => Rank <= 3 ? "#FBEAC4" : "Transparent";
    public string RankBadgeBorder => Rank <= 3 ? "#C79746" : "Transparent";
    public string RankBadgeFg => RankColor;
    public bool IsTopThree => Rank <= 3;
}

internal sealed partial class LearningProgressStore
{
    internal async Task<List<QuizStanding>> StandingsAsync(string period)
    {
        await using var db = await OpenAsync();
        const string sql = """
            WITH totals AS (
                SELECT UserId,SUM(CONVERT(bigint,CorrectCount)) Points,COUNT(*) Attempts,
                       SUM(CONVERT(bigint,TotalQuestions)) Total
                FROM dbo.QuizHistory
                WHERE UserId IS NOT NULL AND CompletedAt>=@start AND TotalQuestions>0
                GROUP BY UserId
            ), ranked AS (
                SELECT *,RANK() OVER(ORDER BY Points DESC) Position,
                       ROW_NUMBER() OVER(ORDER BY Points DESC,UserId) RowNo FROM totals
            )
            SELECT Position,UserId,Points,Attempts,Total FROM ranked
            WHERE RowNo<=5 OR UserId=@user ORDER BY RowNo;
            """;
        DateTime today = DateTime.Today;
        var start = period switch
        {
            "Tuần này" => today.AddDays(-((int)today.DayOfWeek + 6) % 7),
            "Tháng này" => new DateTime(today.Year, today.Month, 1),
            _ => new DateTime(1753, 1, 1)
        };
        await using var cmd = new SqlCommand(sql, db);
        cmd.Parameters.Add("@start", SqlDbType.DateTime).Value = start;
        cmd.Parameters.Add("@user", SqlDbType.Int).Value = userId;
        await using var reader = await cmd.ExecuteReaderAsync();
        List<QuizStanding> rows = [];
        while (await reader.ReadAsync())
        {
            int id = reader.GetInt32(1);
            bool me = id == userId;
            rows.Add(new(checked((int)reader.GetInt64(0)), me ? "Bạn" : $"Học viên {id}",
                reader.GetInt64(2), reader.GetInt32(3), reader.GetInt64(4), me));
        }
        return rows;
    }
}
