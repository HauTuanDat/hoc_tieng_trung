using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Windows.Input;
using System.Windows.Threading;
using QuizApp.Models;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public sealed record PronunciationCriterionRow(string Label, PronunciationCriterion Criterion)
{
    public string ScoreText => Criterion.Score is int score ? $"{score}/{Criterion.Maximum}" : "Chưa đủ dữ liệu";
    public string Coverage => Criterion.PitchEvaluated switch
    {
        0 => "Chưa có cao độ đủ rõ để chấm",
        int pitch when pitch < Criterion.Targets => $"Đo được F0 ở {pitch}/{Criterion.Targets} âm tiết",
        _ when Criterion.Score.HasValue && Criterion.Evaluated < Criterion.Targets =>
            $"Đủ tín hiệu ở {Criterion.Evaluated}/{Criterion.Targets} âm tiết",
        _ => string.Empty
    };
}

public sealed record PronunciationScoreSummary(string Title, string Value, string Coverage);

public sealed record SpeakingLessonChoice(int Number, string Label);
public sealed record SpeakingWordChoice(int Index, string Hanzi, string Pinyin, string State, bool Practiced, bool Selected);

public class SpeakingPracticeViewModel : ViewModelBase
{
    private readonly int _wordsPerLesson;
    private readonly string? _roadmapLessonTitle;
    private readonly IHskService _hskService;
    private readonly SpeakingProgressStore? _progressStore;
    private readonly Action<PronunciationAssessment>? _lessonAssessment;
    private HashSet<string> _practicedKeys = new(StringComparer.Ordinal);
    private bool _progressLoaded;
    private bool _savingProgress;
    private string _progressMessage = string.Empty;
    private readonly ChineseAudioService _audioService;
    private readonly IAudioRecorderService _recorderService;
    private readonly DispatcherTimer _inputLevelTimer = new() { Interval = TimeSpan.FromMilliseconds(80) };
    private readonly FunAsrTranscriptionService _transcriptionService = FunAsrTranscriptionService.Instance;
    private readonly LocalPronunciationService _pronunciationService = LocalPronunciationService.Instance;

    private string _samplePlaybackStatus = string.Empty;
    private int _sampleRequest;

    public string SamplePlaybackStatus
    {
        get => _samplePlaybackStatus;
        private set => SetProperty(ref _samplePlaybackStatus, value);
    }

    private static readonly ChineseVocabulary DefaultVocabulary = new()
    {
        Word = "爱",
        Pinyin = "ài",
        Meaning = "yêu",
        ExampleHanzi = "我爱你",
        ExamplePinyin = "Wǒ ài nǐ",
        ExampleMeaning = "Anh yêu em"
    };

    private string _currentLevel = "HSK 1";
    private string _lessonTitle = "Bài 1 • HSK 1";
    private string _currentHanzi = string.Empty;
    private string _currentPinyin = string.Empty;
    private string _currentMeaning = string.Empty;
    private string _sampleDialogue = string.Empty;
    private bool _isSentenceMode;

    private const string ReadyMessage = "Bấm Thu âm, đọc nội dung trên thẻ, rồi bấm Dừng thu âm.";
    private const string PronunciationReadyMessage = "Thu âm để xem điểm từng tiêu chí và nhận xét theo âm tiết.";

    private string _transcribedText = string.Empty;
    private string _transcriptHeading = "Văn bản nhận dạng";
    private string _heardPinyin = string.Empty;
    private string _statusMessage = ReadyMessage;
    private string _pronunciationStatus = PronunciationReadyMessage;
    private IReadOnlyList<PronunciationSyllable> _pronunciationSyllables = [];
    private IReadOnlyList<PronunciationCriterionRow> _pronunciationCriteria = [];
    private PronunciationScoreSummary? _pronunciationSummary;
    private string _pronunciationPace = string.Empty;
    private bool _showSentenceRetry;
    private double _inputLevel;
    private bool _isRecording;
    private bool _isTranscribing;
    private bool _isLoadingLevel;
    private bool _isActive = true;
    private string? _recordedAudioPath;
    private string? _playbackAudioPath;
    private CancellationTokenSource? _transcription;

    private List<ChineseVocabulary> _vocabPool = new();
    private int _currentIndex = 0;
    private PronunciationSyllable? _previousFocus;
    private int? _previousToneCount;
    private string _retryComparison = string.Empty;

