using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;

namespace MocNgu.Web;

internal sealed record MobileUser(int Id, string Username);

internal static class MobileAuthHelper
{
    private const string TokenPurpose = "MocNgu.Mobile.BearerToken.v1";
    private static readonly TimeSpan TokenLifetime = TimeSpan.FromDays(30);

    private sealed record MobileTokenPayload(int UserId, string Username, DateTimeOffset ExpiresAtUtc);

    internal static string IssueToken(IDataProtectionProvider provider, int userId, string username)
    {
        var protector = provider.CreateProtector(TokenPurpose);
        var payload = JsonSerializer.Serialize(new MobileTokenPayload(userId, username, DateTimeOffset.UtcNow.Add(TokenLifetime)));
        var protectedBytes = Encoding.UTF8.GetBytes(protector.Protect(payload));
        return Convert.ToBase64String(protectedBytes);
    }

    internal static bool TryAuthenticate(HttpContext http, IDataProtectionProvider provider, out MobileUser user)
    {
        user = default!;
        var header = http.Request.Headers.Authorization.ToString();
        if (!header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            return false;

        var rawToken = header["Bearer ".Length..].Trim();
        if (string.IsNullOrEmpty(rawToken))
            return false;

        try
        {
            var protectedString = Encoding.UTF8.GetString(Convert.FromBase64String(rawToken));
            var protector = provider.CreateProtector(TokenPurpose);
            var json = protector.Unprotect(protectedString);
            var payload = JsonSerializer.Deserialize<MobileTokenPayload>(json);
            if (payload is null || payload.ExpiresAtUtc <= DateTimeOffset.UtcNow || payload.UserId <= 0)
                return false;

            user = new MobileUser(payload.UserId, payload.Username);
            return true;
        }
        catch
        {
            return false;
        }
    }

    internal static object ToUserDto(UnifiedUser u, DesktopUserStats? stats = null) => new
    {
        id = u.Id,
        username = u.Username,
        email = u.Email,
        fullName = u.FullName,
        avatarUrl = u.AvatarUrl,
        isPremium = u.IsPremium,
        wordsLearnedCount = u.WordsLearnedCount,
        listeningCount = stats?.ListeningCount ?? u.ListeningCount,
        speakingCount = stats?.SpeakingCount ?? 0,
        writingCount = stats?.WritingCount ?? u.WritingCount,
        readingCount = stats?.ReadingCount ?? u.ReadingCount,
        sentenceCount = stats?.SentenceCount ?? u.SentenceCount,
        todayWords = stats?.TodayWords ?? 0,
        todayExercises = stats?.TodayExercises ?? 0,
        streakDays = stats?.StreakDays ?? u.StreakDays,
        currentLevel = u.CurrentLevel
    };
}
