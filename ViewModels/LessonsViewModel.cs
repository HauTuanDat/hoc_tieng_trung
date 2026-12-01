using System.Diagnostics;
using System.Windows.Input;
using QuizApp.Models;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public sealed record LessonRow(int Number, string Title, ChineseVocabulary[] Words, int Practiced)
{
    public bool IsComplete => Practiced == Words.Length;
    public bool IsInProgress => Practiced > 0 && !IsComplete;
    public string DisplayTitle => Title.IndexOf(": ", StringComparison.Ordinal) is var separator && separator >= 0
        ? Title[(separator + 2)..] : Title;
    public string Status => IsComplete ? "Đã hoàn thành" : Practiced > 0 ? "Đang học" : "Chưa học";
    public string Progress => $"{Practiced}/{Words.Length} từ • {Status}";
}

public sealed class LessonsViewModel : ViewModelBase
{
    public string[] Levels { get; } =
        ["HSK 1", "HSK 2", "HSK 3", "HSK 4", "HSK 5", "HSK 6", "Công xưởng", "Kế toán", "Xuất nhập khẩu"];

    public string Level { get; }
    public string Heading => $"Lộ trình {Level}";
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
            CommandManager.InvalidateRequerySuggested();
        }
    }
    private string _status = "Đang tải danh sách bài…";
    public string Status
    {
        get => _status;
        private set => SetProperty(ref _status, value);
    }
    public string Progress => $"{Lessons.Count(row => row.IsComplete)}/{Lessons.Count} bài hoàn thành phần từ vựng";
    public bool HasLessons => Lessons.Count != 0;

    public ICommand ChangeLevelCommand { get; }
    public string SelectedCaption => Selected is { } row ? $"Bài {row.Number} • {Level}" : "";
    public double ProgressPercent => Lessons.Count == 0 ? 0 : 100.0 * Lessons.Count(row => row.IsComplete) / Lessons.Count;
    public ICommand VocabularyCommand { get; }
    public ICommand ListeningCommand { get; }
    public ICommand SpeakingCommand { get; }

    public LessonsViewModel(string level, Action<string> changeLevel, Action<LessonRow> vocabulary,
        Action<LessonRow> listening, Action<LessonRow> speaking)
    {
        level = Hsk30Catalog.StudyLevel(level);
        Level = Levels.Contains(level) ? level : Levels[0];
        ChangeLevelCommand = new RelayCommand(value => { if (value is string next && next != Level) changeLevel(next); });
        VocabularyCommand = LessonCommand(vocabulary);
        ListeningCommand = LessonCommand(listening);
        SpeakingCommand = LessonCommand(speaking);
    }

    private ICommand LessonCommand(Action<LessonRow> action) =>
        new RelayCommand(() => { if (Selected is { } row) action(row); }, () => Selected is not null);

    public async Task LoadAsync(IHskService service, int? selectedLesson = null)
    {
        try
        {
            var lessons = await service.GetStudyLessonsAsync(Level);
            Lessons = lessons.Select((lesson, index) => new LessonRow(index + 1, lesson.Title, lesson.Words,
                lesson.Words.Count(VocabStudyViewModel.HasPracticed))).ToArray();
            Selected = Lessons.FirstOrDefault(row => row.Number == selectedLesson)
                ?? Lessons.FirstOrDefault(row => !row.IsComplete) ?? Lessons.FirstOrDefault();
            Status = Lessons.Count == 0 ? "Cấp độ này chưa có bài học." : "";
            OnPropertyChanged(nameof(HasLessons));
            OnPropertyChanged(nameof(Progress));
            OnPropertyChanged(nameof(ProgressPercent));
        }
        catch (Exception ex)
        {
            Debug.WriteLine(ex);
            Status = "Không tải được danh sách bài. Hãy kiểm tra kết nối cơ sở dữ liệu.";
        }
        CommandManager.InvalidateRequerySuggested();
    }
}
