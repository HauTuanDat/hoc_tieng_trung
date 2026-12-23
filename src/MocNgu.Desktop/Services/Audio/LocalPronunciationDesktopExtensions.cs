namespace QuizApp.Services;

internal static class LocalPronunciationDesktopExtensions
{
    internal static Task<string?> IsolatedSampleAsync(
        this LocalPronunciationService service,
        string voice,
        string context,
        string hanzi,
        string pinyin) =>
        service.IsolatedSampleCoreAsync(
            voice,
            context,
            hanzi,
            pinyin,
            (v, c, _, ct) => WindowsMandarinSpeech.SynthesizeAsync(v, c, 1, ct));
}
