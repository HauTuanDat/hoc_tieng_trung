using System.Collections.Concurrent;
using QuizApp.Services;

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
    private readonly ConcurrentQueue<(int UserId, int Correct, int Total)> _arenaMatches = new();
    private readonly object _accountCreationLock = new();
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

    public Task<UnifiedUser?> CreateAccountAsync(AccountRegistration input, CancellationToken token)
    {
        string hash = UnifiedPassword.Hash(input.Password);
        lock (_accountCreationLock)
        {
            if (_usersById.Values.Any(user =>
                string.Equals(user.Username, input.Username, StringComparison.OrdinalIgnoreCase) ||
                string.Equals(user.Email, input.Email, StringComparison.OrdinalIgnoreCase)))
                return Task.FromResult<UnifiedUser?>(null);

            var created = new UnifiedUser(
                Id: ++_lastId,
                Username: input.Username,
                Email: input.Email,
                FullName: input.DisplayName,
                PasswordHash: hash,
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
            _usersById[created.Id] = created;
            return Task.FromResult<UnifiedUser?>(created);
        }
    }

    public Task<bool> UpgradePasswordAndTouchLoginAsync(
        int userId, string expectedHash, string? upgradedHash, CancellationToken token)
    {
        while (_usersById.TryGetValue(userId, out var existing) && existing.PasswordHash == expectedHash)
        {
            var updated = existing with
            {
                PasswordHash = upgradedHash ?? existing.PasswordHash,
                LastLoginAt = DateTime.Now
            };
            if (_usersById.TryUpdate(userId, updated, existing)) return Task.FromResult(true);
        }
        return Task.FromResult(false);
    }

    public Task<bool> DeleteAccountAsync(int userId, string password, CancellationToken token)
    {
        if (!_usersById.TryGetValue(userId, out var account) ||
            !UnifiedPassword.Verify(account.Username, password, account.PasswordHash, out _) ||
            !_usersById.TryRemove(new KeyValuePair<int, UnifiedUser>(userId, account)))
            return Task.FromResult(false);

        foreach (var key in _progress.Keys.Where(k => k.UserId == userId))
            _progress.TryRemove(key, out _);
        lock (_arenaMatches)
        {
            var keep = _arenaMatches.Where(m => m.UserId != userId).ToArray();
            _arenaMatches.Clear();
            foreach (var match in keep) _arenaMatches.Enqueue(match);
        }
        return Task.FromResult(true);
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

    public Task SaveProgressAsync(int userId, int wordId, int level, bool learned, CancellationToken token, string? hanzi = null)
    {
        var matched = level == 1
            ? StarterWords.FirstOrDefault(word =>
                word.Id == wordId || (!string.IsNullOrWhiteSpace(hanzi) && word.Hanzi == hanzi.Trim()))
            : null;
        if (matched is not null)
        {
            if (learned) _progress.TryAdd((userId, matched.Id), DateTimeOffset.UtcNow);
            else _progress.TryRemove((userId, matched.Id), out _);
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

    public Task<IReadOnlyList<ArenaStandingEntry>> GetArenaStandingsAsync(int userId, string period, CancellationToken token)
    {
        var grouped = _arenaMatches
            .GroupBy(m => m.UserId)
            .Select(g => (UserId: g.Key, Points: (long)g.Sum(x => x.Correct), Attempts: g.Count(), Total: (long)g.Sum(x => x.Total)))
            .OrderByDescending(g => g.Points)
            .ToArray();

        IReadOnlyList<ArenaStandingEntry> list = grouped
            .Select((g, i) =>
            {
                bool me = g.UserId == userId;
                string name = _usersById.TryGetValue(g.UserId, out var u) ? u.FullName : $"Học viên {g.UserId}";
                return new ArenaStandingEntry(i + 1, me ? $"{name} (Bạn)" : name, g.Points, g.Attempts, g.Total, me);
            })
            .ToArray();
        return Task.FromResult(list);
    }

    public Task SaveArenaMatchAsync(int userId, Guid? matchId, string mode, int totalQuestions, int correctCount, int durationSeconds, CancellationToken token)
    {
        if (totalQuestions > 0)
            lock (_arenaMatches) _arenaMatches.Enqueue((userId, Math.Clamp(correctCount, 0, totalQuestions), totalQuestions));
        return Task.CompletedTask;
    }

    public Task<IReadOnlyList<VocabSearchHit>> SearchVocabularyAsync(
        int userId, string? query, int? levelFilter, bool onlyLearned, int limit, CancellationToken token)
    {
        string q = (query ?? "").Trim();
        IReadOnlyList<VocabSearchHit> list = StarterWords
            .Select(w => w with { Learned = _progress.ContainsKey((userId, w.Id)) })
            .Where(w => (!onlyLearned || w.Learned) &&
                        (q.Length == 0 ||
                         w.Hanzi.Contains(q, StringComparison.OrdinalIgnoreCase) ||
                         w.Pinyin.Contains(q, StringComparison.OrdinalIgnoreCase) ||
                         w.Meaning.Contains(q, StringComparison.OrdinalIgnoreCase)))
            .Take(Math.Clamp(limit, 1, 80))
            .Select(w => new VocabSearchHit(w, 1, 1, "Bài 1: Từ vựng mở đầu"))
            .ToArray();
        return Task.FromResult(list);
    }

    public Task<(bool Ok, string Message, UnifiedUser? User)> UpdateProfileAsync(
        int userId, string fullName, string? email, CancellationToken token)
    {
        if (!_usersById.TryGetValue(userId, out var user))
            return Task.FromResult<(bool, string, UnifiedUser?)>((false, "Không tìm thấy hồ sơ.", null));
        var updated = user with
        {
            FullName = fullName.Trim(),
            Email = string.IsNullOrWhiteSpace(email) ? user.Email : email.Trim()
        };
        _usersById[userId] = updated;
        return Task.FromResult<(bool, string, UnifiedUser?)>((true, "Đã cập nhật hồ sơ!", updated));
    }

    public Task<(bool Ok, string Message)> ChangePasswordAsync(
        int userId, string oldPassword, string newPassword, CancellationToken token)
    {
        if (!_usersById.TryGetValue(userId, out var user))
            return Task.FromResult((false, "Không tìm thấy tài khoản."));
        if (!UnifiedPassword.Verify(user.Username, oldPassword, user.PasswordHash, out _))
            return Task.FromResult((false, "Mật khẩu hiện tại chưa đúng."));
        _usersById[userId] = user with { PasswordHash = UnifiedPassword.Hash(newPassword) };
        return Task.FromResult((true, "Đổi mật khẩu thành công!"));
    }
}
