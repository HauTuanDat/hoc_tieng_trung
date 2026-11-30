using System.Collections.ObjectModel;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;
using Microsoft.Data.SqlClient;
using QuizApp.Models;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public class StatOverviewCardItem
{
    public string Title { get; set; } = string.Empty;
    public string Value { get; set; } = string.Empty;
    public string ChangeText { get; set; } = string.Empty;
    public bool HasChange => !string.IsNullOrWhiteSpace(ChangeText);
    public bool ShowCrown { get; set; }
    public string Description { get; set; } = string.Empty;
    public string IconPathData { get; set; } = string.Empty;
    public Brush CardBackgroundBrush { get; set; } = Brushes.Transparent;
    public Brush CardBorderBrush { get; set; } = Brushes.Transparent;
    public Brush CircleBrush { get; set; } = Brushes.Transparent;
}

public class ChartBarPoint
{
    public string Label { get; set; } = string.Empty;
    public int Lessons { get; set; }
    public double Hours { get; set; }
    public double BarHeight { get; set; }
    public double CurveDotTop { get; set; }
    public string TooltipText => $"{Label}: {Lessons} bài · {Hours:0.#} giờ học";
}

public class SkillStatItem
{
    public string Name { get; set; } = string.Empty;
    public int Percent { get; set; }
    public string PercentText => $"{Percent}%";
    public Brush ColorBrush { get; set; } = Brushes.Transparent;
    public Brush SoftBgBrush { get; set; } = Brushes.Transparent;
    public Geometry? DonutArcGeometry { get; set; }
}

public class AchievementStatItem
{
    public string Title { get; set; } = string.Empty;
    public string Subtitle { get; set; } = string.Empty;
    public bool IsUnlocked { get; set; }
    public string IconKind { get; set; } = "Star";
    public string IconPathData { get; set; } = string.Empty;
    public Brush CardBgBrush { get; set; } = Brushes.Transparent;
    public Brush MedalOuterBrush { get; set; } = Brushes.Transparent;
    public Brush MedalInnerBrush { get; set; } = Brushes.Transparent;
    public Brush MedalIconBrush { get; set; } = Brushes.Transparent;
    public double ItemOpacity => IsUnlocked ? 1.0 : 0.72;
}

public class RecentActivityItem
{
    public string Title { get; set; } = string.Empty;
    public string TimeText { get; set; } = string.Empty;
}

public class StatisticsViewModel : ViewModelBase
{
    private readonly IDatabaseService _databaseService;
    private readonly IHskService _hskService;
    private readonly User? _currentUser;
    private readonly Action _onOpenSkillDetails;

    private string _selectedPeriod = "7 ngày";
    private bool _showAllAchievements;
    private bool _showAllActivities;
    private int _overallSkillPercent = 78;
    private Geometry _hoursCurveGeometry = Geometry.Empty;
    private int _yTick1 = 5;
    private int _yTick2 = 10;
    private int _yTick3 = 15;
    private int _yTick4 = 20;

    private int _dbQuizCount;
    private double _dbAverageScore;
    private int _dbMasteredWords;
    private readonly List<RecentActivityItem> _dbActivities = new();

    public StatisticsViewModel(
        IDatabaseService databaseService,
        IHskService hskService,
        User? currentUser,
        Action onOpenSkillDetails)
    {
        _databaseService = databaseService;
        _hskService = hskService;
        _currentUser = currentUser;
        _onOpenSkillDetails = onOpenSkillDetails;

        SelectPeriodCommand = new RelayCommand(param =>
        {
            if (param is string p && !string.IsNullOrWhiteSpace(p))
            {
                SelectedPeriod = p;
            }
        });

        ToggleAchievementsCommand = new RelayCommand(() => ShowAllAchievements = !ShowAllAchievements);
        ToggleActivitiesCommand = new RelayCommand(() => ShowAllActivities = !ShowAllActivities);
        OpenSkillDetailsCommand = new RelayCommand(() => _onOpenSkillDetails());

        BuildOverviewCards();
        BuildChartData();
        BuildSkills();
        BuildAchievements();
        BuildActivities();
    }

    public string[] Periods { get; } = { "7 ngày", "30 ngày", "3 tháng", "Tất cả" };

