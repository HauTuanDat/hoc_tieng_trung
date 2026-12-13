using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Media.Imaging;
using QuizApp.Models;

namespace QuizApp.Services;

public sealed record VocabularyIllustration(BitmapSource Image, string? Alt, string? ExampleHanzi, string? ExampleMeaning);

internal static class VocabularyImages
{
    private const string Root = "pack://application:,,,/QuizApp;component/Assets/Vocabulary/";
    private static readonly Int32Rect ContextScene = new(16, 16, 352, 242);
    private static readonly Lazy<ILookup<(string Level, string Word), Illustration>> Catalog =
        new(LoadCatalog);
    private static readonly Lazy<ILookup<string, LegacyCard>> Icons = new(LoadIcons);

    public static VocabularyIllustration? Load(ChineseVocabulary vocabulary)
    {
        var image = LoadForLevel(vocabulary, vocabulary.Level);
        string? sourceLevel = vocabulary.Hsk30OrderNumber.HasValue
            ? Hsk30Catalog.SourceLevelFor(vocabulary.Level) : null;
        return image ?? (sourceLevel is null ? null : LoadForLevel(vocabulary, sourceLevel))
            ?? LoadLegacyIcon(vocabulary);
    }

    private static VocabularyIllustration? LoadForLevel(ChineseVocabulary vocabulary, string sourceLevel)
    {
        string level = string.Concat(sourceLevel.Where(c => !char.IsWhiteSpace(c))).ToUpperInvariant();
        var candidates = Catalog.Value[(level, vocabulary.Word.Trim().Normalize())];
        string meaning = (vocabulary.MeaningBeforeLocalization ?? vocabulary.Meaning).Trim().Normalize();
        if (meaning.StartsWith("[EN] ", StringComparison.Ordinal)) meaning = meaning[5..];
        var meanings = meaning.Split([',', ';', '/', '(', ')', '：', ':', '，', '；'],
            StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
        var matches = candidates.Where(candidate => candidate.Meanings.Any(alias =>
            meanings.Contains(alias.Normalize(), StringComparer.OrdinalIgnoreCase)
            || meaning.Equals(alias.Normalize(), StringComparison.OrdinalIgnoreCase)))
            .Take(2).ToArray();

        if (matches.Length == 1) return LoadIllustration(matches[0]);
        if (matches.Length > 1) return null;

        var defaults = candidates.Take(2).ToArray();
        return defaults.Length == 1 && defaults[0].DefaultForWord ? LoadIllustration(defaults[0]) : null;
    }

    private static ILookup<(string Level, string Word), Illustration> LoadCatalog()
    {
        using var stream = OpenResource("illustrations.json");
        var illustrations = stream is null ? [] : JsonSerializer.Deserialize<Illustration[]>(stream) ?? [];
        return illustrations.ToLookup(item => (item.Level, item.Word.Normalize()));
    }

    private static ILookup<string, LegacyCard> LoadIcons()
    {
        using var stream = OpenResource("catalog.json");
        var cards = stream is null ? [] : JsonSerializer.Deserialize<LegacyCard[]>(stream,
            new JsonSerializerOptions { PropertyNameCaseInsensitive = true }) ?? [];
        return cards.Where(card => card.Type == "icon").ToLookup(card => card.Word.Normalize());
    }

    private static VocabularyIllustration? LoadLegacyIcon(ChineseVocabulary word)
    {
        if (Hsk30Catalog.StudyLevel(word.Level) is not ("HSK 2" or "HSK 3" or "HSK 4")) return null;
        string hanzi = word.Word.Trim().Normalize();
        var card = Icons.Value[hanzi].FirstOrDefault();
        if (card is null || ReadBitmap(card.File) is not { PixelWidth: 320, PixelHeight: 220 } bitmap) return null;
        // The older cards print an English gloss beneath the icon.
        var icon = new CroppedBitmap(bitmap, new Int32Rect(107, 10, 106, 90));
        icon.Freeze();
        return new VocabularyIllustration(icon, word.Meaning, null, null);
    }

    private static VocabularyIllustration? LoadIllustration(Illustration illustration)
    {
        if (ReadBitmap(illustration.File) is not { } bitmap) return null;
        BitmapSource scene = illustration.HasEmbeddedCaption && bitmap.PixelWidth == 384 && bitmap.PixelHeight == 384
            ? new CroppedBitmap(bitmap, ContextScene)
            : bitmap;
        scene.Freeze();
        return new VocabularyIllustration(scene, illustration.Alt, illustration.ExampleHanzi, illustration.ExampleMeaning);
    }

    private static BitmapImage? ReadBitmap(string file)
    {
        using var stream = OpenResource(file);
        if (stream is null) return null;

        try
        {
            var bitmap = new BitmapImage();
            bitmap.BeginInit();
            bitmap.StreamSource = stream;
            bitmap.CacheOption = BitmapCacheOption.OnLoad;
            bitmap.EndInit();
            bitmap.Freeze();
            return bitmap;
        }
        catch (Exception error) when (error is IOException or NotSupportedException or FormatException)
        {
            return null;
        }
    }

    private static Stream? OpenResource(string file)
    {
        try
        {
            return Application.GetResourceStream(new Uri(Root + file))?.Stream;
        }
        catch (IOException)
        {
            return null;
        }
    }

    private sealed record Illustration(string Level, string Word, string[] Meanings, string File,
        bool DefaultForWord, string? Alt, string? ExampleHanzi, string? ExampleMeaning, bool HasEmbeddedCaption);
    private sealed record LegacyCard(string Word, string File, string Type);
}
