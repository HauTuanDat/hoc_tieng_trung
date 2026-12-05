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

public sealed class ArenaPetOption(string id, string name, string role, string badgeColor) : ViewModelBase
{
    public string Id => id;
    public string Name => name;
    public string Role => role;
    public string BadgeColor => badgeColor;
    private bool _selected;
    public bool IsSelected { get => _selected; set => SetProperty(ref _selected, value); }
}

public class GameMapViewModel : StandingsViewModel
{
    public string PlayerName { get; }
    public ArenaHskLevelOption[] AvailableHskLevels { get; } =
        Enumerable.Range(1, 6).Select(i => new ArenaHskLevelOption($"HSK {i}")).ToArray();

    public ArenaPetOption[] AvailablePets { get; } =
    [
        new("Carrot", "Carrot (Thỏ Cà Rốt)", "Nhanh nhẹn • Idle / Attack", "#F97316"),
        new("Dragon", "Dragon (Rồng Lửa)", "Mạnh mẽ • Idle / Attack", "#EF4444"),
        new("Frog", "Frog (Ếch Chiến Binh)", "Linh hoạt • Stand / Attack01", "#22C55E")
    ];

    public string SelectedMatchLevel { get; private set; } = "HSK 1";
    public string SelectedPetId { get; private set; } = "Carrot";
    public string SelectedPetDisplayName => AvailablePets.FirstOrDefault(p => p.Id == SelectedPetId)?.Name ?? "Carrot";

    public ArenaModeItem? SelectedMode { get; private set; }
    public bool IsModeModalOpen => SelectedMode != null;

    private bool _isPetModalOpen;
    public bool IsPetModalOpen
    {
        get => _isPetModalOpen;
        private set => SetProperty(ref _isPetModalOpen, value);
    }

    public ICommand SelectLeaderboardPeriodCommand { get; }
    public ICommand OpenModeModalCommand { get; }
    public ICommand CloseModeModalCommand { get; }
    public ICommand SelectMatchLevelCommand { get; }
    public ICommand StartArenaMatchCommand { get; }
    public ICommand OpenPetModalCommand { get; }
    public ICommand ClosePetModalCommand { get; }
    public ICommand SelectPetCommand { get; }
    public ICommand BackCommand { get; }

    public GameMapViewModel(Action<string, string, string> start, Action back, User? user = null, string? initialPet = null)
    {
        PlayerName = user?.FullName ?? "Người học";
        SelectLevel(AvailableHskLevels.FirstOrDefault(x => x.Level == user?.CurrentLevel) ?? AvailableHskLevels[0]);
        SelectPet(AvailablePets.FirstOrDefault(p => p.Id == initialPet) ?? AvailablePets[0]);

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
        OpenPetModalCommand = new RelayCommand(() => IsPetModalOpen = true);
        ClosePetModalCommand = new RelayCommand(() => IsPetModalOpen = false);
        SelectPetCommand = new RelayCommand(value =>
        {
            if (value is ArenaPetOption pet)
            {
                SelectPet(pet);
                IsPetModalOpen = false;
            }
        });
        StartArenaMatchCommand = new RelayCommand(() =>
        {
            if (SelectedMode is not { } mode) return;
            SetMode(null);
            start(SelectedMatchLevel, mode.QuizMode, SelectedPetId);
        });
    }

    private void SelectLevel(ArenaHskLevelOption item)
    {
        foreach (var option in AvailableHskLevels) option.IsSelected = option == item;
        SelectedMatchLevel = item.Level;
        OnPropertyChanged(nameof(SelectedMatchLevel));
    }

    private void SelectPet(ArenaPetOption pet)
    {
        foreach (var option in AvailablePets) option.IsSelected = option == pet;
        SelectedPetId = pet.Id;
        OnPropertyChanged(nameof(SelectedPetId));
        OnPropertyChanged(nameof(SelectedPetDisplayName));
    }

    private void SetMode(ArenaModeItem? mode)
    {
        SelectedMode = mode;
        OnPropertyChanged(nameof(SelectedMode));
        OnPropertyChanged(nameof(IsModeModalOpen));
    }
}
