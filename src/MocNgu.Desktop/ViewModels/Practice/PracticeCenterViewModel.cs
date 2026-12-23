using System.Collections.ObjectModel;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public class PracticeFilterItem : ViewModelBase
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

public class PracticeSkillItem : ViewModelBase
{
    private int _completedCount;
    private int _totalCount;

    public int Id { get; set; }
    public string SkillKey { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string UnitLabel { get; set; } = "bài";
    public string IconKind { get; set; } = string.Empty;
    public int TotalCount
    {
        get => _totalCount;
        set
        {
            if (!SetProperty(ref _totalCount, value)) return;
            OnPropertyChanged(nameof(ProgressPercent));
            OnPropertyChanged(nameof(ProgressText));
            OnPropertyChanged(nameof(PercentText));
        }
    }

    public int CompletedCount
    {
        get => _completedCount;
        set
        {
            if (SetProperty(ref _completedCount, value))
            {
                OnPropertyChanged(nameof(ProgressPercent));
                OnPropertyChanged(nameof(ProgressText));
                OnPropertyChanged(nameof(PercentText));
            }
        }
    }

    public int ProgressPercent => TotalCount > 0
        ? Math.Clamp((int)Math.Round((double)CompletedCount / TotalCount * 100.0), 0, 100)
        : 0;

    public string ProgressText => TotalCount > 0 ? $"{CompletedCount}/{TotalCount} {UnitLabel}" : $"{CompletedCount} lượt đã ghi nhận";
    public string PercentText => TotalCount > 0 ? $"{ProgressPercent}%" : "";

    public Brush CardBackgroundBrush { get; set; } = Brushes.Transparent;
    public Brush CardBorderBrush { get; set; } = Brushes.Transparent;
    public Brush CardHoverBorderBrush { get; set; } = Brushes.Transparent;
    public Brush IconTileBrush { get; set; } = Brushes.Transparent;
    public Brush AccentBrush { get; set; } = Brushes.Transparent;
    public Brush AccentHoverBrush { get; set; } = Brushes.Transparent;
    public Brush TrackBrush { get; set; } = Brushes.Transparent;
    public Color AccentShadowColor { get; set; }
}

public class PracticeCenterViewModel : ViewModelBase
{
    private readonly IHskService _hskService;
    internal LearningProgressStore? ProgressStore { get; init; }
    private readonly Action<string> _onNavigateToSkill;
    private readonly Action _onGoToCourses;
    private readonly Action? _onGoToLeaderboard;

    private readonly List<PracticeSkillItem> _allSkills = new();
    private string _activeFilter = "Tất cả";
    private string _searchQuery = string.Empty;
    private bool _isLoading;

    public PracticeCenterViewModel(
        IHskService hskService,
        Action<string> onNavigateToSkill,
        Action onGoToCourses,
        Action? onGoToLeaderboard = null)
    {
        _hskService = hskService;
        _onNavigateToSkill = onNavigateToSkill;
        _onGoToCourses = onGoToCourses;
        _onGoToLeaderboard = onGoToLeaderboard;

        OpenSkillCommand = new RelayCommand(param =>
        {
            string skill = param as string ?? "VocabStudy";
            _onNavigateToSkill(skill);
        });

        SelectFilterCommand = new RelayCommand(param =>
        {
            if (param is string filterKey && !string.IsNullOrWhiteSpace(filterKey))
            {
                ActiveFilter = filterKey;
            }
        });

        ResetFiltersCommand = new RelayCommand(() =>
        {
            SearchQuery = string.Empty;
            ActiveFilter = "Tất cả";
        });

        GoToCoursesCommand = new RelayCommand(_onGoToCourses);
        GoToLeaderboardCommand = new RelayCommand(() =>
        {
            if (_onGoToLeaderboard != null)
            {
                _onGoToLeaderboard();
            }
            else
            {
                _onGoToCourses();
            }
        });

        InitializeFilters();
        InitializeSkills();
        ApplyFilter();
    }

