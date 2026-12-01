using System.Diagnostics;
using System.Windows.Input;
using QuizApp.Models;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public sealed record DashboardLesson(int Number, string Title, int PracticedWords, int TotalWords, bool IsCurrent)
{
    public bool IsDestination { get; init; }
    public bool IsComplete => PracticedWords == TotalWords;
    public string ProgressLabel => IsComplete
        ? "Đã luyện hết từ trong bài"
        : $"{PracticedWords}/{TotalWords} từ đã luyện";
    public double Progress => TotalWords > 0 ? PracticedWords * 100.0 / TotalWords : 0;
}

public sealed record DashboardRoutePage(DashboardLesson Lesson, DashboardLesson? Previous, DashboardLesson? Next);

public sealed record LeaderboardEntry(int Rank, string Name, int StreakDays, string AvatarKind, string RankColor);

public sealed record DashboardStudy(string Level, int PracticedWords, int TotalWords,
    IReadOnlyList<DashboardLesson> AllLessons, DashboardLesson CurrentLesson, ChineseVocabulary Word)
{
    public IReadOnlyList<DashboardRoutePage> RoutePages { get; } = AllLessons
        .Select((lesson, index) => new DashboardRoutePage(
            lesson,
            index > 0 ? AllLessons[index - 1] : null,
            index + 1 < AllLessons.Count ? AllLessons[index + 1] : null))
        .ToArray();

    public string RouteLabel => $"{Level} · {AllLessons.Count:N0} bài";
    public double Progress => 100.0 * PracticedWords / TotalWords;
    public string ProgressLabel => $"{PracticedWords:N0}/{TotalWords:N0} từ";
    public string ActionLabel => PracticedWords == TotalWords ? "Ôn tập" : "Tiếp tục học";
}

public class DashboardViewModel : ViewModelBase
{
    private readonly IHskService _hskService;
    private readonly string _preferredLevel;
    private readonly Action<string, int, int?> _openLesson;
    private readonly ChineseAudioService _audio = new();
    private DashboardStudy? _study;

    private bool _isLoading;
    private bool _isRefreshing;
    private bool _hasOverallProgress;
    private string _statusMessage = string.Empty;
    private int _overallProgressPercent;
    private string _selectedLeaderboardPeriod = "Tuần này";

    public DashboardViewModel(IHskService hskService, string? preferredLevel,
        User? currentUser, bool showStudyRoute,
        Action<string, int, int?> openLesson, Action openCourses, Action<ChineseVocabulary> openSpeaking,
        Action openListening, Action<string> openTyping,
        Action<string> openScramble)
    {
        _hskService = hskService;
        _preferredLevel = string.IsNullOrWhiteSpace(preferredLevel) ? "HSK 1" : preferredLevel;
        _openLesson = openLesson;
        CurrentUser = currentUser ?? new User();
        ShowStudyRoute = showStudyRoute;

        OpenCoursesCommand = new RelayCommand(openCourses);
        RefreshCommand = new RelayCommand(async () => await InitializeAsync(), () => !_isRefreshing);
        ContinueLearningCommand = new RelayCommand(() =>
        {
            if (Study is { } study) _openLesson(study.Level, study.CurrentLesson.Number, study.Word.Id);
        }, () => Study is not null && !IsLoading);
        OpenLessonCommand = new RelayCommand(parameter =>
        {
            if (Study is { } study && parameter is DashboardLesson lesson && study.AllLessons.Contains(lesson))
                _openLesson(study.Level, lesson.Number, lesson.IsCurrent ? study.Word.Id : null);
        }, parameter => Study is { } study && !IsLoading && parameter is DashboardLesson lesson && study.AllLessons.Contains(lesson));

        PlayChallengeAudioCommand = new RelayCommand(async () =>
        {
            if (Study is { } study) await _audio.PlayAsync(study.Word.Word, pinyin: study.Word.Pinyin);
        }, () => Study is not null && !IsLoading);
        OpenSpeakingPracticeCommand = new RelayCommand(() =>
        {
            if (Study is { } study) openSpeaking(study.Word);
        }, () => Study is not null && !IsLoading);

        OpenListeningCommand = new RelayCommand(openListening);
        OpenTypingCommand = StudyCommand(openTyping);
        OpenScrambleCommand = StudyCommand(openScramble);
    }

    public DashboardStudy? Study
    {
        get => _study;
        private set
        {
            if (SetProperty(ref _study, value))
            {
                OnPropertyChanged(nameof(HasStudy));
                OnPropertyChanged(nameof(CurrentLessonHeading));
            }
        }
    }

    public bool HasStudy => Study is not null;
    public bool ShowStudyRoute { get; }
    public User CurrentUser { get; }
    public int CurrentStreak => CurrentUser.StreakDays;
    public string CurrentLessonHeading => Study is { } study
        ? $"{study.Level} · {study.CurrentLesson.Title}"
        : "Bài học hiện tại";

    public int OverallProgressPercent
    {
        get => _overallProgressPercent;
        private set => SetProperty(ref _overallProgressPercent, value);
    }

    public string OverallProgressText => _hasOverallProgress ? $"{OverallProgressPercent}%" : "…";

    public string[] LeaderboardPeriods { get; } = ["Tuần này", "Tháng này", "Tất cả"];

    public string SelectedLeaderboardPeriod
    {
        get => _selectedLeaderboardPeriod;
        set
        {
            if (SetProperty(ref _selectedLeaderboardPeriod, value))
                OnPropertyChanged(nameof(LeaderboardEntries));
        }
    }

