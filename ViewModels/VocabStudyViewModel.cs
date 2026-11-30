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

    public int DbId { get; set; }
    public string Key { get; set; } = string.Empty;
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

public class LessonItem : ViewModelBase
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

public class VocabOptionItem : ViewModelBase
{
    private bool _isSelected;
    private bool _isCorrect;
    private bool _isWrong;

    public string Key { get; set; } = string.Empty;
    public string Text { get; set; } = string.Empty;

    public bool IsSelected { get => _isSelected; set => SetProperty(ref _isSelected, value); }
    public bool IsCorrect { get => _isCorrect; set => SetProperty(ref _isCorrect, value); }
    public bool IsWrong { get => _isWrong; set => SetProperty(ref _isWrong, value); }
}

public class VocabStudyViewModel : ViewModelBase
{
    private readonly IHskService _hskService;
    private readonly IDatabaseService _databaseService;
    private readonly IChineseAudioService _audioService;
    private readonly Action _onBack;
    private readonly Action? _onGoToCourses;
    private readonly User? _currentUser;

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
    private string _lessonHeaderTitle = "Bài 1: Chào hỏi, xưng hô";
    private string _progressStepText = "1 / 15";
    private double _progressStepValue = 6.7;
    private int _overallPercent;
    private int _knownCount;
    private int _totalWordsCount;
    private int _newWordsCount;
    private int _reviewWordsCount;
    private Geometry _progressArcGeometry = Geometry.Empty;

    public VocabStudyViewModel(
        IHskService hskService,
        IDatabaseService databaseService,
        Action onBack,
        string initialLevel = "HSK 1",
        Action? onGoToCourses = null,
        User? currentUser = null)
    {
        _hskService = hskService;
        _databaseService = databaseService;
        _audioService = ChineseAudioService.Instance;
        _onBack = onBack;
        _onGoToCourses = onGoToCourses;
        _currentUser = currentUser;
        _currentLevel = initialLevel;

        Tabs = new ObservableCollection<StudyTabItem>();
        Lessons = new ObservableCollection<LessonItem>();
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
            if (param is LessonItem lesson && !lesson.IsLocked)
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
                await _audioService.PlayAsync(CurrentWordEntry.Hanzi, rate: GetAudioRateFlag());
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
        ResetProgressCommand = new RelayCommand(ResetProgress);
        ReturnToNewTabCommand = new RelayCommand(() => ActiveTab = "new");
        GoToCoursesCommand = new RelayCommand(() =>
        {
            if (_onGoToCourses != null) _onGoToCourses();
            else _onBack();
        });
        BackCommand = new RelayCommand(_onBack);

        BuildFallbackWordsForLevel(_currentLevel);
        PopulateLessonsForLevel(_currentLevel);
        RefreshVisibleWords();
        _ = LoadVocabFromDbAsync();
    }

