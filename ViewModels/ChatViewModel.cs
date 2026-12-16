using System.Collections.ObjectModel;
using QuizApp.Models;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public sealed class ChatViewModel : ViewModelBase
{
    private readonly ChatService _chatService = new();
    private readonly List<ChatMessage> _history = [];
    private CancellationTokenSource? _pendingReply;
    private string _inputText = string.Empty;
    private string _statusMessage = string.Empty;
    private bool _isBusy;

    public ChatViewModel()
    {
        SendCommand = new RelayCommand(async () => await SendMessageAsync(InputText),
            () => !IsBusy && !string.IsNullOrWhiteSpace(InputText));
        SendSuggestionCommand = new RelayCommand(async parameter =>
        {
            if (parameter is string text)
                await SendMessageAsync(text);
        }, parameter => !IsBusy && parameter is string text && !string.IsNullOrWhiteSpace(text));
        ClearChatCommand = new RelayCommand(ResetConversation);
        ChatService.StartWarmUp();
        ResetConversation();
    }

    public ObservableCollection<ChatMessage> Messages { get; } = [];

    public string InputText
    {
        get => _inputText;
        set
        {
            if (SetProperty(ref _inputText, value))
                SendCommand.RaiseCanExecuteChanged();
        }
    }

    public string StatusMessage
    {
        get => _statusMessage;
        private set => SetProperty(ref _statusMessage, value);
    }

    public bool IsBusy
    {
        get => _isBusy;
        private set
        {
            if (SetProperty(ref _isBusy, value))
                SendCommand.RaiseCanExecuteChanged();
        }
    }

    public RelayCommand SendCommand { get; }
    public RelayCommand SendSuggestionCommand { get; }
    public RelayCommand ClearChatCommand { get; }

    public void ResetConversation()
    {
        var pendingReply = _pendingReply;
        _pendingReply = null;
        pendingReply?.Cancel();
        IsBusy = false;

        _history.Clear();
        Messages.Clear();
        InputText = string.Empty;
        StatusMessage = string.Empty;
        Messages.Add(new ChatMessage
        {
            Sender = "AI",
            Content = "Xin chào! Mình là Trợ lý AI Mộc Ngữ 🐼\nBạn có thể hỏi mình nghĩa từ vựng HSK, cách đặt câu, phân biệt từ gần nghĩa hoặc luyện hội thoại tiếng Trung."
        });
    }

    private async Task SendMessageAsync(string text)
    {
        if (IsBusy || string.IsNullOrWhiteSpace(text))
            return;

        string prompt = text.Trim();
        if (prompt == InputText.Trim())
            InputText = string.Empty;

        using var request = new CancellationTokenSource();
        _pendingReply = request;
        IsBusy = true;
        StatusMessage = string.Empty;
        var question = new ChatMessage { Sender = "User", Content = prompt };
        Messages.Add(question);

        try
        {
            string reply = await _chatService.SendMessageAsync(_history, prompt, request.Token);
            if (request.IsCancellationRequested)
                return;

            var answer = new ChatMessage { Sender = "AI", Content = reply };
            Messages.Add(answer);
            _history.Add(question);
            _history.Add(answer);
        }
        catch (OperationCanceledException) when (request.IsCancellationRequested)
        {
        }
        catch (ChatServiceException ex)
        {
            if (!request.IsCancellationRequested)
            {
                Messages.Remove(question);
                if (string.IsNullOrWhiteSpace(InputText))
                    InputText = prompt;
                StatusMessage = ex.Message;
            }
        }
        finally
        {
            if (ReferenceEquals(_pendingReply, request))
            {
                _pendingReply = null;
                IsBusy = false;
            }
        }
    }
}
