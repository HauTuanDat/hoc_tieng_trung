using System.Collections.ObjectModel;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;
using QuizApp.Models;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public class StudyWordEntry : ViewModelBase
{
    private bool _isKnown;
    private bool _isBookmarked;

    public required ChineseVocabulary Source { get; init; }
    public int DbId => Source.Id;
    public int LessonNumber { get; set; }
    public string Hanzi { get; set; } = string.Empty;
    public string Pinyin { get; set; } = string.Empty;
    public string Meaning { get; set; } = string.Empty;
    public string ExampleHanzi { get; set; } = string.Empty;
    public string ExamplePinyin { get; set; } = string.Empty;
    public string ExampleMeaning { get; set; } = string.Empty;

    public bool IsKnown
    {
        get => _isKnown;
        set => SetProperty(ref _isKnown, value);
    }

    public bool IsBookmarked
    {
        get => _isBookmarked;
        set => SetProperty(ref _isBookmarked, value);
    }
}

public class ReviewLessonItem : ViewModelBase
{
    private bool _isSelected;
    private string _progressText = "0/15";

    public int LessonNumber { get; set; }
    public string Title { get; set; } = string.Empty;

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

public class LevelShortcutItem : ViewModelBase
{
    private bool _isActive;

    public string Key { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public bool IsSpecialized { get; set; }

    public bool IsActive
    {
        get => _isActive;
        set => SetProperty(ref _isActive, value);
    }
}

public class StudyTabItem : ViewModelBase
{
    private bool _isSelected;

    public string Key { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string IconPathData { get; set; } = string.Empty;

    public bool IsSelected
    {
        get => _isSelected;
        set => SetProperty(ref _isSelected, value);
    }
}

public class VocabularyReviewViewModel : ViewModelBase
{
    private readonly IHskService _hskService;
    private readonly IChineseAudioService _audioService;
    private readonly Action _onBack;
    private readonly Action? _onGoToCourses;
    private readonly Action<VocabularyReviewViewModel, string, int, int> _onQuiz;
    private readonly User? _currentUser;
    private readonly HashSet<int> _bookmarked;
    private readonly NotebookStore _notebook;
    private int _loadRequest;

    private readonly List<StudyWordEntry> _allLevelWords = new();
    private List<StudyWordEntry> _visibleWords = new();
    private int _wordIndex;

    private string _currentLevel = "HSK 1";
    private int _currentLessonNumber = 1;
    private string _activeTab = "new";
    private string _searchQuery = string.Empty;
    private bool _showPinyin = true;
    private double _hanziFontSize = 62.0;
    private string _fontSizeLabel = "A";
    private string _selectedSpeed = "1.0x";

    private StudyWordEntry? _currentWordEntry;
    private Lazy<VocabularyIllustration?>? _illustration;
    private string _lessonHeaderTitle = "Bài 1: Chào hỏi, xưng hô";
    private string _progressStepText = "1 / 15";
    private double _progressStepValue = 6.7;
    private int _overallPercent;
    private int _knownCount;
    private int _totalWordsCount;
    private int _newWordsCount;
    private int _reviewWordsCount;
    private Geometry _progressArcGeometry = Geometry.Empty;