    public ObservableCollection<StudyTabItem> Tabs { get; }
    public ObservableCollection<LessonItem> Lessons { get; }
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
            if (SetProperty(ref _currentWordEntry, value))
            {
                OnPropertyChanged(nameof(HasCurrentWord));
                OnPropertyChanged(nameof(IsEmptyState));
                OnPropertyChanged(nameof(CurrentWord));
                OnPropertyChanged(nameof(CurrentPinyin));
                OnPropertyChanged(nameof(CurrentMeaning));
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
    public string StreakDaysLabel => $"{(_currentUser?.StreakDays > 0 ? _currentUser.StreakDays : 12)} ngày";
    public string DailyTipText => ReviewWordsCount > 0
        ? $"Ôn lại {Math.Min(ReviewWordsCount, 5)} từ cũ để ghi nhớ lâu hơn nhé!"
        : "Hãy đọc to chữ Hán và nghe phát âm ít nhất 3 lần để ghi nhớ lâu hơn nhé!";

    public string EmptyTitle => ActiveTab switch
    {
        "new" => "Bạn đã học hết từ mới trong bài này!",
        "marked" => "Chưa có từ được đánh dấu",
        "learned" => "Chưa có từ nào đã nhớ trong bài này",
        "review" => "Chưa có từ cần ôn tập",
        _ => "Không tìm thấy từ vựng phù hợp"
    };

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
    public ICommand ResetProgressCommand { get; }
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
            Key = "review",
            Label = "Ôn tập",
            IconPathData = "M 3,12 A 9,9 0 0 1 18.36,5.64 L 21,8 M 21,3 V 8 H 16 M 21,12 A 9,9 0 0 1 5.64,18.36 L 3,16 M 3,21 V 16 H 8"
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
            Label = "Từ đánh dấu",
            IconPathData = "M 12,2 L 15.09,8.26 L 22,9.27 L 17,14.14 L 18.18,21.02 L 12,17.77 L 5.82,21.02 L 7,14.14 L 2,9.27 L 8.91,8.26 Z"
        });
    }

    private void InitializeLevelLists()
    {
        OtherLevels.Clear();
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
        BuildFallbackWordsForLevel(level);
        PopulateLessonsForLevel(level);
        RefreshVisibleWords();
        _ = LoadVocabFromDbAsync();
    }

    private void PopulateLessonsForLevel(string level)
    {
        Lessons.Clear();
        var topics = GetTopicsForLevel(level);
        for (int i = 0; i < topics.Length; i++)
        {
            int num = i + 1;
            Lessons.Add(new LessonItem
            {
                LessonNumber = num,
                Title = $"Bài {num}: {topics[i]}",
                IsSelected = num == 1,
                IsLocked = false
            });
        }
        CurrentLessonNumber = 1;
        LessonHeaderTitle = Lessons.FirstOrDefault()?.Title ?? "Bài 1";
        UpdateLessonAndOverallStats();
    }

    private static string[] GetTopicsForLevel(string level) => level switch
    {
        "HSK 1" => new[] { "Chào hỏi, xưng hô", "Gia đình", "Số đếm, tuổi tác", "Ăn uống", "Hoạt động", "Phương hướng" },
        "HSK 2" => new[] { "Sức khỏe, sinh hoạt", "Công việc, học tập", "Du lịch, giao thông", "Thời tiết, mùa màng", "Cảm xúc, tính cách", "Sở thích, thể thao" },
        "HSK 3" => new[] { "Giao tiếp công sở", "Môi trường, tự nhiên", "Xã hội, văn hóa", "Kế hoạch, mục tiêu", "Biểu đạt, thảo luận", "Thành tựu cuộc sống" },
        "HSK 4" => new[] { "Đời sống, xã hội", "Khoa học, công nghệ", "Nghệ thuật, du lịch", "Kinh tế, việc làm", "Tâm lý, sức khỏe", "Thành ngữ, văn phong" },
        "HSK 5" => new[] { "Thời sự, chính luận", "Đàm phán, thương mại", "Văn học, triết lý", "Môi trường sinh thái", "Khoa học vũ trụ", "Diễn thuyết cao cấp" },
        "HSK 6" => new[] { "Văn ngôn, điển cố", "Báo cáo học thuật", "Ngôn ngữ chuyên sâu", "Văn hóa Trung Hoa", "Bình luận thời cuộc", "Đỉnh cao HSK" },
        "Công xưởng" => new[] { "Dây chuyền, thiết bị", "Quy trình sản xuất", "An toàn lao động", "Kiểm tra chất lượng (QC)", "Bảo trì máy móc", "Bàn giao ca kíp" },
        "Kế toán" => new[] { "Hóa đơn, chứng từ", "Khai báo thuế, sổ sách", "Báo cáo tài chính", "Tiền lương, chi phí", "Công nợ, thanh toán", "Kiểm toán ngân hàng" },
        "Xuất nhập khẩu" => new[] { "Logistics, vận tải", "Hải quan, thông quan", "Hợp đồng thương mại", "Thanh toán quốc tế L/C", "Đóng gói, lưu kho", "Bảo hiểm, khiếu nại" },
        _ => new[] { "Từ vựng cơ bản", "Hội thoại hàng ngày", "Giao tiếp nâng cao", "Ứng dụng thực tế", "Kỹ năng chuyên sâu", "Tổng hợp phản xạ" }
    };

    private async Task LoadVocabFromDbAsync()
    {
        try
        {
            var list = await _hskService.GetVocabulariesAsync(CurrentLevel, limit: 120);
            if (list.Count > 0)
            {
                _allLevelWords.Clear();
                for (int i = 0; i < list.Count; i++)
                {
                    var v = list[i];
                    int lessonNum = Math.Min(6, (i / 15) + 1);
                    _allLevelWords.Add(new StudyWordEntry
                    {
                        DbId = v.Id,
                        Key = $"{CurrentLevel}-{v.Id}",
                        LessonNumber = lessonNum,
                        Hanzi = v.Word,
                        Pinyin = v.Pinyin,
                        Meaning = v.Meaning,
                        ExampleHanzi = string.IsNullOrWhiteSpace(v.ExampleHanzi) ? $"{v.Word}很好。" : v.ExampleHanzi,
                        ExamplePinyin = string.IsNullOrWhiteSpace(v.ExamplePinyin) ? $"{v.Pinyin} hěn hǎo." : v.ExamplePinyin,
                        ExampleMeaning = string.IsNullOrWhiteSpace(v.ExampleMeaning) ? $"{v.Meaning} rất tốt." : v.ExampleMeaning,
                        IsKnown = v.IsMastered
                    });
                }

                _wordIndex = 0;
                UpdateLessonAndOverallStats();
                RefreshVisibleWords();
            }
        }
        catch
        {
            // Keep built-in vocabulary fallback when database is offline
        }
    }

    private void RefreshVisibleWords()
    {
        IEnumerable<StudyWordEntry> query = _allLevelWords.Where(w => w.LessonNumber == CurrentLessonNumber);

        query = ActiveTab switch
        {
            "new" => query.Where(w => !w.IsKnown),
            "learned" => query.Where(w => w.IsKnown),
            "review" => query.Where(w => w.IsKnown),
            "marked" => query.Where(w => w.IsBookmarked),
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
            _ = _hskService.MarkMasteredAsync(CurrentWordEntry.DbId, nextState);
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

    private void ResetProgress()
    {
        foreach (var w in _allLevelWords)
        {
            w.IsKnown = false;
        }
        _wordIndex = 0;
        UpdateLessonAndOverallStats();
        RefreshVisibleWords();
    }

    private string GetAudioRateFlag() => SelectedSpeed switch
    {
        "0.7x" => "-30%",
        "1.2x" => "+20%",
        _ => "+0%"
    };

    private void BuildFallbackWordsForLevel(string level)
    {
        _allLevelWords.Clear();

        var starterLessons = new List<(string Word, string Pinyin, string Meaning, string Ex, string ExPy, string ExVi)[]>
        {
            new[]
            {
                ("学习", "Xuéxí", "Học tập", "我每天学习中文。", "Wǒ měitiān xuéxí Zhōngwén.", "Tôi học tiếng Trung mỗi ngày."),
                ("你好", "Nǐ hǎo", "Xin chào", "你好，很高兴认识你。", "Nǐ hǎo, hěn gāoxìng rènshi nǐ.", "Xin chào, rất vui được gặp bạn."),
                ("我", "Wǒ", "Tôi, mình", "我是学生。", "Wǒ shì xuésheng.", "Tôi là học sinh."),
                ("你", "Nǐ", "Bạn", "你叫什么名字？", "Nǐ jiào shénme míngzi?", "Bạn tên là gì?"),
                ("他", "Tā", "Anh ấy", "他是我的朋友。", "Tā shì wǒ de péngyou.", "Anh ấy là bạn tôi."),
                ("她", "Tā", "Cô ấy", "她是老师。", "Tā shì lǎoshī.", "Cô ấy là giáo viên."),
                ("我们", "Wǒmen", "Chúng tôi", "我们都是学生。", "Wǒmen dōu shì xuésheng.", "Chúng tôi đều là học sinh."),
                ("叫", "Jiào", "Gọi, tên là", "我叫明达。", "Wǒ jiào Míng Dá.", "Tôi tên là Minh Đạt."),
                ("名字", "Míngzi", "Tên", "你的名字是什么？", "Nǐ de míngzi shì shénme?", "Tên của bạn là gì?"),
                ("是", "Shì", "Là", "我是越南人。", "Wǒ shì Yuènán rén.", "Tôi là người Việt Nam."),
                ("老师", "Lǎoshī", "Giáo viên", "老师很好。", "Lǎoshī hěn hǎo.", "Giáo viên rất tốt."),
                ("学生", "Xuésheng", "Học sinh", "我是一个学生。", "Wǒ shì yí ge xuésheng.", "Tôi là một học sinh."),
                ("吗", "Ma", "Trợ từ nghi vấn", "你好吗？", "Nǐ hǎo ma?", "Bạn khỏe không?"),
                ("很", "Hěn", "Rất", "我很好。", "Wǒ hěn hǎo.", "Tôi rất khỏe."),
                ("再见", "Zàijiàn", "Tạm biệt", "明天再见！", "Míngtiān zàijiàn!", "Ngày mai gặp lại!")
            },
            new[]
            {
                ("家", "Jiā", "Nhà, gia đình", "我爱我的家。", "Wǒ ài wǒ de jiā.", "Tôi yêu gia đình mình."),
                ("爸爸", "Bàba", "Bố", "我爸爸是老师。", "Wǒ bàba shì lǎoshī.", "Bố tôi là giáo viên."),
                ("妈妈", "Māma", "Mẹ", "我妈妈很好。", "Wǒ māma hěn hǎo.", "Mẹ tôi rất tốt."),
                ("哥哥", "Gēge", "Anh trai", "我有一个哥哥。", "Wǒ yǒu yí ge gēge.", "Tôi có một anh trai."),
                ("姐姐", "Jiějie", "Chị gái", "姐姐在家。", "Jiějie zài jiā.", "Chị gái ở nhà.")
            },
            new[]
            {
                ("一", "Yī", "Một", "一个人。", "Yí ge rén.", "Một người."),
                ("二", "Èr", "Hai", "二十岁。", "Èrshí suì.", "Hai mươi tuổi."),
                ("三", "Sān", "Ba", "三个学生。", "Sān ge xuésheng.", "Ba học sinh."),
                ("岁", "Suì", "Tuổi", "我二十岁。", "Wǒ èrshí suì.", "Tôi hai mươi tuổi."),
                ("多少", "Duōshao", "Bao nhiêu", "你几岁？", "Nǐ jǐ suì?", "Bạn bao nhiêu tuổi?")
            },
            new[]
            {
                ("吃", "Chī", "Ăn", "我喜欢吃米饭。", "Wǒ xǐhuan chī mǐfàn.", "Tôi thích ăn cơm."),
                ("喝", "Hē", "Uống", "我喝水。", "Wǒ hē shuǐ.", "Tôi uống nước."),
                ("水", "Shuǐ", "Nước", "请给我水。", "Qǐng gěi wǒ shuǐ.", "Xin hãy đưa nước cho tôi."),
                ("米饭", "Mǐfàn", "Cơm", "米饭很好吃。", "Mǐfàn hěn hǎochī.", "Cơm rất ngon."),
                ("茶", "Chá", "Trà", "我喜欢喝茶。", "Wǒ xǐhuan hē chá.", "Tôi thích uống trà.")
            },
            new[]
            {
                ("看", "Kàn", "Xem, nhìn", "我看书。", "Wǒ kàn shū.", "Tôi đọc sách."),
                ("听", "Tīng", "Nghe", "我听音乐。", "Wǒ tīng yīnyuè.", "Tôi nghe nhạc."),
                ("说", "Shuō", "Nói", "我说中文。", "Wǒ shuō Zhōngwén.", "Tôi nói tiếng Trung."),
                ("写", "Xiě", "Viết", "我写汉字。", "Wǒ xiě Hànzì.", "Tôi viết chữ Hán."),
                ("读", "Dú", "Đọc", "我读中文。", "Wǒ dú Zhōngwén.", "Tôi đọc tiếng Trung.")
            },
            new[]
            {
                ("上", "Shàng", "Trên", "书在桌子上。", "Shū zài zhuōzi shàng.", "Sách ở trên bàn."),
                ("下", "Xià", "Dưới", "猫在桌子下。", "Māo zài zhuōzi xià.", "Con mèo ở dưới bàn."),
                ("前", "Qián", "Trước", "学校在前面。", "Xuéxiào zài qiánmiàn.", "Trường học ở phía trước."),
                ("后", "Hòu", "Sau", "我在他后面。", "Wǒ zài tā hòumiàn.", "Tôi ở phía sau anh ấy."),
                ("里面", "Lǐmiàn", "Bên trong", "我在房间里面。", "Wǒ zài fángjiān lǐmiàn.", "Tôi ở trong phòng.")
            }
        };

        for (int li = 0; li < starterLessons.Count; li++)
        {
            var words = starterLessons[li];
            for (int wi = 0; wi < words.Length; wi++)
            {
                var item = words[wi];
                _allLevelWords.Add(new StudyWordEntry
                {
                    Key = $"{level}-{li + 1}-{wi}",
                    LessonNumber = li + 1,
                    Hanzi = item.Word,
                    Pinyin = item.Pinyin,
                    Meaning = item.Meaning,
                    ExampleHanzi = item.Ex,
                    ExamplePinyin = item.ExPy,
                    ExampleMeaning = item.ExVi
                });
            }
        }
    }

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