    public ObservableCollection<StatOverviewCardItem> OverviewCards { get; } = new();
    public ObservableCollection<ChartBarPoint> ChartPoints { get; } = new();
    public ObservableCollection<SkillStatItem> SkillStats { get; } = new();
    public ObservableCollection<AchievementStatItem> VisibleAchievements { get; } = new();
    public ObservableCollection<RecentActivityItem> VisibleActivities { get; } = new();

    public string SelectedPeriod
    {
        get => _selectedPeriod;
        set
        {
            if (SetProperty(ref _selectedPeriod, value))
            {
                BuildChartData();
            }
        }
    }

    public bool ShowAllAchievements
    {
        get => _showAllAchievements;
        set
        {
            if (SetProperty(ref _showAllAchievements, value))
            {
                OnPropertyChanged(nameof(AchievementsToggleText));
                BuildAchievements();
            }
        }
    }

    public string AchievementsToggleText => ShowAllAchievements ? "Thu gọn" : "Xem tất cả";

    public bool ShowAllActivities
    {
        get => _showAllActivities;
        set
        {
            if (SetProperty(ref _showAllActivities, value))
            {
                OnPropertyChanged(nameof(ActivitiesToggleText));
                BuildActivities();
            }
        }
    }

    public string ActivitiesToggleText => ShowAllActivities ? "Thu gọn" : "Xem thêm";

    public int OverallSkillPercent
    {
        get => _overallSkillPercent;
        set
        {
            if (SetProperty(ref _overallSkillPercent, value))
            {
                OnPropertyChanged(nameof(OverallSkillText));
            }
        }
    }

    public string OverallSkillText => $"{OverallSkillPercent}%";

    public Geometry HoursCurveGeometry
    {
        get => _hoursCurveGeometry;
        set => SetProperty(ref _hoursCurveGeometry, value);
    }

    public int YTick1 { get => _yTick1; set => SetProperty(ref _yTick1, value); }
    public int YTick2 { get => _yTick2; set => SetProperty(ref _yTick2, value); }
    public int YTick3 { get => _yTick3; set => SetProperty(ref _yTick3, value); }
    public int YTick4 { get => _yTick4; set => SetProperty(ref _yTick4, value); }

    public int ChartColumnsCount => Math.Max(1, ChartPoints.Count);

    public ICommand SelectPeriodCommand { get; }
    public ICommand ToggleAchievementsCommand { get; }
    public ICommand ToggleActivitiesCommand { get; }
    public ICommand OpenSkillDetailsCommand { get; }

    public async Task InitializeAsync()
    {
        try
        {
            _dbMasteredWords = await _hskService.GetLearnedCountByLevelAsync("ALL");

            await using var conn = new SqlConnection(_databaseService.ConnectionString);
            await conn.OpenAsync();

            const string countSql = "SELECT COUNT(*), ISNULL(AVG(ScorePercentage), 0) FROM QuizHistory";
            await using (var cmd = new SqlCommand(countSql, conn))
            await using (var reader = await cmd.ExecuteReaderAsync())
            {
                if (await reader.ReadAsync())
                {
                    _dbQuizCount = reader.GetInt32(0);
                    _dbAverageScore = reader.GetDouble(1);
                }
            }

            const string recentSql = @"
                SELECT TOP 5 TotalQuestions, CorrectCount, ScorePercentage, CompletedAt
                FROM QuizHistory
                ORDER BY CompletedAt DESC";
            await using (var cmd = new SqlCommand(recentSql, conn))
            await using (var reader = await cmd.ExecuteReaderAsync())
            {
                _dbActivities.Clear();
                while (await reader.ReadAsync())
                {
                    int totalQ = reader.GetInt32(0);
                    int correct = reader.GetInt32(1);
                    double pct = reader.GetDouble(2);
                    DateTime when = reader.GetDateTime(3);
                    _dbActivities.Add(new RecentActivityItem
                    {
                        Title = $"Bạn đạt {Math.Round(pct)}% ({correct}/{totalQ} câu) trong bài kiểm tra HSK",
                        TimeText = FormatRelativeTime(when)
                    });
                }
            }

            BuildOverviewCards();
            BuildSkills();
            BuildAchievements();
            BuildActivities();
        }
        catch
        {
            // Keep baseline statistics if database is offline
        }
    }