    public ObservableCollection<PracticeFilterItem> Filters { get; } = new();
    public ObservableCollection<PracticeSkillItem> FilteredSkills { get; } = new();

    public string ActiveFilter
    {
        get => _activeFilter;
        set
        {
            if (SetProperty(ref _activeFilter, value))
            {
                foreach (var filter in Filters)
                {
                    filter.IsSelected = string.Equals(filter.Key, value, StringComparison.Ordinal);
                }
                ApplyFilter();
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
                ApplyFilter();
            }
        }
    }

    public bool IsLoading
    {
        get => _isLoading;
        set => SetProperty(ref _isLoading, value);
    }

    public bool IsEmpty => FilteredSkills.Count == 0;

    public ICommand OpenSkillCommand { get; }
    public ICommand SelectFilterCommand { get; }
    public ICommand ResetFiltersCommand { get; }
    public ICommand GoToCoursesCommand { get; }
    public ICommand GoToLeaderboardCommand { get; }

    internal string Level { get; init; } = "HSK 1";

    public async Task InitializeAsync()
    {
        IsLoading = true;
        try
        {
            var lessons = await _hskService.GetStudyLessonsAsync(Level);
            var vocabCard = _allSkills.FirstOrDefault(s => s.SkillKey == "VocabStudy");
            if (vocabCard is not null)
            {
                vocabCard.TotalCount = lessons.Length;
                vocabCard.CompletedCount = lessons.Count(lesson => lesson.Words.All(VocabStudyViewModel.HasPracticed));
            }
            if (ProgressStore is not null)
            {
                var counts = await ProgressStore.GetPracticeCountsAsync();
                foreach (var skill in _allSkills.Where(skill => skill.SkillKey != "VocabStudy"))
                {
                    string key = skill.SkillKey switch { "Scramble" => "Sentence", _ => skill.SkillKey };
                    skill.CompletedCount = counts.GetValueOrDefault(key) + (key == "Typing" ? counts.GetValueOrDefault("Handwriting") : 0);
                }
            }
        }
        catch
        {
            // Keep default 0 progress if database is unavailable
        }
        finally
        {
            IsLoading = false;
        }
    }

    private void InitializeFilters()
    {
        Filters.Clear();
        Filters.Add(new PracticeFilterItem
        {
            Key = "Tất cả",
            Label = "Tất cả",
            IsSelected = true,
            IconPathData = "M 12,2 A 10,10 0 1,0 22,12 A 10,10 0 1,0 12,2 Z M 12,6 A 6,6 0 1,0 18,12 A 6,6 0 1,0 12,6 Z M 12,10 A 2,2 0 1,0 14,12 A 2,2 0 1,0 12,10 Z"
        });
        Filters.Add(new PracticeFilterItem
        {
            Key = "Từ vựng",
            Label = "Từ vựng",
            IconPathData = "M 12,2 L 15.09,8.26 L 22,9.27 L 17,14.14 L 18.18,21.02 L 12,17.77 L 5.82,21.02 L 7,14.14 L 2,9.27 L 8.91,8.26 Z"
        });
        Filters.Add(new PracticeFilterItem
        {
            Key = "Nghe",
            Label = "Nghe",
            IconPathData = "M 3,18 V 12 A 9,9 0 0 1 21,12 V 18 M 21,19 A 2,2 0 0 1 19,21 H 18 A 2,2 0 0 1 16,19 V 16 A 2,2 0 0 1 18,14 H 21 Z M 3,19 A 2,2 0 0 0 5,21 H 6 A 2,2 0 0 0 8,19 V 16 A 2,2 0 0 0 6,14 H 3 Z"
        });
        Filters.Add(new PracticeFilterItem
        {
            Key = "Ngữ pháp", Label = "Ngữ pháp",
            IconPathData = "M 3,5 H 21 M 3,12 H 15 M 3,19 H 19"
        });
        Filters.Add(new PracticeFilterItem
        {
            Key = "Đọc hiểu",
            Label = "Đọc hiểu",
            IconPathData = "M 2,3 H 8 A 4,4 0 0 1 12,7 V 21 A 3,3 0 0 0 9,18 H 2 Z M 22,3 H 16 A 4,4 0 0 0 12,7 V 21 A 3,3 0 0 1 15,18 H 22 Z"
        });
        Filters.Add(new PracticeFilterItem
        {
            Key = "Viết",
            Label = "Viết",
            IconPathData = "M 17,3 A 2.85,2.83 0 1 1 21,7 L 7.5,20.5 L 2,22 L 3.5,16.5 Z M 15,5 L 19,9"
        });
        Filters.Add(new PracticeFilterItem
        {
            Key = "Nói",
            Label = "Nói",
            IconPathData = "M 7.9,20 A 9,9 0 1 0 4,16.1 L 2,22 Z M 8,12 H 8.01 M 12,12 H 12.01 M 16,12 H 16.01"
        });
    }

