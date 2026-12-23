using QuizApp.Models;
using System.Windows.Input;

namespace QuizApp.ViewModels;

public sealed class ListeningPracticeScreen(string? title = null, IReadOnlyList<ChineseVocabulary>? words = null,
    Action? onBack = null, Action<int, int>? onCompleted = null, string level = "HSK 1") : ViewModelBase
{
    public string Level { get; } = level;
    public string? Title { get; } = title;
    public IReadOnlyList<ChineseVocabulary>? Words { get; } = words;
    public ICommand? BackCommand { get; } = onBack is null ? null : new RelayCommand(onBack);
    internal Action<int, int>? OnCompleted => onCompleted;
}

public sealed class HandwritingPracticeScreen(Action openTyping, Action<bool>? completed = null) : ViewModelBase
{
    internal Action<bool>? Completed { get; } = completed;
    public Action OpenTyping { get; } = openTyping;
}
