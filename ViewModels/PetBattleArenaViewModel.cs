using QuizApp.Services;

namespace QuizApp.ViewModels;

public class PetBattleArenaViewModel : ViewModelBase
{
    private readonly PetBattleBridge _bridge;

    public PetBattleArenaViewModel(PetBattleBridge bridge)
    {
        _bridge = bridge;
    }

    public void Deactivate()
    {
        PetBattlePreloader.Instance.EndMatch(_bridge);
    }
}
