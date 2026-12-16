using System.Diagnostics;
using System.IO;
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

    private static readonly SemaphoreSlim StartupGate = new(1, 1);
    private static Task? _warmUpTask;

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

    public static void StartWarmUp()
    {
        if (_warmUpTask is { IsCompleted: false })
            return;

        _warmUpTask = Task.Run(async () =>
        {
            try
            {
                await EnsureRuntimeReadyAsync(CancellationToken.None).ConfigureAwait(false);
                using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(25));
                using var _ = await Client.PostAsJsonAsync(
                    "api/generate",
                    new { model = Model, prompt = "", keep_alive = "30m" },
                    cts.Token).ConfigureAwait(false);
            }
            catch (Exception ex)
            {
                Debug.WriteLine(ex);
            }
        });
    }

    public async Task<string> SendMessageAsync(
        IReadOnlyList<ChatMessage> history, string prompt, CancellationToken cancellationToken)
    {
        await EnsureRuntimeReadyAsync(cancellationToken).ConfigureAwait(false);

        var messages = new List<ChatTurn> { new("system", TutorPrompt) };
        messages.AddRange(history.TakeLast(6)
            .Select(message => new ChatTurn(message.IsUser ? "user" : "assistant", message.Content)));
        messages.Add(new ChatTurn("user", prompt));

        var payload = new
        {
            model = Model,
            messages,
            stream = false,
            keep_alive = "30m",
            options = new { temperature = 0.2, num_predict = 320 }
        };

        try
        {
            using var response = await Client.PostAsJsonAsync("api/chat", payload, cancellationToken).ConfigureAwait(false);
            if (response.StatusCode == HttpStatusCode.NotFound)
                throw new ChatServiceException("Mô hình Trợ lý AI chưa sẵn sàng. Vui lòng thử lại sau giây lát.");

            if (!response.IsSuccessStatusCode)
                throw new ChatServiceException("Trợ lý AI đang bận xử lý. Bạn hãy thử gửi lại sau ít giây nhé.");

            var reply = await response.Content.ReadFromJsonAsync<ChatReply>(cancellationToken).ConfigureAwait(false);
            if (string.IsNullOrWhiteSpace(reply?.Message?.Content))
                throw new ChatServiceException("Trợ lý AI chưa tạo được câu trả lời. Hãy thử đặt câu hỏi ngắn gọn hơn.");

            return reply.Message.Content.Trim();
        }
        catch (HttpRequestException)
        {
            throw new ChatServiceException("Trợ lý AI đang khởi động, bạn vui lòng chờ vài giây rồi gửi lại nhé.");
        }
        catch (JsonException)
        {
            throw new ChatServiceException("Không đọc được phản hồi từ Trợ lý AI. Hãy thử gửi lại.");
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            throw new ChatServiceException("Trợ lý AI phản hồi hơi lâu. Hãy thử hỏi câu ngắn gọn hơn nhé.");
        }
    }

    private static async Task EnsureRuntimeReadyAsync(CancellationToken cancellationToken)
    {
        if (await IsRuntimeHealthyAsync(cancellationToken).ConfigureAwait(false))
            return;

        await StartupGate.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            if (await IsRuntimeHealthyAsync(cancellationToken).ConfigureAwait(false))
                return;

            var runtimeDir = FindBundledRuntimeDirectory();
            if (runtimeDir is null)
                return;

            var exePath = Path.Combine(runtimeDir, "ollama", "ollama.exe");
            var modelsDir = Path.Combine(runtimeDir, "models");
            if (!File.Exists(exePath))
                return;

            var psi = new ProcessStartInfo(exePath, "serve")
            {
                WorkingDirectory = runtimeDir,
                UseShellExecute = false,
                CreateNoWindow = true
            };
            psi.Environment["OLLAMA_HOST"] = "127.0.0.1:11434";
            psi.Environment["OLLAMA_NO_CLOUD"] = "1";
            if (Directory.Exists(modelsDir))
                psi.Environment["OLLAMA_MODELS"] = modelsDir;

            try
            {
                Process.Start(psi);
            }
            catch (Exception ex)
            {
                Debug.WriteLine(ex);
                return;
            }

            for (int attempt = 0; attempt < 36; attempt++)
            {
                await Task.Delay(250, cancellationToken).ConfigureAwait(false);
                if (await IsRuntimeHealthyAsync(cancellationToken).ConfigureAwait(false))
                    return;
            }
        }
        finally
        {
            StartupGate.Release();
        }
    }

    private static async Task<bool> IsRuntimeHealthyAsync(CancellationToken outerToken)
    {
        try
        {
            using var cts = CancellationTokenSource.CreateLinkedTokenSource(outerToken);
            cts.CancelAfter(TimeSpan.FromMilliseconds(1400));
            using var res = await Client.GetAsync("api/version", cts.Token).ConfigureAwait(false);
            return res.IsSuccessStatusCode;
        }
        catch
        {
            return false;
        }
    }

    private static string? FindBundledRuntimeDirectory()
    {
        var seeds = new[]
        {
            AppContext.BaseDirectory,
            Directory.GetCurrentDirectory()
        };

        foreach (var seed in seeds)
        {
            if (string.IsNullOrWhiteSpace(seed)) continue;
            var dir = new DirectoryInfo(seed);
            while (dir is not null)
            {
                var candidate = Path.Combine(dir.FullName, "artifacts", "chat-runtime");
                if (File.Exists(Path.Combine(candidate, "ollama", "ollama.exe")))
                    return candidate;
                dir = dir.Parent;
            }
        }

        return null;
    }

    private sealed record ChatTurn(string Role, string Content);
    private sealed record ChatReply(ChatTurn? Message);
}

public sealed class ChatServiceException(string message) : Exception(message);