    private void BuildOverviewCards()
    {
        OverviewCards.Clear();

        int streak = _currentUser?.StreakDays > 0 ? _currentUser.StreakDays : 12;
        int baseLessons = 128 + _dbQuizCount;
        double studyHours = 18.5 + (_dbQuizCount * 0.25);
        int xp = 2560 + (_dbQuizCount * 50) + (_dbMasteredWords > 0 ? Math.Min(400, _dbMasteredWords) : 0);

        OverviewCards.Add(new StatOverviewCardItem
        {
            Title = "Chuỗi ngày học",
            Value = $"{streak} ngày",
            ChangeText = "↑ +2",
            Description = "Cố gắng tiếp tục nhé!",
            IconPathData = "M 8,2 V 6 M 16,2 V 6 M 3,10 H 21 M 5,4 H 19 A 2,2 0 0 1 21,6 V 20 A 2,2 0 0 1 19,22 H 5 A 2,2 0 0 1 3,20 V 6 A 2,2 0 0 1 5,4 Z M 9,14 H 15 M 9,18 H 13",
            CardBackgroundBrush = CreateGradient("#EAF9ED", "#F4FFF2"),
            CardBorderBrush = CreateBrush("#CCE9D0"),
            CircleBrush = CreateBrush("#168A57")
        });

        OverviewCards.Add(new StatOverviewCardItem
        {
            Title = "Tổng bài đã hoàn thành",
            Value = $"{baseLessons} bài",
            ChangeText = "↑ +12",
            Description = "Học tập chăm chỉ hơn!",
            IconPathData = "M 20,6 L 9,17 L 4,12",
            CardBackgroundBrush = CreateGradient("#EAF3FF", "#F4F8FF"),
            CardBorderBrush = CreateBrush("#C9DDFA"),
            CircleBrush = CreateBrush("#438DF0")
        });

        OverviewCards.Add(new StatOverviewCardItem
        {
            Title = "Thời gian học",
            Value = $"{studyHours:0.0} giờ".Replace('.', ','),
            ChangeText = "↑ +2,3h",
            Description = "Mỗi ngày tiến bộ!",
            IconPathData = "M 12,2 A 10,10 0 1,0 22,12 A 10,10 0 1,0 12,2 Z M 12,6 V 12 L 16,14",
            CardBackgroundBrush = CreateGradient("#FFF0DF", "#FFF8EE"),
            CardBorderBrush = CreateBrush("#FFDFBD"),
            CircleBrush = CreateBrush("#F39234")
        });

        OverviewCards.Add(new StatOverviewCardItem
        {
            Title = "Điểm kinh nghiệm",
            Value = $"{xp:N0} XP".Replace(',', '.'),
            ChangeText = "↑ +320",
            Description = "Gần đạt cấp tiếp theo!",
            IconPathData = "M 12,2 L 15.09,8.26 L 22,9.27 L 17,14.14 L 18.18,21.02 L 12,17.77 L 5.82,21.02 L 7,14.14 L 2,9.27 L 8.91,8.26 Z",
            CardBackgroundBrush = CreateGradient("#F4EAFF", "#FBF5FF"),
            CardBorderBrush = CreateBrush("#E4D3F8"),
            CircleBrush = CreateBrush("#9258D5")
        });

        OverviewCards.Add(new StatOverviewCardItem
        {
            Title = "Xếp hạng hiện tại",
            Value = "Top 15%",
            ChangeText = string.Empty,
            ShowCrown = true,
            Description = "Bạn thật tuyệt vời!",
            IconPathData = "M 6,9 H 4.5 A 2.5,2.5 0 0 1 4.5,4 H 6 M 18,9 H 19.5 A 2.5,2.5 0 0 0 19.5,4 H 18 M 4,22 H 20 M 10,14.66 V 17 C 10,17.55 9.53,17.98 9.03,18.21 C 7.85,18.75 7,20.24 7,22 M 14,14.66 V 17 C 14,17.55 14.47,17.98 14.97,18.21 C 16.15,18.75 17,20.24 17,22 M 18,2 H 6 V 9 A 6,6 0 0 0 18,9 Z",
            CardBackgroundBrush = CreateGradient("#E4F8F8", "#F3FFFF"),
            CardBorderBrush = CreateBrush("#C5EAEA"),
            CircleBrush = CreateBrush("#159E9C")
        });
    }

