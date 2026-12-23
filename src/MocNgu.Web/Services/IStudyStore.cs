namespace MocNgu.Web;

public interface IStudyStore
{
    Task<UnifiedUser?> FindAccountAsync(string usernameOrEmail, CancellationToken token);
    Task<UnifiedUser?> GetUserByIdAsync(int userId, CancellationToken token);
    Task<UnifiedUser?> CreateAccountAsync(QuizApp.Services.AccountRegistration input, CancellationToken token);
    Task<bool> UpgradePasswordAndTouchLoginAsync(int userId, string expectedHash, string? upgradedHash, CancellationToken token);
    Task<bool> DeleteAccountAsync(int userId, string password, CancellationToken token);
    Task<Lesson> GetLessonAsync(int userId, int level, int page, CancellationToken token);
    Task<IReadOnlyList<LessonCatalogEntry>> GetLessonCatalogAsync(int userId, int level, CancellationToken token);
    Task SaveProgressAsync(int userId, int wordId, int level, bool learned, CancellationToken token, string? hanzi = null);
    Task RecordSkillActivityAsync(int userId, string skill, int? correct, int? total,
        string? itemKey, string? speakingLevel, string? speakingHanzi, string? speakingPinyin, CancellationToken token);
    Task<StudyActivity> GetActivityAsync(int userId, CancellationToken token);
    Task<DesktopUserStats> SyncAndGetUserStatsAsync(int userId, int? totalLearnedWords, CancellationToken token);
    Task<IReadOnlyList<ArenaStandingEntry>> GetArenaStandingsAsync(int userId, string period, CancellationToken token);
    Task SaveArenaMatchAsync(int userId, Guid? matchId, string mode, int totalQuestions, int correctCount, int durationSeconds, CancellationToken token);
    Task<IReadOnlyList<VocabSearchHit>> SearchVocabularyAsync(int userId, string? query, int? levelFilter, bool onlyLearned, int limit, CancellationToken token);
    Task<(bool Ok, string Message, UnifiedUser? User)> UpdateProfileAsync(int userId, string fullName, string? email, CancellationToken token);
    Task<(bool Ok, string Message)> ChangePasswordAsync(int userId, string oldPassword, string newPassword, CancellationToken token);
}
