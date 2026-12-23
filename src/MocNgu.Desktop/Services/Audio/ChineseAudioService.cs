using System.IO;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Net.WebSockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Windows;
using System.Windows.Media;

namespace QuizApp.Services;

public class ChineseAudioService : IChineseAudioService
{
    internal const string SlowRate = "-30%";
    private static readonly Lazy<ChineseAudioService> _instance = new(() => new ChineseAudioService());
    public static ChineseAudioService Instance => _instance.Value;

    private readonly HttpClient _httpClient = new();
    private readonly MediaPlayer _mediaPlayer = new();
    private readonly string _cacheDir;
    private CancellationTokenSource? _currentCts;

    public bool IsMuted { get; set; } = false;
    public string SelectedVoice
    {
        get => SampleVoiceSettings.Instance.SelectedVoice;
        set => SampleVoiceSettings.Instance.SelectedVoice = value;
    }
    public string SelectedSpeed { get; set; } = "+0%"; // "+0%", "-15%", "-30%", "+15%"

    private static readonly string? SpeechKey = Environment.GetEnvironmentVariable("SPEECH_KEY")?.Trim();
    private static readonly string? SpeechRegion = Environment.GetEnvironmentVariable("SPEECH_REGION")?.Trim();
    private static readonly string? GoogleToken = Environment.GetEnvironmentVariable("GOOGLE_TTS_ACCESS_TOKEN")?.Trim();
    private static readonly string? GoogleProject = Environment.GetEnvironmentVariable("GOOGLE_TTS_PROJECT")?.Trim();
    internal static bool IsGoogleSpeechConfigured => !string.IsNullOrEmpty(GoogleToken)
        && !string.IsNullOrEmpty(GoogleProject);
    internal static bool IsMicrosoftSpeechConfigured => !string.IsNullOrEmpty(SpeechKey)
        && SpeechRegion is { Length: > 0 and <= 40 }
        && SpeechRegion.All(character => char.IsAsciiLetterOrDigit(character) || character == '-');