    public SpeakingPracticeViewModel(IHskService hskService, Action onBack, ChineseVocabulary? initialWord = null,
        SpeakingProgressStore? progressStore = null, IReadOnlyList<ChineseVocabulary>? lessonWords = null, string? lessonTitle = null,
        bool startInSentenceMode = false, Action<PronunciationAssessment>? lessonAssessment = null)
    {
        _hskService = hskService;
        _wordsPerLesson = Math.Max(1, lessonWords?.Count ?? 5);
        _roadmapLessonTitle = lessonTitle;
        _progressStore = progressStore;
        _lessonAssessment = lessonAssessment;
        _audioService = new ChineseAudioService { IsMuted = SoundService.Instance.IsMuted };
        _recorderService = new AudioRecorderService();
        _inputLevelTimer.Tick += async (_, _) =>
        {
            InputLevel = _recorderService.InputLevel;
            if (IsRecording && !_recorderService.IsRecording && !_isTranscribing)
                await FinishAndAnalyzeRecordingAsync();
        };
        SelectLevelCommand = new RelayCommand(
            async param => await LoadVocabForLevelAsync(param as string ?? "HSK 1"),
            _ => lessonWords is null && CanChangeWord());
        SelectPracticeModeCommand = new RelayCommand(SelectPracticeMode, CanSelectPracticeMode);

        PlayAudioCommand = new RelayCommand(async () => await PlayCurrentSampleAsync(), CanPlayCurrentSample);
        PlaySlowSampleCommand = new RelayCommand(async () => await PlayCurrentSampleAsync(ChineseAudioService.SlowRate), CanPlayCurrentSample);

        PlayDialogueAudioCommand = new RelayCommand(async () =>
        {
            var item = CurrentVocabulary;
            if (HasExampleSentence)
                await PlaySampleAsync(item.ExampleHanzi!);
            else
                await PlayCurrentSampleAsync();
        }, CanPlayCurrentSample);

        ToggleRecordCommand = new RelayCommand(async () => await ExecuteToggleRecordAsync(),
            () => _isActive && !_isTranscribing && !_isLoadingLevel && _vocabPool.Count > 0);

        CancelAnalysisCommand = new RelayCommand(() =>
        {
            _transcription?.Cancel();
            StatusMessage = "Đang hủy phân tích…";
            OnPropertyChanged(nameof(CanCancelAnalysis));
            CommandManager.InvalidateRequerySuggested();
        }, () => CanCancelAnalysis);

        PlayUserRecordingCommand = new RelayCommand(mode =>
        {
            string? path = Equals(mode, "Original") ? _recordedAudioPath : _playbackAudioPath ?? _recordedAudioPath;
            if (path is not null)
            {
                ClearSamplePlayback();
                _recorderService.PlayRecording(path);
            }
        }, _ => HasRecorded && CanPlayCurrentSample());

        SelectWordCommand = new RelayCommand(index =>
        {
            if (index is int value && value >= 0 && value < _vocabPool.Count && value != _currentIndex && CanChangeWord())
            {
                _currentIndex = value;
                DisplayCurrent();
            }
        }, _ => CanChangeWord());
        NextWordCommand = new RelayCommand(NextWord, CanAdvance);
        SkipWordCommand = new RelayCommand(NextWord, CanAdvance);
        BackCommand = new RelayCommand(onBack);

        if (initialWord is not null)
        {
            _vocabPool = [initialWord];
            CurrentLevel = initialWord.Level;
            IsSentenceMode = startInSentenceMode && !string.IsNullOrWhiteSpace(initialWord.ExampleHanzi);
        }
        DisplayCurrent();
        _ = LoadVocabForLevelAsync(CurrentLevel, initialWord, lessonWords);
        // Let WPF render the prompt and enable the microphone before cold model I/O starts.
        Dispatcher.CurrentDispatcher.BeginInvoke(DispatcherPriority.ContextIdle, new Action(() =>
        {
            if (!_isActive) return;
            _pronunciationService.StartWarmUp();
            _transcriptionService.StartWarmUp();
        }));
    }

    public string CurrentLevel
    {
        get => _currentLevel;
        set => SetProperty(ref _currentLevel, value);
    }

    public string LessonTitle
    {
        get => _lessonTitle;
        set => SetProperty(ref _lessonTitle, value);
    }

    public string CurrentHanzi
    {
        get => _currentHanzi;
        set => SetProperty(ref _currentHanzi, value);
    }

    public string CurrentPinyin
    {
        get => _currentPinyin;
        set => SetProperty(ref _currentPinyin, value);
    }

    public string CurrentMeaning
    {
        get => _currentMeaning;
        set => SetProperty(ref _currentMeaning, value);
    }

    public string SampleDialogue
    {
        get => _sampleDialogue;
        set => SetProperty(ref _sampleDialogue, value);
    }

    public bool IsSentenceMode
    {
        get => _isSentenceMode;
        private set => SetProperty(ref _isSentenceMode, value);
    }

    public bool HasExampleSentence => !string.IsNullOrWhiteSpace(CurrentVocabulary.ExampleHanzi);

    private ChineseVocabulary CurrentVocabulary => _vocabPool.Count > 0 ? _vocabPool[_currentIndex] : DefaultVocabulary;

    public string TranscribedText
    {
        get => _transcribedText;
        private set => SetProperty(ref _transcribedText, value);
    }

    public string TranscriptHeading
    {
        get => _transcriptHeading;
        private set => SetProperty(ref _transcriptHeading, value);
    }

    public string HeardPinyin
    {
        get => _heardPinyin;
        private set => SetProperty(ref _heardPinyin, value);
    }

    public string StatusMessage
    {
        get => _statusMessage;
        private set => SetProperty(ref _statusMessage, value);
    }

    public string PronunciationStatus
    {
        get => _pronunciationStatus;
        private set => SetProperty(ref _pronunciationStatus, value);
    }

    public IReadOnlyList<PronunciationSyllable> PronunciationSyllables
    {
        get => _pronunciationSyllables;
        private set
        {
            if (SetProperty(ref _pronunciationSyllables, value))
            {
                OnPropertyChanged(nameof(HasPronunciationSyllables));
                OnPropertyChanged(nameof(PrioritySyllable));
            }
        }
    }

    public IReadOnlyList<PronunciationCriterionRow> PronunciationCriteria
    {
        get => _pronunciationCriteria;
        private set => SetProperty(ref _pronunciationCriteria, value);
    }

    public PronunciationScoreSummary? PronunciationSummary
    {
        get => _pronunciationSummary;
        private set => SetProperty(ref _pronunciationSummary, value);
    }

    public string PronunciationPace
    {
        get => _pronunciationPace;
        private set => SetProperty(ref _pronunciationPace, value);
    }

    public bool ShowSentenceRetry
    {
        get => _showSentenceRetry;
        private set => SetProperty(ref _showSentenceRetry, value);
    }

    public string RecordButtonText => IsRecording ? "⏹ Dừng thu âm" : "🎙 Thu âm";

    public double InputLevel
    {
        get => _inputLevel;
        private set => SetProperty(ref _inputLevel, value);
    }

    public bool IsRecording
    {
        get => _isRecording;
        private set
        {
            if (SetProperty(ref _isRecording, value))
            {
                if (value)
                    _inputLevelTimer.Start();
                else
                {
                    _inputLevelTimer.Stop();
                    InputLevel = 0;
                }
                OnPropertyChanged(nameof(RecordButtonText));
                OnPropertyChanged(nameof(CanSelectLesson));
                CommandManager.InvalidateRequerySuggested();
            }
        }
    }

    public bool HasRecorded => _recordedAudioPath != null;
    public bool IsBusy => IsRecording || _isTranscribing;
    public bool HasFilteredRecording => _playbackAudioPath is not null;
    public string PlaybackButtonText => HasFilteredRecording ? "Nghe bản đã lọc" : "Nghe bản thu gốc";

    private void SetPlaybackPath(string? path)
    {
        _playbackAudioPath = path;
        OnPropertyChanged(nameof(HasFilteredRecording));
        OnPropertyChanged(nameof(PlaybackButtonText));
        CommandManager.InvalidateRequerySuggested();
    }

