using System.Windows;
using System.Windows.Input;
using QuizApp.Models;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public sealed class LessonVocabularyViewModel : ViewModelBase
{
    private readonly ChineseAudioService _audio = ChineseAudioService.Instance;
    private ChineseVocabulary _selected;
    private int Index => Array.IndexOf(Words, Selected);
    public string Title { get; }
    public ChineseVocabulary[] Words { get; }
    public ChineseVocabulary Selected
    {
        get => _selected;
        set
        {
            if (value is null || !Words.Contains(value) || !SetProperty(ref _selected, value)) return;
            StopAudio();
            OnPropertyChanged(nameof(Position));
            OnPropertyChanged(nameof(PositionPercent));
            Illustration = VocabularyImages.Load(value);
            if (Illustration is null)
                _ = PopulateOnlineIllustrationAsync(value);
            CommandManager.InvalidateRequerySuggested();
        }
    }

    public double PositionPercent => 100.0 * (Index + 1) / Words.Length;
    public string Position => $"{Index + 1}/{Words.Length} từ";
    private VocabularyIllustration? _illustration;
    public VocabularyIllustration? Illustration
    {
        get => _illustration;
        private set => SetProperty(ref _illustration, value);
    }

    public ICommand BackCommand { get; }
    public ICommand PreviousCommand { get; }
    public ICommand NextCommand { get; }
    public ICommand PlayCommand { get; }
    public ICommand PlaySlowCommand { get; }
    public ICommand ListeningCommand { get; }
    public ICommand SpeakingCommand { get; }
    public ICommand QuizCommand { get; }

    public LessonVocabularyViewModel(LessonRow lesson, Action back, Action listening,
        Action<ChineseVocabulary> speaking, Action<ChineseVocabulary> quiz, ChineseVocabulary? initialWord = null)
    {
        Title = lesson.Title;
        Words = lesson.Words;
        _selected = initialWord ?? Words.FirstOrDefault(word => !VocabStudyViewModel.HasPracticed(word)) ?? Words[0];
        Illustration = VocabularyImages.Load(_selected);
        if (Illustration is null)
            _ = PopulateOnlineIllustrationAsync(_selected);
        BackCommand = new RelayCommand(back);
        ListeningCommand = new RelayCommand(listening);
        SpeakingCommand = new RelayCommand(() => speaking(Selected));
        QuizCommand = new RelayCommand(() => quiz(Selected));
        PreviousCommand = new RelayCommand(() => Selected = Words[Index - 1], () => Index > 0);
        NextCommand = new RelayCommand(() => Selected = Words[Index + 1], () => Index + 1 < Words.Length);
        PlayCommand = new RelayCommand(async () => await PlaySelectedAsync());
        PlaySlowCommand = new RelayCommand(async () => await PlaySelectedAsync(ChineseAudioService.SlowRate));
    }

    private async Task PlaySelectedAsync(string? rate = null)
    {
        if (!SoundService.Instance.IsMuted) await _audio.PlayAsync(Selected.Word, rate: rate, pinyin: Selected.Pinyin);
    }

    private async Task PopulateOnlineIllustrationAsync(ChineseVocabulary target)
    {
        var online = await VocabularyImages.LoadCachedOrOnlineAsync(target);
        if (online is not null && ReferenceEquals(_selected, target))
            Illustration = online;
    }

    public void StopAudio() => _audio.Stop();
}
