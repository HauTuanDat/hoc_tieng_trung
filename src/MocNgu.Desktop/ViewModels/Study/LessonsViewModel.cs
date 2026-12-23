using System.Diagnostics;
using System.Windows.Input;
using QuizApp.Models;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public sealed record LessonRow(int Number, string Title, ChineseVocabulary[] Words, int Practiced)
{
    public bool IsComplete => GuidedComplete;
    public bool IsInProgress => (GuidedStarted || Practiced > 0) && !IsComplete;
    public string DisplayTitle => Title.IndexOf(": ", StringComparison.Ordinal) is var separator && separator >= 0
        ? Title[(separator + 2)..] : Title;
    public bool GuidedComplete { get; init; }
    public bool GuidedStarted { get; init; }
    public int GuidedSeen { get; init; }
    public bool UsesChapters { get; init; }
    public int CompletedChapters { get; init; }
    public int ChapterCount { get; init; }
    internal LessonApplication? Application { get; init; }
    public string? Objective => Application?.Objective;
    public bool ApplicationPending { get; init; }
    internal IReadOnlyList<ChineseVocabulary> RecallPool { get; init; } = [];
    public int ReviewsDue { get; init; }
    internal bool IsProgressPending { get; init; }
    public string Status => IsProgressPending ? $"{Words.Length} từ"
        : GuidedComplete ? UsesChapters ? "Đã học hết các chặng" : "Đã qua bài tổng hợp"
        : ApplicationPending ? "Còn phần vận dụng"
        : GuidedStarted && UsesChapters ? $"Đã xong {CompletedChapters}/{ChapterCount} chặng"
        : GuidedStarted ? "Đang học" : Practiced == Words.Length ? "Đã luyện từ vựng" : Practiced > 0 ? "Đang học" : "Chưa học";
    public string Progress => IsProgressPending ? Status : $"{Math.Max(Practiced, GuidedSeen)}/{Words.Length} từ • {Status}";
}

public sealed class LessonsViewModel : ViewModelBase
{
    public string[] Levels => CourseLevels;
    internal static string[] CourseLevels { get; } =
        ["HSK 1", "HSK 2", "HSK 3", "HSK 4", "HSK 5", "HSK 6", "Công xưởng", "Kế toán", "Xuất nhập khẩu"];

    public string Level { get; }
    public string Heading => Hsk30Lessons.RoadmapCaption(Level) is { Length: > 0 } caption
        ? $"{Level} · {caption}"
        : $"Lộ trình {Level}";
    public bool IsCombinedHsk => Hsk30Catalog.SourceLevelFor(Level) is not null;
    private IReadOnlyList<LessonRow> _lessons = [];
    public IReadOnlyList<LessonRow> Lessons
    {
        get => _lessons;
        private set => SetProperty(ref _lessons, value);
    }
    private LessonRow? _selected;
    public LessonRow? Selected
    {
        get => _selected;
        set
        {
            if (!SetProperty(ref _selected, value)) return;
            OnPropertyChanged(nameof(SelectedCaption));
            OnPropertyChanged(nameof(HasChallenge));
            CommandManager.InvalidateRequerySuggested();
        }
    }
    private string _status = "Đang tải danh sách bài…";
    public string Status
    {
        get => _status;
        private set => SetProperty(ref _status, value);
    }
    public string Progress => $"{Lessons.Count(row => row.IsComplete)}/{Lessons.Count} bài đã học xong";
    public bool HasProgress => Lessons.Count != 0 && !Lessons[0].IsProgressPending;
    public string ReviewLabel => DueLesson is { } row ? $"Ôn hôm nay · {row.ReviewsDue} mục" : "";
    private LessonRow? DueLesson => Lessons.FirstOrDefault(row => row.ReviewsDue > 0);

    public ICommand ChangeLevelCommand { get; }
    public string SelectedCaption => Selected is { } row ? $"Bài {row.Number} • {Level}" : "";
    public double ProgressPercent => Lessons.Count == 0 ? 0 : 100.0 * Lessons.Count(row => row.IsComplete) / Lessons.Count;
    public ICommand VocabularyCommand { get; }
    public ICommand ListeningCommand { get; }
    public ICommand SpeakingCommand { get; }
    public ICommand ReviewCommand { get; }
    public ICommand ChallengeCommand { get; }
    public bool HasChallenge => Selected is { } row && AppointmentChallenge.Available(Level, row.Number);

