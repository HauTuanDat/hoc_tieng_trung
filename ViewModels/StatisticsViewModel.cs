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
    public string TooltipText => $"{Label} · {Lessons} lượt học · {Hours:0.##} giờ làm bài kiểm tra";
}

public class SkillStatItem
{
    public string Name { get; set; } = string.Empty;
    public int Percent { get; set; }
    public string PercentText { get; set; } = "";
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
    private int _overallSkillPercent = -1;
    private Geometry _hoursCurveGeometry = Geometry.Empty;
    private int _yTick1 = 5;
    private int _yTick2 = 10;
    private int _yTick3 = 15;
    private int _yTick4 = 20;

    private int _dbQuizCount;
    private long _dbQuizSeconds;
    private double _dbAverageScore;
    private int _dbMasteredWords;
    private readonly List<RecentActivityItem> _dbActivities = new();
    private sealed record StudyEntry(DateTime CompletedAt, string Skill, int Correct, int Total, int Seconds, bool IsQuiz);
    private readonly List<StudyEntry> _entries = new();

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

    public string OverallSkillText => OverallSkillPercent >= 0 ? $"{OverallSkillPercent}%" : "—";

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
        if (_currentUser is not { Id: > 0 } user) return;
        try
        {
            await using var conn = await new LearningProgressStore(_databaseService, user.Id).OpenAsync();
            const string sql = """
                SELECT CompletedAt, N'Vocabulary' AS Skill, CorrectCount AS Correct, TotalQuestions AS Total,
                    TimeTakenSeconds AS Seconds, CONVERT(bit, 1) AS IsQuiz
                FROM dbo.QuizHistory WHERE UserId = @UserId
                UNION ALL
                SELECT CompletedAt, Skill, Correct, Total, 0, CONVERT(bit, 0)
                FROM dbo.UserStudyEvents WHERE UserId = @UserId
                ORDER BY CompletedAt DESC
                """;
            await using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@UserId", System.Data.SqlDbType.Int).Value = user.Id;
            await using (var reader = await cmd.ExecuteReaderAsync())
            {
                _entries.Clear();
                while (await reader.ReadAsync())
                    _entries.Add(new StudyEntry(reader.GetDateTime(0), reader.GetString(1),
                        reader.IsDBNull(2) ? 0 : reader.GetInt32(2), reader.IsDBNull(3) ? 0 : reader.GetInt32(3),
                        reader.GetInt32(4), reader.GetBoolean(5)));
            }
            _streak = (await new LearningProgressStore(_databaseService, user.Id).GetDailyAsync()).Streak;
            _dbMasteredWords = await _hskService.GetLearnedCountByLevelAsync("ALL");
            var quiz = _entries.Where(entry => entry.IsQuiz).ToArray();
            _dbQuizCount = quiz.Length;
            _dbQuizSeconds = quiz.Sum(entry => (long)entry.Seconds);
            _dbAverageScore = quiz.Length == 0 ? 0 : quiz.Average(entry => entry.Total == 0 ? 0 : 100.0 * entry.Correct / entry.Total);
            _dbActivities.Clear();
            foreach (var entry in _entries.Take(12))
            {
                string label = entry.IsQuiz ? "Trắc nghiệm từ vựng" : entry.Skill switch
                {
                    "Vocabulary" => "Ôn từ vựng",
                    "Listening" => "Luyện nghe",
                    LearningProgressStore.ListeningWithHint => "Luyện nghe có gợi ý",
                    "Typing" => "Luyện gõ",
                    "Sentence" => "Ngữ pháp",
                    "Reading" => "Đọc hiểu",
                    "Handwriting" => "Viết theo nét",
                    "Speaking" => "Luyện nói",
                    _ => "Hoàn thành bài học"
                };
                _dbActivities.Add(new RecentActivityItem
                {
                    Title = entry.Total > 0 ? $"{label} · {entry.Correct}/{entry.Total} đúng" : label,
                    TimeText = FormatRelativeTime(entry.CompletedAt)
                });
            }
            BuildOverviewCards();
            BuildChartData();
            BuildSkills();
            BuildAchievements();
            BuildActivities();
        }
        catch (SqlException)
        {
            VisibleActivities.Clear();
            VisibleActivities.Add(new RecentActivityItem { Title = "Chưa tải được dữ liệu học. Hãy kiểm tra kết nối cơ sở dữ liệu." });
        }
    }

    private int _streak;
    private int StudyStreak() => _streak;


    private void BuildOverviewCards()
    {
        OverviewCards.Clear();

        int streak = StudyStreak();
        int baseLessons = _dbQuizCount;
        double studyHours = _dbQuizSeconds / 3600.0;

        OverviewCards.Add(new StatOverviewCardItem
        {
            Title = "Chuỗi ngày học",
            Value = $"{streak} ngày",
            ChangeText = string.Empty,
            Description = "Cố gắng tiếp tục nhé!",
            IconPathData = "M 8,2 V 6 M 16,2 V 6 M 3,10 H 21 M 5,4 H 19 A 2,2 0 0 1 21,6 V 20 A 2,2 0 0 1 19,22 H 5 A 2,2 0 0 1 3,20 V 6 A 2,2 0 0 1 5,4 Z M 9,14 H 15 M 9,18 H 13",
            CardBackgroundBrush = CreateGradient("#EAF9ED", "#F4FFF2"),
            CardBorderBrush = CreateBrush("#CCE9D0"),
            CircleBrush = CreateBrush("#168A57")
        });

        OverviewCards.Add(new StatOverviewCardItem
        {
            Title = "Bài kiểm tra đã làm",
            Value = $"{baseLessons} bài",
            ChangeText = string.Empty,
            Description = "Học tập chăm chỉ hơn!",
            IconPathData = "M 20,6 L 9,17 L 4,12",
            CardBackgroundBrush = CreateGradient("#EAF3FF", "#F4F8FF"),
            CardBorderBrush = CreateBrush("#C9DDFA"),
            CircleBrush = CreateBrush("#438DF0")
        });

        OverviewCards.Add(new StatOverviewCardItem
        {
            Title = "Thời gian làm bài",
            Value = $"{studyHours:0.0} giờ".Replace('.', ','),
            ChangeText = string.Empty,
            Description = "Mỗi ngày tiến bộ!",
            IconPathData = "M 12,2 A 10,10 0 1,0 22,12 A 10,10 0 1,0 12,2 Z M 12,6 V 12 L 16,14",
            CardBackgroundBrush = CreateGradient("#FFF0DF", "#FFF8EE"),
            CardBorderBrush = CreateBrush("#FFDFBD"),
            CircleBrush = CreateBrush("#F39234")
        });

        OverviewCards.Add(new StatOverviewCardItem
        {
            Title = "Từ vựng đã luyện",
            Value = $"{_dbMasteredWords} từ",
            ChangeText = string.Empty,
            Description = "Gần đạt cấp tiếp theo!",
            IconPathData = "M 12,2 L 15.09,8.26 L 22,9.27 L 17,14.14 L 18.18,21.02 L 12,17.77 L 5.82,21.02 L 7,14.14 L 2,9.27 L 8.91,8.26 Z",
            CardBackgroundBrush = CreateGradient("#F4EAFF", "#FBF5FF"),
            CardBorderBrush = CreateBrush("#E4D3F8"),
            CircleBrush = CreateBrush("#9258D5")
        });

        OverviewCards.Add(new StatOverviewCardItem
        {
            Title = "Điểm kiểm tra trung bình",
            Value = _dbQuizCount > 0 ? $"{_dbAverageScore:0.#}%" : "Chưa có điểm",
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

        var today = DateTime.Today;
        var month = new DateTime(today.Year, today.Month, 1);
        var buckets = SelectedPeriod switch
        {
            "30 ngày" => Enumerable.Range(0, 5).Select(index =>
            {
                var start = today.AddDays(-29 + 7 * index);
                return (Label: start.ToString("dd/MM"), Start: start, End: start.AddDays(7));
            }).ToArray(),
            "3 tháng" => Enumerable.Range(-2, 3).Select(index =>
            {
                var start = month.AddMonths(index);
                return (Label: start.ToString("MM/yyyy"), Start: start, End: start.AddMonths(1));
            }).ToArray(),
            "Tất cả" => _entries.Select(entry => entry.CompletedAt.Year).Append(today.Year).Distinct().Order()
                .Select(year => (Label: year.ToString(), Start: new DateTime(year, 1, 1), End: new DateTime(year + 1, 1, 1))).ToArray(),
            _ => Enumerable.Range(-6, 7).Select(index =>
            {
                var start = today.AddDays(index);
                return (Label: start.ToString("dd/MM"), Start: start, End: start.AddDays(1));
            }).ToArray()
        };
        var raw = buckets.Select(bucket =>
        {
            var entries = _entries.Where(entry => entry.CompletedAt >= bucket.Start && entry.CompletedAt < bucket.End).ToArray();
            return (bucket.Label, Lessons: entries.Length, Hours: entries.Sum(entry => (long)entry.Seconds) / 3600.0);
        }).ToList();


        int maxLessons = raw.Max(x => x.Lessons);
        int axisMax = Math.Max(4, (int)Math.Ceiling(maxLessons / 4.0) * 4);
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
            double barHeight = (lessons / (double)axisMax) * 150.0;

            // Place the hours trend dot cleanly slightly above the bar peak for visual clarity
            double hourRatio = hours / hoursAxisMax;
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

        HoursCurveGeometry = maxHours > 0 && curvePositions.Count > 1 ? BuildSmoothCurve(curvePositions) : Geometry.Empty;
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

        var items = new[]
        {
            (Kind: "Vocabulary", Name: "Từ vựng", Hex: "#F16D78", SoftHex: "#FFF0F2"),
            (Kind: "Listening", Name: "Nghe", Hex: "#4598F5", SoftHex: "#EFF6FF"),
            (Kind: "Typing", Name: "Gõ chữ", Hex: "#FFA43E", SoftHex: "#FFF5EB"),
            (Kind: "Reading", Name: "Đọc hiểu", Hex: "#28796F", SoftHex: "#E1F3EA"),
            (Kind: "Handwriting", Name: "Viết theo nét", Hex: "#AC7135", SoftHex: "#FFF1DA"),
            (Kind: "Sentence", Name: "Ngữ pháp", Hex: "#52B987", SoftHex: "#EFFAF3"),
            (Kind: "Speaking", Name: "Luyện nói", Hex: "#9B65DF", SoftHex: "#F5EEFF")
        }.Select(skill =>
        {
            var entries = _entries.Where(entry => entry.Skill == skill.Kind).ToArray();
            int total = entries.Sum(entry => entry.Total);
            int correct = entries.Sum(entry => entry.Correct);
            int? percent = total == 0 ? null : (int)Math.Round(100.0 * correct / total);
            return (skill.Name, skill.Hex, skill.SoftHex, Percent: percent, Count: entries.Length);
        }).ToArray();

        var measured = _entries.Where(entry => entry.Total > 0 && entry.Skill != LearningProgressStore.ListeningWithHint).ToArray();
        OverallSkillPercent = measured.Length == 0 ? -1 :
            (int)Math.Round(100.0 * measured.Sum(entry => entry.Correct) / measured.Sum(entry => entry.Total));

        double totalPercent = items.Sum(item => item.Percent ?? 0);
        double currentAngle = -90.0;
        const double center = 82.0;
        const double radius = 60.0;

        foreach (var (name, hex, softHex, percent, count) in items)
        {
            double sweep = totalPercent == 0 ? 0 : (percent.GetValueOrDefault() / totalPercent) * 360.0;
            var arc = sweep > 2.5 ? BuildDonutArc(center, center, radius, currentAngle + 1.25, currentAngle + sweep - 1.25) : Geometry.Empty;
            currentAngle += sweep;

            SkillStats.Add(new SkillStatItem
            {
                Name = name,
                Percent = percent.GetValueOrDefault(),
                PercentText = percent is int value ? $"{value}%" : count > 0 ? $"{count} lượt" : "Chưa có dữ liệu",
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
                IsUnlocked = StudyStreak() >= 7,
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
                Subtitle = "bài học đầu tiên",
                IsUnlocked = _entries.Any(entry => entry.Skill == "Lesson"),
                IconKind = "Book",
                IconPathData = "M 2,3 H 8 A 4,4 0 0 1 12,7 V 21 A 3,3 0 0 0 9,18 H 2 Z M 22,3 H 16 A 4,4 0 0 0 12,7 V 21 A 3,3 0 0 1 15,18 H 22 Z",
                CardBgBrush = CreateBrush("#F0F4FA"),
                MedalOuterBrush = CreateBrush("#D6E0EE"),
                MedalInnerBrush = CreateGradient("#CBD5E1", "#94A3B8"),
                MedalIconBrush = CreateBrush("#FFFFFF")
            },
            new()
            {
                Title = "Luyện 25 từ",
                Subtitle = "từ vựng",
                IsUnlocked = _dbMasteredWords >= 25,
                IconKind = "Crown",
                IconPathData = "M 11.562,3.266 A 0.5,0.5 0 0 1 12.438,3.266 L 15.662,9.104 A 1,1 0 0 0 17.163,9.439 L 21.196,6.382 A 0.5,0.5 0 0 1 21.99,6.88 L 20.123,17.177 A 2,2 0 0 1 18.155,18.818 H 5.845 A 2,2 0 0 1 3.877,17.177 L 2.01,6.88 A 0.5,0.5 0 0 1 2.804,6.382 L 6.837,9.439 A 1,1 0 0 0 8.338,9.104 Z M 5,21 H 19",
                CardBgBrush = CreateBrush("#FFF1E7"),
                MedalOuterBrush = CreateBrush("#F8C9A6"),
                MedalInnerBrush = CreateGradient("#EA8C4F", "#C86428"),
                MedalIconBrush = CreateBrush("#FFFFFF")
            },
            new()
            {
                Title = "Làm bài",
                Subtitle = "trắc nghiệm đầu tiên",
                IsUnlocked = _dbQuizCount > 0,
                IconKind = "Panda",
                IconPathData = "M 14.5,17.5 L 3,6 V 3 H 6 L 17.5,14.5 M 13,19 L 19,13 M 16,16 L 20,20 M 19,21 L 21,19 M 14.5,6.5 L 18,3 H 21 V 6 L 17.5,9.5",
                CardBgBrush = CreateBrush("#F4EDFF"),
                MedalOuterBrush = CreateBrush("#DDD0FA"),
                MedalInnerBrush = CreateGradient("#9B6AE8", "#7444C8"),
                MedalIconBrush = CreateBrush("#FFFFFF")
            },
            new()
            {
                Title = "Luyện nghe",
                Subtitle = "trả lời đúng 10 câu",
                IsUnlocked = _entries.Where(entry => entry.Skill == "Listening").Sum(entry => entry.Correct) >= 10,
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
                IsUnlocked = StudyStreak() >= 30,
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
        if (_dbActivities.Count == 0)
            VisibleActivities.Add(new RecentActivityItem { Title = "Chưa có lượt học nào được ghi nhận" });
        foreach (var item in _dbActivities.Take(ShowAllActivities ? _dbActivities.Count : 3))
            VisibleActivities.Add(item);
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
