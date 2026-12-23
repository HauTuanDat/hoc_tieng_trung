using System;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Security;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;
using Windows.Media.MediaProperties;
using Windows.Media.SpeechSynthesis;
using Windows.Media.Transcoding;
using Windows.Storage.Streams;

if (args.Length < 2 || args.Length > 3 || (args.Length == 3 && args[2] != "--azure"))
    throw new ArgumentException("Usage: BasicCourseAudio <terms.json> <output-dir> [--azure]");

var terms = JsonSerializer.Deserialize<string[]>(await File.ReadAllTextAsync(args[0])) ?? [];
var directory = Path.GetFullPath(args[1]);
var azure = args.Length == 3;
var azureKey = azure ? Environment.GetEnvironmentVariable("SPEECH_KEY") : null;
var region = Environment.GetEnvironmentVariable("SPEECH_REGION");
if (azure && (string.IsNullOrWhiteSpace(azureKey) || string.IsNullOrWhiteSpace(region)
    || region.Any(ch => !(char.IsAsciiLetterOrDigit(ch) || ch == '-'))))
    throw new InvalidOperationException("Configure SPEECH_KEY and SPEECH_REGION for Azure.");

var voices = azure ? new[] { "zh-CN-XiaoxiaoNeural", "zh-CN-YunxiNeural" }
    : new[] { "Yaoyao", "Kangkang" };
var profile = MediaEncodingProfile.CreateMp3(AudioEncodingQuality.Medium);
profile.Audio.ChannelCount = 1;
profile.Audio.SampleRate = 24000;
profile.Audio.Bitrate = 48000;
using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(20) };
Directory.CreateDirectory(directory);
for (var i = 0; i < voices.Length; i++)
{
    var voice = voices[i];
    var subdirectory = Path.Combine(directory, i == 0 ? "female" : "male");
    Directory.CreateDirectory(subdirectory);
    if (azure)
    {
        foreach (var text in terms)
        {
            var file = AssetPath(subdirectory, text);
            if (File.Exists(file)) continue;
            using var request = new HttpRequestMessage(HttpMethod.Post, $"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1");
            request.Headers.Add("Ocp-Apim-Subscription-Key", azureKey!);
            request.Headers.Add("X-Microsoft-OutputFormat", "audio-24khz-48kbitrate-mono-mp3");
            request.Content = new StringContent(
                $"<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='zh-CN'><voice name='{voice}'>{Markup(text)}</voice></speak>",
                Encoding.UTF8, "application/ssml+xml");
            using var response = await http.SendAsync(request);
            response.EnsureSuccessStatusCode();
            await WriteAsset(file, await response.Content.ReadAsByteArrayAsync());
        }
    }
    else
    {
        var installed = SpeechSynthesizer.AllVoices.SingleOrDefault(item =>
            item.Language.StartsWith("zh-", StringComparison.OrdinalIgnoreCase) &&
            item.DisplayName.Contains(voice, StringComparison.OrdinalIgnoreCase));
        using var speech = new SpeechSynthesizer { Voice = installed ?? throw new InvalidOperationException($"Install the Mandarin voice {voice}.") };
        // Store standard-speed audio. The player applies the selected rate without changing pitch.
        foreach (var text in terms)
        {
            var file = AssetPath(subdirectory, text);
            if (File.Exists(file)) continue;
            var markup = Markup(text);
            using var wav = markup.StartsWith("<phoneme", StringComparison.Ordinal)
                ? await speech.SynthesizeSsmlToStreamAsync(
                    $"<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='zh-CN'>{markup}</speak>")
                : await speech.SynthesizeTextToStreamAsync(text);
            using var mp3 = new InMemoryRandomAccessStream();
            var encoder = new MediaTranscoder();
            var prepared = await encoder.PrepareStreamTranscodeAsync(wav, mp3, profile);
            if (!prepared.CanTranscode) throw new InvalidOperationException(prepared.FailureReason.ToString());
            await prepared.TranscodeAsync();
            mp3.Seek(0);
            using var result = new MemoryStream();
            await mp3.AsStreamForRead().CopyToAsync(result);
            await WriteAsset(file, result.ToArray());
        }
    }
    Console.WriteLine($"{voice}: {terms.Length} clips");
}

static string AssetPath(string directory, string text) =>
    Path.Combine(directory, Convert.ToHexStringLower(Encoding.UTF8.GetBytes(text)) + ".mp3");

static string Markup(string text)
{
    // Preserve the lesson's intended reading of standalone particles and heteronyms.
    // Whole dialogues are synthesized in context so natural tone changes are preserved.
    var reading = text switch
    {
        "吗" => "ma 5", "呢" => "ne 5", "的" => "de 5", "了" => "le 5",
        "会" => "hui 4", "给" => "gei 3", "哪儿" => "na 3 er 5", _ => null
    };
    var escaped = SecurityElement.Escape(text);
    return reading is null ? escaped : $"<phoneme alphabet='sapi' ph='{reading}'>{escaped}</phoneme>";
}

static async Task WriteAsset(string file, byte[] contents)
{
    if (contents.Length == 0) throw new InvalidDataException($"Empty clip: {file}");
    var partial = file + ".part";
    await File.WriteAllBytesAsync(partial, contents);
    File.Move(partial, file, overwrite: true);
}
