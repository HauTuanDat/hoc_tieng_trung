using System.Collections.Concurrent;

namespace MocNgu.Web;

// Enabled only by an explicit setting in Development.
public sealed class DemoStudyStore : IStudyStore
{
    private static readonly Word[] StarterWords =
    [
        new(7, "大", "dà", "lớn, to", "这件衣服很大。", "Bộ quần áo này rất rộng.", false),
        new(1, "你好", "nǐ hǎo", "Xin chào", "你好，我叫小明。", "Xin chào, mình tên Tiểu Minh.", false),
        new(2, "谢谢", "xièxie", "Cảm ơn", "谢谢你！", "Cảm ơn bạn!", false),
        new(3, "老师", "lǎoshī", "Giáo viên", "她是我的老师。", "Cô ấy là giáo viên của tôi.", false),
        new(4, "学生", "xuésheng", "Học sinh", "我是学生。", "Tôi là học sinh.", false),
        new(5, "学校", "xuéxiào", "Trường học", "我去学校。", "Tôi đến trường.", false),
        new(6, "苹果", "píngguǒ", "Quả táo", "我想吃苹果。", "Tôi muốn ăn táo.", false)
    ];

    private readonly ConcurrentDictionary<string, WebAccount> _accounts = new(StringComparer.OrdinalIgnoreCase);
    private readonly ConcurrentDictionary<(int UserId, int WordId), DateTimeOffset> _progress = new();
    private int _lastId;

    public Task<WebAccount?> FindAccountAsync(string username, CancellationToken token) =>
        Task.FromResult(_accounts.TryGetValue(username, out var account) ? account : null);

    public Task<bool> CreateAccountAsync(string username, string hash, CancellationToken token) =>
        Task.FromResult(_accounts.TryAdd(username, new(Interlocked.Increment(ref _lastId), username, hash)));

    public Task<Lesson> GetLessonAsync(int userId, int level, int page, CancellationToken token)
    {
        var words = level == 1
            ? StarterWords.Select(word => word with { Learned = _progress.ContainsKey((userId, word.Id)) }).ToArray()
            : Array.Empty<Word>();
        return Task.FromResult(new Lesson(level, 1, words.Length, words));
    }

    public Task SaveProgressAsync(int userId, int wordId, int level, bool learned, CancellationToken token)
    {
        if (level == 1 && StarterWords.Any(word => word.Id == wordId))
        {
            if (learned) _progress.TryAdd((userId, wordId), DateTimeOffset.UtcNow);
            else _progress.TryRemove((userId, wordId), out _);
        }
        return Task.CompletedTask;
    }

    public Task<StudyActivity> GetActivityAsync(int userId, CancellationToken token)
    {
        var entries = _progress.Where(entry => entry.Key.UserId == userId)
            .OrderByDescending(entry => entry.Value).ToArray();
        StudyPosition? last = entries.Length == 0 ? null : new(1, 1, entries[0].Key.WordId, false);
        var days = entries.Select(entry => DateOnly.FromDateTime(entry.Value.UtcDateTime.AddHours(7)))
            .Distinct().ToArray();
        return Task.FromResult(new StudyActivity(last, days));
    }
}
