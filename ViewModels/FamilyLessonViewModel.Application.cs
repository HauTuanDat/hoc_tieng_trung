using System.Windows.Input;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public sealed partial class FamilyLessonViewModel
{
    private readonly LessonApplication? _application;
    private bool _showTranscript;
    private bool _showVietnamese;
    private bool _draftChanged;

    private bool IsSituationReview => _card?.Exercise == FamilyExercise.ApplicationReview;
    public bool IsSituation => _card?.Exercise is FamilyExercise.Application or FamilyExercise.ApplicationReview;
    public bool IsWriting => _card?.Exercise == FamilyExercise.Application && _session.WritingResponse;
    public bool IsSituationQuestion => IsSituation && !IsWriting;
    public bool ListenFirst => _application?.ListenFirst == true;
    public bool ShowTranscriptButton => IsSituationQuestion && ListenFirst && !HasAnswer;
    public bool ShowSituationText => IsSituationQuestion && (!ListenFirst || _showTranscript || HasAnswer);
    public bool ShowTranslationButton => IsSituationQuestion && HasAnswer;
    public bool ShowTranslation => ShowTranslationButton && _showVietnamese;
    public string TranslationLabel => ShowTranslation ? "Ẩn bản dịch" : "Xem bản dịch tiếng Việt";
    public string TranscriptLabel => _showTranscript ? "Ẩn lời thoại" : "Xem lời thoại";
    public string? SituationText => IsSituationReview ? _application?.Review.Context : _application?.Context;
    public string? SituationVietnamese => IsSituationReview ? _application?.Review.Vietnamese : _application?.ContextVietnamese;
    private string SituationQuestion => IsSituationReview ? _application!.Review.Question : _application!.Question;
    private string SituationCorrect => IsSituationReview ? _application!.Review.Correct : _application!.Correct;
    private string SituationExplanation => IsSituationReview ? _application!.Review.Explanation : _application!.Explanation;
    public string? ResponseChecklist => _application?.Checklist;
    public string? ExampleResponse => _application?.Example;
    public string? ExampleTranslation => _application?.ExampleVietnamese;
    public bool ShowModel => IsWriting && _session.ComparedResponse;
    public string Response
    {
        get => _session.Response;
        set
        {
            if (_session.Response == value) return;
            _session.Response = value;
            _session.ComparedResponse = false;
            _draftChanged = true;
            OnPropertyChanged(nameof(ShowModel));
            CommandManager.InvalidateRequerySuggested();
        }
    }

    public ICommand TranscriptCommand { get; private set; } = null!;
    public ICommand TranslationCommand { get; private set; } = null!;
    public ICommand CompareResponseCommand { get; private set; } = null!;
    public ICommand FinishResponseCommand { get; private set; } = null!;

    private void InitializeApplicationCommands()
    {
        TranscriptCommand = new RelayCommand(() => { _showTranscript = !_showTranscript; NotifyCard(); }, () => ShowTranscriptButton);
        TranslationCommand = new RelayCommand(() => { _showVietnamese = !_showVietnamese; NotifyCard(); }, () => ShowTranslationButton);
        CompareResponseCommand = new RelayCommand(() =>
        {
            _session.ComparedResponse = true;
            Save();
            NotifyCard();
        }, () => IsWriting && !ShowModel && !string.IsNullOrWhiteSpace(Response));
        FinishResponseCommand = new RelayCommand(() =>
        {
            _session.ApplicationCompleted = true;
            _session.ApplicationReview.Schedule(Today, true, false);
            Save();
            if (_storageStatus.Length > 0)
            {
                _session.ApplicationCompleted = false;
                _session.ApplicationReview.Due = null;
                NotifyCard();
                return;
            }
            RecordCompletion();
            OpenNextCard();
        }, () => ShowModel && !string.IsNullOrWhiteSpace(Response));
    }

    private void SaveDraft()
    {
        if (!_draftChanged) return;
        Save();
        _draftChanged = _storageStatus.Length > 0;
    }

    private async Task PlaySituationAsync()
    {
        if (SituationText is not { } text) return;
        var request = ++_audioRequest;
        bool played = !SoundService.Instance.IsMuted && await _audio.TryPlayAsync(text);
        if (request != _audioRequest) return;
        _playedPrompt |= played;
        _audioStatus = played ? "" : "Chưa phát được âm thanh. Bạn có thể xem lời thoại.";
        NotifyCard();
    }
}