    public VocabularyReviewViewModel(
        IHskService hskService,
        Action onBack,
        Action<VocabularyReviewViewModel, string, int, int> onQuiz,
        string initialLevel = "HSK 1",
        Action? onGoToCourses = null,
        User? currentUser = null)
    {
        _hskService = hskService;
        _audioService = ChineseAudioService.Instance;
        _onBack = onBack;
        _onQuiz = onQuiz;
        _onGoToCourses = onGoToCourses;
        _currentUser = currentUser;
        _notebook = new NotebookStore(currentUser?.Id);
        _bookmarked = _notebook.Load<int>("favorites").ToHashSet();
        _currentLevel = initialLevel;

        Tabs = new ObservableCollection<StudyTabItem>();
        Lessons = new ObservableCollection<ReviewLessonItem>();
        OtherLevels = new ObservableCollection<LevelShortcutItem>();
        SpecializedCategories = new ObservableCollection<LevelShortcutItem>();

        InitializeTabs();
        InitializeLevelLists();

        SelectTabCommand = new RelayCommand(param =>
        {
            if (param is string tabKey && !string.IsNullOrWhiteSpace(tabKey))
            {
                ActiveTab = tabKey;
            }
        });

        SelectLevelCommand = new RelayCommand(param =>
        {
            string lvl = param as string ?? "HSK 1";
            SwitchLevel(lvl);
        });

        SelectLessonCommand = new RelayCommand(param =>
        {
            if (param is ReviewLessonItem lesson && !lesson.IsLocked)
            {
                foreach (var l in Lessons) l.IsSelected = false;
                lesson.IsSelected = true;
                CurrentLessonNumber = lesson.LessonNumber;
                LessonHeaderTitle = lesson.Title;
                _wordIndex = 0;
                RefreshVisibleWords();
            }
        });

        PlayWordAudioCommand = new RelayCommand(async () =>
        {
            if (CurrentWordEntry != null && !string.IsNullOrWhiteSpace(CurrentWordEntry.Hanzi))
            {
                await _audioService.PlayAsync(CurrentWordEntry.Hanzi, rate: GetAudioRateFlag(), pinyin: CurrentWordEntry.Pinyin);
            }
        });

        PlayExampleAudioCommand = new RelayCommand(async () =>
        {
            if (CurrentWordEntry != null && !string.IsNullOrWhiteSpace(CurrentWordEntry.ExampleHanzi))
            {
                await _audioService.PlayAsync(CurrentWordEntry.ExampleHanzi, rate: GetAudioRateFlag());
            }
        });

        PreviousWordCommand = new RelayCommand(PreviousWord);
        NextWordCommand = new RelayCommand(NextWord);
        ToggleKnownCommand = new RelayCommand(ToggleKnown);
        ToggleBookmarkCommand = new RelayCommand(ToggleBookmark);
        TogglePinyinCommand = new RelayCommand(() => ShowPinyin = !ShowPinyin);
        CycleFontSizeCommand = new RelayCommand(CycleFontSize);
        PlaySlowWordAudioCommand = new RelayCommand(async () => await _audioService.PlayAsync(CurrentWord, rate: ChineseAudioService.SlowRate, pinyin: CurrentPinyin));
        QuizWordCommand = new RelayCommand(() =>
        {
            if (CurrentWordEntry is { } word)
                _onQuiz(this, CurrentLevel, word.LessonNumber, word.DbId);
        });
        ReturnToNewTabCommand = new RelayCommand(() => ActiveTab = "new");
        GoToCoursesCommand = new RelayCommand(() =>
        {
            if (_onGoToCourses != null) _onGoToCourses();
            else _onBack();
        });
        BackCommand = new RelayCommand(_onBack);

        RefreshVisibleWords();
        _ = LoadVocabFromDbAsync();
    }

    public ObservableCollection<StudyTabItem> Tabs { get; }
    public ObservableCollection<ReviewLessonItem> Lessons { get; }
    public ObservableCollection<LevelShortcutItem> OtherLevels { get; }
    public ObservableCollection<LevelShortcutItem> SpecializedCategories { get; }

    public string[] SpeedOptions { get; } = { "0.7x", "1.0x", "1.2x" };

    public string CurrentLevel
    {
        get => _currentLevel;
        set
        {
            if (SetProperty(ref _currentLevel, value))
            {
                UpdateLevelSelectionFlags();
            }
        }
    }

    public int CurrentLessonNumber
    {
        get => _currentLessonNumber;
        set => SetProperty(ref _currentLessonNumber, value);
    }

    public string ActiveTab
    {
        get => _activeTab;
        set
        {
            if (SetProperty(ref _activeTab, value))
            {
                foreach (var t in Tabs)
                {
                    t.IsSelected = string.Equals(t.Key, value, StringComparison.Ordinal);
                }
                _wordIndex = 0;
                RefreshVisibleWords();
            }
        }
    }

    public string SearchQuery
    {
        get => _searchQuery;
        set
        {
            if (SetProperty(ref _searchQuery, value))
            {
                _wordIndex = 0;
                RefreshVisibleWords();
            }
        }
    }

    public bool ShowPinyin
    {
        get => _showPinyin;
        set
        {
            if (SetProperty(ref _showPinyin, value))
            {
                OnPropertyChanged(nameof(PinyinToggleText));
            }
        }
    }

    public string PinyinToggleText => ShowPinyin ? "Ẩn Pinyin" : "Hiện Pinyin";

    public double HanziFontSize
    {
        get => _hanziFontSize;
        set => SetProperty(ref _hanziFontSize, value);
    }

    public string FontSizeLabel
    {
        get => _fontSizeLabel;
        set => SetProperty(ref _fontSizeLabel, value);
    }

