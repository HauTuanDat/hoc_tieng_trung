using QuizApp.Models;
using System.Windows.Input;

namespace QuizApp.ViewModels;

public sealed class ListeningPracticeScreen(string? title = null, IReadOnlyList<ChineseVocabulary>? words = null,
    Action? onBack = null) : ViewModelBase
{
    public string? Title { get; } = title;
    public IReadOnlyList<ChineseVocabulary>? Words { get; } = words;
    public ICommand? BackCommand { get; } = onBack is null ? null : new RelayCommand(onBack);
}

public sealed class HandwritingPracticeScreen(Action openTyping) : ViewModelBase
{
    public Action OpenTyping { get; } = openTyping;
}
