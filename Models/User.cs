namespace QuizApp.Models;

public class User
{
    public int Id { get; set; }
    public string Username { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string AvatarUrl { get; set; } = string.Empty;
    public bool IsPremium { get; set; } = true;
    public int WordsLearnedCount { get; set; }
    public int ListeningCount { get; set; }
    public int WritingCount { get; set; }
    public int ReadingCount { get; set; }
    public int SentenceCount { get; set; }
    public int StreakDays { get; set; }
    public string CurrentLevel { get; set; } = "HSK 1";
    public DateTime CreatedAt { get; set; } = DateTime.Now;
    public DateTime? LastLoginAt { get; set; }
}