    public string SelectedSpeed
    {
        get => _selectedSpeed;
        set => SetProperty(ref _selectedSpeed, value);
    }

    public StudyWordEntry? CurrentWordEntry
    {
        get => _currentWordEntry;
        set
        {
            if (ReferenceEquals(_currentWordEntry, value)) return;
            _illustration = value is null ? null : new(() => VocabularyImages.Load(value.Source));
            if (SetProperty(ref _currentWordEntry, value))
            {
                OnPropertyChanged(nameof(HasCurrentWord));
                OnPropertyChanged(nameof(IsEmptyState));
                OnPropertyChanged(nameof(CurrentWord));
                OnPropertyChanged(nameof(CurrentPinyin));
                OnPropertyChanged(nameof(CurrentMeaning));
                OnPropertyChanged(nameof(Illustration));
                OnPropertyChanged(nameof(ExampleHanzi));
                OnPropertyChanged(nameof(ExamplePinyin));
                OnPropertyChanged(nameof(ExampleMeaning));
                OnPropertyChanged(nameof(IsCurrentKnown));
                OnPropertyChanged(nameof(IsCurrentBookmarked));
                OnPropertyChanged(nameof(KnownButtonText));
            }
        }
    }

    public bool HasCurrentWord => CurrentWordEntry != null;
    public bool IsEmptyState => CurrentWordEntry == null;

    public VocabularyIllustration? Illustration => _illustration?.Value;
    public void StopAudio() => _audioService.Stop();

    public string CurrentWord => CurrentWordEntry?.Hanzi ?? string.Empty;
    public string CurrentPinyin => CurrentWordEntry?.Pinyin ?? string.Empty;
    public string CurrentMeaning => CurrentWordEntry?.Meaning ?? string.Empty;
    public string ExampleHanzi => CurrentWordEntry?.ExampleHanzi ?? string.Empty;
    public string ExamplePinyin => CurrentWordEntry?.ExamplePinyin ?? string.Empty;
    public string ExampleMeaning => CurrentWordEntry?.ExampleMeaning ?? string.Empty;
    public bool IsCurrentKnown => CurrentWordEntry?.IsKnown == true;
    public bool IsCurrentBookmarked => CurrentWordEntry?.IsBookmarked == true;
    public string KnownButtonText => IsCurrentKnown ? "Đã nhớ ✓" : "Đã nhớ";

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

    public int OverallPercent
    {
        get => _overallPercent;
        set
        {
            if (SetProperty(ref _overallPercent, value))
            {
                OnPropertyChanged(nameof(OverallPercentText));
                ProgressArcGeometry = BuildDonutArc(56, 56, 48, -90, -90 + (value * 3.6));
            }
        }
    }

    public string OverallPercentText => $"{OverallPercent}%";

    public int KnownCount
    {
        get => _knownCount;
        set
        {
            if (SetProperty(ref _knownCount, value))
            {
                OnPropertyChanged(nameof(ProgressSummaryText));
                OnPropertyChanged(nameof(DailyTipText));
            }
        }
    }

    public int TotalWordsCount
    {
        get => _totalWordsCount;
        set
        {
            if (SetProperty(ref _totalWordsCount, value))
            {
                OnPropertyChanged(nameof(ProgressSummaryText));
                OnPropertyChanged(nameof(TotalWordsLabel));
            }
        }
    }

    public int NewWordsCount
    {
        get => _newWordsCount;
        set => SetProperty(ref _newWordsCount, value);
    }

    public int ReviewWordsCount
    {
        get => _reviewWordsCount;
        set
        {
            if (SetProperty(ref _reviewWordsCount, value))
            {
                OnPropertyChanged(nameof(DailyTipText));
            }
        }
    }

    public string ProgressSummaryText => $"{KnownCount} / {TotalWordsCount} từ hoàn thành";
    public string TotalWordsLabel => $"{TotalWordsCount} từ";
    public string KnownWordsLabel => $"{KnownCount} từ";
    public string StreakDaysLabel { get; private set; } = "—";
    internal async Task RefreshStreakAsync(LearningProgressStore store)
    {
        try { StreakDaysLabel = $"{(await store.GetDailyAsync()).Streak} ngày"; }
        catch (Exception ex) { System.Diagnostics.Debug.WriteLine(ex.GetType().Name); }
        OnPropertyChanged(nameof(StreakDaysLabel));
    }
    public string DailyTipText => ReviewWordsCount > 0
        ? $"Ôn lại {Math.Min(ReviewWordsCount, 5)} từ cũ để ghi nhớ lâu hơn nhé!"
        : "Hãy đọc to chữ Hán và nghe phát âm ít nhất 3 lần để ghi nhớ lâu hơn nhé!";

