using System.Net;
using System.Net.Http;
using System.Net.Http.Json;
using System.Text.Json;
using QuizApp.Models;

namespace QuizApp.Services;

public sealed class ChatService
{
    private const string Model = "qwen2.5:1.5b";
    private const string TutorPrompt = """
        Bạn là trợ lý học tiếng Trung của Mộc Ngữ. Chỉ hỗ trợ từ vựng, dịch câu, ngữ pháp HSK
        và luyện hội thoại tiếng Trung. Trả lời ngắn gọn bằng tiếng Việt, phù hợp với học sinh.
        Với mỗi ví dụ tiếng Trung, ghi chữ Hán, Pinyin có dấu thanh và nghĩa tiếng Việt.
        Nếu chưa chắc về câu trả lời, hãy nói rõ. Với câu hỏi ngoài phạm vi, mời người học quay lại chủ đề tiếng Trung.
        """;

    private static readonly HttpClient Client = new(new SocketsHttpHandler
    {
        AllowAutoRedirect = false,
        UseProxy = false,
        ConnectTimeout = TimeSpan.FromSeconds(4)
    })
    {
        BaseAddress = new Uri("http://127.0.0.1:11434/"),
        Timeout = TimeSpan.FromMinutes(2)
    };

    public async Task<string> SendMessageAsync(
        IReadOnlyList<ChatMessage> history, string prompt, CancellationToken cancellationToken)
    {
        var messages = new List<ChatTurn> { new("system", TutorPrompt) };
        messages.AddRange(history.TakeLast(6)
            .Select(message => new ChatTurn(message.IsUser ? "user" : "assistant", message.Content)));
        messages.Add(new ChatTurn("user", prompt));

        var payload = new
        {
            model = Model,
            messages,
            stream = false,
            options = new { temperature = 0.2, num_predict = 320 }
        };

        try
        {
            using var response = await Client.PostAsJsonAsync("api/chat", payload, cancellationToken);
            if (response.StatusCode == HttpStatusCode.NotFound)
                throw new ChatServiceException($"Chưa tìm thấy mô hình. Chạy ollama pull {Model} rồi gửi lại.");

            if (!response.IsSuccessStatusCode)
                throw new ChatServiceException($"Ollama trả về lỗi {(int)response.StatusCode}. Hãy thử lại.");

            var reply = await response.Content.ReadFromJsonAsync<ChatReply>(cancellationToken);
            if (string.IsNullOrWhiteSpace(reply?.Message?.Content))
                throw new ChatServiceException("Mô hình chưa trả về câu trả lời. Hãy thử hỏi ngắn hơn.");

            return reply.Message.Content.Trim();
        }
        catch (HttpRequestException)
        {
            throw new ChatServiceException("Chưa kết nối được Ollama. Mở Ollama hoặc chạy run.ps1 rồi gửi lại.");
        }
        catch (JsonException)
        {
            throw new ChatServiceException("Ứng dụng không đọc được câu trả lời từ Ollama. Hãy thử lại.");
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            throw new ChatServiceException("Ollama phản hồi quá chậm. Hãy thử gửi câu hỏi ngắn hơn.");
        }
    }

    private sealed record ChatTurn(string Role, string Content);
    private sealed record ChatReply(ChatTurn? Message);
}

internal sealed class ChatServiceException(string message) : Exception(message);