    public ICommand SelectLevelCommand { get; }
    public ICommand SelectPracticeModeCommand { get; }
    public ICommand PlayAudioCommand { get; }
    public ICommand PlayDialogueAudioCommand { get; }
    public bool HasPronunciationSyllables => PronunciationSyllables.Count > 0;

    public ICommand ToggleRecordCommand { get; }
    public ICommand CancelAnalysisCommand { get; }
    public bool CanCancelAnalysis => !_savingProgress && _transcription is { IsCancellationRequested: false };
    public ICommand PlayUserRecordingCommand { get; }
    public ICommand NextWordCommand { get; }
    public ICommand SelectWordCommand { get; }
    public bool HasSpeakingWords => _vocabPool.Count > 0;
    public bool CanSelectLesson => CanChangeWord() && _vocabPool.Count > 0;
    public IReadOnlyList<SpeakingLessonChoice> SpeakingLessons { get; private set; } = [];
    public IReadOnlyList<SpeakingWordChoice> SpeakingWords { get; private set; } = [];
    public string ProgressMessage
    {
        get => _progressMessage;
        private set => SetProperty(ref _progressMessage, value);
    }

    public int SelectedLessonNumber
    {
        get => _vocabPool.Count == 0 ? 0 : _currentIndex / _wordsPerLesson + 1;
        set
        {
            if (!CanSelectLesson || value < 1 || value > SpeakingLessons.Count || value == SelectedLessonNumber) return;
            int start = (value - 1) * _wordsPerLesson;
            int size = Math.Min(_wordsPerLesson, _vocabPool.Count - start);
            int next = _vocabPool.FindIndex(start, size, word => !HasPracticed(word));
            _currentIndex = next < 0 ? start : next;
            DisplayCurrent();
        }
    }
    public ICommand SkipWordCommand { get; }
    public ICommand BackCommand { get; }

    public PronunciationSyllable? PrioritySyllable =>
        PronunciationSyllables.FirstOrDefault(row => row.Outcome is "syllable_mismatch" or "missing" or "extra")
        ?? PronunciationSyllables.FirstOrDefault(row => row.Outcome == "tone_mismatch")
        ?? PronunciationSyllables.FirstOrDefault(row => row.Outcome is "uncertain" or "model_disagreement" or "tone_uncertain");

    public string RetryComparison
    {
        get => _retryComparison;
        private set => SetProperty(ref _retryComparison, value);
    }

    public ICommand PlaySlowSampleCommand { get; }

    public void SetSoundMuted(bool muted)
    {
        _audioService.IsMuted = muted;
        if (muted)
        {
            ClearSamplePlayback();
            _recorderService.StopPlayback();
        }
        CommandManager.InvalidateRequerySuggested();
    }

    private bool CanPlayCurrentSample() =>
        _isActive && !IsRecording && !_isTranscribing && !_isLoadingLevel &&
        !_recorderService.IsCaptureBusy && !_audioService.IsMuted;

    private Task PlayCurrentSampleAsync(string? rate = null) =>
        PlaySampleAsync(CurrentHanzi, rate, IsSentenceMode ? null : CurrentPinyin);

    private string? _offeredContext;

    private async Task PlaySampleAsync(string sample, string? rate = null, string? pinyin = null)
    {
        if (string.IsNullOrWhiteSpace(sample)) return;
        _recorderService.StopPlayback();
        int request = ++_sampleRequest;
        SamplePlaybackStatus = string.Empty;
        string? context = _audioService.SelectedVoice == WindowsMandarinSpeech.YaoyaoVoiceId
            ? WindowsMandarinSpeech.GetYaoyaoContextSample(sample, pinyin) : null;
        if (context is not null && _offeredContext != context && _audioService.SelectedVoice is string voice)
        {
            SamplePlaybackStatus = "Đang tách từ mẫu…";
            var isolated = await _pronunciationService.IsolatedSampleAsync(voice, context, sample, pinyin ?? "");
            if (!_isActive || request != _sampleRequest || IsRecording) return;
            if (isolated is not null && _audioService.TryPlayReference(isolated, rate ?? _audioService.SelectedSpeed))
            {
                SamplePlaybackStatus = sample == "哪" && Path.GetFileName(isolated) == "131.wav"
                    ? "Mẫu đọc riêng chữ 哪 (nǎ) · Wei Gao, Shtooka."
                    : $"Chỉ đọc «{sample}» ({pinyin}).";
                return;
            }
            _offeredContext = context;
            SamplePlaybackStatus = $"Chưa tách được mẫu riêng. Bấm nghe lần nữa để nghe «{context}». Khi thu âm, chỉ đọc «{sample}» ({pinyin}).";
            return;
        }
        string hint = context is null ? string.Empty :
            $"Mẫu có ngữ cảnh «{context}». Khi thu âm, chỉ đọc «{sample}» ({pinyin}).";
        SamplePlaybackStatus = hint;
        bool started = await _audioService.TryPlayAsync(sample, rate: rate, allowFallback: false, pinyin: pinyin);
        if (_isActive && request == _sampleRequest)
            SamplePlaybackStatus = started
                ? hint
                : string.IsNullOrEmpty(_audioService.SelectedVoice)
                ? "Chưa có giọng khả dụng. Hãy cài giọng tiếng Trung trong Windows."
                : "Chưa phát được giọng đã chọn. Hãy thử lại hoặc chọn giọng khác.";
    }

    private void ClearSamplePlayback()
    {
        _offeredContext = null;
        ++_sampleRequest;
        SamplePlaybackStatus = string.Empty;
        _audioService.Stop();
    }

    private async Task ExecuteToggleRecordAsync()
    {
        if (!_isActive || _isTranscribing || _isLoadingLevel || _vocabPool.Count == 0) return;

        if (!IsRecording)
        {
            try
            {
                ClearRecording();
                _recorderService.StartRecording();
                IsRecording = true;
                StatusMessage = "Đang thu âm. Bấm Dừng thu âm khi bạn nói xong.";
                PronunciationStatus = "Bước 1/6 · Ghi âm";
            }
            catch (Exception ex)
            {
                Debug.WriteLine(ex);
                StatusMessage = "Không mở được microphone. Hãy kiểm tra thiết bị và quyền truy cập microphone trong Windows.";
            }
            return;
        }

        await FinishAndAnalyzeRecordingAsync();
    }