    public string EmptyTitle => _loadMessage ?? (ActiveTab switch
    {
        "new" => "Bạn đã học hết từ mới trong bài này!",
        "marked" => "Chưa có từ được đánh dấu",
        "learned" => "Chưa có từ nào đã nhớ trong bài này",
        _ => "Không tìm thấy từ vựng phù hợp"
    });

    public string EmptySubtitle => "Hãy chọn bài học khác hoặc quay lại học từ mới nhé.";

    public Geometry ProgressArcGeometry
    {
        get => _progressArcGeometry;
        set => SetProperty(ref _progressArcGeometry, value);
    }

    public ICommand SelectTabCommand { get; }
    public ICommand SelectLevelCommand { get; }
    public ICommand SelectLessonCommand { get; }
    public ICommand PlayWordAudioCommand { get; }
    public ICommand PlayExampleAudioCommand { get; }
    public ICommand PreviousWordCommand { get; }
    public ICommand NextWordCommand { get; }
    public ICommand ToggleKnownCommand { get; }
    public ICommand ToggleBookmarkCommand { get; }
    public ICommand TogglePinyinCommand { get; }
    public ICommand CycleFontSizeCommand { get; }
    public ICommand PlaySlowWordAudioCommand { get; }
    public ICommand QuizWordCommand { get; }
    public ICommand ReturnToNewTabCommand { get; }
    public ICommand GoToCoursesCommand { get; }
    public ICommand BackCommand { get; }

    private void InitializeTabs()
    {
        Tabs.Clear();
        Tabs.Add(new StudyTabItem
        {
            Key = "new",
            Label = "Học từ mới",
            IsSelected = true,
            IconPathData = "M 2,3 H 8 A 4,4 0 0 1 12,7 V 21 A 3,3 0 0 0 9,18 H 2 Z M 22,3 H 16 A 4,4 0 0 0 12,7 V 21 A 3,3 0 0 1 15,18 H 22 Z"
        });
        Tabs.Add(new StudyTabItem
        {
            Key = "learned",
            Label = "Đã học",
            IconPathData = "M 9,11 L 12,14 L 22,4 M 21,12 V 19 A 2,2 0 0 1 19,21 H 5 A 2,2 0 0 1 3,19 V 5 A 2,2 0 0 1 5,3 H 16"
        });
        Tabs.Add(new StudyTabItem
        {
            Key = "marked",
            Label = "Yêu thích",
            IconPathData = "M 12,2 L 15.09,8.26 L 22,9.27 L 17,14.14 L 18.18,21.02 L 12,17.77 L 5.82,21.02 L 7,14.14 L 2,9.27 L 8.91,8.26 Z"
        });
    }

    private void InitializeLevelLists()
    {
        OtherLevels.Clear();
        OtherLevels.Add(new LevelShortcutItem { Key = "HSK 1", DisplayName = "HSK 1 (Cơ bản)" });
        OtherLevels.Add(new LevelShortcutItem { Key = "HSK 2", DisplayName = "HSK 2 (Sơ cấp)" });
        OtherLevels.Add(new LevelShortcutItem { Key = "HSK 3", DisplayName = "HSK 3 (Trung cấp)" });
        OtherLevels.Add(new LevelShortcutItem { Key = "HSK 4", DisplayName = "HSK 4 (Nâng cao)" });
        OtherLevels.Add(new LevelShortcutItem { Key = "HSK 5", DisplayName = "HSK 5 (Trung cao cấp)" });
        OtherLevels.Add(new LevelShortcutItem { Key = "HSK 6", DisplayName = "HSK 6 (Tinh hoa)" });

        SpecializedCategories.Clear();
        SpecializedCategories.Add(new LevelShortcutItem { Key = "Công xưởng", DisplayName = "Công xưởng", IsSpecialized = true });
        SpecializedCategories.Add(new LevelShortcutItem { Key = "Kế toán", DisplayName = "Kế toán", IsSpecialized = true });
        SpecializedCategories.Add(new LevelShortcutItem { Key = "Xuất nhập khẩu", DisplayName = "Xuất nhập khẩu", IsSpecialized = true });

        UpdateLevelSelectionFlags();
    }