    public LessonsViewModel(string level, Action<string> changeLevel, Action<LessonRow> vocabulary,
        Action<LessonRow> listening, Action<LessonRow> speaking, Action<LessonRow> review, Action? challenge = null)
    {
        level = Hsk30Catalog.StudyLevel(level);
        Level = Levels.Contains(level) ? level : Levels[0];
        ChangeLevelCommand = new RelayCommand(value => { if (value is string next && next != Level) changeLevel(next); });
        VocabularyCommand = LessonCommand(vocabulary);
        ListeningCommand = LessonCommand(listening);
        SpeakingCommand = LessonCommand(speaking);
        ChallengeCommand = new RelayCommand(() => challenge?.Invoke(), () => HasChallenge && challenge is not null);
        ReviewCommand = new RelayCommand(() => { if (DueLesson is { } row) review(row); }, () => DueLesson is not null);
    }

    private ICommand LessonCommand(Action<LessonRow> action) =>
        new RelayCommand(() => { if (Selected is { } row) action(row); }, () => Selected is not null);

    internal async Task LoadAsync(Func<string, Task<VocabularyLesson[]>> getLessons, int? selectedLesson, int? userId)
    {
        try
        {
            var lessons = await getLessons(Level);
            bool usesChapters = FamilyLessonContent.UsesChapters(Level);
            ChineseVocabulary[] recallPool = usesChapters ? lessons.SelectMany(lesson => lesson.Words).ToArray() : [];
            var rows = lessons.Select((lesson, index) =>
                new LessonRow(index + 1, lesson.Title, lesson.Words, lesson.Words.Count(VocabStudyViewModel.HasPracticed))
                {
                    UsesChapters = usesChapters,
                    Application = LessonApplication.For(Level, index + 1),
                    RecallPool = recallPool,
                    IsProgressPending = userId is > 0
                }).ToArray();
            ShowLessons(rows, selectedLesson);
            Status = rows.Length == 0 ? "Cấp độ này chưa có bài học." : "";
        }
        catch (Exception ex)
        {
            Debug.WriteLine(ex);
            Status = "Không tải được danh sách bài học lúc này. Vui lòng thử lại.";
        }
    }

    internal async Task LoadProgressAsync(int? userId, int? selectedLesson)
    {
        if (userId is not > 0 || Lessons.Count == 0) return;

        var rows = Lessons;
        int defaultSelection = rows.FirstOrDefault(row => row.Number == selectedLesson)?.Number ?? rows[0].Number;
        var today = DateOnly.FromDateTime(DateTime.Today);
        try
        {
            var updated = await Task.Run(() => rows.Select(row => ReadProgress(row, userId.Value, today)).ToArray());
            int? selection = Selected?.Number == defaultSelection ? selectedLesson : Selected?.Number;
            ShowLessons(updated, selection);
        }
        catch (Exception ex)
        {
            Debug.WriteLine(ex);
            Status = "Không tải được tiến độ bài học.";
        }
    }

    private void ShowLessons(IReadOnlyList<LessonRow> rows, int? selectedLesson)
    {
        var selected = rows.FirstOrDefault(row => row.Number == selectedLesson)
            ?? rows.FirstOrDefault(row => !row.GuidedComplete) ?? rows.FirstOrDefault();
        Lessons = rows;
        Selected = selected;
        OnPropertyChanged(nameof(HasProgress));
        OnPropertyChanged(nameof(Progress));
        OnPropertyChanged(nameof(ProgressPercent));
        OnPropertyChanged(nameof(ReviewLabel));
        CommandManager.InvalidateRequerySuggested();
    }

    private static LessonRow ReadProgress(LessonRow row, int userId, DateOnly today)
    {
        string path = GuidedLessonSession.PathFor(userId, row.Words);
        var application = row.Application;
        if (row.UsesChapters)
        {
            var session = FamilyLessonSession.Load(FamilyLessonSession.PathFor(userId, row.Words), path, row.Words, today);
            return row with
            {
                IsProgressPending = false,
                GuidedComplete = session.IsComplete(application),
                ApplicationPending = session.Finished && !session.IsComplete(application),
                CompletedChapters = session.Chapter,
                ChapterCount = session.ChapterCount,
                GuidedStarted = session.Started,
                GuidedSeen = session.Words.Count(word => word.Seen),
                ReviewsDue = session.ReviewsDue(today)
            };
        }

        var saved = GuidedLessonSession.Load(path, row.Words.Length);
        return row with
        {
            IsProgressPending = false,
            GuidedComplete = saved.IsComplete(application),
            ApplicationPending = saved.Exercise == LessonExercise.Finished && !saved.IsComplete(application),
            GuidedStarted = saved.Turn > 0,
            GuidedSeen = saved.Words.Count(word => word.Seen)
        };
    }
}
