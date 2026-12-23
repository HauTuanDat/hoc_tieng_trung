namespace MocNgu.Web;

public sealed record MobileAuthRequest(string? Username, string? Password);

public sealed record MobileProgressRequest(int WordId, int Level, bool Learned, string? Hanzi = null);

public sealed record MobileActivityRequest(string? Skill, int? Correct, int? Total, string? ItemKey);

public sealed record MobileChatTurnDto(string? Sender, string? Content);

public sealed record MobileChatRequest(string? Prompt, List<MobileChatTurnDto>? History);

public sealed record MobileArenaResultRequest(
    string? MatchId,
    string? Level,
    string? Mode,
    int TotalQuestions,
    int CorrectCount,
    int DurationSeconds,
    bool IsPractice);

public sealed record MobileProfileUpdateRequest(string? FullName, string? Email);

public sealed record MobileChangePasswordRequest(string? OldPassword, string? NewPassword);