    private void UpdateLevelSelectionFlags()
    {
        foreach (var item in OtherLevels)
        {
            item.IsActive = string.Equals(item.Key, _currentLevel, StringComparison.OrdinalIgnoreCase);
        }
        foreach (var item in SpecializedCategories)
        {
            item.IsActive = string.Equals(item.Key, _currentLevel, StringComparison.OrdinalIgnoreCase);
        }
    }

    private void SwitchLevel(string level)
    {
        CurrentLevel = level;
        _wordIndex = 0;
        RefreshVisibleWords();
        _ = LoadVocabFromDbAsync();
    }

    private string? _loadMessage = "Đang tải bài học…";

    internal async Task RefreshProgressAsync(Task pendingProgress)
    {
        int request = _loadRequest;
        await pendingProgress;
        if (request == _loadRequest)
            await LoadVocabFromDbAsync(CurrentLessonNumber, _wordIndex);
    }

    private async Task LoadVocabFromDbAsync(int lesson = 1, int wordIndex = 0)
    {
        int request = ++_loadRequest;
        string level = CurrentLevel;
        _loadMessage = "Đang tải bài học…";
        Lessons.Clear();
        _allLevelWords.Clear();
        CurrentLessonNumber = 1;
        LessonHeaderTitle = level;
        UpdateLessonAndOverallStats();
        RefreshVisibleWords();
        try
        {
            var lessons = await _hskService.GetStudyLessonsAsync(level);
            if (request != _loadRequest) return;
            for (int i = 0; i < lessons.Length; i++)
            {
                int number = i + 1;
                Lessons.Add(new ReviewLessonItem { LessonNumber = number, Title = lessons[i].Title });
                foreach (var word in lessons[i].Words)
                {
                    _allLevelWords.Add(new StudyWordEntry
                    {
                        Source = word, LessonNumber = number,
                        Hanzi = word.Word, Pinyin = word.Pinyin, Meaning = word.Meaning,
                        ExampleHanzi = word.ExampleHanzi ?? string.Empty,
                        ExamplePinyin = word.ExamplePinyin ?? string.Empty,
                        ExampleMeaning = word.ExampleMeaning ?? string.Empty,
                        IsKnown = VocabStudyViewModel.HasPracticed(word),
                        IsBookmarked = _bookmarked.Contains(word.Id)
                    });
                }
            }
            var selected = Lessons.FirstOrDefault(item => item.LessonNumber == lesson) ?? Lessons.FirstOrDefault();
            if (selected is not null)
            {
                selected.IsSelected = true;
                CurrentLessonNumber = selected.LessonNumber;
            }
            LessonHeaderTitle = selected?.Title ?? level;
            _wordIndex = wordIndex;
            _loadMessage = null;
        }
        catch
        {
            if (request != _loadRequest) return;
            _loadMessage = "Chưa tải được bài học. Hãy chọn lại cấp độ để thử lại.";
        }
        UpdateLessonAndOverallStats();
        RefreshVisibleWords();
    }

    private void RefreshVisibleWords()
    {
        IEnumerable<StudyWordEntry> query = _allLevelWords.Where(w => w.LessonNumber == CurrentLessonNumber);

        query = ActiveTab switch
        {
            "new" => query.Where(w => !w.IsKnown),
            "learned" => query.Where(w => w.IsKnown),
            "marked" => _allLevelWords.Where(w => w.IsBookmarked),
            _ => query
        };

        if (!string.IsNullOrWhiteSpace(SearchQuery))
        {
            string q = SearchQuery.Trim();
            query = query.Where(w =>
                w.Hanzi.Contains(q, StringComparison.OrdinalIgnoreCase) ||
                w.Pinyin.Contains(q, StringComparison.OrdinalIgnoreCase) ||
                w.Meaning.Contains(q, StringComparison.OrdinalIgnoreCase));
        }

        _visibleWords = query.ToList();

        if (_visibleWords.Count == 0)
        {
            _wordIndex = 0;
            CurrentWordEntry = null;
            ProgressStepText = "0 / 0";
            ProgressStepValue = 0;
        }
        else
        {
            if (_wordIndex >= _visibleWords.Count) _wordIndex = 0;
            if (_wordIndex < 0) _wordIndex = 0;
            CurrentWordEntry = _visibleWords[_wordIndex];
            ProgressStepText = $"{_wordIndex + 1} / {_visibleWords.Count}";
            ProgressStepValue = (_wordIndex + 1) * 100.0 / _visibleWords.Count;
        }

        OnPropertyChanged(nameof(EmptyTitle));
    }