    public ChineseAudioService()
    {
        _cacheDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "QuizApp", "AudioCache");
        try
        {
            if (!Directory.Exists(_cacheDir))
            {
                Directory.CreateDirectory(_cacheDir);
            }
        }
        catch { }
    }

    public async Task PlayAsync(string text, string? voice = null, string? rate = null, string? pinyin = null)
    {
        await TryPlayAsync(text, voice, rate, pinyin: pinyin);
    }

    internal bool TryPlayReference(string file, string? rate = null)
    {
        if (IsMuted || !File.Exists(file)) return false;
        _currentCts?.Cancel();
        _currentCts = new CancellationTokenSource();
        return PlayLocalFile(file, _currentCts.Token, rate);
    }

    public async Task<bool> TryPlayAsync(string text, string? voice = null, string? rate = null,
        bool allowFallback = true, string? pinyin = null)
    {
        if (IsMuted || string.IsNullOrWhiteSpace(text)) return false;

        rate ??= SelectedSpeed;
        var reading = CardReading.Parse(text, pinyin);
        if (reading?.ReferenceFile() is { } native && TryPlayReference(native, rate)) return true;
        if (pinyin is not null && reading is null)
        {
            Stop();
            return false;
        }
        voice ??= SelectedVoice;
        if (string.IsNullOrEmpty(voice)) return false;

        bool useWindows = WindowsMandarinSpeech.IsWindowsVoice(voice);
        bool useGoogle = voice.StartsWith("cmn-CN-", StringComparison.Ordinal);
        string cleanText = reading?.Hanzi ?? text.Trim();
        string cacheFile = Path.Combine(_cacheDir, CacheFileName(cleanText, reading, voice, rate, useWindows));

        _currentCts?.Cancel();
        _currentCts = new CancellationTokenSource();
        var ct = _currentCts.Token;

        try
        {
            if (File.Exists(cacheFile) && new FileInfo(cacheFile).Length > 200)
            {
                return PlayLocalFile(cacheFile, ct);
            }
            if (useWindows)
            {
                byte[]? wave = await WindowsMandarinSpeech.SynthesizeAsync(voice, cleanText, GetSpeedRatio(rate), ct, reading);
                if (wave is not { Length: > 200 } || ct.IsCancellationRequested) return false;
                string temporaryFile = cacheFile + $".{Guid.NewGuid():N}.tmp";
                try
                {
                    await File.WriteAllBytesAsync(temporaryFile, wave, ct);
                    ct.ThrowIfCancellationRequested();
                    File.Move(temporaryFile, cacheFile, overwrite: true);
                }
                finally
                {
                    File.Delete(temporaryFile);
                }
                return PlayLocalFile(cacheFile, ct);
            }

            byte[]? audioBytes = useGoogle
                ? await FetchGoogleCloudAudioAsync(cleanText, voice, rate, ct, reading)
                : IsMicrosoftSpeechConfigured
                ? await FetchAzureTtsAudioAsync(cleanText, voice, rate, ct, reading)
                : allowFallback && reading is null ? await FetchEdgeTtsAudioAsync(cleanText, voice, rate, ct) : null;
            if (audioBytes is { Length: > 200 } && !ct.IsCancellationRequested)
            {
                string temporaryFile = cacheFile + $".{Guid.NewGuid():N}.tmp";
                try
                {
                    await File.WriteAllBytesAsync(temporaryFile, audioBytes, ct);
                    ct.ThrowIfCancellationRequested();
                    File.Move(temporaryFile, cacheFile, overwrite: true);
                }
                finally
                {
                    File.Delete(temporaryFile);
                }
                return PlayLocalFile(cacheFile, ct);
            }

            if (reading != null || useGoogle || IsMicrosoftSpeechConfigured || !allowFallback || ct.IsCancellationRequested) return false;
            string fallbackFile = Path.Combine(_cacheDir, CacheFileName(cleanText, null, "google-zh-CN", rate, false));
            if (File.Exists(fallbackFile) && new FileInfo(fallbackFile).Length > 200)
                return PlayLocalFile(fallbackFile, ct, rate);

            audioBytes = await FetchGoogleTtsAudioAsync(cleanText, ct);
            if (audioBytes is { Length: > 200 } && !ct.IsCancellationRequested)
            {
                await File.WriteAllBytesAsync(fallbackFile, audioBytes, ct);
                return PlayLocalFile(fallbackFile, ct, rate);
            }
        }
        catch (OperationCanceledException)
        {
            // User triggered another sound, cancelled cleanly
        }
        catch
        {
            // Non-critical, ignore playback errors
        }
        return false;
    }

    private async Task<byte[]?> FetchGoogleCloudAudioAsync(string text, string voice, string rate, CancellationToken token, CardReading? reading)
    {
        if (!IsGoogleSpeechConfigured) return null;
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(token);
        timeout.CancelAfter(TimeSpan.FromSeconds(10));
        using var request = new HttpRequestMessage(HttpMethod.Post, "https://texttospeech.googleapis.com/v1/text:synthesize");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", GoogleToken);
        request.Headers.Add("x-goog-user-project", GoogleProject!);
        request.Content = JsonContent.Create(new
        {
            input = reading is null ? (object)new { text } : new { ssml = $"<speak>{reading.Phoneme(google: true)}</speak>" },
            voice = new { languageCode = "cmn-CN", name = voice },
            audioConfig = new { audioEncoding = "MP3", speakingRate = GetSpeedRatio(rate) }
        });
        using var response = await _httpClient.SendAsync(request, timeout.Token);
        if (!response.IsSuccessStatusCode) return null;
        using var json = await response.Content.ReadFromJsonAsync<JsonDocument>(cancellationToken: timeout.Token);
        return json?.RootElement.GetProperty("audioContent").GetBytesFromBase64();
    }

    public void Stop()
    {
        _currentCts?.Cancel();
        Application.Current?.Dispatcher.Invoke(() =>
        {
            try
            {
                _mediaPlayer.Stop();
            }
            catch { }
        });
    }

    private bool PlayLocalFile(string filePath, CancellationToken cancellationToken, string? fallbackRate = null)
    {
        return Application.Current?.Dispatcher.Invoke(() =>
        {
            if (cancellationToken.IsCancellationRequested) return false;
            try
            {
                _mediaPlayer.Stop();
                _mediaPlayer.Open(new Uri(Path.GetFullPath(filePath), UriKind.Absolute));
                _mediaPlayer.SpeedRatio = GetSpeedRatio(fallbackRate);
                _mediaPlayer.Play();
                return true;
            }
            catch
            {
                return false;
            }
        }) ?? false;
    }

    private static double GetSpeedRatio(string? rate) =>
        rate?.EndsWith('%') == true && int.TryParse(rate.AsSpan(0, rate.Length - 1), out int percent)
            ? Math.Clamp(1.0 + percent / 100.0, 0.5, 2.0)
            : 1.0;

    private async Task<byte[]?> FetchAzureTtsAudioAsync(string text, string voice, string rate, CancellationToken ct, CardReading? reading)
    {
        using var request = CreateAzureSpeechRequest(SpeechRegion!, SpeechKey!, text, voice, rate, reading);
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(TimeSpan.FromSeconds(8));
        try
        {
            using var response = await _httpClient.SendAsync(request, deadline.Token);
            return response.IsSuccessStatusCode ? await response.Content.ReadAsByteArrayAsync(deadline.Token) : null;
        }
        catch (HttpRequestException)
        {
            return null;
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            return null;
        }
    }

    internal static HttpRequestMessage CreateAzureSpeechRequest(string region, string key, string text, string voice, string rate, CardReading? reading = null)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, $"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1")
        {
            Content = new StringContent(BuildSsml(text, voice, rate, reading), Encoding.UTF8, "application/ssml+xml")
        };
        request.Headers.Add("Ocp-Apim-Subscription-Key", key);
        request.Headers.Add("X-Microsoft-OutputFormat", "audio-24khz-48kbitrate-mono-mp3");
        request.Headers.UserAgent.ParseAdd("MocNgu");
        return request;
    }

    private static string BuildSsml(string text, string voice, string rate, CardReading? reading = null) =>
        $"<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='zh-CN'><voice name='{System.Security.SecurityElement.Escape(voice)}'><prosody pitch='+0Hz' rate='{System.Security.SecurityElement.Escape(rate)}' volume='+0%'>{reading?.Phoneme() ?? System.Security.SecurityElement.Escape(text)}</prosody></voice></speak>";

    private async Task<byte[]?> FetchEdgeTtsAudioAsync(string text, string voice, string rate, CancellationToken ct)
    {
        try
        {
            using var ws = new ClientWebSocket();
            ws.Options.SetRequestHeader("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0");
            ws.Options.SetRequestHeader("Origin", "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold");
            ws.Options.SetRequestHeader("Pragma", "no-cache");
            ws.Options.SetRequestHeader("Cache-Control", "no-cache");

            string connectionId = Guid.NewGuid().ToString("N");
            var uri = new Uri($"wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=6A5AA1D4EAFF4E9FB37E23D68491D6F4&ConnectionId={connectionId}");

            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeoutCts.CancelAfter(TimeSpan.FromSeconds(6));

            await ws.ConnectAsync(uri, timeoutCts.Token);

            // Step 1: Send configuration message
            string configMsg = "Content-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n{\"context\":{\"synthesis\":{\"audio\":{\"metadataoptions\":{\"sentenceBoundaryEnabled\":\"false\",\"wordBoundaryEnabled\":\"true\"},\"outputFormat\":\"audio-24khz-48kbitrate-mono-mp3\"}}}}";
            var configBytes = Encoding.UTF8.GetBytes(configMsg);
            await ws.SendAsync(new ArraySegment<byte>(configBytes), WebSocketMessageType.Text, true, timeoutCts.Token);

            // Step 2: Send SSML synthesis message
            string reqId = Guid.NewGuid().ToString("N");
            string ssml = $"X-RequestId:{reqId}\r\nContent-Type:application/ssml+xml\r\nPath:ssml\r\n\r\n{BuildSsml(text, voice, rate)}";
            var ssmlBytes = Encoding.UTF8.GetBytes(ssml);
            await ws.SendAsync(new ArraySegment<byte>(ssmlBytes), WebSocketMessageType.Text, true, timeoutCts.Token);

            // Step 3: Receive audio chunks
            using var audioMs = new MemoryStream();
            var buffer = new byte[32768];

            while (ws.State == WebSocketState.Open && !timeoutCts.IsCancellationRequested)
            {
                var result = await ws.ReceiveAsync(new ArraySegment<byte>(buffer), timeoutCts.Token);
                if (result.MessageType == WebSocketMessageType.Close) break;

                if (result.MessageType == WebSocketMessageType.Binary && result.Count > 2)
                {
                    // Binary payload format: 2-byte header length + header ASCII text + audio bytes
                    int headerLen = (buffer[0] << 8) | buffer[1];
                    int audioOffset = 2 + headerLen;
                    if (result.Count > audioOffset)
                    {
                        audioMs.Write(buffer, audioOffset, result.Count - audioOffset);
                    }
                }
                else if (result.MessageType == WebSocketMessageType.Text)
                {
                    string textMsg = Encoding.UTF8.GetString(buffer, 0, result.Count);
                    if (textMsg.Contains("Path:turn.end"))
                    {
                        break;
                    }
                }
            }

            try
            {
                await ws.CloseAsync(WebSocketCloseStatus.NormalClosure, "done", CancellationToken.None);
            }
            catch { }

            return audioMs.Length > 0 ? audioMs.ToArray() : null;
        }
        catch
        {
            return null;
        }
    }

    private async Task<byte[]?> FetchGoogleTtsAudioAsync(string text, CancellationToken ct)
    {
        try
        {
            string url = $"https://translate.google.com/translate_tts?ie=UTF-8&q={Uri.EscapeDataString(text)}&tl=zh-CN&client=tw-ob";
            using var req = new HttpRequestMessage(HttpMethod.Get, url);
            req.Headers.Add("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)");

            using var resp = await _httpClient.SendAsync(req, ct);
            if (resp.IsSuccessStatusCode)
            {
                return await resp.Content.ReadAsByteArrayAsync(ct);
            }
        }
        catch { }
        return null;
    }

    internal static string CacheFileName(string text, CardReading? reading, string voice, string rate, bool wave)
    {
        var key = JsonSerializer.SerializeToUtf8Bytes(new { version = 4, text, pinyin = reading?.Numbered, spoken = reading?.Spoken, voice, rate });
        return Convert.ToHexString(SHA256.HashData(key)) + (wave ? ".wav" : ".mp3");
    }
}