    private void BuildChartData()
    {
        ChartPoints.Clear();

        List<(string Label, int Lessons, double Hours)> raw = SelectedPeriod switch
        {
            "30 ngày" => new()
            {
                ("Tuần 1", 35, 7.0),
                ("Tuần 2", 42, 8.8),
                ("Tuần 3", 38, 7.9),
                ("Tuần 4", 50, 10.6)
            },
            "3 tháng" => new()
            {
                ("Tháng 1", 85, 18.0),
                ("Tháng 2", 110, 23.0),
                ("Tháng 3", 128, 27.0)
            },
            "Tất cả" => new()
            {
                ("Quý 1", 85, 18.0),
                ("Quý 2", 110, 23.0),
                ("Quý 3", 128, 27.0),
                ("Quý 4", 140, 30.0)
            },
            _ => new()
            {
                ("T2", 8, 1.5),
                ("T3", 10, 2.0),
                ("T4", 12, 2.5),
                ("T5", 9, 1.8),
                ("T6", 14, 3.0),
                ("T7", 16, 3.5),
                ("CN", 12, 2.5)
            }
        };

        int maxLessons = raw.Max(x => x.Lessons);
        int axisMax = maxLessons <= 20 ? 20 : maxLessons <= 60 ? 60 : 160;
        YTick4 = axisMax;
        YTick3 = (int)Math.Round(axisMax * 0.75);
        YTick2 = (int)Math.Round(axisMax * 0.50);
        YTick1 = (int)Math.Round(axisMax * 0.25);

        double maxHours = raw.Max(x => x.Hours);
        double hoursAxisMax = maxHours <= 4.0 ? 4.0 : Math.Ceiling(maxHours * 1.2);
        const double plotHeight = 174.0;

        var curvePositions = new List<Point>();
        int count = raw.Count;
        const double canvasWidth = 700.0;

        for (int i = 0; i < count; i++)
        {
            var (label, lessons, hours) = raw[i];
            double barHeight = Math.Max(14, (lessons / (double)axisMax) * 150.0);

            // Place the hours trend dot cleanly slightly above the bar peak for visual clarity
            double hourRatio = Math.Clamp(hours / hoursAxisMax, 0.14, 0.90);
            double dotY = (1.0 - hourRatio) * (plotHeight - 24.0) + 12.0;

            ChartPoints.Add(new ChartBarPoint
            {
                Label = label,
                Lessons = lessons,
                Hours = hours,
                BarHeight = barHeight,
                CurveDotTop = dotY - 5.0
            });

            double x = (i + 0.5) * (canvasWidth / count);
            curvePositions.Add(new Point(x, dotY));
        }

        HoursCurveGeometry = BuildSmoothCurve(curvePositions);
        OnPropertyChanged(nameof(ChartColumnsCount));
    }

    private static Geometry BuildSmoothCurve(List<Point> points)
    {
        if (points.Count == 0) return Geometry.Empty;

        var figure = new PathFigure { StartPoint = points[0], IsClosed = false };
        if (points.Count == 1)
        {
            figure.Segments.Add(new LineSegment(points[0], true));
        }
        else
        {
            for (int i = 0; i < points.Count - 1; i++)
            {
                Point p0 = points[i];
                Point p1 = points[i + 1];
                double midX = (p0.X + p1.X) / 2.0;
                figure.Segments.Add(new BezierSegment(
                    new Point(midX, p0.Y),
                    new Point(midX, p1.Y),
                    p1,
                    true));
            }
        }

        var geometry = new PathGeometry();
        geometry.Figures.Add(figure);
        geometry.Freeze();
        return geometry;
    }

