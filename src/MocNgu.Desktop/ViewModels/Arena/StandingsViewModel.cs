using QuizApp.Services;

namespace QuizApp.ViewModels;

public abstract class StandingsViewModel : ViewModelBase
{
    internal LearningProgressStore? ProgressStore { get; init; }
    public string[] LeaderboardPeriods { get; } = ["Tuần này", "Tháng này", "Tất cả"];
    private string _period = "Tuần này";
    private int _request;
    public string SelectedLeaderboardPeriod
    {
        get => _period;
        set { if (SetProperty(ref _period, value)) _ = RefreshStandingsAsync(); }
    }
    public IReadOnlyList<QuizStanding> LeaderboardEntries { get; private set; } = [];
    public string RankingStatus { get; private set; } = "Chưa có kết quả.";
    public string CurrentRankText => Me is { } me ? "#" + me.Rank : "—";
    public string WinRateText => Me?.Accuracy ?? "—";
    public int MatchesPlayed => Me?.Attempts ?? 0;
    public long Points => Me?.Points ?? 0;
    private QuizStanding? Me => LeaderboardEntries.FirstOrDefault(r => r.IsMe);
    public bool IsWeekTabActive => _period == "Tuần này";
    public bool IsMonthTabActive => _period == "Tháng này";
    public bool IsAllTabActive => _period == "Tất cả";

    internal async Task RefreshStandingsAsync()
    {
        int request = ++_request;
        LeaderboardEntries = [];
        RankingStatus = "Đang tải kết quả…";
        OnPropertyChanged(string.Empty);
        try
        {
            var rows = ProgressStore == null ? [] : await ProgressStore.StandingsAsync(_period);
            if (request != _request) return;
            LeaderboardEntries = rows;
            RankingStatus = rows.Count == 0 ? "Chưa có bài trắc nghiệm trong kỳ này." : "Mỗi câu đúng trong bài trắc nghiệm được 1 điểm.";
        }
        catch (Exception ex)
        {
            if (request != _request) return;
            System.Diagnostics.Debug.WriteLine(ex.GetType().Name);
            RankingStatus = "Chưa tải được bảng điểm.";
        }
        OnPropertyChanged(string.Empty);
    }
}
