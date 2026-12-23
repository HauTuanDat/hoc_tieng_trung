using Microsoft.AspNetCore.DataProtection;

namespace MocNgu.Web;

internal static class MobileArenaEndpoints
{
    internal static void MapArenaEndpoints(this RouteGroupBuilder group)
    {
        group.MapGet("/arena/standings", async (
            string? period,
            HttpContext http,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            CancellationToken ct) =>
        {
            if (!MobileAuthHelper.TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();

            string cleanPeriod = string.IsNullOrWhiteSpace(period) ? "week" : period.Trim();
            var rows = await store.GetArenaStandingsAsync(user.Id, cleanPeriod, ct);
            var me = rows.FirstOrDefault(r => r.IsMe);

            return Results.Ok(new
            {
                period = cleanPeriod,
                me = new
                {
                    rankText = me is not null ? $"#{me.Rank}" : "—",
                    points = me?.Points ?? 0,
                    matchesPlayed = me?.Attempts ?? 0,
                    accuracyText = me?.Accuracy ?? "—"
                },
                entries = rows.Select(r => new
                {
                    rank = r.Rank,
                    name = r.Name,
                    points = r.Points,
                    attempts = r.Attempts,
                    accuracy = r.Accuracy,
                    isMe = r.IsMe
                })
            });
        });

        group.MapPost("/arena/result", async (
            MobileArenaResultRequest input,
            HttpContext http,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            CancellationToken ct) =>
        {
            if (!MobileAuthHelper.TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();

            if (input.TotalQuestions <= 0 || input.TotalQuestions > 100)
                return Results.BadRequest(new { message = "Số câu hỏi trận đấu không hợp lệ." });

            Guid? matchGuid = Guid.TryParse(input.MatchId, out var parsed) ? parsed : Guid.NewGuid();
            if (!input.IsPractice)
            {
                await store.SaveArenaMatchAsync(
                    user.Id,
                    matchGuid,
                    input.Mode ?? "HanziToMeaning",
                    input.TotalQuestions,
                    Math.Clamp(input.CorrectCount, 0, input.TotalQuestions),
                    Math.Max(1, input.DurationSeconds),
                    ct);
            }

            var standings = await store.GetArenaStandingsAsync(user.Id, "week", ct);
            var me = standings.FirstOrDefault(r => r.IsMe);
            return Results.Ok(new
            {
                saved = !input.IsPractice,
                points = me?.Points ?? 0,
                rankText = me is not null ? $"#{me.Rank}" : "—",
                matchesPlayed = me?.Attempts ?? 0,
                accuracyText = me?.Accuracy ?? "—"
            });
        });
    }
}
