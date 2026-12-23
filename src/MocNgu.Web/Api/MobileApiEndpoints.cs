using Microsoft.AspNetCore.DataProtection;
using Microsoft.Data.SqlClient;

namespace MocNgu.Web;

public static class MobileApiEndpoints
{
    public static void MapMobileApi(this WebApplication app, bool useDemo)
    {
        var group = app.MapGroup("/api/mobile").DisableAntiforgery();

        group.MapGet("/health", () => Results.Ok(new
        {
            status = "ok",
            service = "MocNgu.Mobile.UnifiedApi",
            demoMode = useDemo,
            unifiedWithDesktop = true,
            serverTime = DateTimeOffset.UtcNow
        }));

        group.MapGet("/health/ready", async (IStudyStore store, CancellationToken token) =>
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(token);
            timeout.CancelAfter(TimeSpan.FromSeconds(3));
            try
            {
                // Query the account schema without reading an existing user's row.
                await store.GetUserByIdAsync(0, timeout.Token);
                return Results.Ok(new { status = "ok", service = "MocNgu.Mobile.UnifiedApi", demoMode = useDemo });
            }
            catch (Exception ex) when (!token.IsCancellationRequested &&
                ex is SqlException or InvalidOperationException or OperationCanceledException)
            {
                return Results.Json(new
                {
                    status = "unavailable",
                    service = "MocNgu.Mobile.UnifiedApi",
                    demoMode = useDemo,
                    message = "Máy chủ đã phản hồi nhưng chưa kết nối được kho tài khoản. Vui lòng thử lại sau."
                }, statusCode: StatusCodes.Status503ServiceUnavailable);
            }
        });

        // Signed sessions must also refer to a live account after deletion.
        group.AddEndpointFilter(async (context, next) =>
        {
            var http = context.HttpContext;
            if (http.Request.Path.StartsWithSegments("/api/mobile/auth") ||
                http.Request.Path.StartsWithSegments("/api/mobile/health"))
                return await next(context);

            var services = http.RequestServices;
            if (!MobileAuthHelper.TryAuthenticate(http, services.GetRequiredService<IDataProtectionProvider>(), out var user))
                return Results.Unauthorized();
            var account = await services.GetRequiredService<IStudyStore>().GetUserByIdAsync(user.Id, http.RequestAborted);
            if (account is null || !string.Equals(account.Username, user.Username, StringComparison.OrdinalIgnoreCase))
                return Results.Unauthorized();
            return await next(context);
        });

        group.MapAuthAndProfileEndpoints();
        group.MapStudyAndChatEndpoints(useDemo);
        group.MapArenaEndpoints();
        group.MapPronunciationEndpoints();
        if (!useDemo) group.MapExamResults();
    }
}