    private void BuildSkills()
    {
        SkillStats.Clear();

        int vocabPct = _dbMasteredWords > 0 ? Math.Clamp(75 + (_dbMasteredWords / 50), 75, 96) : 90;
        int listeningPct = _dbAverageScore > 0 ? Math.Clamp((int)Math.Round(_dbAverageScore), 65, 95) : 75;
        int readingPct = 80;
        int writingPct = 70;
        int speakingPct = 85;

        var items = new List<(string Name, int Pct, string Hex, string SoftHex)>
        {
            ("Từ vựng", vocabPct, "#F16D78", "#FFF0F2"),
            ("Nghe", listeningPct, "#4598F5", "#EFF6FF"),
            ("Đọc hiểu", readingPct, "#52B987", "#EFFAF3"),
            ("Viết", writingPct, "#FFA43E", "#FFF5EB"),
            ("Nói", speakingPct, "#9B65DF", "#F5EEFF")
        };

        OverallSkillPercent = 78;

        double total = items.Sum(x => x.Pct);
        double currentAngle = -90.0;
        const double center = 82.0;
        const double radius = 60.0;

        foreach (var (name, pct, hex, softHex) in items)
        {
            double sweep = total > 0 ? (pct / total) * 360.0 : 72.0;
            // Small 2.5 degree visual gap between donut slices
            double startDeg = currentAngle + 1.25;
            double endDeg = currentAngle + sweep - 1.25;

            var arc = BuildDonutArc(center, center, radius, startDeg, endDeg);
            currentAngle += sweep;

            SkillStats.Add(new SkillStatItem
            {
                Name = name,
                Percent = pct,
                ColorBrush = CreateBrush(hex),
                SoftBgBrush = CreateBrush(softHex),
                DonutArcGeometry = arc
            });
        }
    }

