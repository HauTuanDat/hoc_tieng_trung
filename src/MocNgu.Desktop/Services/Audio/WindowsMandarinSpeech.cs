using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using Windows.Media.SpeechSynthesis;

namespace QuizApp.Services;

internal static class WindowsMandarinSpeech
{
    private const string Prefix = "windows:";
    private static readonly Lazy<string?> Yaoyao = new(FindYaoyaoVoiceId);
    private static readonly SemaphoreSlim SynthesisGate = new(1, 1);
    public static string? YaoyaoVoiceId => Yaoyao.Value;

    public static bool IsWindowsVoice(string id) => id.StartsWith(Prefix, StringComparison.Ordinal);

    internal static SampleVoice[] InstalledVoices()
    {
        try
        {
            return SpeechSynthesizer.AllVoices.Where(IsMandarin)
                .Select(voice => new SampleVoice(Prefix + voice.Id, voice.DisplayName + " (Windows)")).ToArray();
        }
        catch (Exception error) when (error is COMException or UnauthorizedAccessException)
        {
            Debug.WriteLine(error);
            return [];
        }
    }

    private static string? FindYaoyaoVoiceId()
    {
        try
        {
            var voice = SpeechSynthesizer.AllVoices.FirstOrDefault(voice => IsMandarin(voice)
                && (voice.Id.EndsWith(@"\MSTTS_V110_zhCN_YaoyaoM", StringComparison.OrdinalIgnoreCase)
                    || voice.DisplayName.Equals("Microsoft Yaoyao", StringComparison.OrdinalIgnoreCase)));
            return voice is null ? null : Prefix + voice.Id;
        }
        catch (Exception error) when (error is COMException or UnauthorizedAccessException)
        {
            Debug.WriteLine(error);
            return null;
        }
    }

    private static bool IsMandarin(VoiceInformation voice) =>
        string.Equals(voice.Language, "zh-CN", StringComparison.OrdinalIgnoreCase)
        || string.Equals(voice.Language, "zh-Hans-CN", StringComparison.OrdinalIgnoreCase);

    // Context fixtures for the desktop isolation checks. Card playback uses SSML.
    internal static string? GetYaoyaoContextSample(string text, string? pinyin) =>
        (text.Trim(), pinyin?.Trim().Normalize().ToLowerInvariant()) switch
        {
            ("哪", "nǎ" or "na3") => "你选哪个？",
            ("呢", "ne" or "ne5" or "ne0") => "你呢？",
            ("哪个", "nǎge" or "nǎ ge" or "na3ge5" or "na3 ge5") => "你选哪个？",
            ("一半", "yíbàn" or "yí bàn" or "yi2ban4" or "yi2 ban4") => "吃一半。",
            ("先生", "xiānsheng" or "xiān sheng" or "xian1sheng5" or "xian1 sheng5") => "王先生。",
            _ => null
        };

    public static async Task<byte[]?> SynthesizeAsync(string id, string text, double speakingRate, CancellationToken token,
        CardReading? reading = null)
    {
        if (!IsWindowsVoice(id)) return null;
        string voiceId = id[Prefix.Length..];
        // Avoid overlapping native voice instances when switching cards rapidly.
        await SynthesisGate.WaitAsync(token).ConfigureAwait(false);
        try
        {
            var voice = SpeechSynthesizer.AllVoices.FirstOrDefault(item => IsMandarin(item) && item.Id == voiceId);
            if (voice is null) return null;

            using var synthesizer = new SpeechSynthesizer { Voice = voice };
            synthesizer.Options.SpeakingRate = speakingRate;
            return await RenderAsync(synthesizer, text, reading, token).ConfigureAwait(false);
        }
        catch (Exception error) when (error is COMException or UnauthorizedAccessException)
        {
            Debug.WriteLine(error);
            return null;
        }
        finally
        {
            SynthesisGate.Release();
        }
    }

    internal static async Task<byte[]?> RenderAsync(SpeechSynthesizer synthesizer, string text,
        CardReading? reading, CancellationToken token)
    {
        try
        {
            var operation = reading is null ? synthesizer.SynthesizeTextToStreamAsync(text)
                : synthesizer.SynthesizeSsmlToStreamAsync(
                    $"<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='zh-CN'>{reading.Phoneme()}</speak>");
            using var audio = await operation.AsTask(token).ConfigureAwait(false);
            using var input = audio.AsStreamForRead();
            using var output = new MemoryStream();
            await input.CopyToAsync(output, token).ConfigureAwait(false);
            return output.ToArray();
        }
        catch (Exception error) when (error is COMException or UnauthorizedAccessException)
        {
            Debug.WriteLine(error);
            return null;
        }
    }
}
