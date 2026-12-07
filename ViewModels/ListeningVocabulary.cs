using System.Windows.Input;
using QuizApp.Models;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public sealed record ListeningTerm(string Hanzi, string Pinyin, string Meaning)
{
    internal static ListeningTerm From(ChineseVocabulary word) => new(word.Word, word.Pinyin, word.Meaning);
}

public sealed class ListeningVocabulary : ViewModelBase
{
    public ListeningTerm Target { get; }
    public ListeningTerm[] Terms { get; }
    public bool Revealed { get; private set; }
    internal bool UsedHint { get; private set; }
    public bool Answered { get; private set; }
    public bool Expanded { get; set; }
    public bool ShowHint => Revealed && !Answered;
    public bool CanHint => !Answered;
    public string ToggleLabel => Revealed ? "Ẩn gợi ý" : "Xem chữ Hán và Pinyin";
    public string Status { get; private set; } = "";
    public ICommand Toggle { get; }
    public ICommand Play { get; }

    internal ListeningVocabulary(ListeningTerm target, IEnumerable<ListeningTerm> terms, bool answered = false)
    {
        Target = target;
        Terms = terms.Distinct().ToArray();
        Answered = answered;
        Toggle = new RelayCommand(() =>
        {
            Revealed = !Revealed;
            UsedHint |= Revealed;
            OnPropertyChanged(string.Empty);
            CommandManager.InvalidateRequerySuggested();
        }, () => CanHint);
        Play = new RelayCommand(async value =>
        {
            if (value is not ListeningTerm term || !Answered) return;
            var sound = ChineseAudioService.Instance;
            string? file = FamilyLessonContent.ReferenceAudio(FindWord?.Invoke(term));
            bool played = !SoundService.Instance.IsMuted && (file != null && sound.TryPlayReference(file)
                || await sound.TryPlayAsync(term.Hanzi, pinyin: term.Pinyin));
            Status = played ? "" : "Chưa phát được từ này. Hãy kiểm tra âm thanh và giọng đọc.";
            OnPropertyChanged(nameof(Status));
        });
    }

    private Func<ListeningTerm, ChineseVocabulary?>? FindWord { get; init; }

    internal static ListeningVocabulary ForWord(ChineseVocabulary target, IEnumerable<ChineseVocabulary> pool,
        IEnumerable<string> choices, bool answered = false)
    {
        var words = pool.Prepend(target).GroupBy(w => w.Meaning.Trim()).ToDictionary(g => g.Key, g => g.First());
        var terms = choices.Select(c => c.Trim()).Where(words.ContainsKey).Select(c => ListeningTerm.From(words[c]));
        return new(ListeningTerm.From(target), terms, answered) { FindWord = t => words.GetValueOrDefault(t.Meaning.Trim()) };
    }

    internal void Complete()
    {
        Answered = true;
        OnPropertyChanged(string.Empty);
    }
}
