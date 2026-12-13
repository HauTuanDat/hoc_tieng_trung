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

public class DashboardViewModel : StandingsViewModel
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
    private (int Streak, int Words, int Exercises) _daily;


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
                OnPropertyChanged(nameof(ResumeLabel));
                OnPropertyChanged(nameof(ResumeDetail));
            }
        }
    }

    private string _step = "";
    public string ResumeLabel => Study is not { } study ? "Mở bài học"
        : _step.Length > 0 || study.CurrentLesson.PracticedWords > 0 ? "Tiếp tục bài đang học"
        : study.PracticedWords > 0 ? "Học bài tiếp theo" : $"Bắt đầu {study.Level}";
    public string ResumeDetail => _step.Length > 0 ? $"{CurrentLessonHeading} · {_step}" : CurrentLessonHeading;

    public bool HasStudy => Study is not null;
    public bool ShowStudyRoute { get; }
    public User CurrentUser { get; }
    public int CurrentStreak => _daily.Streak;

    public string CurrentLessonHeading => Study is { } study
        ? $"{study.Level} · {study.CurrentLesson.Title}"
        : "Bài học hiện tại";

    public int OverallProgressPercent
    {
        get => _overallProgressPercent;
        private set => SetProperty(ref _overallProgressPercent, value);
    }

    public string OverallProgressText => _hasOverallProgress ? $"{OverallProgressPercent}%" : "…";

    private int GoalVocabularyCount => Math.Clamp(_daily.Words, 0, 10);
    private int GoalExerciseCount => Math.Clamp(_daily.Exercises, 0, 3);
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
        _ = RefreshStandingsAsync();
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
            if (ProgressStore is not null)
            {
                _daily = await ProgressStore.GetDailyAsync();
                OnPropertyChanged(nameof(CurrentStreak));
                OnPropertyChanged(nameof(DailyGoalVocabText));
                OnPropertyChanged(nameof(DailyGoalExerciseText));
                OnPropertyChanged(nameof(DailyGoalPercent));
                OnPropertyChanged(nameof(DailyGoalStatusText));
            }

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

    private DashboardStudy BuildStudy(string level, VocabularyLesson[] units)
    {
        int currentIndex = Math.Max(0, Array.FindIndex(units,
            lesson => lesson.Words.Any(word => !VocabStudyViewModel.HasPracticed(word))));
        _step = "";
        DateTime last = DateTime.MinValue;
        if (CurrentUser.Id > 0)
        {
            for (int i = 0; i < units.Length; i++)
            {
                var unit = units[i];
                string path = GuidedLessonSession.PathFor(CurrentUser.Id, unit.Words);
                bool usesChapters = FamilyLessonContent.UsesChapters(level);
                string? chapterPath = usesChapters ? FamilyLessonSession.PathFor(CurrentUser.Id, unit.Words) : null;
                string file = System.IO.File.Exists(chapterPath) ? chapterPath! : path;
                if (!System.IO.File.Exists(file)) continue;
                var changed = System.IO.File.GetLastWriteTimeUtc(file);
                if (changed <= last) continue;
                if (usesChapters)
                {
                    var saved = FamilyLessonSession.Load(chapterPath, path, unit.Words, DateOnly.FromDateTime(DateTime.Today));
                    if (!saved.Started || saved.IsComplete(LessonApplication.For(level, i + 1))) continue;
                    string step = saved.CurrentCard().Exercise switch
                    {
                        FamilyExercise.Learn => "Học từ mới", FamilyExercise.Recall => "Nhớ nghĩa",
                        FamilyExercise.Speak => "Luyện nói", _ => "Tổng kết"
                    };
                    _step = saved.Finished ? "Vận dụng" : $"Chặng {saved.Chapter + 1}/{saved.ChapterCount} · {step}";
                }
                else
                {
                    var saved = GuidedLessonSession.Load(path, unit.Words.Length);
                    if (saved.IsComplete(LessonApplication.For(level, i + 1)) || !saved.Words.Any(w => w.Seen)) continue;
                    _step = saved.Exercise switch
                    {
                        LessonExercise.Learn => "Học từ mới", LessonExercise.Listen => "Luyện nghe",
                        LessonExercise.Final => "Bài tổng hợp", LessonExercise.Finished => "Vận dụng", _ => "Ôn từ"
                    };
                }
                currentIndex = i;
                last = changed;
            }
        }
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
