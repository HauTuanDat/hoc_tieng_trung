using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Input;
using QuizApp.Models;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public class LessonItem : ViewModelBase
{
    private bool _isSelected;
    private string _progressText = string.Empty;

    public int LessonNumber { get; set; }
    public int FirstWordIndex { get; init; }
    public int WordCount { get; init; }
    public string Title { get; set; } = "";
    public string ProgressText
    {
        get => _progressText;
        set => SetProperty(ref _progressText, value);
    }
    public bool IsSelected
    {
        get => _isSelected;
        set => SetProperty(ref _isSelected, value);
    }
    public bool IsLocked { get; set; }
}

public class VocabOptionItem : ViewModelBase
{
    private bool _isSelected;
    private bool _isCorrect;
    private bool _isWrong;

    public string Key { get; set; } = ""; // "A", "B", "C", "D"
    public string Text { get; set; } = "";

    public bool IsSelected
    {
        get => _isSelected;
        set => SetProperty(ref _isSelected, value);
    }

    public bool IsCorrect
    {
        get => _isCorrect;
        set => SetProperty(ref _isCorrect, value);
    }

    public bool IsWrong
    {
        get => _isWrong;
        set => SetProperty(ref _isWrong, value);
    }
}

public class VocabStudyViewModel : ViewModelBase
{
    private readonly IHskService _hskService;
    private readonly IDatabaseService _databaseService;
    private readonly IChineseAudioService _audioService;
    private readonly Action _onBack;

    private string _currentLevel = "HSK 1";
    private int _currentLessonNumber = 1;
    private string _lessonHeaderTitle = "HSK 1 - Bài 1: Chào hỏi, xưng hô";
    private string _progressStepText = "1 / 15";
    private double _progressStepValue = 6.6;

    private string _currentWord = "学习";
    private string _currentPinyin = "Xuéxí";
    private string _currentMeaning = "Học tập, học";
    private string _exampleHanzi = "我每天学习中文。";
    private string _examplePinyin = "Wǒ měitiān xuéxí Zhōngwén.";
    private string _exampleMeaning = "Tôi học tiếng Trung mỗi ngày.";

    private string _questionPrompt = "Chọn nghĩa đúng của từ \"学习\"";
    private string _questionNumberText = "Câu 1 / 4";

    private bool _hasAnswered = false;
    private bool _isAnswerCorrect = false;
    private string _answerFeedbackTitle = "";
    private string _answerFeedbackMessage = "";
    private string _answerFeedbackIcon = "✅";

    private List<ChineseVocabulary> _vocabList = new();
    private int _vocabIndex = 0;
    private int _loadVersion;
    private string _studyStatus = string.Empty;
    private readonly Action<bool>? _onAnswer;
    private readonly HashSet<int> _needsReview = [];

    public VocabStudyViewModel(IHskService hskService, IDatabaseService databaseService, Action onBack,
        string initialLevel = "HSK 1", int initialLesson = 1, int? initialWordId = null, bool startQuiz = false,
        Action<bool>? onAnswer = null)
    {
        _hskService = hskService;
        _databaseService = databaseService;
        _audioService = new ChineseAudioService();
        _onBack = onBack;
        _onAnswer = onAnswer;
        _currentLevel = initialLevel;

        Lessons = new ObservableCollection<LessonItem>();
        Options = new ObservableCollection<VocabOptionItem>();

        SelectLevelCommand = new RelayCommand(param =>
        {
            string lvl = param as string ?? "HSK 1";
            _ = LoadVocabAsync(lvl);
        });

        SelectLessonCommand = new RelayCommand(param =>
        {
            if (param is LessonItem lesson && !lesson.IsLocked)
            {
                DisplayWordAt(lesson.FirstWordIndex);
            }
        });

        PlayWordAudioCommand = new RelayCommand(async () => await PlayWordAsync());
        PlaySlowWordAudioCommand = new RelayCommand(async () => await PlayWordAsync(ChineseAudioService.SlowRate));

        PlayExampleAudioCommand = new RelayCommand(async () =>
        {
            if (!string.IsNullOrWhiteSpace(ExampleHanzi))
            {
                await _audioService.PlayAsync(ExampleHanzi);
            }
        });

        SelectOptionCommand = new RelayCommand(param =>
        {
            if (param is VocabOptionItem opt && !HasAnswered)
            {
                SelectOption(opt);
            }
        });

        PreviousWordCommand = new RelayCommand(() => DisplayWordAt(_vocabIndex - 1), () => _vocabIndex > 0 && _vocabList.Count > 0);
        ShowQuizCommand = new RelayCommand(() => IsQuizVisible = true, () => _vocabList.Count > 0);
        ShowStudyCardCommand = new RelayCommand(() => IsQuizVisible = false);
        NextWordCommand = new RelayCommand(NextWord, () => _vocabList.Count > 0);
        BackCommand = new RelayCommand(_onBack);

        _ = LoadVocabAsync(initialLevel, initialLesson, initialWordId, startQuiz);
    }