    private async Task FinishAndAnalyzeRecordingAsync()
    {
        string audioPath;
        _isTranscribing = true;
        StatusMessage = "Đang hoàn tất bản thu…";
        IsRecording = false;
        CommandManager.InvalidateRequerySuggested();
        try
        {
            audioPath = await _recorderService.StopRecordingAsync();
            if (!_isActive)
            {
                DeleteAudioFile(audioPath);
                _isTranscribing = false;
                OnPropertyChanged(nameof(CanSelectLesson));
                return;
            }
            _recordedAudioPath = audioPath;
            OnPropertyChanged(nameof(HasRecorded));
        }
        catch (Exception ex)
        {
            Debug.WriteLine(ex);
            _isTranscribing = false;
            OnPropertyChanged(nameof(CanSelectLesson));
            if (_isActive)
                StatusMessage = ex is TimeoutException
                    ? "Microphone phản hồi quá lâu khi dừng thu. Hãy đợi một lát rồi thử lại."
                    : "Không hoàn tất được bản thu. Hãy kiểm tra kết nối microphone rồi thu lại.";
            PronunciationStatus = PronunciationReadyMessage;
            return;
        }

        using var request = new CancellationTokenSource();
        _transcription = request;
        OnPropertyChanged(nameof(CanCancelAnalysis));
        PronunciationStatus = "Bước 2/6 · Nhận dạng lời nói";
        CommandManager.InvalidateRequerySuggested();
        string cleanedPath = Path.Combine(Path.GetTempPath(), $"MocNgu-{Guid.NewGuid():N}.wav");
        string playbackPath = Path.ChangeExtension(cleanedPath, ".playback.wav");
        string filteredPath = Path.ChangeExtension(cleanedPath, ".drift.wav");
        try
        {
            bool filtered = false;
            try
            {
                filtered = await Task.Run(() => MicrophoneSignal.TryRemoveDrift(audioPath, filteredPath), request.Token);
            }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException or InvalidDataException)
            {
                Debug.WriteLine(error);
            }
            request.Token.ThrowIfCancellationRequested();
            if (filtered) SetPlaybackPath(filteredPath);
            var result = await AnalyzeRecordingAsync(filtered ? filteredPath : audioPath, cleanedPath, playbackPath, request, filtered);
            request.Token.ThrowIfCancellationRequested();

            ApplyAssessment(result);
            _lessonAssessment?.Invoke(result);
            await SaveSpeakingProgressAsync(result);
        }
        catch (Exception ex) when (request.IsCancellationRequested)
        {
            Debug.WriteLine(ex);
            if (_isActive)
            {
                StatusMessage = "Đã hủy phân tích. Bạn có thể nghe lại bản thu hoặc thu lại.";
                PronunciationStatus = PronunciationReadyMessage;
                _pronunciationService.StartWarmUp();
            }
        }
        catch (Exception ex)
        {
            Debug.WriteLine(ex);
            if (_isActive)
            {
                PronunciationStatus = "Không khởi động được bộ chấm phát âm. Hãy chạy lại Install-Pronunciation.ps1.";
            }
        }
        finally
        {
            DeleteAudioFile(cleanedPath);
            if (_playbackAudioPath != filteredPath) DeleteAudioFile(filteredPath);
            if (_playbackAudioPath != playbackPath) DeleteAudioFile(playbackPath);
            if (!_isActive) DeleteAudioFile(audioPath);
            _transcription = null;
            OnPropertyChanged(nameof(CanCancelAnalysis));
            _isTranscribing = false;
            OnPropertyChanged(nameof(CanSelectLesson));
            CommandManager.InvalidateRequerySuggested();
        }
    }

    private void ApplyAssessment(PronunciationAssessment result)
    {
        PronunciationSyllables = result.Syllables ?? [];
        RetryComparison = DescribeRetry(_previousFocus, PronunciationSyllables);
        if (IsSentenceMode && result.Scores?.Tones is { } tones)
        {
            if (_previousToneCount is int before && before != tones.Evaluated)
                RetryComparison = $"{RetryComparison} Thanh điệu chấm được ở {tones.Evaluated}/{tones.Targets} âm tiết (lần trước {before}/{tones.Targets}).".Trim();
            _previousToneCount = tones.Evaluated;
        }
        if (PrioritySyllable is { TargetIndex: not null } focus &&
            focus.Outcome is "tone_mismatch" or "syllable_mismatch")
        {
            _previousFocus = focus;
        }
        else if (PronunciationSyllables.Count > 0 && PronunciationSyllables.All(row => row.Outcome == "match"))
        {
            _previousFocus = null;
        }
        if (result.Scores is PronunciationScores scores)
        {
            PronunciationCriteria = new PronunciationCriterionRow[]
            {
                new("Thanh mẫu · 声母", scores.Initials),
                new("Vận mẫu · 韵母", scores.Finals),
                new("Thanh điệu · 声调", scores.Tones),
                new("Độ chính xác âm tiết · 音节准确度", scores.Syllables),
                new("Độ tự nhiên · 自然度", scores.Naturalness)
            }.Where(row => row.Criterion.Targets > 0).ToArray();
            PronunciationSummary = BuildScoreSummary(result.TotalScore, PronunciationCriteria, scores.Tones,
                result.HasUnscoredRhoticSuffix, result.EstimatedScore, result.ScoreLower, result.ScoreUpper,
                result.ExtraPenalty);
            if (!IsSentenceMode)
            {
                var notes = new List<string>();
                if (scores.Initials.Targets == 0) notes.Add("Không tính thanh mẫu.");
                if (scores.Naturalness.Targets == 0) notes.Add("Một âm tiết nên không tính nhịp đọc.");
                if (notes.Count > 0) notes.Add("Điểm được quy đổi theo các tiêu chí áp dụng.");
                if (result.ToneCap) notes.Add("Có lỗi thanh điệu nên điểm tối đa là 6,9/10.");
                if (PronunciationSyllables.Any(row => row.LimitedReference))
                    notes.Add("Mô hình chưa hỗ trợ đủ âm vị cho cách đọc này. Chỉ hiển thị phần xác định được.");
                if (CurrentPinyin.Contains('/') || CurrentPinyin.Contains('／'))
                    notes.Add("Cách đọc đang đối chiếu là " + string.Join(" ", PronunciationSyllables.Where(r => r.Hanzi != null).Select(r => r.Pinyin)) + ".");
                foreach (var row in PronunciationSyllables.Where(r => r.Rhotic != null))
                    notes.Add(row.Rhotic switch
                    {
                        "supported" => $"Nghe thấy dấu hiệu uốn lưỡi ở đuôi {row.Hanzi}.",
                        "weak" => $"Dấu hiệu uốn lưỡi ở đuôi {row.Hanzi} còn yếu. Hãy nghe lại âm -r.",
                        _ => $"Chưa đo rõ âm -r ở {row.Hanzi}."
                    });
                PronunciationSummary = PronunciationSummary with
                {
                    Title = result.HasUnscoredRhoticSuffix && result.TotalScore.HasValue ? "Điểm phần âm chính" : PronunciationSummary.Title,
                    Coverage = (PronunciationSummary.Coverage + " " + string.Join(" ", notes)).Trim()
                };
            }
            PronunciationPace = result.PaceFeedback switch
            {
                "steady_pace" => "Nhịp đọc tương đối đều.",
                "long_pause" => "Có khoảng ngắt dài. Hãy thử đọc liền mạch hơn.",
                "uneven_pace" => "Tốc độ hoặc độ dài âm tiết chưa đều.",
                _ => string.Empty
            };
            if (result.Prosody is { } prosody)
                PronunciationPace = $"{PronunciationPace} {prosody.Describe()}".Trim();
            var checkedSounds = PronunciationSyllables.Where(row => row.TempoChecked).Select(row => row.Target).ToArray();
            if (checkedSounds.Length > 0)
                PronunciationPace += $" Đã đối chiếu thêm ở tốc độ khác cho {string.Join(", ", checkedSounds)}.";
            if (result.DiscardedTail)
                PronunciationPace += " Âm yếu sau khi hết tiếng nói không xuất hiện khi kiểm tra lại ở hai tốc độ, nên không bị trừ điểm.";
            if (result.UncertainTail)
                PronunciationPace += " Chưa rõ có âm đọc thêm ở cuối câu. Chỉ mức thấp của khoảng điểm tính lỗi này. Bài học chưa ghi nhận lỗi đọc thừa.";
        }

        ShowSentenceRetry = !IsSentenceMode && HasExampleSentence && result.TotalScore is null &&
            result.Status is "ok" or "model_disagreement" or "ipa_uncertain" or "noise_only" or "low_frequency_noise" or "no_speech" or "too_quiet" or "too_short";

        PronunciationStatus = result.Status switch
        {
            "ok" when result.TotalScore.HasValue => "Bước 6/6 · Kết quả chấm phát âm",
            _ when result.ScoreLower.HasValue => "Một số âm chưa đủ rõ. Khoảng điểm tính cả trường hợp các phần chưa rõ được 0 điểm hoặc đủ điểm.",
            "ok" or "model_disagreement" when result.Scores is PronunciationScores partial => PartialAssessmentMessage(partial),
            "model_disagreement" => "Hai mô hình chưa thống nhất về âm đọc. Hãy thử thu lại.",
            "noise_only" => "Không tách được giọng nói khỏi tiếng nền. Hãy giảm tiếng quạt hoặc tiếng xung quanh rồi thu lại.",
            "low_frequency_noise" => "Bản thu có nhiều âm trầm. Sau khi lọc, ứng dụng vẫn chưa nhận rõ âm tiết. Hãy nghe lại và thử đưa mic gần hơn.",
            "ipa_uncertain" when TranscribedText.Length > 0 => "Ứng dụng có văn bản nhận dạng nhưng chưa đủ tín hiệu để xác định âm tiết hoặc thanh điệu. Hãy đọc lại bằng giọng bình thường.",
            "ipa_uncertain" => "Bộ chấm chưa xác định chắc các âm tiết trong bản thu.",
            "no_speech" => "Không phát hiện tiếng nói trong bản thu. Kiểm tra mic và bắt đầu đọc sau khi bấm Thu âm.",
            "too_short" => "Bản thu kết thúc quá sớm. Đọc hết nội dung rồi mới bấm Dừng thu âm.",
            "too_quiet" => "Tín hiệu thu quá nhỏ. Đưa mic lại gần hoặc tăng âm lượng đầu vào của mic rồi thử lại.",
            "clipped" => "Bản thu bị vỡ tiếng do tín hiệu quá lớn. Giảm âm lượng đầu vào hoặc lùi mic một chút rồi thu lại.",
            "too_long" => "Hãy đọc nội dung trên thẻ trong tối đa 30 giây.",
            "reference_unavailable" => "Chưa xác định được cách đọc mẫu cho mục này.",
            "not_installed" => "Chưa cài bộ chấm phát âm. Chạy Install-Pronunciation.ps1 trong thư mục dự án.",
            "timeout" => "Bộ chấm phản hồi quá lâu. Hãy thử lại với bản thu ngắn.",
            "filter_error" => "Chưa xử lý được tiếng nền để chấm phát âm. Hãy thử thu lại.",
            _ => "Không xử lý được bản thu bằng bộ chấm phát âm. Hãy thử lại."
        };
    }

    internal static string DescribeRetry(PronunciationSyllable? previous, IReadOnlyList<PronunciationSyllable> current)
    {
        if (previous?.TargetIndex is not int index) return string.Empty;

        var next = current.FirstOrDefault(row => row.TargetIndex == index);
        string target = $"{previous.Target} (âm thứ {index + 1})";
        string insufficient = $"Chưa đủ dữ liệu để so sánh {target}.";

        if (next is null || previous.Hanzi != next.Hanzi || previous.Pinyin != next.Pinyin ||
            !CanCompare(previous) || !CanCompare(next))
            return insufficient;

        if (previous.Outcome == "tone_mismatch")
        {
            if (next.Outcome == "syllable_mismatch") return insufficient;

            int? before = MeasuredToneFit(previous);
            int? after = MeasuredToneFit(next);
            if (before is null || after is null) return insufficient;
            if (after > before) return $"Thanh điệu của {target} lần này gần mẫu hơn.";
            return $"Thanh điệu của {target} vẫn cần luyện thêm.";
        }

        if (previous.Outcome == "syllable_mismatch")
        {
            string? segment = null;
            bool? fixedSegment = null;
            if (previous.ExpectedInitial is not null && previous.ActualInitial is not null &&
                previous.ExpectedInitial != previous.ActualInitial)
            {
                segment = "Âm đầu";
                if (next.ActualInitial is not null) fixedSegment = next.ActualInitial == previous.ExpectedInitial;
            }
            else if (previous.ExpectedFinal is not null && previous.ActualFinal is not null &&
                     previous.ExpectedFinal != previous.ActualFinal)
            {
                segment = "Vần";
                if (next.ActualFinal is not null) fixedSegment = next.ActualFinal == previous.ExpectedFinal;
            }

            return fixedSegment switch
            {
                true => $"{segment} của {target} lần này đã khớp mẫu.",
                false => $"{segment} của {target} vẫn cần luyện thêm.",
                _ => insufficient
            };
        }

        return insufficient;
    }

    private static bool CanCompare(PronunciationSyllable row) =>
        row.Outcome is "match" or "tone_mismatch" or "syllable_mismatch" or "tone_uncertain";

    private static int? MeasuredToneFit(PronunciationSyllable row) => row.ToneFeedback switch
    {
        "different" => 0,
        "partial" => 1,
        "close" => 2,
        _ => null
    };

    internal static PronunciationScoreSummary BuildScoreSummary(int? total, IReadOnlyList<PronunciationCriterionRow> criteria,
        PronunciationCriterion tones, bool hasUnscoredRhoticSuffix = false, int? estimate = null,
        int? lower = null, int? upper = null, int extraPenalty = 0)
    {
        static string Grade(int points) => (points / 10m).ToString("0.0", System.Globalization.CultureInfo.GetCultureInfo("vi-VN"));
        string suffixNote = hasUnscoredRhoticSuffix ? "Điểm chưa bao gồm âm đuôi -r." : "";
        string penalty = extraPenalty > 0 ? $"Đã trừ {Grade(extraPenalty)} điểm trên thang 10 do đọc thêm hoặc lặp âm." : "";
        string notes = string.Join(" ", new[] { penalty, suffixNote }.Where(note => note.Length > 0));
        if (total is int fullScore)
            return new("Tổng điểm", $"{Grade(fullScore)}/10", notes);
        if (lower is int low && upper is int high)
        {
            string range = $"{Grade(low)}–{Grade(high)}/10";
            string coverage = $"Đã chấm thanh điệu ở {tones.Evaluated}/{tones.Targets} âm tiết.";
            return estimate is int midpoint
                ? new("Điểm ước tính", $"{Grade(midpoint)}/10", $"Trung điểm của khoảng {range}. {coverage} {notes}".TrimEnd())
                : new("Khoảng điểm", range, $"{coverage} {notes}".TrimEnd());
        }

        var confirmed = criteria.Where(row => row.Criterion.Score.HasValue &&
            row.Criterion.Evaluated == row.Criterion.Targets).ToArray();
        string toneCoverage = tones.Targets > 0
            ? $"Đo được cao độ ở {tones.PitchEvaluated ?? 0}/{tones.Targets} âm tiết."
            : "";
        notes = $"{toneCoverage} {suffixNote}".Trim();
        if (confirmed.Length == 0)
            return new("Điểm phát âm", "Chưa đủ dữ liệu", notes);

        return new("Điểm một phần",
            $"{confirmed.Sum(row => row.Criterion.Score.GetValueOrDefault())}/{confirmed.Sum(row => row.Criterion.Maximum)}",
            $"{confirmed.Length}/{criteria.Count} tiêu chí đã chấm đủ. {notes}".TrimEnd());
    }

    private static string PartialAssessmentMessage(PronunciationScores scores)
    {
        var missing = new[]
        {
            scores.Initials.Targets > 0 && (scores.Initials.Score is null || scores.Initials.Evaluated < scores.Initials.Targets) ? "phụ âm đầu" : null,
            scores.Finals.Score is null || scores.Finals.Evaluated < scores.Finals.Targets ? "phần vần" : null,
            scores.Tones.Score is null || scores.Tones.Evaluated < scores.Tones.Targets ? "thanh điệu" : null
        }.OfType<string>().ToArray();
        return missing.Length > 0
            ? $"Một số âm tiết còn thiếu dữ liệu về {string.Join(", ", missing)}. Mở nhận xét từng âm để xem chi tiết."
            : "Cần một bản thu rõ hơn để tính tổng điểm. Hãy thử thu lại.";
    }

    private async Task<PronunciationAssessment> AnalyzeRecordingAsync(string audioPath, string cleanedPath, string playbackPath,
        CancellationTokenSource request, bool driftRemoved)
    {
        StatusMessage = _pronunciationService.IsWarmingUp
            ? "Đang chuẩn bị bộ chấm phát âm lần đầu…"
            : "Đang lọc tiếng nền trong bản thu…";
        PronunciationAssessment preparation;
        try
        {
            preparation = await _pronunciationService.PrepareAudioAsync(audioPath, cleanedPath, request.Token, playbackPath);
        }
        catch (Exception ex) when (!request.IsCancellationRequested)
        {
            Debug.WriteLine(ex);
            preparation = new("filter_error");
        }
        request.Token.ThrowIfCancellationRequested();
        if (preparation.PlaybackReady) SetPlaybackPath(playbackPath);
        if (preparation.Status != "ok")
        {
            StatusMessage = string.Empty;
            return preparation.Status == "error" ? new("filter_error") : preparation;
        }

        var recognition = RecognizeSpeechAsync(cleanedPath, audioPath, request);
        PronunciationStatus = "Bước 3/6 · Đang nhận dạng và phân tích âm vị…";
        var progress = new Progress<string>(stage =>
        {
            if (!_isActive || _transcription != request || request.IsCancellationRequested || PronunciationSummary is not null) return;
            PronunciationStatus = stage switch
            {
                "loading_model" => "Bước 3/6 · Đang nạp mô hình phát âm lần đầu…",
                "phonemes" => "Bước 3/6 · Phân tích thanh mẫu, vận mẫu và âm tiết…",
                "tones" => "Bước 4/6 · Đo cao độ F0 và phân tích thanh điệu…",
                "scoring" => "Bước 5/6 · Tổng hợp điểm…",
                _ => PronunciationStatus
            };
        });
        var result = await _pronunciationService.AssessRecordingAsync(cleanedPath, CurrentHanzi, CurrentPinyin,
            recognition, progress, request.Token, audioPath, preparation.TrimStartSeconds, driftRemoved || preparation.RumbleDominant,
            sentenceMode: IsSentenceMode);
        request.Token.ThrowIfCancellationRequested();
        ApplyRecognition(await recognition, result);
        return result;
    }

    private void ApplyRecognition(FunAsrTranscription transcription, PronunciationAssessment result)
    {
        HeardPinyin = result.HeardPinyin ?? string.Empty;
        if (result.PreferredTranscript is { Length: > 0 } preferred)
        {
            TranscriptHeading = result.TranscriptUncertain ? "Chữ Hán dự đoán" : "Văn bản nhận dạng";
            TranscribedText = preferred;
            StatusMessage = (result.Status, result.UsedLessonSpelling, result.TranscriptUncertain, result.AlternateTranscript) switch
            {
                ("low_frequency_noise" or "ipa_uncertain", _, _, _) => "Chữ trên là dự đoán. Tín hiệu thu được chưa đủ rõ để chấm phát âm.",
                (_, true, _, { Length: > 0 } homophone) => $"Có chữ đồng âm. Qz ưu tiên cách viết trong bài. Phương án khác là {homophone}.",
                (_, _, true, { Length: > 0 } alternative) => $"Chưa chắc chữ nhận dạng. Phương án khác là {alternative}.",
                (_, _, true, _) => "Chưa đủ tín hiệu để xác nhận chữ trên.",
                (_, _, false, { Length: > 0 } alternative) => $"Phương án nhận dạng khác là {alternative}.",
                _ => string.Empty
            };
        }
        else if (result.TranscriptUncertain)
        {
            TranscriptHeading = "Nhận dạng lời nói";
            TranscribedText = string.Empty;
            StatusMessage = result.AlternateTranscript is { Length: > 0 } prediction
                ? $"Chưa xác nhận được chữ Hán. Dự đoán {prediction} chưa khớp với âm nghe được."
                : "Chưa xác nhận được chữ Hán từ bản thu.";
        }
        else if (transcription.BestAvailableText is { Length: > 0 } prediction)
        {
            TranscriptHeading = "Chữ Hán dự đoán";
            TranscribedText = prediction;
            StatusMessage = "Chữ trên chưa được đối chiếu với âm đọc.";
        }
    }

    private async Task<FunAsrTranscription> RecognizeSpeechAsync(string audioPath, string? originalPath, CancellationTokenSource request)
    {
        StatusMessage = "Đang chuẩn bị nhận dạng giọng nói…";
        bool recognizing = true;
        var progress = new Progress<string>(message =>
        {
            if (recognizing && _isActive && _transcription == request && !request.IsCancellationRequested) StatusMessage = message;
        });

        try
        {
            var result = await _transcriptionService.TranscribeAsync(audioPath, progress, request.Token, originalPath,
                checkShortWord: !IsSentenceMode);
            request.Token.ThrowIfCancellationRequested();

            string bestAvailableText = result.BestAvailableText;
            if (originalPath is null && bestAvailableText.Length > 0)
            {
                TranscriptHeading = "Chữ Hán dự đoán";
                TranscribedText = bestAvailableText;
            }
            StatusMessage = (result.RecordingIssue, bestAvailableText.Length, originalPath) switch
            {
                (null, 0, _) => "Chưa nhận ra lời nói. Hãy nghe lại bản thu hoặc thử nói rõ hơn.",
                (null, _, not null) => "Đang đối chiếu chữ nhận dạng với âm đọc…",
                _ => string.Empty
            };
            return result;
        }
        catch (Exception ex) when (!request.IsCancellationRequested)
        {
            Debug.WriteLine(ex);
            if (_isActive)
            {
                StatusMessage = ex is HttpRequestException or TimeoutException
                    ? "Không tải được mô hình FunASR. Hãy kiểm tra kết nối mạng rồi thử lại."
                    : "FunASR gặp lỗi khi xử lý bản thu. Hãy thử thu âm lại.";
            }
            return new(string.Empty);
        }
        finally
        {
            recognizing = false;
        }
    }

    private async Task LoadVocabForLevelAsync(string level, ChineseVocabulary? initialWord = null, IReadOnlyList<ChineseVocabulary>? lessonWords = null)
    {
        if (!CanChangeWord()) return;

        string previousStatus = StatusMessage;
        _isLoadingLevel = true;
        OnPropertyChanged(nameof(CanSelectLesson));
        StatusMessage = "Đang tải từ vựng…";
        CommandManager.InvalidateRequerySuggested();
        try
        {
            var vocabulary = lessonWords is null
                ? _hskService.GetVocabulariesAsync(level, limit: int.MaxValue, throwOnError: true)
                : Task.FromResult(lessonWords.ToList());
            var progress = LoadPracticedKeysAsync();
            await Task.WhenAll(vocabulary, progress);
            var list = await vocabulary;
            if (!_isActive) return;

            if (list.Count == 0)
            {
                ProgressMessage = $"Chưa có từ vựng cho {level}.";
                StatusMessage = previousStatus;
                return;
            }

            CurrentLevel = level;

            var keys = await progress;
            _progressLoaded = keys is not null;
            _practicedKeys = keys ?? [];
            ProgressMessage = _progressLoaded ? string.Empty : _progressStore is null
                ? "Đăng nhập bằng tài khoản để lưu tiến độ luyện nói."
                : "Chưa tải được tiến độ từ cơ sở dữ liệu. Hãy chọn lại cấp độ để thử tải lại.";

            int initialIndex = initialWord is null
                ? list.FindIndex(word => !HasPracticed(word))
                : list.FindIndex(word => word.Id == initialWord.Id);
            _vocabPool = list;
            _currentIndex = Math.Max(0, initialIndex);
            DisplayCurrent();
        }
        catch (Exception ex)
        {
            Debug.WriteLine(ex);
            if (_isActive)
            {
                StatusMessage = previousStatus;
                ProgressMessage = $"Không tải được từ vựng cho {level}. Hãy kiểm tra kết nối cơ sở dữ liệu.";
            }
        }
        finally
        {
            _isLoadingLevel = false;
            OnPropertyChanged(nameof(CanSelectLesson));
            CommandManager.InvalidateRequerySuggested();
        }
    }

    private async Task<HashSet<string>?> LoadPracticedKeysAsync()
    {
        try { return _progressStore is null ? null : await _progressStore.LoadAsync(); }
        catch (Exception ex) { Debug.WriteLine(ex); return null; }
    }

    private bool HasPracticed(ChineseVocabulary word) => _practicedKeys.Count > 0 && (word.SpeakingProgressKeys.Count > 0
        ? word.SpeakingProgressKeys.Any(_practicedKeys.Contains)
        : _practicedKeys.Contains(SpeakingProgressStore.WordKey(word)));

    private void RefreshSpeakingProgress()
    {
        SpeakingLessons = _vocabPool.Chunk(_wordsPerLesson).Select((words, index) =>
        {
            int practiced = words.Count(HasPracticed);
            string state = !_progressLoaded ? "Chưa rõ tiến độ"
                : practiced == words.Length ? "Đã luyện hết"
                : practiced > 0 ? "Đang học" : "Chưa học";
            string count = _progressLoaded ? $" · {practiced}/{words.Length} từ" : string.Empty;
            return new SpeakingLessonChoice(index + 1, $"Bài {index + 1} · {state}{count}");
        }).ToArray();
        int start = _currentIndex / _wordsPerLesson * _wordsPerLesson;
        SpeakingWords = _vocabPool.Skip(start).Take(_wordsPerLesson).Select((word, offset) =>
        {
            bool practiced = HasPracticed(word);
            int index = start + offset;
            return new SpeakingWordChoice(index, word.Word, word.Pinyin,
                practiced ? "Đã luyện" : _progressLoaded ? "Chưa luyện" : "Chưa rõ tiến độ",
                practiced, index == _currentIndex);
        }).ToArray();
        OnPropertyChanged(nameof(HasSpeakingWords));
        OnPropertyChanged(nameof(SpeakingLessons));
        OnPropertyChanged(nameof(SpeakingWords));
        OnPropertyChanged(nameof(SelectedLessonNumber));
    }

    internal static bool CountsAsWordPractice(PronunciationAssessment result, bool sentenceMode) =>
        !sentenceMode && result.Status is "ok" or "model_disagreement" &&
        result.Scores is { Syllables.Evaluated: > 0 } &&
        result.Syllables?.Any(row => row.TargetIndex is not null &&
            row.Outcome is "match" or "tone_mismatch" or "tone_uncertain" or "syllable_mismatch") == true;

    private async Task SaveSpeakingProgressAsync(PronunciationAssessment result)
    {
        if (_progressStore is null || !CountsAsWordPractice(result, IsSentenceMode)) return;
        var word = CurrentVocabulary;
        if (HasPracticed(word)) return;
        string key = SpeakingProgressStore.WordKey(word);

        _savingProgress = true;
        OnPropertyChanged(nameof(CanCancelAnalysis));
        CommandManager.InvalidateRequerySuggested();
        try
        {
            await _progressStore.SaveAsync(key);
            if (!_isActive) return;
            _practicedKeys.Add(key);
            if (_progressLoaded) ProgressMessage = string.Empty;
            RefreshSpeakingProgress();
        }
        catch (Exception ex)
        {
            Debug.WriteLine(ex);
            if (_isActive) ProgressMessage = "Chưa lưu được lượt luyện này. Hãy kiểm tra kết nối và thu lại để thử lưu.";
        }
        finally
        {
            _savingProgress = false;
        }
    }

    private void DisplayCurrent()
    {
        var item = CurrentVocabulary;
        if (IsSentenceMode && !HasExampleSentence) IsSentenceMode = false;

        CurrentHanzi = IsSentenceMode ? item.ExampleHanzi! : item.Word;
        CurrentPinyin = IsSentenceMode ? item.ExamplePinyin ?? string.Empty : item.Pinyin;
        CurrentMeaning = IsSentenceMode ? item.ExampleMeaning ?? string.Empty : item.Meaning;
        LessonTitle = _roadmapLessonTitle ?? $"Bài {(_currentIndex / _wordsPerLesson) + 1} • {item.Level}";
        SampleDialogue = HasExampleSentence
            ? $"{item.ExampleHanzi} ({item.ExamplePinyin}) - {item.ExampleMeaning}"
            : $"{item.Word}! {item.Pinyin}! {item.Meaning}";
        OnPropertyChanged(nameof(HasExampleSentence));
        RefreshSpeakingProgress();
        _previousFocus = null;
        _previousToneCount = null;

        ClearRecording();
        StatusMessage = ReadyMessage;
        CommandManager.InvalidateRequerySuggested();
    }

    private bool CanSelectPracticeMode(object? parameter) =>
        CanChangeWord() && (parameter is "Word" || parameter is "Sentence" && HasExampleSentence);

    private void SelectPracticeMode(object? parameter)
    {
        bool readSentence = parameter is "Sentence";
        if (!CanSelectPracticeMode(parameter) || IsSentenceMode == readSentence) return;

        IsSentenceMode = readSentence;
        DisplayCurrent();
    }

    private void ClearRecording()
    {
        ClearSamplePlayback();
        _recorderService.StopPlayback();
        if (_playbackAudioPath is string playbackPath)
        {
            SetPlaybackPath(null);
            DeleteAudioFile(playbackPath);
        }
        TranscribedText = string.Empty;
        TranscriptHeading = "Văn bản nhận dạng";
        HeardPinyin = string.Empty;
        PronunciationStatus = PronunciationReadyMessage;
        RetryComparison = string.Empty;
        PronunciationSyllables = [];
        PronunciationCriteria = [];
        PronunciationSummary = null;
        PronunciationPace = string.Empty;
        ShowSentenceRetry = false;
        if (_recordedAudioPath is string path)
        {
            _recordedAudioPath = null;
            OnPropertyChanged(nameof(HasRecorded));
            if (_transcription is null) DeleteAudioFile(path);
        }
    }

    private static void DeleteAudioFile(string path)
    {
        try
        {
            File.Delete(path);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            Debug.WriteLine(ex);
        }
    }

    public void Deactivate()
    {
        _isActive = false;
        _transcription?.Cancel();
        _recorderService.CancelRecording();
        IsRecording = false;
        ClearRecording();
    }

    private bool CanChangeWord() => _isActive && !IsRecording && !_isTranscribing && !_isLoadingLevel;

    private bool CanAdvance() => CanChangeWord() && _currentIndex + 1 < _vocabPool.Count;

    private void NextWord()
    {
        if (CanAdvance())
        {
            _currentIndex++;
            DisplayCurrent();
        }
    }
}