    private void InitializeSkills()
    {
        _allSkills.Clear();
        _allSkills.Add(CreateSkillItem(
            id: 1,
            skillKey: "VocabStudy",
            title: "Luyện từ vựng",
            description: "Thẻ từ, chọn nghĩa và ghép từ",
            category: "Từ vựng",
            unitLabel: "bài",
            totalCount: 0,
            iconKind: "Vocab",
            gradStartHex: "#FFF1F0",
            gradEndHex: "#FFE0DE",
            borderHex: "#FFC6C3",
            hoverBorderHex: "#F7A19D",
            iconBgHex: "#FFDCDC",
            accentHex: "#EE5656",
            accentHoverHex: "#D63E3E"));

        _allSkills.Add(CreateSkillItem(
            id: 2,
            skillKey: "Listening",
            title: "Luyện nghe",
            description: "Nghe từ, câu và hội thoại",
            category: "Nghe",
            unitLabel: "bài",
            totalCount: 0,
            iconKind: "Listening",
            gradStartHex: "#EFF5FF",
            gradEndHex: "#DCE8FF",
            borderHex: "#C0D5FF",
            hoverBorderHex: "#93B7FF",
            iconBgHex: "#DCE8FF",
            accentHex: "#347DE9",
            accentHoverHex: "#2465C8"));

        _allSkills.Add(CreateSkillItem(
            id: 3,
            skillKey: "Reading",
            title: "Đọc hiểu",
            description: "Đọc đoạn văn HSK 1 và trả lời câu hỏi",
            category: "Đọc hiểu",
            unitLabel: "bài",
            totalCount: 0,
            iconKind: "Reading",
            gradStartHex: "#EFFAF1",
            gradEndHex: "#D9F2DF",
            borderHex: "#BDE7C5",
            hoverBorderHex: "#8FD49E",
            iconBgHex: "#D5F0DA",
            accentHex: "#35975C",
            accentHoverHex: "#277B48"));

        _allSkills.Add(CreateSkillItem(
            id: 4,
            skillKey: "Typing",
            title: "Luyện viết",
            description: "Viết theo thứ tự nét và luyện gõ",
            category: "Viết",
            unitLabel: "bài",
            totalCount: 0,
            iconKind: "Writing",
            gradStartHex: "#FFF5EA",
            gradEndHex: "#FFE5C9",
            borderHex: "#FFD2A6",
            hoverBorderHex: "#F7B574",
            iconBgHex: "#FFE2C2",
            accentHex: "#ED871C",
            accentHoverHex: "#D2710E"));

        _allSkills.Add(CreateSkillItem(
            id: 5,
            skillKey: "Speaking",
            title: "Luyện nói AI",
            description: "Luyện phát âm từ và câu mẫu với AI",
            category: "Nói",
            unitLabel: "lượt",
            totalCount: 0,
            iconKind: "Speaking",
            gradStartHex: "#F6F0FF",
            gradEndHex: "#E8DCFF",
            borderHex: "#D6C5FF",
            hoverBorderHex: "#B89BFF",
            iconBgHex: "#E5D7FF",
            accentHex: "#8550D8",
            accentHoverHex: "#6D3AC0"));

        _allSkills.Add(CreateSkillItem(
            id: 6,
            skillKey: "Scramble",
            title: "Xếp câu",
            description: "Ghép cụm từ theo 24 chủ đề HSK 1–6",
            category: "Ngữ pháp",
            unitLabel: "câu",
            totalCount: 0,
            iconKind: "Scramble",
            gradStartHex: "#E9F9FA",
            gradEndHex: "#D4F1F2",
            borderHex: "#B8E6E9",
            hoverBorderHex: "#87D0D5",
            iconBgHex: "#CEF0F1",
            accentHex: "#118F91",
            accentHoverHex: "#0B7375"));
    }