    private void UpdateLessonAndOverallStats()
    {
        foreach (var lesson in Lessons)
        {
            var words = _allLevelWords.Where(w => w.LessonNumber == lesson.LessonNumber).ToList();
            int done = words.Count(w => w.IsKnown);
            lesson.ProgressText = $"{done}/{words.Count}";
        }

        TotalWordsCount = _allLevelWords.Count;
        KnownCount = _allLevelWords.Count(w => w.IsKnown);
        NewWordsCount = Math.Max(0, TotalWordsCount - KnownCount);
        ReviewWordsCount = KnownCount;
        OverallPercent = TotalWordsCount > 0
            ? Math.Clamp((int)Math.Round(KnownCount * 100.0 / TotalWordsCount), 0, 100)
            : 0;

        OnPropertyChanged(nameof(KnownWordsLabel));
    }

    private void NextWord()
    {
        if (_visibleWords.Count == 0) return;
        _wordIndex = (_wordIndex + 1) % _visibleWords.Count;
        RefreshVisibleWords();
    }

    private void PreviousWord()
    {
        if (_visibleWords.Count == 0) return;
        _wordIndex = _wordIndex > 0 ? _wordIndex - 1 : _visibleWords.Count - 1;
        RefreshVisibleWords();
    }

    private void ToggleKnown()
    {
        if (CurrentWordEntry == null) return;

        bool nextState = !CurrentWordEntry.IsKnown;
        CurrentWordEntry.IsKnown = nextState;

        if (CurrentWordEntry.DbId > 0)
        {
            _ = nextState ? _hskService.MarkMasteredAsync(CurrentWordEntry.DbId, true) : _hskService.UnlearnWordAsync(CurrentWordEntry.DbId);
        }

        if (nextState)
        {
            SoundService.Instance.PlayCorrect();
        }

        UpdateLessonAndOverallStats();
        RefreshVisibleWords();
    }

    private void ToggleBookmark()
    {
        if (CurrentWordEntry == null) return;
        CurrentWordEntry.IsBookmarked = !CurrentWordEntry.IsBookmarked;
        if (CurrentWordEntry.IsBookmarked) _bookmarked.Add(CurrentWordEntry.DbId);
        else _bookmarked.Remove(CurrentWordEntry.DbId);
        if (!_notebook.Save("favorites", _bookmarked) && _currentUser?.Id > 0)
            System.Windows.MessageBox.Show("Chưa lưu được từ yêu thích trên máy.", "Mộc Ngữ");
        OnPropertyChanged(nameof(IsCurrentBookmarked));

        if (ActiveTab == "marked" && !CurrentWordEntry.IsBookmarked)
        {
            RefreshVisibleWords();
        }
    }

    private void CycleFontSize()
    {
        if (HanziFontSize >= 60 && HanziFontSize < 70)
        {
            HanziFontSize = 74;
            FontSizeLabel = "A+";
        }
        else if (HanziFontSize >= 70)
        {
            HanziFontSize = 50;
            FontSizeLabel = "A-";
        }
        else
        {
            HanziFontSize = 62;
            FontSizeLabel = "A";
        }
    }

    private string GetAudioRateFlag() => SelectedSpeed switch
    {
        "0.7x" => "-30%",
        "1.2x" => "+20%",
        _ => "+0%"
    };

    private static Geometry BuildDonutArc(double cx, double cy, double r, double startDeg, double endDeg)
    {
        double sweep = Math.Clamp(endDeg - startDeg, 0, 359.9);
        if (sweep <= 0.5) return Geometry.Empty;

        double startRad = startDeg * Math.PI / 180.0;
        double endRad = (startDeg + sweep) * Math.PI / 180.0;

        var startPt = new Point(cx + r * Math.Cos(startRad), cy + r * Math.Sin(startRad));
        var endPt = new Point(cx + r * Math.Cos(endRad), cy + r * Math.Sin(endRad));

        var figure = new PathFigure { StartPoint = startPt, IsClosed = false };
        figure.Segments.Add(new ArcSegment(
            endPt,
            new Size(r, r),
            0,
            sweep > 180.0,
            SweepDirection.Clockwise,
            true));

        var geom = new PathGeometry();
        geom.Figures.Add(figure);
        geom.Freeze();
        return geom;
    }
}
