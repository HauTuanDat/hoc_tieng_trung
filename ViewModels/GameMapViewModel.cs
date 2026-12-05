using System.Windows.Input;
using QuizApp.Models;

namespace QuizApp.ViewModels;

public sealed record ArenaModeItem(string Title, string TagText, string Description, string QuizMode);

public sealed class ArenaHskLevelOption(string level) : ViewModelBase
{
    public string Level => level;
    private bool _selected;
    public bool IsSelected { get => _selected; set => SetProperty(ref _selected, value); }
}

public class GameMapViewModel : StandingsViewModel
{
    public string PlayerName { get; }
    public ArenaHskLevelOption[] AvailableHskLevels { get; } =
        Enumerable.Range(1, 6).Select(i => new ArenaHskLevelOption($"HSK {i}")).ToArray();
    public string SelectedMatchLevel { get; private set; } = "HSK 1";
    public ArenaModeItem? SelectedMode { get; private set; }
    public bool IsModeModalOpen => SelectedMode != null;
    public ICommand SelectLeaderboardPeriodCommand { get; }
    public ICommand OpenModeModalCommand { get; }
    public ICommand CloseModeModalCommand { get; }
    public ICommand SelectMatchLevelCommand { get; }
    public ICommand StartArenaMatchCommand { get; }
    public ICommand BackCommand { get; }

    public GameMapViewModel(Action<string,string> start, Action back, User? user = null)
    {
        PlayerName = user?.FullName ?? "Người học";
        SelectLevel(AvailableHskLevels.FirstOrDefault(x => x.Level == user?.CurrentLevel) ?? AvailableHskLevels[0]);
        BackCommand = new RelayCommand(back);
        SelectLeaderboardPeriodCommand = new RelayCommand(value => SelectedLeaderboardPeriod = value as string ?? "Tuần này");
        SelectMatchLevelCommand = new RelayCommand(value => { if (value is ArenaHskLevelOption item) SelectLevel(item); });
        OpenModeModalCommand = new RelayCommand(value => SetMode((value as string) switch
        {
            "quick" => new("Nhận diện chữ Hán", "CHỮ HÁN", "Nhìn chữ Hán và chọn nghĩa tiếng Việt.", "HanziToMeaning"),
            "tournament" => new("Tìm chữ Hán", "TỪ VỰNG", "Chọn chữ Hán phù hợp với nghĩa tiếng Việt.", "MeaningToHanzi"),
            "special" => new("Đọc Pinyin", "PHIÊN ÂM", "Đọc phiên âm và chọn nghĩa tiếng Việt.", "PinyinToMeaning"),
            _ => null
        }));
        CloseModeModalCommand = new RelayCommand(() => SetMode(null));
        StartArenaMatchCommand = new RelayCommand(() =>
        {
            if (SelectedMode is not { } mode) return;
            SetMode(null);
            start(SelectedMatchLevel, mode.QuizMode);
        });
    }

    private void SelectLevel(ArenaHskLevelOption item)
    {
        foreach (var option in AvailableHskLevels) option.IsSelected = option == item;
        SelectedMatchLevel = item.Level;
        OnPropertyChanged(nameof(SelectedMatchLevel));
    }

    private void SetMode(ArenaModeItem? mode)
    {
        SelectedMode = mode;
        OnPropertyChanged(nameof(SelectedMode));
        OnPropertyChanged(nameof(IsModeModalOpen));
    }
}