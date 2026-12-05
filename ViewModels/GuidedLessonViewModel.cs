using System.IO;
using System.Text;
using System.Windows.Input;
using QuizApp.Models;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public sealed class GuidedLessonViewModel : ViewModelBase
{
    private readonly ChineseVocabulary[] _words;
    private readonly string? _path;
    private readonly Action<ChineseVocabulary, bool, bool, bool>? _onAnswer;
    private readonly Action<string>? _onCompleted;
    private GuidedLessonSession _session;
    private bool _isReview;
    private readonly ChineseAudioService _audio = ChineseAudioService.Instance;
    private readonly Dictionary<ChineseVocabulary, VocabularyIllustration?> _images = new();
    private string _answer = "";
    private bool _answered;
    private bool _correct;
    private string _storageStatus = "";

    public GuidedLessonViewModel(LessonRow lesson, int? userId, Action back, Action<ChineseVocabulary, bool> speaking, Action browse,
        Action<ChineseVocabulary, bool, bool, bool>? onAnswer = null, Action<string>? onCompleted = null)
    {
        Title = lesson.Title;
        _words = lesson.Words;
        _onAnswer = onAnswer;
        _onCompleted = onCompleted;
        _path = userId is > 0 ? GuidedLessonSession.PathFor(userId.Value, _words) : null;
        _session = _path is null ? GuidedLessonSession.Create(_words.Length) : GuidedLessonSession.Load(_path, _words.Length);
        BackCommand = new RelayCommand(back);
        BrowseCommand = new RelayCommand(browse);
        PlayCommand = new RelayCommand(async () => await PlayAsync(), () => Word is not null);
        PlaySlowCommand = new RelayCommand(async () => await PlayAsync(ChineseAudioService.SlowRate), () => Word is not null);
        PlayExampleCommand = new RelayCommand(async () =>
        {
            if (!SoundService.Instance.IsMuted && Word?.ExampleHanzi is { Length: > 0 } example)
                await _audio.PlayAsync(example);
        });
        SpeakCommand = new RelayCommand(mode => { if (Word is { } word) speaking(word, Equals(mode, "Sentence")); });
        ReviewCommand = new RelayCommand(() =>
        {
            _isReview = true;
            string? reviewPath = _path + ".review";
            var review = _path is not null && File.Exists(reviewPath) ? GuidedLessonSession.Load(reviewPath, _words.Length) : null;
            if (review is { Exercise: not LessonExercise.Finished })
                _session = review;
            else
            {
                var weakWords = _session.Words.Select(word => word.NeedsReview).ToArray();
                _session = GuidedLessonSession.Create(_words.Length);
                if (weakWords.Contains(true))
                {
                    for (int i = 0; i < weakWords.Length; i++)
                        if (!weakWords[i])
                            _session.Words[i] = new LessonWordProgress { Seen = true, Correct = 2, Attempts = 3, FinalPassed = true };
                    _session.ChooseNext();
                }
            }
            RefreshCard();
        }, () => IsFinished);
        ContinueCommand = new RelayCommand(() => Advance(), () => IsLearn || _answered);
        ConfidentCommand = new RelayCommand(() => Advance(true), () => CanMarkConfident);
        CheckCommand = new RelayCommand(() => Check(Answer), () => IsInput && !_answered && !string.IsNullOrWhiteSpace(Answer));
        SkipAnswerCommand = new RelayCommand(() => Check(string.Empty), () => IsInput && !_answered);
        ChoiceCommand = new RelayCommand(value => { if (value is string answer) Check(answer); }, _ => IsChoice && !_answered);
        RefreshCard();
        RecordCompletion();
    }

    public string Title { get; }
    public ChineseVocabulary? Word => _session.Current < 0 ? null : _words[_session.Current];
    public VocabularyIllustration? Illustration { get; private set; }
    public bool HasIllustration => Illustration is not null;
    public string[] Choices { get; private set; } = [];
    public bool IsLearn => _session.Exercise == LessonExercise.Learn;
    public bool IsFinished => _session.Exercise == LessonExercise.Finished;
    public ListeningVocabulary? Vocabulary { get; private set; }
    public bool IsListen => _session.Exercise == LessonExercise.Listen;
    public bool IsChoice => Choices.Length > 1;
    public bool IsInput => _session.IsQuestion && !IsChoice;
    public bool IsAnswered => _answered;
    public bool HasExample => IsLearn && !string.IsNullOrWhiteSpace(Word?.ExampleHanzi);
    public bool CanMarkConfident => _answered && _correct && _session.Exercise != LessonExercise.Final;
    public string Progress => $"Đã xem {_session.Words.Count(word => word.Seen)}/{_words.Length} từ · Nhớ đúng hai lượt {_session.Words.Count(word => word.Correct >= 2)}/{_words.Length} · Tổng hợp {_session.Words.Count(word => word.FinalPassed)}/{_words.Length}";
    public string ReviewWords => string.Join(" · ", _words.Where((_, i) => _session.Words[i].NeedsReview).Select(word => word.Word));
    public bool HasReviewWords => ReviewWords.Length > 0;
    public string StorageStatus => _storageStatus;
    public string Feedback => !_answered || Word is not { } word ? "" :
        $"{(_correct ? "Đúng." : "Chưa đúng.")} {word.Word} · {word.Pinyin} · {word.Meaning}";
    public string Prompt => _session.Exercise switch
    {
        LessonExercise.Learn => "Học từ mới",
        LessonExercise.Meaning when IsChoice => $"Từ {Word?.Word} có nghĩa gì?",
        LessonExercise.Listen when IsChoice => "Nghe mẫu rồi chọn nghĩa phù hợp.",
        LessonExercise.Listen => "Nghe mẫu rồi nhập chữ Hán.",
        LessonExercise.Final => $"Kiểm tra tổng hợp · Nhập chữ Hán cho “{Word?.Meaning}”",
        LessonExercise.Finished => "Đã hoàn thành bài học",
        _ => $"Nhập chữ Hán cho “{Word?.Meaning}”"
    };
    public string Answer
    {
        get => _answer;
        set { if (SetProperty(ref _answer, value)) CommandManager.InvalidateRequerySuggested(); }
    }

    public ICommand BackCommand { get; }
    public ICommand BrowseCommand { get; }
    public ICommand PlayCommand { get; }
    public ICommand PlaySlowCommand { get; }
    public ICommand PlayExampleCommand { get; }
    public ICommand SpeakCommand { get; }
    public ICommand ContinueCommand { get; }
    public ICommand ConfidentCommand { get; }
    public ICommand CheckCommand { get; }
    public ICommand SkipAnswerCommand { get; }
    public ICommand ChoiceCommand { get; }
    public ICommand ReviewCommand { get; }

    private Task PlayAsync(string? rate = null) =>
        !SoundService.Instance.IsMuted && Word is { } word
            ? _audio.PlayAsync(word.Word, rate: rate, pinyin: word.Pinyin) : Task.CompletedTask;

    private void RefreshCard()
    {
        Illustration = null;
        if (IsLearn && Word is { } word)
        {
            if (!_images.TryGetValue(word, out var image))
                _images[word] = image = VocabularyImages.Load(word);
            Illustration = image;
        }
        Choices = [];
        if (Word is { } target && _session.Exercise is LessonExercise.Meaning or LessonExercise.Listen)
        {
            Choices = _words.Select(item => item.Meaning.Trim()).Where(value => value.Length > 0 && value != target.Meaning.Trim())
                .Distinct(StringComparer.Ordinal).OrderBy(_ => Random.Shared.Next()).Take(3)
                .Append(target.Meaning.Trim()).OrderBy(_ => Random.Shared.Next()).ToArray();
        }
        Vocabulary = IsListen && Word is { } listenWord
            ? ListeningVocabulary.ForWord(listenWord, _words, Choices, _answered) : null;
        OnPropertyChanged(string.Empty);
        CommandManager.InvalidateRequerySuggested();
    }

    private void Check(string value)
    {
        if (_answered || !_session.IsQuestion || Word is not { } word) return;
        _correct = IsChoice ? value == word.Meaning.Trim() : MatchesWord(value, word.Word);
        _answered = true;
        Vocabulary?.Complete();
        OnPropertyChanged(nameof(IsAnswered));
        OnPropertyChanged(nameof(Feedback));
        OnPropertyChanged(nameof(CanMarkConfident));
        CommandManager.InvalidateRequerySuggested();
    }

    internal static bool MatchesWord(string answer, string word)
    {
        static string Normalize(string value) => string.Concat(value.Normalize(NormalizationForm.FormKC).Where(c => !char.IsWhiteSpace(c)));
        var forms = word.Split(['(', '（', '/', '、'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        return forms.Any(form => Normalize(form.TrimEnd(')', '）')) == Normalize(answer));
    }

    private void Advance(bool confident = false)
    {
        if (_answered && Word is { } word)
            _onAnswer?.Invoke(word, _correct, IsListen, _session.Exercise == LessonExercise.Final);
        StopAudio();
        _session.Advance(_correct, confident);
        _answered = _correct = false;
        _answer = "";
        if (_path is not null)
        {
            try
            {
                _session.Save(_isReview ? _path + ".review" : _path);
                _storageStatus = "";
            }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException)
            {
                _storageStatus = "Chưa lưu được tiến độ trên máy.";
            }
        }
        RecordCompletion();
        RefreshCard();
    }

    private void RecordCompletion()
    {
        if (!_isReview && IsFinished && _path is not null && _storageStatus.Length == 0)
            _onCompleted?.Invoke(Path.GetFileNameWithoutExtension(_path));
    }

    public void StopAudio() => _audio.Stop();
}