    private void ApplyFilter()
    {
        FilteredSkills.Clear();
        string query = _searchQuery?.Trim() ?? string.Empty;

        foreach (var item in _allSkills)
        {
            bool matchFilter = string.Equals(_activeFilter, "Tất cả", StringComparison.Ordinal) ||
                               string.Equals(item.Category, _activeFilter, StringComparison.Ordinal);

            bool matchSearch = string.IsNullOrEmpty(query) ||
                               item.Title.Contains(query, StringComparison.OrdinalIgnoreCase) ||
                               item.Description.Contains(query, StringComparison.OrdinalIgnoreCase) ||
                               item.Category.Contains(query, StringComparison.OrdinalIgnoreCase);

            if (matchFilter && matchSearch)
            {
                FilteredSkills.Add(item);
            }
        }

        OnPropertyChanged(nameof(IsEmpty));
    }

    private static Color ParseColor(string hex) => (Color)ColorConverter.ConvertFromString(hex);

    private static SolidColorBrush CreateBrush(string hex)
    {
        var brush = new SolidColorBrush(ParseColor(hex));
        brush.Freeze();
        return brush;
    }

    private static LinearGradientBrush CreateGradient(string startHex, string endHex)
    {
        var brush = new LinearGradientBrush
        {
            StartPoint = new Point(0, 0),
            EndPoint = new Point(1, 0.85)
        };
        brush.GradientStops.Add(new GradientStop(ParseColor(startHex), 0.0));
        brush.GradientStops.Add(new GradientStop(ParseColor(endHex), 1.0));
        brush.Freeze();
        return brush;
    }

    private static PracticeSkillItem CreateSkillItem(
        int id,
        string skillKey,
        string title,
        string description,
        string category,
        string unitLabel,
        int totalCount,
        string iconKind,
        string gradStartHex,
        string gradEndHex,
        string borderHex,
        string hoverBorderHex,
        string iconBgHex,
        string accentHex,
        string accentHoverHex)
    {
        var accentColor = ParseColor(accentHex);
        var trackBrush = new SolidColorBrush(Color.FromArgb(145, 255, 255, 255));
        trackBrush.Freeze();

        return new PracticeSkillItem
        {
            Id = id,
            SkillKey = skillKey,
            Title = title,
            Description = description,
            Category = category,
            UnitLabel = unitLabel,
            TotalCount = totalCount,
            CompletedCount = 0,
            IconKind = iconKind,
            CardBackgroundBrush = CreateGradient(gradStartHex, gradEndHex),
            CardBorderBrush = CreateBrush(borderHex),
            CardHoverBorderBrush = CreateBrush(hoverBorderHex),
            IconTileBrush = CreateBrush(iconBgHex),
            AccentBrush = CreateBrush(accentHex),
            AccentHoverBrush = CreateBrush(accentHoverHex),
            TrackBrush = trackBrush,
            AccentShadowColor = accentColor
        };
    }
}
