using System.Collections.ObjectModel;
using System.IO;
using QuizApp.Models;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public sealed class ReviewViewModel : ViewModelBase
{
    private readonly IHskService _service;
    private readonly int? _user;
    private readonly Action<LessonRow, FamilyCard[]?> _family;
    private readonly Action<LessonRow, int[]> _words;
    public string Level { get; }
    public SectionLink[] Levels { get; }
    public ObservableCollection<ReviewGroup> Groups { get; } = [];
    public string Status { get; private set; } = "Đang tìm nội dung cần ôn…";

    internal ReviewViewModel(IHskService service, int? user, string level, Action<string> change,
        Action<LessonRow, FamilyCard[]?> family, Action<LessonRow, int[]> words)
    {
        _service = service;
        _user = user;
        Level = level;
        _family = family;
        _words = words;
        Levels = LessonsViewModel.CourseLevels.Select(item => new SectionLink(item == level ? "✓ " + item : item,
            new RelayCommand(() => change(item)))).ToArray();
    }

    internal static int CountDue(int? user, DateOnly today)
    {
        if (user is not > 0) return 0;
        string folder = GuidedLessonSession.Folder(user.Value);
        try
        {
            if (!Directory.Exists(folder)) return 0;
            int total = 0;
            foreach (string file in Directory.EnumerateFiles(folder, "*.family.json"))
            {
                var session = GuidedLessonSession.ReadSaved<FamilyLessonSession>(file);
                total += session?.Words?.Count(w => w?.Review?.Due <= today) ?? 0;
                total += session?.Speech?.Count(w => w?.Review?.Due <= today) ?? 0;
                if (session?.ApplicationReview?.Due <= today) total++;
            }
            return total;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return 0; }
    }

    internal async Task LoadAsync()
    {
        try
        {
            if (_user is not > 0) { Status = "Đăng nhập để xem tiến độ ôn tập."; return; }
            var lessons = await _service.GetStudyLessonsAsync(Level);
            var today = DateOnly.FromDateTime(DateTime.Today);
            bool usesChapters = FamilyLessonContent.UsesChapters(Level);
            ChineseVocabulary[] recallPool = usesChapters ? lessons.SelectMany(lesson => lesson.Words).ToArray() : [];
            for (int i = 0; i < lessons.Length; i++)
            {
                var lesson = lessons[i];
                var row = new LessonRow(i + 1, lesson.Title, lesson.Words, 0)
                    { UsesChapters = usesChapters, RecallPool = recallPool, Application = LessonApplication.For(Level, i + 1) };
                string path = GuidedLessonSession.PathFor(_user.Value, row.Words);
                List<SectionLink> actions = [];
                if (row.UsesChapters)
                {
                    var saved = FamilyLessonSession.Load(FamilyLessonSession.PathFor(_user.Value, row.Words), path, row.Words, today);
                    int due = saved.ReviewsDue(today);
                    if (due > 0) actions.Add(new($"Ôn hôm nay · {due}", new RelayCommand(() => _family(row, null))));
                    var weak = saved.Words.Select((w, n) => (w, n)).Where(x => x.w.Attempts > 0 && !x.w.Remembered)
                        .Select(x => new FamilyCard(FamilyExercise.Recall, x.n)).ToArray();
                    var speech = saved.Speech.Select((s, n) => (s, n)).Where(x => x.s.NeedsPractice || x.s.Handled && !x.s.Assessed)
                        .Select(x => new FamilyCard(FamilyExercise.Speak, x.n)).ToArray();
                    void Add(string label, FamilyCard[] cards)
                    {
                        if (cards.Length > 0) actions.Add(new($"{label} · {cards.Length}", new RelayCommand(() => _family(row, cards))));
                    }
                    Add("Từ sai hoặc chưa nhớ", weak);
                    Add("Phát âm cần luyện", speech);
                    if (weak.Length > 0 && speech.Length > 0) Add("Ôn kết hợp", [.. weak, .. speech]);
                }
                else if (File.Exists(path))
                {
                    var saved = GuidedLessonSession.Load(path, row.Words.Length);
                    int[] weak = Enumerable.Range(0, row.Words.Length).Where(n => saved.Words[n].NeedsReview).ToArray();
                    if (weak.Length > 0) actions.Add(new($"Từ cần ôn · {weak.Length}", new RelayCommand(() => _words(row, weak))));
                }
                if (actions.Count > 0) Groups.Add(new(row.Title, actions));
            }
            Status = Groups.Count == 0 ? "Chưa có mục cần ôn trong khóa này. Hãy học thêm một bài hoặc chọn khóa khác."
                : "Số trên thanh bên chỉ tính các mục đến hạn. Bạn cũng có thể luyện sớm theo kỹ năng.";
        }
        catch (Exception ex)
        {
            System.Diagnostics.Debug.WriteLine(ex);
            Status = "Chưa tải được tiến độ. Kiểm tra kết nối dữ liệu rồi chọn lại khóa.";
        }
        finally { OnPropertyChanged(nameof(Status)); }
    }

    public sealed record ReviewGroup(string Title, List<SectionLink> Actions);
}
