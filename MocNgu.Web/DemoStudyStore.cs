using System.Collections.Concurrent;

namespace MocNgu.Web;

public sealed class DemoStudyStore : IStudyStore
{
    private static readonly Word[] StarterWords =
    [
        new(7, "大", "dà", "lớn, to", "这件衣服很大。", "Bộ quần áo này rất rộng.", false, "HSK 1", 1, "Zhè jiàn yīfu hěn dà."),
        new(1, "你好", "nǐ hǎo", "Xin chào", "你好，我叫小明。", "Xin chào, mình tên Tiểu Minh.", false, "HSK 1", 2, "Nǐ hǎo, wǒ jiào Xiǎomíng."),
        new(2, "谢谢", "xièxie", "Cảm ơn", "谢谢你！", "Cảm ơn bạn!", false, "HSK 1", 3, "Xièxie nǐ!"),
        new(3, "老师", "lǎoshī", "Giáo viên", "她是我的老师。", "Cô ấy là giáo viên của tôi.", false, "HSK 1", 4, "Tā shì wǒ de lǎoshī."),
        new(4, "学生", "xuésheng", "Học sinh", "我是学生。", "Tôi là học sinh.", false, "HSK 1", 5, "Wǒ shì xuésheng."),
        new(5, "学校", "xuéxiào", "Trường học", "我去学校。", "Tôi đến trường.", false, "HSK 1", 6, "Wǒ qù xuéxiào."),
        new(6, "苹果", "píngguǒ", "Quả táo", "我想吃苹果。", "Tôi muốn ăn táo.", false, "HSK 1", 7, "Wǒ xiǎng chī píngguǒ.")
    ];

    private readonly ConcurrentDictionary<int, UnifiedUser> _usersById = new();
    private readonly ConcurrentDictionary<(int UserId, int WordId), DateTimeOffset> _progress = new();
    private int _lastId;

    public Task<UnifiedUser?> FindAccountAsync(string usernameOrEmail, CancellationToken token)
    {
        string clean = (usernameOrEmail ?? "").Trim();
        var user = _usersById.Values.FirstOrDefault(u =>
            string.Equals(u.Username, clean, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(u.Email, clean, StringComparison.OrdinalIgnoreCase));
        return Task.FromResult(user);
    }

    public Task<UnifiedUser?> GetUserByIdAsync(int userId, CancellationToken token) =>
        Task.FromResult(_usersById.TryGetValue(userId, out var user) ? user : null);

    public async Task<(bool Created, string? Error, UnifiedUser? User)> CreateAccountAsync(
        string usernameOrEmail, string password, string? fullName, CancellationToken token)
    {
        string clean = (usernameOrEmail ?? "").Trim();
        if (await FindAccountAsync(clean, token) is not null)
            return (false, "Tài khoản hoặc Email này đã tồn tại!", null);

        string username = clean.Contains('@') ? clean.Split('@')[0] : clean;
        string email = clean.Contains('@') ? clean : $"{clean}@mocngu.edu.vn";
        int id = Interlocked.Increment(ref _lastId);
        var created = new UnifiedUser(
            Id: id,
            Username: username,
            Email: email,
            FullName: string.IsNullOrWhiteSpace(fullName) ? username : fullName.Trim(),
            PasswordHash: UnifiedPassword.Hash(password),
            AvatarUrl: "Assets/avatar_minhdat.png",
            IsPremium: true,
            WordsLearnedCount: 0,
            ListeningCount: 0,
            WritingCount: 0,
            ReadingCount: 0,
            SentenceCount: 0,
            StreakDays: 0,
            CurrentLevel: "HSK 1",
            CreatedAt: DateTime.Now,
            LastLoginAt: DateTime.Now);

        _usersById[id] = created;
        return (true, null, created);
    }

    public Task UpgradePasswordAndTouchLoginAsync(int userId, string? upgradedHash, CancellationToken token)
    {
        if (_usersById.TryGetValue(userId, out var existing))
        {
            _usersById[userId] = existing with
            {
                PasswordHash = upgradedHash ?? existing.PasswordHash,
                LastLoginAt = DateTime.Now
            };
        }
        return Task.CompletedTask;
    }

    public Task<Lesson> GetLessonAsync(int userId, int level, int page, CancellationToken token)
    {
        var words = level == 1
            ? StarterWords.Select(word => word with { Learned = _progress.ContainsKey((userId, word.Id)) }).ToArray()
            : Array.Empty<Word>();
        return Task.FromResult(new Lesson(level, 1, words.Length, words, words.Count(w => w.Learned)));
    }

    public Task<IReadOnlyList<LessonCatalogEntry>> GetLessonCatalogAsync(int userId, int level, CancellationToken token)
    {
        int learned = level == 1 ? StarterWords.Count(w => _progress.ContainsKey((userId, w.Id))) : 0;
        IReadOnlyList<LessonCatalogEntry> list = level == 1
            ? [new LessonCatalogEntry(1, "Bài 1: Từ vựng mở đầu", StarterWords.Length, learned)]
            : [];
        return Task.FromResult(list);
    }

    public Task SaveProgressAsync(int userId, int wordId, int level, bool learned, CancellationToken token)
    {
        if (level == 1 && StarterWords.Any(word => word.Id == wordId))
        {
            if (learned) _progress.TryAdd((userId, wordId), DateTimeOffset.UtcNow);
            else _progress.TryRemove((userId, wordId), out _);
        }
        if (_usersById.TryGetValue(userId, out var user))
        {
            int count = _progress.Keys.Count(k => k.UserId == userId);
            _usersById[userId] = user with { WordsLearnedCount = count, StreakDays = count > 0 ? 1 : 0 };
        }
        return Task.CompletedTask;
    }

    public Task RecordSkillActivityAsync(int userId, string skill, int? correct, int? total,
        string? itemKey, string? speakingLevel, string? speakingHanzi, string? speakingPinyin, CancellationToken token)
        => Task.CompletedTask;

    public Task<StudyActivity> GetActivityAsync(int userId, CancellationToken token)
    {
        var entries = _progress.Where(entry => entry.Key.UserId == userId)
            .OrderByDescending(entry => entry.Value).ToArray();
        StudyPosition? last = entries.Length == 0 ? null : new(1, 1, entries[0].Key.WordId, false);
        var days = entries.Select(entry => DateOnly.FromDateTime(entry.Value.UtcDateTime.AddHours(7)))
            .Distinct().ToArray();
        return Task.FromResult(new StudyActivity(last, days));
    }

    public Task<DesktopUserStats> SyncAndGetUserStatsAsync(int userId, int? totalLearnedWords, CancellationToken token)
    {
        int count = totalLearnedWords ?? _progress.Keys.Count(k => k.UserId == userId);
        return Task.FromResult(new DesktopUserStats(0, 0, 0, 0, 0, count, 0, count > 0 ? 1 : 0));
    }
}
