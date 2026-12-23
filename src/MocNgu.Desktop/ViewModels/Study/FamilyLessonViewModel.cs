using System.Diagnostics;
using System.IO;
using System.Windows.Input;
using QuizApp.Models;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public sealed partial class FamilyLessonViewModel : ViewModelBase
{
    public sealed record AnswerOption(string Text, bool IsCorrect, bool IsWrong)
    {
        public string Label => IsCorrect ? "✓  Đáp án đúng" : IsWrong ? "×  Bạn đã chọn" : "";
    }

    private enum LessonMode { Learn, Review, DeferredSpeech }

    private readonly ChineseVocabulary[] _words;
    private readonly IReadOnlyList<ChineseVocabulary> _recallPool;
    private readonly FamilyLessonSession _session;
    private readonly string? _path;
    private readonly string? _lessonKey;
    private readonly IHskService _hsk;
    private readonly LearningProgressStore? _studyEvents;
    private readonly Action? _progressSaved;
    private readonly ChineseAudioService _audio = ChineseAudioService.Instance;
    private readonly HashSet<int> _deferredThisVisit = [];
    private LessonMode _mode;
    private FamilyCard? _card;
    private FamilyAnswer? _answer;
    public ListeningVocabulary? Vocabulary { get; private set; }
    private bool _playedPrompt;
    private bool _retryingAnswer;
    private bool _preparedForSpeech;
    private bool _speechAssessedOnCard;
    private bool _speechNeedsRetry;
    private string _audioStatus = "";
    private string _storageStatus = "";
    private int _audioRequest;

    internal FamilyLessonViewModel(LessonRow lesson, int? userId, IHskService hsk, Action back, Action browse, bool review,
        LearningProgressStore? studyEvents = null, Action? nextLesson = null, Action? progressSaved = null)
        : this(lesson, hsk, back, browse, review,
            userId is > 0 ? GuidedLessonSession.PathFor(userId.Value, lesson.Words) : null, studyEvents, nextLesson, progressSaved) { }

    internal FamilyLessonViewModel(LessonRow lesson, IHskService hsk, Action back, Action browse, bool review,
        string? legacyPath, LearningProgressStore? studyEvents = null, Action? nextLesson = null, Action? progressSaved = null)
    {
        Title = lesson.Title;
        _hsk = hsk;
        _words = lesson.Words;
        _recallPool = lesson.RecallPool;
        _studyEvents = studyEvents;
        _progressSaved = progressSaved;
        _path = Path.ChangeExtension(legacyPath, ".family.json");
        _lessonKey = Path.GetFileNameWithoutExtension(legacyPath);
        _session = FamilyLessonSession.Load(_path, legacyPath, _words, Today);
        _application = lesson.Application;
        InitializeApplicationCommands();
        _mode = review ? LessonMode.Review : LessonMode.Learn;

        BackCommand = new RelayCommand(back);
        NextLessonCommand = nextLesson is null ? null : new RelayCommand(nextLesson, () => IsLessonSummary);
        BrowseCommand = new RelayCommand(browse);
        PlayCommand = new RelayCommand(async () =>
        {
            if (IsSituation) await PlaySituationAsync();
            else await PlayAsync();
        }, () => IsLearn || IsListening || IsSituation || HasAnswer);
        PlaySlowCommand = new RelayCommand(async () => await PlayAsync(ChineseAudioService.SlowRate), () => IsLearn || IsListening);
        PlayExampleCommand = new RelayCommand(async () => await PlayAsync(example: true), () => HasExample);
        PlayReferenceCommand = new RelayCommand(PlayReference, () => HasReferenceAudio);
        ShowTextCommand = new RelayCommand(() =>
        {
            Vocabulary?.Toggle.Execute(null);
        }, () => IsListening && !HasAnswer);
        AnswerCommand = new RelayCommand(value => Answer(value as string), _ => CanAnswer);
        SkipAnswerCommand = new RelayCommand(() => Answer(null), () => IsRecall && _answer is null);
        RetryAnswerCommand = new RelayCommand(() =>
        {
            StopAudio();
            _retryingAnswer = true;
            _answer = null;
            _playedPrompt = false;
            ResetVocabulary();
            NotifyCard();
        }, () => HasRecallAnswer);
        ContinueCommand = new RelayCommand(Continue, CanContinue);
        DeferSpeechCommand = new RelayCommand(() => AdvanceSpeech(), () => IsSpeech && !SpeechRecorded && Speaking?.IsBusy == false);
        ReviewCommand = new RelayCommand(() => EnterMode(LessonMode.Review), () => HasReviewButton && Speaking?.IsBusy != true);
        PendingSpeechCommand = new RelayCommand(() => EnterMode(LessonMode.DeferredSpeech), () => IsLessonSummary && _session.HasDeferredSpeech);
        ReturnToLessonCommand = new RelayCommand(() => EnterMode(LessonMode.Learn), () => _mode != LessonMode.Learn);
        if (_session.ImportedGuidedProgress) Save();
        OpenNextCard();
        RecordCompletion();
    }

    private static DateOnly Today => DateOnly.FromDateTime(DateTime.Today);

    public string Title { get; }
    public bool IsLearn => _card?.Exercise == FamilyExercise.Learn;
    public bool IsRecall => _card?.Exercise == FamilyExercise.Recall;
    public bool IsListening => _card is { Exercise: FamilyExercise.Recall, Listen: true };
    public bool IsWrittenRecall => IsRecall && !IsListening;
    public bool IsSpeech => _card?.Exercise == FamilyExercise.Speak;
    public bool IsChapterSummary => _card?.Exercise == FamilyExercise.ChapterSummary;
    public bool IsLessonSummary => _card?.Exercise == FamilyExercise.LessonSummary;
    public bool CanOpenNextLesson => IsLessonSummary && NextLessonCommand is not null;
    public ICommand? ChallengeCommand { get; init; }
    public bool CanPlayChallenge => IsLessonSummary && ChallengeCommand is not null;
    public bool IsSummary => IsChapterSummary || IsLessonSummary || _card is null;
    public bool IsSideActivity => _mode != LessonMode.Learn;
    public bool CanAnswer => _answer is null && (IsRecall && (!IsListening || _playedPrompt || Vocabulary?.Revealed == true)
        || IsSituationQuestion && (!ListenFirst || _playedPrompt || _showTranscript));
    public bool HasReviewButton => !IsSideActivity && _session.ReviewsDue(Today) > 0;
    public bool HasPendingSpeech => IsLessonSummary && _session.HasDeferredSpeech;
    public bool CanDeferSpeech => IsSpeech && !SpeechRecorded;
    public bool ShowContinue => IsLearn || _answer is not null || IsChapterSummary || IsSpeech && SpeechRecorded;
    public string AudioStatus => _audioStatus;
    public string StorageStatus => _storageStatus;
    public string ReviewLabel => $"Ôn hôm nay · {_session.ReviewsDue(Today)} mục";
    public ChineseVocabulary? Word => _card is { Index: >= 0 } card
        ? _words[IsSpeech ? _session.Plan.SpeechTargets[card.Index].WordIndex : card.Index] : null;
    private string[] Choices { get; set; } = [];
    public IReadOnlyList<AnswerOption> AnswerOptions => Choices.Select(text => new AnswerOption(text,
        HasAnswer && text == (IsSituation ? SituationCorrect : Word?.Meaning.Trim()),
        _answer is { Correct: false, Skipped: false } && text == _answer.Selected)).ToArray();
    public bool HasAnswer => (IsRecall || IsSituationQuestion) && _answer is not null;
    public bool HasRecallAnswer => IsRecall && HasAnswer;
    public bool ShowsChoices => IsRecall || IsSituationQuestion;
    public bool IsRecallPractice => IsRecall && _retryingAnswer;
    public bool AnswerIsCorrect => _answer?.Correct == true;
    public bool AnswerIsWrong => _answer is { Correct: false, Skipped: false };
    public string AnswerRibbon => IsRecallPractice ? "Luyện lại" : AnswerIsCorrect ? "Chọn đúng" : AnswerIsWrong ? "Chọn sai" : "Ôn lại";
    public string AnswerSymbol => AnswerIsCorrect ? "✓" : AnswerIsWrong ? "×" : "↻";
    public bool[] ChapterSteps => _session.Plan.Chapters.Select((_, index) => index <= _session.Chapter).ToArray();
    public string AnswerHeading => _answer switch
    {
        { Skipped: true } => "Mình ôn lại từ này nhé",
        { Correct: true } => "Chính xác!",
        _ => "Chưa đúng"
    };
    public string AnswerDetails => IsSituation ? SituationExplanation : Word is { } word ? $"{word.Word} · {word.Pinyin} · {word.Meaning}" : "";
    public VocabularyIllustration? Illustration { get; private set; }
    public bool HasIllustration => Illustration is not null;
    private bool UsesWordExample => !string.IsNullOrWhiteSpace(Word?.ExampleHanzi);
    public string? ExampleHanzi => UsesWordExample ? Word!.ExampleHanzi : Illustration?.ExampleHanzi;
    public string? ExamplePinyin => UsesWordExample ? Word!.ExamplePinyin : null;
    public string? ExampleMeaning => UsesWordExample ? Word!.ExampleMeaning : Illustration?.ExampleMeaning;
    public bool HasExample => IsLearn && !string.IsNullOrWhiteSpace(ExampleHanzi);
    public bool HasReferenceAudio => IsLearn && FamilyLessonContent.ReferenceAudio(Word) is not null;
    public string ReferenceCredit => Word?.Hsk30OrderNumber == 8
        ? "Yue Tan · Dự án Shtooka · CC BY-SA 3.0 US"
        : "Wei Gao và Vion Nicolas · Dự án Shtooka · CC BY 2.0 FR";
    public SpeakingPracticeViewModel? Speaking { get; private set; }

    public string Section => _mode switch
    {
        LessonMode.Review when _selectedReview != null => "Ôn theo kỹ năng",
        LessonMode.Review => $"Ôn hôm nay · Còn {_session.ReviewsDue(Today)} mục",
        LessonMode.DeferredSpeech => "Luyện nói còn lại",
        _ when IsSituation => "Vận dụng cuối bài",
        _ when IsLessonSummary => "Kết quả bài học",
        _ => $"Chặng {_session.Chapter + 1}/{_session.ChapterCount}"
    };

    public string Prompt => _card?.Exercise switch
    {
        FamilyExercise.Learn => "Học từ mới",
        FamilyExercise.Application when IsWriting => _application!.Task,
        FamilyExercise.Application or FamilyExercise.ApplicationReview => SituationQuestion,
        FamilyExercise.Recall when IsRecallPractice && IsListening => "Luyện lại · Nghe từ rồi chọn nghĩa",
        FamilyExercise.Recall when IsRecallPractice => "Luyện lại · Nhìn chữ Hán rồi chọn nghĩa",
        FamilyExercise.Recall when IsListening => "Nghe từ rồi chọn nghĩa",
        FamilyExercise.Recall => "Nhìn chữ Hán rồi chọn nghĩa",
        FamilyExercise.Speak when _session.Plan.SpeechTargets[_card.Index].Sentence => "Đọc cả câu",
        FamilyExercise.Speak => "Đọc thành tiếng",
        FamilyExercise.ChapterSummary => "Đã xong chặng này",
        FamilyExercise.LessonSummary => "Đã học hết các chặng",
        _ when _selectedReview != null => "Đã kết thúc lượt ôn",
        _ when _mode == LessonMode.Review => "Đã ôn xong các mục đến hạn hôm nay",
        _ => "Đã xem các mục luyện nói còn lại trong lượt này"
    };

    public string ContinueLabel => IsChapterSummary
        ? _session.Chapter + 1 == _session.ChapterCount
            ? _application is null ? "Xem kết quả bài học" : "Sang phần vận dụng"
            : "Sang chặng tiếp theo"
        : "Tiếp tục";

    public string SpeechSavedStatus
    {
        get
        {
            if (!IsSpeech) return "";
            var progress = _session.Speech[_card!.Index];
            string issues = progress.Issues.Length == 0 ? "" :
                $" Cần luyện thêm {string.Join(", ", progress.Issues.Select(issue => issue.Description))}.";
            if (_speechNeedsRetry) return progress.Assessed
                ? "Bản thu mới chưa đủ dữ liệu. Giữ kết quả trước đó." + issues
                : "Chưa đủ dữ liệu để lưu kết quả. Hãy nghe mẫu và thu lại.";
            if (!SpeechRecorded) return issues.TrimStart();
            return progress.NeedsPractice
                ? "Đã đưa vào lịch ôn." + issues
                : "Đạt · Đã lưu kết quả.";
        }
    }

    public string Summary
    {
        get
        {
            if (!IsChapterSummary && !IsLessonSummary) return "";
            var chapter = IsChapterSummary ? _session.CurrentChapter : null;
            int start = chapter?.WordStart ?? 0;
            int count = chapter?.WordCount ?? _words.Length;
            int speechStart = chapter?.SpeechStart ?? 0;
            int speechCount = chapter?.SpeechCount ?? _session.Speech.Length;
            var vocabulary = _session.Words.Skip(start).Take(count);
            int remembered = vocabulary.Count(word => word.Remembered);
            var speech = _session.Speech.Skip(speechStart).Take(speechCount);
            int passed = speech.Count(item => item.Assessed && !item.NeedsPractice);
            int needsPractice = speech.Count(item => item.Assessed && item.NeedsPractice);
            int unassessed = speechCount - passed - needsPractice;
            return $"Nhớ {remembered}/{count} từ · Luyện nói đạt {passed}/{speechCount} mục"
                + $" · Cần luyện lại {needsPractice} · Chưa chấm {unassessed}";
        }
    }

    public string SummaryReview
    {
        get
        {
            if (!IsChapterSummary && !IsLessonSummary) return "";
            var chapter = IsChapterSummary ? _session.CurrentChapter : null;
            int start = chapter?.WordStart ?? 0;
            int count = chapter?.WordCount ?? _words.Length;
            var practice = Enumerable.Range(start, count)
                .Where(index => !_session.Words[index].Remembered)
                .Select(index => _words[index].Word).ToArray();
            if (practice.Length > 0) return $"Từ cần ôn thêm · {string.Join(" · ", practice)}";
            return _session.ReviewsDue(Today) > 0 ? "Bạn có mục đến hạn trong Ôn hôm nay." : "";
        }
    }

    public ICommand BackCommand { get; }
    public ICommand? NextLessonCommand { get; }
    public ICommand BrowseCommand { get; }
    public ICommand PlayCommand { get; }
    public ICommand PlaySlowCommand { get; }
    public ICommand PlayExampleCommand { get; }
    public ICommand PlayReferenceCommand { get; }
    public ICommand ShowTextCommand { get; }
    public ICommand AnswerCommand { get; }
    public ICommand SkipAnswerCommand { get; }
    public ICommand RetryAnswerCommand { get; }
    public ICommand ContinueCommand { get; }
    public ICommand DeferSpeechCommand { get; }
    public ICommand ReviewCommand { get; }
    public ICommand PendingSpeechCommand { get; }
    public ICommand ReturnToLessonCommand { get; }

    private bool SpeechRecorded => IsSpeech && (_speechAssessedOnCard ||
        _mode == LessonMode.Learn && _session.Speech[_card!.Index].Assessed);

    private bool CanContinue() => ShowContinue && Speaking?.IsBusy != true;

    private void EnterMode(LessonMode mode)
    {
        _mode = mode;
        _selectedReview = null;
        _deferredThisVisit.Clear();
        OpenNextCard();
    }

    private void OpenNextCard()
    {
        Deactivate();
        _card = _mode switch
        {
            LessonMode.Review when _selectedReview != null => _selectedReview.TryDequeue(out var next) ? next : null,
            LessonMode.Review => _session.NextReview(Today),
            LessonMode.DeferredSpeech => NextDeferredSpeech(),
            _ when _session.Finished && !_session.IsComplete(_application) => new(FamilyExercise.Application),
            _ => _session.CurrentCard()
        };
        _answer = _mode == LessonMode.Learn ? _session.PendingAnswer : null;
        _retryingAnswer = false;
        _playedPrompt = _speechAssessedOnCard = false;
        _speechNeedsRetry = false;
        Choices = [];
        _showTranscript = _showVietnamese = false;
        if (IsSituationQuestion)
        {
            Choices = IsSituationReview ? _application!.Review.Choices : _application!.Choices;
            if (!IsSituationReview && _session.ApplicationChoice is { } selection)
                _answer = new FamilyAnswer(_card!, selection == SituationCorrect, false) { Selected = selection };
        }
        if (IsRecall && Word is { } target)
            Choices = _answer?.Choices ?? BuildChoices(target);
        ResetVocabulary();
        Illustration = IsLearn && Word is { } current ? VocabularyImages.Load(current) : null;
        if (IsSpeech && Word is { } speechWord)
        {
            int index = _card!.Index;
            var openedCard = _card;
            int startingStage = _session.Speech[index].Review.Stage;
            bool sentence = _session.Plan.SpeechTargets[index].Sentence;
            Speaking = new SpeakingPracticeViewModel(_hsk, () => { }, speechWord, lessonWords: [speechWord],
                startInSentenceMode: sentence, lessonAssessment: result =>
                {
                    if (ReferenceEquals(_card, openedCard)) ApplySpeech(index, result, startingStage);
                });
        }
        NotifyCard();
    }

    private string[] BuildChoices(ChineseVocabulary target)
    {
        string answer = target.Meaning.Trim();
        var used = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        static string[] Senses(string text) => text.Normalize().Split([',', ';', '/'],
            StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        used.UnionWith(Senses(answer));
        var distractors = new List<string>();
        foreach (var pool in new[] { (IEnumerable<ChineseVocabulary>)_words, _recallPool })
        {
            foreach (var word in pool.Where(w => w.Word.Trim() != target.Word.Trim()).OrderBy(_ => Random.Shared.Next()))
            {
                string meaning = word.Meaning.Trim();
                var senses = Senses(meaning);
                if (senses.Length == 0 || used.Overlaps(senses)) continue;
                distractors.Add(meaning);
                used.UnionWith(senses);
                if (distractors.Count == 3) break;
            }
            if (distractors.Count == 3) break;
        }
        return distractors.Append(answer).OrderBy(_ => Random.Shared.Next()).ToArray();
    }

    private void ResetVocabulary() => Vocabulary = IsListening && Word is { } target
        ? ListeningVocabulary.ForWord(target, _words.Concat(_recallPool), Choices, HasAnswer) : null;

    private FamilyCard? NextDeferredSpeech()
    {
        for (int index = 0; index < _session.Speech.Length; index++)
        {
            var entry = _session.Speech[index];
            if (entry.Handled && !entry.Assessed && !_deferredThisVisit.Contains(index))
                return new(FamilyExercise.Speak, index);
        }
        return null;
    }

    private async Task PlayAsync(string? rate = null, bool example = false)
    {
        if (Word is not { } word) return;
        int request = ++_audioRequest;
        var card = _card;
        _audioStatus = "Đang mở âm mẫu…";
        OnPropertyChanged(nameof(AudioStatus));
        bool played = !SoundService.Instance.IsMuted && await _audio.TryPlayAsync(
            example ? ExampleHanzi! : word.Word, rate: rate, pinyin: example ? null : word.Pinyin);
        if (request != _audioRequest || !ReferenceEquals(card, _card)) return;
        _playedPrompt |= played;
        _audioStatus = played ? "" : SoundService.Instance.IsMuted
            ? "Âm thanh đang tắt. Bạn có thể bật lại hoặc xem chữ Hán." : "Chưa phát được âm mẫu. Hãy thử lại hoặc xem chữ Hán.";
        NotifyCard();
    }

    private void PlayReference()
    {
        StopAudio();
        if (SoundService.Instance.IsMuted)
            _audioStatus = "Âm thanh đang tắt.";
        else if (FamilyLessonContent.ReferenceAudio(Word) is not { } file || !_audio.TryPlayReference(file))
            _audioStatus = "Chưa phát được bản thu đối chiếu.";
        OnPropertyChanged(nameof(AudioStatus));
    }

    private void Answer(string? value)
    {
        if (IsSituationQuestion)
        {
            if (!CanAnswer || value is null || !Choices.Contains(value)) return;
            _answer = new FamilyAnswer(_card!, value == SituationCorrect, false) { Selected = value };
            if (!IsSituationReview)
            {
                _session.ApplicationChoice = value;
                Save();
            }
            NotifyCard();
            return;
        }
        if (_card is not { Exercise: FamilyExercise.Recall } card || _answer is not null || Word is not { } word)
            return;
        if (value is not null && (!CanAnswer || !Choices.Contains(value))) return;
        string skill = RecallSkill(IsListening, _playedPrompt, Vocabulary?.UsedHint == true);
        Vocabulary?.Complete();
        StopAudio();
        bool correct = value == word.Meaning.Trim();
        if (_retryingAnswer)
        {
            _answer = new FamilyAnswer(card, correct, value is null) { Selected = value };
            NotifyCard();
            return;
        }
        _answer = _session.AnswerRecall(card, correct, value is null, Today, IsSideActivity, value, Choices);
        if (!_preparedForSpeech && _mode == LessonMode.Learn)
        {
            _preparedForSpeech = true;
            LocalPronunciationService.Instance.StartWarmUp();
            FunAsrTranscriptionService.Instance.StartWarmUp();
        }
        Save();
        if (_studyEvents is { } events)
        {
            _ = events.RecordAsync(skill, _answer.Correct ? 1 : 0, 1);
            if (_answer.Correct) _ = MarkRememberedAsync(word.Id);
        }
        NotifyCard();
    }

    internal static string RecallSkill(bool listening, bool playedAudio, bool usedHint)
    {
        if (listening && usedHint) return LearningProgressStore.ListeningWithHint;
        return listening && playedAudio ? "Listening" : "Vocabulary";
    }

    private void ApplySpeech(int index, PronunciationAssessment result, int startingStage)
    {
        var outcome = _session.AssessSpeech(index, result, Today, _mode == LessonMode.Review, startingStage);
        _speechNeedsRetry = outcome == FamilySpeechResult.InsufficientEvidence;
        if (_speechNeedsRetry)
        {
            OnPropertyChanged(nameof(SpeechSavedStatus));
            return;
        }

        bool firstAssessment = !_speechAssessedOnCard;
        _speechAssessedOnCard = true;
        if (firstAssessment && _studyEvents is { } events) _ = events.RecordAsync("Speaking");
        Save();
        NotifyCard();
    }

    private void Continue()
    {
        if (!CanContinue()) return;
        switch (_card?.Exercise)
        {
            case FamilyExercise.Learn:
                _session.Words[_card.Index].Seen = true;
                break;
            case FamilyExercise.Recall when _mode == LessonMode.Learn:
                _session.PendingAnswer = null;
                break;
            case FamilyExercise.Speak:
                AdvanceSpeech();
                return;
            case FamilyExercise.ChapterSummary:
                _session.Chapter++;
                break;
            case FamilyExercise.Application:
                _session.WritingResponse = true;
                break;
            case FamilyExercise.ApplicationReview:
                _session.ApplicationReview.Schedule(Today, _answer!.Correct, true, _session.ApplicationReview.Stage);
                break;
        }
        Save();
        RecordCompletion();
        OpenNextCard();
    }

    private void RecordCompletion()
    {
        if (_session.IsComplete(_application) && _storageStatus.Length == 0 && _lessonKey is not null && _studyEvents is { } events)
            _ = events.RecordAsync("Lesson", key: _lessonKey);
    }

    private async Task MarkRememberedAsync(int wordId)
    {
        try
        {
            await _hsk.MarkMasteredAsync(wordId, true);
        }
        catch (Microsoft.Data.SqlClient.SqlException error)
        {
            Debug.WriteLine(error);
        }
    }

    private void AdvanceSpeech()
    {
        if (_card is not { Exercise: FamilyExercise.Speak } card || Speaking?.IsBusy != false) return;
        if (_mode == LessonMode.Review && !_speechAssessedOnCard)
            _session.Speech[card.Index].Review.Schedule(Today, false, true);
        if (_mode == LessonMode.DeferredSpeech) _deferredThisVisit.Add(card.Index);
        if (_mode == LessonMode.Learn) _session.Speech[card.Index].Handled = true;
        Save();
        OpenNextCard();
    }

    public string BackLabel { get; init; } = "← Bài học";
    private Queue<FamilyCard>? _selectedReview;

    internal void ReviewCards(IEnumerable<FamilyCard> cards)
    {
        _mode = LessonMode.Review;
        _selectedReview = new Queue<FamilyCard>(cards);
        OpenNextCard();
    }

    private void Save()
    {
        if (_path is null) return;
        try
        {
            GuidedLessonSession.WriteSaved(_path, _session);
            _progressSaved?.Invoke();
            _storageStatus = "";
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        {
            Debug.WriteLine(error);
            _storageStatus = "Chưa lưu được tiến độ trên máy.";
        }
    }

    private void StopAudio()
    {
        ++_audioRequest;
        _audioStatus = "";
        _audio.Stop();
    }

    internal void SetSoundMuted(bool muted)
    {
        Speaking?.SetSoundMuted(muted);
        if (muted)
        {
            StopAudio();
            OnPropertyChanged(nameof(AudioStatus));
        }
    }

    internal void Deactivate()
    {
        SaveDraft();
        StopAudio();
        Speaking?.Deactivate();
        Speaking = null;
    }

    private void NotifyCard()
    {
        OnPropertyChanged(string.Empty);
        CommandManager.InvalidateRequerySuggested();
    }
}
