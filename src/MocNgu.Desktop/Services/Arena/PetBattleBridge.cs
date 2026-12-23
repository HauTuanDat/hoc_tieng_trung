using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using QuizApp.Models;

namespace QuizApp.Services;

public sealed record ArenaQuestionPayload(
    string Prompt,
    string Explanation,
    string QuestionText,
    string[] Options,
    int CorrectIndex,
    bool HasAudio = false);

public sealed record ArenaMatchPayload(
    string MatchId,
    string PlayerName,
    string Level,
    string Mode,
    string PlayerPet,
    string BotPet,
    ArenaQuestionPayload[] Questions,
    string LessonTitle = "",
    int QuestionSeconds = 60,
    bool IsPractice = false,
    bool ReduceEffects = false, int GraphicsTier = 1, bool Muted = false);

public sealed record ArenaMatchResult(
    bool Completed,
    bool Aborted,
    int CorrectCount,
    int TotalAnswered,
    int DurationSeconds,
    bool PlayerWon,
    bool ScoreEligible = true,
    bool RuntimeFailed = false);

/// <summary>
/// Local HTTP bridge between Moc Ngu (WPF) and the Pet Battle Unity runtime.
/// Supports both single-match and persistent standby preload mode.
/// </summary>
public sealed class PetBattleBridge : IDisposable
{
    private static readonly string[] AllPets = ArenaCompanion.All.Select(pet => pet.Id).ToArray();
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping
    };

    private readonly HttpListener _listener;
    private readonly CancellationTokenSource _cts = new();
    private readonly object _sync = new();
    private readonly string?[] _audioPaths;
    private byte[]? _matchJsonBytes;
    private TaskCompletionSource<ArenaMatchResult> _resultTcs = new(TaskCreationOptions.RunContinuationsAsynchronously);

    public int Port { get; }
    public Task<ArenaMatchResult> ResultTask
    {
        get { lock (_sync) return _resultTcs.Task; }
    }

    public PetBattleBridge(ArenaMatchPayload? initialPayload = null, IReadOnlyList<string?>? audioPaths = null)
    {
        Port = FindFreePort();
        _audioPaths = audioPaths?.ToArray() ?? [];
        if (initialPayload != null)
            _matchJsonBytes = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(initialPayload, JsonOptions));

        _listener = new HttpListener();
        _listener.Prefixes.Add($"http://127.0.0.1:{Port}/");
        _listener.Start();
        _ = ListenLoopAsync(_cts.Token);
    }

    public Task<ArenaMatchResult> StartMatch(ArenaMatchPayload payload)
    {
        lock (_sync)
        {
            _matchJsonBytes = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(payload, JsonOptions));
            _resultTcs = new TaskCompletionSource<ArenaMatchResult>(TaskCreationOptions.RunContinuationsAsynchronously);
            return _resultTcs.Task;
        }
    }

    public void ClearMatch()
    {
        lock (_sync)
        {
            _matchJsonBytes = null;
        }
    }

    public static string PickBotPet(string playerPet)
    {
        var others = AllPets.Where(p => !string.Equals(p, playerPet, StringComparison.OrdinalIgnoreCase)).ToArray();
        return others[Random.Shared.Next(others.Length)];
    }

    public static ArenaMatchPayload BuildPayload(
        string playerName,
        string level,
        string mode,
        string playerPet,
        IEnumerable<Question> questions)
    {
        var items = questions.Select(q =>
        {
            int correctIndex = (q.CorrectAnswer ?? "A").Trim().ToUpperInvariant() switch
            {
                "B" => 1,
                "C" => 2,
                "D" => 3,
                _ => 0
            };
            return new ArenaQuestionPayload(
                q.Prompt ?? string.Empty,
                q.Explanation ?? string.Empty,
                q.QuestionText ?? string.Empty,
                [q.OptionA ?? string.Empty, q.OptionB ?? string.Empty, q.OptionC ?? string.Empty, q.OptionD ?? string.Empty],
                correctIndex);
        }).ToArray();

        return new ArenaMatchPayload(
            Guid.NewGuid().ToString("N"),
            string.IsNullOrWhiteSpace(playerName) ? "Người học" : playerName,
            level,
            mode,
            playerPet,
            PickBotPet(playerPet),
            items);
    }

    public static string? FindPetBattleExecutable()
    {
        string[] candidates =
        [
            Path.Combine(AppContext.BaseDirectory, "Game", "PetBattle.exe"),
            Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "..", "game", "PetBattle", "PetBattle.exe")),
            Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "Game", "PetBattle.exe"))
        ];
        return candidates.FirstOrDefault(exe =>
        {
            string directory = Path.GetDirectoryName(exe)!;
            return File.Exists(exe)
                && File.Exists(Path.Combine(directory, "UnityPlayer.dll"))
                && File.Exists(Path.Combine(directory, "PetBattle_Data", "globalgamemanagers"));
        });
    }

    public void CancelIfPending(bool runtimeFailed = false)
    {
        lock (_sync)
        {
            _matchJsonBytes = null;
            _resultTcs.TrySetResult(new ArenaMatchResult(false, true, 0, 0, 0, false, RuntimeFailed: runtimeFailed));
        }
    }

    private async Task ListenLoopAsync(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested && _listener.IsListening)
        {
            HttpListenerContext ctx;
            try
            {
                ctx = await _listener.GetContextAsync();
            }
            catch
            {
                break;
            }

            _ = HandleRequestAsync(ctx);
        }
    }

    private async Task HandleRequestAsync(HttpListenerContext ctx)
    {
        try
        {
            string path = ctx.Request.Url?.AbsolutePath ?? "/";
            if (ctx.Request.HttpMethod == "GET" && path.Equals("/match", StringComparison.OrdinalIgnoreCase))
            {
                byte[]? bytes;
                lock (_sync) bytes = _matchJsonBytes;

                if (bytes == null)
                {
                    ctx.Response.StatusCode = 204;
                    ctx.Response.Close();
                    return;
                }

                ctx.Response.StatusCode = 200;
                ctx.Response.ContentType = "application/json; charset=utf-8";
                ctx.Response.ContentLength64 = bytes.Length;
                await ctx.Response.OutputStream.WriteAsync(bytes);
                ctx.Response.Close();
                return;
            }

            if (ctx.Request.HttpMethod == "GET" && path.StartsWith("/audio/", StringComparison.Ordinal))
            {
                lock (_sync)
                {
                    if (_matchJsonBytes == null)
                    {
                        ctx.Response.StatusCode = 404;
                        ctx.Response.Close();
                        return;
                    }
                }

                if (!int.TryParse(path.AsSpan(7), out int index) || (uint)index >= (uint)_audioPaths.Length ||
                    _audioPaths[index] is not { } file || !File.Exists(file))
                {
                    ctx.Response.StatusCode = 404;
                    ctx.Response.Close();
                    return;
                }

                byte[] sample = await File.ReadAllBytesAsync(file, _cts.Token);
                ctx.Response.ContentType = "audio/wav";
                ctx.Response.ContentLength64 = sample.Length;
                await ctx.Response.OutputStream.WriteAsync(sample, _cts.Token);
                ctx.Response.Close();
                return;
            }

            if (ctx.Request.HttpMethod == "POST" && path.Equals("/result", StringComparison.OrdinalIgnoreCase))
            {
                using var reader = new StreamReader(ctx.Request.InputStream, Encoding.UTF8);
                string body = await reader.ReadToEndAsync();
                var result = JsonSerializer.Deserialize<ArenaMatchResult>(body, JsonOptions)
                             ?? new ArenaMatchResult(false, true, 0, 0, 0, false);

                lock (_sync)
                {
                    _matchJsonBytes = null;
                    _resultTcs.TrySetResult(result);
                }

                byte[] ok = Encoding.UTF8.GetBytes("{\"ok\":true}");
                ctx.Response.StatusCode = 200;
                ctx.Response.ContentType = "application/json; charset=utf-8";
                ctx.Response.ContentLength64 = ok.Length;
                await ctx.Response.OutputStream.WriteAsync(ok);
                ctx.Response.Close();
                return;
            }

            ctx.Response.StatusCode = 404;
            ctx.Response.Close();
        }
        catch
        {
            try { ctx.Response.Abort(); } catch { }
        }
    }

    private static int FindFreePort()
    {
        using var tcp = new TcpListener(IPAddress.Loopback, 0);
        tcp.Start();
        return ((IPEndPoint)tcp.LocalEndpoint).Port;
    }

    public void Dispose()
    {
        _cts.Cancel();
        try { _listener.Stop(); _listener.Close(); } catch { }
        _cts.Dispose();
    }
}