    public string CurrentLevel
    {
        get => _currentLevel;
        set => SetProperty(ref _currentLevel, value);
    }

    public int CurrentLessonNumber
    {
        get => _currentLessonNumber;
        set => SetProperty(ref _currentLessonNumber, value);
    }

    public string LessonHeaderTitle
    {
        get => _lessonHeaderTitle;
        set => SetProperty(ref _lessonHeaderTitle, value);
    }

    public string ProgressStepText
    {
        get => _progressStepText;
        set => SetProperty(ref _progressStepText, value);
    }

    public double ProgressStepValue
    {
        get => _progressStepValue;
        set => SetProperty(ref _progressStepValue, value);
    }

    public string CurrentWord
    {
        get => _currentWord;
        set => SetProperty(ref _currentWord, value);
    }

    public string CurrentPinyin
    {
        get => _currentPinyin;
        set => SetProperty(ref _currentPinyin, value);
    }

    public string CurrentMeaning
    {
        get => _currentMeaning;
        set => SetProperty(ref _currentMeaning, value);
    }

    public string ExampleHanzi
    {
        get => _exampleHanzi;
        set => SetProperty(ref _exampleHanzi, value);
    }

    public string ExamplePinyin
    {
        get => _examplePinyin;
        set => SetProperty(ref _examplePinyin, value);
    }

    public string ExampleMeaning
    {
        get => _exampleMeaning;
        set => SetProperty(ref _exampleMeaning, value);
    }

    public string QuestionPrompt
    {
        get => _questionPrompt;
        set => SetProperty(ref _questionPrompt, value);
    }

    public string QuestionNumberText
    {
        get => _questionNumberText;
        set => SetProperty(ref _questionNumberText, value);
    }

    public bool HasAnswered
    {
        get => _hasAnswered;
        set => SetProperty(ref _hasAnswered, value);
    }

    public bool IsAnswerCorrect
    {
        get => _isAnswerCorrect;
        set => SetProperty(ref _isAnswerCorrect, value);
    }

    public string AnswerFeedbackTitle
    {
        get => _answerFeedbackTitle;
        set => SetProperty(ref _answerFeedbackTitle, value);
    }

    public string AnswerFeedbackMessage
    {
        get => _answerFeedbackMessage;
        set => SetProperty(ref _answerFeedbackMessage, value);
    }

    public string AnswerFeedbackIcon
    {
        get => _answerFeedbackIcon;
        set => SetProperty(ref _answerFeedbackIcon, value);
    }

    public ObservableCollection<LessonItem> Lessons { get; }
    public ObservableCollection<VocabOptionItem> Options { get; }
    internal Task PendingProgress { get; private set; } = Task.CompletedTask;

    public string StudyStatus
    {
        get => _studyStatus;
        private set => SetProperty(ref _studyStatus, value);
    }

    public ICommand SelectLevelCommand { get; }
    public ICommand SelectLessonCommand { get; }
    private async Task PlayWordAsync(string? rate = null)
    {
        if (!SoundService.Instance.IsMuted)
            await _audioService.PlayAsync(CurrentWord, rate: rate, pinyin: CurrentPinyin);
    }

    public ICommand PlayWordAudioCommand { get; }
    public ICommand PlaySlowWordAudioCommand { get; }
    public ICommand PlayExampleAudioCommand { get; }
    public ICommand SelectOptionCommand { get; }
    public ICommand NextWordCommand { get; }
    public ICommand PreviousWordCommand { get; }
    public ICommand ShowQuizCommand { get; }
    public ICommand ShowStudyCardCommand { get; }

    private bool _isQuizVisible;
    public bool IsQuizVisible
    {
        get => _isQuizVisible;
        private set => SetProperty(ref _isQuizVisible, value);
    }

    private VocabularyIllustration? _illustration;
    public VocabularyIllustration? Illustration
    {
        get => _illustration;
        private set => SetProperty(ref _illustration, value);
    }
    public ICommand BackCommand { get; }

    private void PopulateLessons(IEnumerable<VocabularyLesson> units)
    {
        Lessons.Clear();
        int start = 0;
        foreach (var unit in units)
        {
            Lessons.Add(new LessonItem
            {
                LessonNumber = Lessons.Count + 1,
                Title = unit.Title,
                FirstWordIndex = start,
                WordCount = unit.Words.Length,
                ProgressText = $"{unit.Words.Count(HasPracticed)}/{unit.Words.Length}"
            });
            start += unit.Words.Length;
        }
    }