    public IReadOnlyList<LeaderboardEntry> LeaderboardEntries
    {
        get
        {
            int bonus = SelectedLeaderboardPeriod switch
            {
                "Tháng này" => 24,
                "Tất cả" => 65,
                _ => 0
            };
            return
            [
                new(1, "HauTuanDat", 152 + bonus, "panda", "#F0A51F"),
                new(2, "LyVanThuan", 128 + bonus, "panda", "#8795A9"),
                new(3, "NgocThang", 97 + bonus, "panda", "#C47B4D"),
                new(4, "MaiDat", 91 + bonus, "girl", "#536780"),
                new(5, "DatK22", 76 + bonus, "boy", "#536780")
            ];
        }
    }

    private int GoalVocabularyCount => Math.Clamp(CurrentUser.WordsLearnedCount, 0, 10);
    private int GoalExerciseCount => Math.Clamp(CurrentUser.ListeningCount + CurrentUser.WritingCount +
        CurrentUser.ReadingCount + CurrentUser.SentenceCount, 0, 3);
    public string DailyGoalVocabText => $"{GoalVocabularyCount}/10";
    public string DailyGoalExerciseText => $"{GoalExerciseCount}/3";
    public int DailyGoalPercent => (int)Math.Round(50 * (GoalVocabularyCount / 10.0 + GoalExerciseCount / 3.0));
    public string DailyGoalStatusText => $"Đã hoàn thành {DailyGoalPercent}% mục tiêu";

    public bool IsLoading
    {
        get => _isLoading;
        private set
        {
            if (SetProperty(ref _isLoading, value)) CommandManager.InvalidateRequerySuggested();
        }
    }

    public string StatusMessage
    {
        get => _statusMessage;
        private set => SetProperty(ref _statusMessage, value);
    }

    public ICommand OpenCoursesCommand { get; }
    public ICommand RefreshCommand { get; }
    public ICommand ContinueLearningCommand { get; }
    public ICommand OpenLessonCommand { get; }
    public ICommand PlayChallengeAudioCommand { get; }
    public ICommand OpenSpeakingPracticeCommand { get; }
    public ICommand OpenListeningCommand { get; }
    public ICommand OpenTypingCommand { get; }
    public ICommand OpenScrambleCommand { get; }

    public async Task InitializeAsync(Task? pendingProgress = null)
    {
        if (_isRefreshing) return;
        _isRefreshing = true;
        IsLoading = true;
        StatusMessage = "Đang tải bài học…";
        try
        {
            if (pendingProgress is not null) await pendingProgress;
            string level = Hsk30Catalog.StudyLevel(_preferredLevel);
            var lessons = await _hskService.GetStudyLessonsAsync(level);
            if (lessons.Length > 0)
            {
                Study = BuildStudy(level, lessons);
                StatusMessage = string.Empty;
                IsLoading = false;
            }

            // The summary can check every HSK catalog. Make the selected course usable first.
            OverallProgressPercent = await _hskService.GetOverallStudyProgressAsync();
            _hasOverallProgress = true;
            OnPropertyChanged(nameof(OverallProgressText));

            if (lessons.Length == 0)
            {
                var levels = await _hskService.GetLevelProgressListAsync(throwOnError: true);
                var fallback = levels.FirstOrDefault(item => item.TotalWords > 0);
                var fallbackLessons = fallback is null ? [] : await _hskService.GetStudyLessonsAsync(fallback.LevelName);
                Study = fallback is not null && fallbackLessons.Length > 0 ? BuildStudy(fallback.LevelName, fallbackLessons) : null;
                StatusMessage = Study is null ? "Chưa có từ vựng để bắt đầu. Hãy kiểm tra dữ liệu khóa học." : string.Empty;
            }
        }
        catch (Exception ex)
        {
            Debug.WriteLine(ex);
            StatusMessage = Study is null
                ? "Không tải được dữ liệu học. Kiểm tra kết nối cơ sở dữ liệu rồi bấm Làm mới."
                : "Không làm mới được tiến độ tổng.";
        }
        finally
        {
            _isRefreshing = false;
            IsLoading = false;
            CommandManager.InvalidateRequerySuggested();
        }
    }

    public void StopAudio() => _audio.Stop();

    private ICommand StudyCommand(Action<string> action) => new RelayCommand(() =>
    {
        if (Study is { } study) action(study.Level);
    }, () => Study is not null && !IsLoading);

    private static DashboardStudy BuildStudy(string level, VocabularyLesson[] units)
    {
        int currentIndex = Math.Max(0, Array.FindIndex(units,
            lesson => lesson.Words.Any(word => !VocabStudyViewModel.HasPracticed(word))));
        var lessons = units.Select((unit, index) => new DashboardLesson(index + 1, unit.Title,
                unit.Words.Count(VocabStudyViewModel.HasPracticed), unit.Words.Length, index == currentIndex)
            {
                IsDestination = index == units.Length - 1
            })
            .ToArray();
        var currentWords = units[currentIndex].Words;
        var currentWord = currentWords.FirstOrDefault(word => !VocabStudyViewModel.HasPracticed(word)) ?? currentWords[0];
        return new DashboardStudy(level, lessons.Sum(lesson => lesson.PracticedWords), lessons.Sum(lesson => lesson.TotalWords),
            lessons, lessons[currentIndex], currentWord);
    }
}
