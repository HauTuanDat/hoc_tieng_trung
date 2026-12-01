using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using Windows.Media.SpeechSynthesis;

namespace QuizApp.Services;

internal static class WindowsMandarinSpeech
{
    private const string Prefix = "windows:";
    private static readonly Lazy<string?> Yaoyao = new(FindYaoyaoVoiceId);
    public static string? YaoyaoVoiceId => Yaoyao.Value;

    public static bool IsWindowsVoice(string id) => id.StartsWith(Prefix, StringComparison.Ordinal);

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

    internal static string ResolveYaoyaoSampleText(string text, string? pinyin)
    {
        // Yaoyao misreads these isolated words. Use tested homophones with the requested tone.
        string? reading = pinyin?.Trim().Normalize().ToLowerInvariant();
        return (text, reading) switch
        {
            ("几", "jǐ" or "ji3") => "己",
            ("只", "zhī" or "zhi1") => "知",
            ("哪里 (哪儿)" or "哪里（哪儿）", _) => "哪里",
            _ => text
        };
    }

    public static async Task<byte[]?> SynthesizeAsync(string id, string text, double speakingRate, CancellationToken token)
    {
        if (!IsWindowsVoice(id)) return null;
        string voiceId = id[Prefix.Length..];
        try
        {
            var voice = SpeechSynthesizer.AllVoices.FirstOrDefault(item => IsMandarin(item) && item.Id == voiceId);
            if (voice is null) return null;

            using var synthesizer = new SpeechSynthesizer { Voice = voice };
            synthesizer.Options.SpeakingRate = speakingRate;
            using var audio = await synthesizer.SynthesizeTextToStreamAsync(text).AsTask(token).ConfigureAwait(false);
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
