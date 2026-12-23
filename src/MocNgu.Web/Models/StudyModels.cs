namespace MocNgu.Web;

public sealed record UnifiedUser(
    int Id,
    string Username,
    string Email,
    string FullName,
    string PasswordHash,
    string AvatarUrl,
    bool IsPremium,
    int WordsLearnedCount,
    int ListeningCount,
    int WritingCount,
    int ReadingCount,
    int SentenceCount,
    int StreakDays,
    string CurrentLevel,
    DateTime CreatedAt,
    DateTime? LastLoginAt);

public sealed record StudyPosition(int Level, int Page, int WordId, bool Quiz);

public sealed record StudyActivity(StudyPosition? LastLearned, IReadOnlyList<DateOnly> Days);

public sealed record Word(
    int Id,
    string Hanzi,
    string Pinyin,
    string Meaning,
    string? Example,
    string? Translation,
    bool Learned,
    string Level = "HSK 1",
    int OrderNumber = 0,
    string? ExamplePinyin = null,
    int PracticeCount = 0,
    DateTime? LastPracticed = null);

public sealed record LessonCatalogEntry(
    int Page,
    string Title,
    int TotalWords,
    int LearnedWords);

public sealed record DesktopUserStats(
    int ListeningCount,
    int SpeakingCount,
    int WritingCount,
    int ReadingCount,
    int SentenceCount,
    int TodayWords,
    int TodayExercises,
    int StreakDays);

public sealed record ArenaStandingEntry(
    int Rank,
    string Name,
    long Points,
    int Attempts,
    long Total,
    bool IsMe)
{
    public string Accuracy => Total > 0 ? $"{100.0 * Points / Total:0.#}%" : "—";
}

public sealed record VocabSearchHit(
    Word Word,
    int LevelNum,
    int LessonPage,
    string LessonTitle);

public sealed record Lesson(
    int Level,
    int Page,
    int Total,
    IReadOnlyList<Word> Words,
    int LearnedInLevel = 0,
    int? ExplicitLastPage = null,
    string? Title = null,
    int ActiveLessonPage = 1,
    string? ActiveLessonTitle = null,
    int ActiveLessonLearned = 0,
    int ActiveLessonTotal = 0)
{
    public const int PageSize = DesktopLessonBuilder.WordsPerLesson;
    public int LastPage => ExplicitLastPage ?? Math.Max(1, (Total + PageSize - 1) / PageSize);
}
