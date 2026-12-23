using Microsoft.AspNetCore.DataProtection;
using QuizApp.Services;

namespace MocNgu.Web;

internal static class MobileAuthAndProfileEndpoints
{
    internal sealed record DeleteRequest(string Password);

    internal static void MapAuthAndProfileEndpoints(this RouteGroupBuilder group)
    {
        group.MapPost("/auth/register", async (
            AccountRegistration input,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            CancellationToken ct) =>
        {
            var errors = input.Validate();
            if (errors.Count != 0)
                return Results.BadRequest(new { message = errors[0].ErrorMessage });

            var account = await store.CreateAccountAsync(input, ct);
            if (account is null)
                return Results.Conflict(new { message = AccountRegistration.DuplicateMessage });

            var token = MobileAuthHelper.IssueToken(dataProtection, account.Id, account.Username);
            return Results.Ok(new
            {
                token,
                user = MobileAuthHelper.ToUserDto(account)
            });
        }).RequireRateLimiting("account");

        group.MapPost("/auth/login", async (
            MobileAuthRequest input,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            CancellationToken ct) =>
        {
            var usernameOrEmail = (input.Username ?? "").Trim();
            var password = input.Password ?? "";
            if (usernameOrEmail.Length is 0 or > AccountRegistration.EmailLimit || string.IsNullOrEmpty(password))
                return Results.BadRequest(new { message = "Nhập email hoặc tên tài khoản hợp lệ và mật khẩu." });

            var account = await store.FindAccountAsync(usernameOrEmail, ct);
            if (account is null ||
                !UnifiedPassword.Verify(account.Username, password, account.PasswordHash, out bool shouldUpgrade) ||
                !await store.UpgradePasswordAndTouchLoginAsync(
                    account.Id, account.PasswordHash, shouldUpgrade ? UnifiedPassword.Hash(password) : null, ct))
            {
                return Results.Json(
                    new { message = "Email/Tên đăng nhập hoặc mật khẩu chưa đúng." },
                    statusCode: StatusCodes.Status401Unauthorized);
            }

            var token = MobileAuthHelper.IssueToken(dataProtection, account.Id, account.Username);
            return Results.Ok(new
            {
                token,
                user = MobileAuthHelper.ToUserDto(account)
            });
        }).RequireRateLimiting("account");

        group.MapPost("/profile/update", async (
            MobileProfileUpdateRequest input,
            HttpContext http,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            CancellationToken ct) =>
        {
            if (!MobileAuthHelper.TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();

            var (ok, msg, updated) = await store.UpdateProfileAsync(
                user.Id,
                input.FullName ?? "",
                input.Email,
                ct);
            if (!ok || updated is null)
                return Results.BadRequest(new { message = msg });

            var stats = await store.SyncAndGetUserStatsAsync(updated.Id, null, ct);
            return Results.Ok(new
            {
                message = msg,
                user = MobileAuthHelper.ToUserDto(updated, stats)
            });
        });

        group.MapPost("/profile/delete", async (
            DeleteRequest input, HttpContext http, IStudyStore store,
            IDataProtectionProvider dataProtection, CancellationToken ct) =>
        {
            if (!MobileAuthHelper.TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();

            if (string.IsNullOrWhiteSpace(input.Password) ||
                !await store.DeleteAccountAsync(user.Id, input.Password, ct))
                return Results.BadRequest(new { message = "Không thể xóa. Hãy kiểm tra mật khẩu hiện tại." });

            return Results.Ok(new { deleted = true });
        }).RequireRateLimiting("account");

        group.MapPost("/profile/password", async (
            MobileChangePasswordRequest input,
            HttpContext http,
            IStudyStore store,
            IDataProtectionProvider dataProtection,
            CancellationToken ct) =>
        {
            if (!MobileAuthHelper.TryAuthenticate(http, dataProtection, out var user))
                return Results.Unauthorized();

            var (ok, msg) = await store.ChangePasswordAsync(
                user.Id,
                input.OldPassword ?? "",
                input.NewPassword ?? "",
                ct);
            if (!ok)
                return Results.BadRequest(new { message = msg });

            return Results.Ok(new { message = msg });
        });
    }
}