    internal static bool HasPracticed(ChineseVocabulary word) => word.IsMastered || word.PracticeCount > 0;

    private int PracticedCount => _vocabList.Count(HasPracticed);
    public string PracticedPercent => _vocabList.Count == 0 ? "—" : $"{Math.Round(100.0 * PracticedCount / _vocabList.Count)}%";
    public string PracticedSummary => $"{PracticedCount}/{_vocabList.Count} từ đã luyện";
    public string PracticedToday => $"Đã luyện hôm nay · {_vocabList.Count(word => word.LastPracticed?.Date == DateTime.Today)} từ";
    public string CurrentReviewCount => $"Cần ôn trong lượt này · {_needsReview.Count} từ";

    private void RefreshProgress()
    {
        foreach (var lesson in Lessons)
            lesson.ProgressText = $"{_vocabList.Skip(lesson.FirstWordIndex).Take(lesson.WordCount).Count(HasPracticed)}/{lesson.WordCount}";
        OnPropertyChanged(nameof(PracticedPercent));
        OnPropertyChanged(nameof(PracticedSummary));
        OnPropertyChanged(nameof(PracticedToday));
        OnPropertyChanged(nameof(CurrentReviewCount));
    }

    private async Task LoadVocabAsync(string level, int lesson = 1, int? wordId = null, bool startQuiz = false)
    {
        level = Hsk30Catalog.StudyLevel(level);
        int version = ++_loadVersion;
        CurrentLevel = level;
        CurrentLessonNumber = 1;
        LessonHeaderTitle = level;
        StudyStatus = "Đang tải từ vựng…";
        _vocabList = [];
        _needsReview.Clear();
        Lessons.Clear();
        Options.Clear();
        IsQuizVisible = false;
        Illustration = null;
        CurrentWord = CurrentPinyin = CurrentMeaning = ExampleHanzi = ExamplePinyin = ExampleMeaning = string.Empty;
        QuestionPrompt = QuestionNumberText = ProgressStepText = string.Empty;
        ProgressStepValue = 0;
        HasAnswered = false;
        RefreshProgress();
        CommandManager.InvalidateRequerySuggested();
        try
        {
            var units = await _hskService.GetStudyLessonsAsync(level);
            if (version != _loadVersion) return;
            if (units.Length == 0)
            {
                StudyStatus = $"Chưa có từ vựng cho {level}.";
                return;
            }

            _vocabList = units.SelectMany(unit => unit.Words).ToList();
            PopulateLessons(units);
            RefreshProgress();
            int wordIndex = wordId is int id ? _vocabList.FindIndex(word => word.Id == id) : -1;
            int firstWordOfLesson = Lessons[Math.Clamp(lesson, 1, Lessons.Count) - 1].FirstWordIndex;
            DisplayWordAt(wordIndex >= 0 ? wordIndex : firstWordOfLesson);
            IsQuizVisible = startQuiz;
            StudyStatus = string.Empty;
        }
        catch (Exception ex)
        {
            System.Diagnostics.Debug.WriteLine(ex);
            if (version == _loadVersion) StudyStatus = $"Không tải được từ vựng cho {level}.";
        }
        finally
        {
            if (version == _loadVersion) CommandManager.InvalidateRequerySuggested();
        }
    }