    private static Geometry BuildDonutArc(double cx, double cy, double r, double startDeg, double endDeg)
    {
        double sweep = endDeg - startDeg;
        if (sweep <= 0.5) return Geometry.Empty;

        double startRad = startDeg * Math.PI / 180.0;
        double endRad = endDeg * Math.PI / 180.0;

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

    private void BuildAchievements()
    {
        VisibleAchievements.Clear();

        var all = new List<AchievementStatItem>
        {
            new()
            {
                Title = "Học 7 ngày",
                Subtitle = "liên tiếp",
                IsUnlocked = true,
                IconKind = "Star",
                IconPathData = "M 12,2 L 15.09,8.26 L 22,9.27 L 17,14.14 L 18.18,21.02 L 12,17.77 L 5.82,21.02 L 7,14.14 L 2,9.27 L 8.91,8.26 Z",
                CardBgBrush = CreateBrush("#FFF8E9"),
                MedalOuterBrush = CreateBrush("#FDE68A"),
                MedalInnerBrush = CreateGradient("#FBBF24", "#F59E0B"),
                MedalIconBrush = CreateBrush("#FFFFFF")
            },
            new()
            {
                Title = "Hoàn thành",
                Subtitle = "100 bài học",
                IsUnlocked = true,
                IconKind = "Book",
                IconPathData = "M 2,3 H 8 A 4,4 0 0 1 12,7 V 21 A 3,3 0 0 0 9,18 H 2 Z M 22,3 H 16 A 4,4 0 0 0 12,7 V 21 A 3,3 0 0 1 15,18 H 22 Z",
                CardBgBrush = CreateBrush("#F0F4FA"),
                MedalOuterBrush = CreateBrush("#D6E0EE"),
                MedalInnerBrush = CreateGradient("#CBD5E1", "#94A3B8"),
                MedalIconBrush = CreateBrush("#FFFFFF")
            },
            new()
            {
                Title = "Đạt 2.000 XP",
                Subtitle = "kinh nghiệm",
                IsUnlocked = true,
                IconKind = "Crown",
                IconPathData = "M 11.562,3.266 A 0.5,0.5 0 0 1 12.438,3.266 L 15.662,9.104 A 1,1 0 0 0 17.163,9.439 L 21.196,6.382 A 0.5,0.5 0 0 1 21.99,6.88 L 20.123,17.177 A 2,2 0 0 1 18.155,18.818 H 5.845 A 2,2 0 0 1 3.877,17.177 L 2.01,6.88 A 0.5,0.5 0 0 1 2.804,6.382 L 6.837,9.439 A 1,1 0 0 0 8.338,9.104 Z M 5,21 H 19",
                CardBgBrush = CreateBrush("#FFF1E7"),
                MedalOuterBrush = CreateBrush("#F8C9A6"),
                MedalInnerBrush = CreateGradient("#EA8C4F", "#C86428"),
                MedalIconBrush = CreateBrush("#FFFFFF")
            },
            new()
            {
                Title = "Tham gia",
                Subtitle = "Đấu trường HSK",
                IsUnlocked = true,
                IconKind = "Panda",
                IconPathData = "M 14.5,17.5 L 3,6 V 3 H 6 L 17.5,14.5 M 13,19 L 19,13 M 16,16 L 20,20 M 19,21 L 21,19 M 14.5,6.5 L 18,3 H 21 V 6 L 17.5,9.5",
                CardBgBrush = CreateBrush("#F4EDFF"),
                MedalOuterBrush = CreateBrush("#DDD0FA"),
                MedalInnerBrush = CreateGradient("#9B6AE8", "#7444C8"),
                MedalIconBrush = CreateBrush("#FFFFFF")
            },
            new()
            {
                Title = "Khám phá",
                Subtitle = "Từ điển",
                IsUnlocked = false,
                IconKind = "Lock",
                IconPathData = "M 7,11 V 7 A 5,5 0 0 1 17,7 V 11 M 5,11 H 19 A 2,2 0 0 1 21,13 V 20 A 2,2 0 0 1 19,22 H 5 A 2,2 0 0 1 3,20 V 13 A 2,2 0 0 1 5,11 Z",
                CardBgBrush = CreateBrush("#F2F2F0"),
                MedalOuterBrush = CreateBrush("#DFDFDC"),
                MedalInnerBrush = CreateGradient("#C7C7C3", "#A9A9A4"),
                MedalIconBrush = CreateBrush("#FFFFFF")
            }
        };

        if (ShowAllAchievements)
        {
            all.Add(new AchievementStatItem
            {
                Title = "Chuỗi học tập",
                Subtitle = "30 ngày",
                IsUnlocked = false,
                IconKind = "Flame",
                IconPathData = "M 8.5,14.5 A 2.5,2.5 0 0 0 11,12 C 11,10.62 10.5,9.5 10,8 C 12.2,9 14,11 14,13.5 C 14,15.71 12.21,17.5 10,17.5 C 7.79,17.5 6,15.71 6,13.5 C 6,11.8 6.8,10.2 8,9 C 8,10.5 8.5,12.5 8.5,14.5 Z M 12,2 C 12,2 5,8.5 5,14 C 5,17.87 8.13,21 12,21 C 15.87,21 19,17.87 19,14 C 19,8.5 12,2 12,2 Z",
                CardBgBrush = CreateBrush("#F2F2F0"),
                MedalOuterBrush = CreateBrush("#DFDFDC"),
                MedalInnerBrush = CreateGradient("#C7C7C3", "#A9A9A4"),
                MedalIconBrush = CreateBrush("#FFFFFF")
            });
        }

        foreach (var item in all)
        {
            VisibleAchievements.Add(item);
        }
    }

    private void BuildActivities()
    {
        VisibleActivities.Clear();

        var list = new List<RecentActivityItem>();
        if (_dbActivities.Count > 0)
        {
            list.AddRange(_dbActivities);
        }
        else
        {
            list.Add(new RecentActivityItem { Title = "Bạn đã hoàn thành bài luyện từ vựng", TimeText = "2 giờ trước" });
            list.Add(new RecentActivityItem { Title = "Bạn đạt 85% trong bài luyện nghe", TimeText = "1 ngày trước" });
            list.Add(new RecentActivityItem { Title = "Bạn nhận được 50 XP từ luyện tập", TimeText = "1 ngày trước" });
        }

        if (ShowAllActivities)
        {
            list.Add(new RecentActivityItem { Title = "Bạn hoàn thành bài đọc hiểu HSK 1", TimeText = "2 ngày trước" });
            list.Add(new RecentActivityItem { Title = "Bạn hoàn thành luyện gõ 10 từ mới", TimeText = "3 ngày trước" });
        }

        int takeCount = ShowAllActivities ? list.Count : Math.Min(3, list.Count);
        for (int i = 0; i < takeCount; i++)
        {
            VisibleActivities.Add(list[i]);
        }
    }

    private static string FormatRelativeTime(DateTime dateTime)
    {
        var diff = DateTime.Now - dateTime;
        if (diff.TotalMinutes < 60) return $"{Math.Max(1, (int)diff.TotalMinutes)} phút trước";
        if (diff.TotalHours < 24) return $"{(int)diff.TotalHours} giờ trước";
        return $"{Math.Max(1, (int)diff.TotalDays)} ngày trước";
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
            EndPoint = new Point(1, 1)
        };
        brush.GradientStops.Add(new GradientStop(ParseColor(startHex), 0.0));
        brush.GradientStops.Add(new GradientStop(ParseColor(endHex), 1.0));
        brush.Freeze();
        return brush;
    }
}