    private void DisplayWordAt(int index)
    {
        if (index < 0 || index >= _vocabList.Count) return;

        _vocabIndex = index;
        IsQuizVisible = false;
        var currentLesson = Lessons.Last(lesson => lesson.FirstWordIndex <= index);
        CurrentLessonNumber = currentLesson.LessonNumber;
        foreach (var lesson in Lessons) lesson.IsSelected = lesson.LessonNumber == CurrentLessonNumber;
        LessonHeaderTitle = $"{CurrentLevel} - {currentLesson.Title}";

        var vocab = _vocabList[index];
        CurrentWord = vocab.Word;
        CurrentPinyin = vocab.Pinyin;
        CurrentMeaning = vocab.Meaning;
        Illustration = VocabularyImages.Load(vocab);
        if (Illustration is null)
            _ = PopulateOnlineIllustrationAsync(vocab, index);
        CommandManager.InvalidateRequerySuggested();
        ExampleHanzi = vocab.ExampleHanzi ?? string.Empty;
        ExamplePinyin = vocab.ExamplePinyin ?? string.Empty;
        ExampleMeaning = vocab.ExampleMeaning ?? string.Empty;

        int step = index - currentLesson.FirstWordIndex + 1;
        int countInLesson = currentLesson.WordCount;
        ProgressStepText = $"{step} / {countInLesson}";
        ProgressStepValue = step * 100.0 / countInLesson;

        QuestionPrompt = $"Chọn nghĩa đúng của từ \"{vocab.Word}\"";
        QuestionNumberText = $"Câu {((step - 1) % 4) + 1} / 4";

        HasAnswered = false;
        IsAnswerCorrect = false;
        AnswerFeedbackTitle = "";
        AnswerFeedbackMessage = "";

        // Generate 4 options (1 correct + 3 random distractors)
        var optionsList = new List<string> { vocab.Meaning };
        var random = new Random();
        var otherMeanings = _vocabList
            .Where(v => v.Word != vocab.Word && !string.IsNullOrWhiteSpace(v.Meaning)
                && !v.Meaning.Equals(vocab.Meaning, StringComparison.OrdinalIgnoreCase))
            .Select(v => v.Meaning)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(_ => random.Next())
            .Take(3)
            .ToList();

        var fallbackMeanings = new[] { "Ăn, uống", "Đi, đến", "Làm việc", "Nghỉ ngơi" };
        optionsList.AddRange(otherMeanings.Concat(fallbackMeanings)
            .Where(meaning => !meaning.Equals(vocab.Meaning, StringComparison.OrdinalIgnoreCase))
            .Distinct(StringComparer.OrdinalIgnoreCase).Take(3));
        optionsList = optionsList.OrderBy(_ => random.Next()).ToList();

        Options.Clear();
        string[] keys = { "A", "B", "C", "D" };
        for (int i = 0; i < optionsList.Count && i < 4; i++)
        {
            Options.Add(new VocabOptionItem
            {
                Key = keys[i],
                Text = optionsList[i]
            });
        }
    }

    private async Task PopulateOnlineIllustrationAsync(ChineseVocabulary vocab, int targetIndex)
    {
        var online = await VocabularyImages.LoadCachedOrOnlineAsync(vocab);
        if (online is not null && _vocabIndex == targetIndex)
            Illustration = online;
    }

    private void SelectOption(VocabOptionItem opt)
    {
        HasAnswered = true;
        opt.IsSelected = true;

        var correctOpt = Options.FirstOrDefault(o => o.Text.Equals(CurrentMeaning, StringComparison.OrdinalIgnoreCase));
        if (correctOpt != null) correctOpt.IsCorrect = true;
        bool correct = opt.Text.Equals(CurrentMeaning, StringComparison.OrdinalIgnoreCase);
        _onAnswer?.Invoke(correct);

        if (correct)
        {
            opt.IsCorrect = true;
            IsAnswerCorrect = true;
            AnswerFeedbackIcon = "✅";
            AnswerFeedbackTitle = "Chính xác! 🎉";
            AnswerFeedbackMessage = $"Bạn đã chọn đúng nghĩa của từ: {opt.Key}. {opt.Text}. Rất tốt!";
            SoundService.Instance.PlayCorrect();

            if (_vocabList.Count > _vocabIndex)
            {
                var word = _vocabList[_vocabIndex];
                _needsReview.Remove(word.Id);
                Task save = SaveMasteredAsync(word);
                PendingProgress = PendingProgress.IsCompleted ? save : Task.WhenAll(PendingProgress, save);
            }
        }
        else
        {
            if (_vocabIndex < _vocabList.Count) _needsReview.Add(_vocabList[_vocabIndex].Id);
            opt.IsWrong = true;
            IsAnswerCorrect = false;
            AnswerFeedbackIcon = "❌";
            AnswerFeedbackTitle = "Chưa chính xác!";
            string correctKey = correctOpt?.Key ?? "A";
            AnswerFeedbackMessage = $"Bạn chọn {opt.Key}. Đáp án đúng là: {correctKey}. {CurrentMeaning}. Hãy bấm 'Nghe lại' hoặc ghi nhớ từ này nhé!";
            SoundService.Instance.PlayIncorrect();
        }
        RefreshProgress();
    }

    private async Task SaveMasteredAsync(ChineseVocabulary word)
    {
        try
        {
            await _hskService.MarkMasteredAsync(word.Id, true);
            word.IsMastered = true;
            word.LastPracticed = DateTime.Now;
            RefreshProgress();
        }
        catch (Microsoft.Data.SqlClient.SqlException)
        {
            StudyStatus = "Chưa lưu được kết quả lúc này. Vui lòng thử lại sau.";
        }
    }

    private void NextWord()
    {
        if (_vocabList.Count > 0)
        {
            DisplayWordAt((_vocabIndex + 1) % _vocabList.Count);
        }
    }
}
