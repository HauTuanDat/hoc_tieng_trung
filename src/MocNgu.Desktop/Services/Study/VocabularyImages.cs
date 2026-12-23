using System.IO;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Media.Imaging;
using QuizApp.Models;

namespace QuizApp.Services;

public sealed record VocabularyIllustration(BitmapSource Image, string? Alt, string? ExampleHanzi, string? ExampleMeaning);

internal static class VocabularyImages
{
    private const string Root = "pack://application:,,,/QuizApp;component/Assets/Vocabulary/";
    private static readonly Int32Rect ContextScene = new(16, 16, 352, 242);
    private static readonly Regex TrailingDigitsRegex = new(@"[0-9]+$", RegexOptions.Compiled);
    private static readonly Lazy<string[]> PhysicalVocabularyRoots = new(ResolvePhysicalVocabularyRoots);
    private static readonly Lazy<ILookup<(string Level, string Word), Illustration>> Catalog =
        new(LoadCatalog);
    private static readonly Lazy<ILookup<string, LegacyCard>> Icons = new(LoadIcons);

    public static VocabularyIllustration? Load(ChineseVocabulary vocabulary)
    {
        if (string.IsNullOrWhiteSpace(vocabulary?.Word) || string.IsNullOrWhiteSpace(vocabulary.Level))
            return null;

        var image = LoadForLevel(vocabulary, vocabulary.Level);
        if (image is not null)
            return image;

        string? sourceLevel = vocabulary.Hsk30OrderNumber.HasValue
            ? Hsk30Catalog.SourceLevelFor(vocabulary.Level)
            : null;
        if (sourceLevel is not null && LoadForLevel(vocabulary, sourceLevel) is { } fromSource)
            return fromSource;

        if (Hsk30Catalog.IsLevel(vocabulary.Level))
        {
            string studyLevel = Hsk30Catalog.StudyLevel(vocabulary.Level);
            if (LoadForLevel(vocabulary, studyLevel) is { } fromStudy)
                return fromStudy;
        }

        return LoadLegacyIcon(vocabulary);
    }

    public static Task<VocabularyIllustration?> LoadCachedOrOnlineAsync(
        ChineseVocabulary vocabulary,
        CancellationToken ct = default)
    {
        // Ambiguous live Wikipedia thumbnail fallback is intentionally disabled:
        // all HSK 1-6 words use curated or semantic Mộc Ngữ illustrations on disk.
        ct.ThrowIfCancellationRequested();
        return Task.FromResult(Load(vocabulary));
    }

    private static VocabularyIllustration? LoadForLevel(ChineseVocabulary vocabulary, string sourceLevel)
    {
        string level = string.Concat(sourceLevel.Where(c => !char.IsWhiteSpace(c))).ToUpperInvariant();
        string exactWord = vocabulary.Word.Trim().Normalize();
        var candidates = Catalog.Value[(level, exactWord)];
        if (!candidates.Any())
        {
            string cleanWord = TrailingDigitsRegex.Replace(exactWord, "").Trim();
            if (!string.IsNullOrEmpty(cleanWord) && cleanWord != exactWord)
                candidates = Catalog.Value[(level, cleanWord)];
        }
        if (!candidates.Any())
            return null;

        string normWordPy = Regex.Replace((vocabulary.Pinyin ?? "").Trim().Normalize().ToLowerInvariant(), @"[\s'’]+", "");
        if (!string.IsNullOrEmpty(normWordPy))
        {
            var pyHits = candidates
                .Where(c => !string.IsNullOrWhiteSpace(c.Pinyin)
                    && Regex.Replace(c.Pinyin.Trim().Normalize().ToLowerInvariant(), @"[\s'’]+", "") == normWordPy)
                .Take(2)
                .ToArray();
            if (pyHits.Length == 1)
                return LoadIllustration(pyHits[0]);
        }

        string meaning = (vocabulary.MeaningBeforeLocalization ?? vocabulary.Meaning ?? "").Trim().Normalize();
        if (meaning.StartsWith("[EN] ", StringComparison.OrdinalIgnoreCase))
            meaning = meaning[5..].Trim();

        var meanings = meaning.Split([',', ';', '/', '(', ')', '：', ':', '，', '；'],
            StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);

        var matches = candidates.Where(candidate =>
            candidate.Meanings is not null &&
            candidate.Meanings.Any(alias =>
                meanings.Contains(alias.Normalize(), StringComparer.OrdinalIgnoreCase)
                || meaning.Equals(alias.Normalize(), StringComparison.OrdinalIgnoreCase)))
            .Take(2)
            .ToArray();

        if (matches.Length == 1) return LoadIllustration(matches[0]);
        if (matches.Length > 1) return LoadIllustration(matches[0]);

        var defaults = candidates.Where(c => c.DefaultForWord).Take(2).ToArray();
        return defaults.Length == 1 ? LoadIllustration(defaults[0]) : null;
    }

    private static ILookup<(string Level, string Word), Illustration> LoadCatalog()
    {
        using var stream = OpenResource("illustrations.json");
        var illustrations = stream is null
            ? []
            : JsonSerializer.Deserialize<Illustration[]>(stream, new JsonSerializerOptions
            {
                PropertyNameCaseInsensitive = true
            }) ?? [];
        return illustrations
            .Where(item => !string.IsNullOrWhiteSpace(item.Level) && !string.IsNullOrWhiteSpace(item.Word))
            .ToLookup(item => (
                string.Concat(item.Level.Where(c => !char.IsWhiteSpace(c))).ToUpperInvariant(),
                item.Word.Trim().Normalize()));
    }

    private static ILookup<string, LegacyCard> LoadIcons()
    {
        using var stream = OpenResource("catalog.json");
        var cards = stream is null
            ? []
            : JsonSerializer.Deserialize<LegacyCard[]>(stream, new JsonSerializerOptions
            {
                PropertyNameCaseInsensitive = true
            }) ?? [];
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
        if (string.IsNullOrWhiteSpace(illustration.File) || ReadBitmap(illustration.File) is not { } bitmap)
            return null;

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

    private static string[] ResolvePhysicalVocabularyRoots()
    {
        string baseDir = AppContext.BaseDirectory;
        string cwd = Directory.GetCurrentDirectory();
        string[] candidates =
        [
            Path.Combine(baseDir, "Assets", "Vocabulary"),
            Path.Combine(cwd, "Assets", "Vocabulary"),
            Path.GetFullPath(Path.Combine(baseDir, "..", "..", "..", "Assets", "Vocabulary")),
            Path.GetFullPath(Path.Combine(baseDir, "..", "..", "..", "..", "Assets", "Vocabulary")),
            Path.GetFullPath(Path.Combine(baseDir, "..", "..", "..", "..", "..", "src", "MocNgu.Desktop", "Assets", "Vocabulary")),
            Path.GetFullPath(Path.Combine(cwd, "src", "MocNgu.Desktop", "Assets", "Vocabulary")),
        ];
        return candidates.Distinct(StringComparer.OrdinalIgnoreCase).Where(Directory.Exists).ToArray();
    }

    private static Stream? OpenResource(string file)
    {
        string normalizedRel = file.TrimStart('/', '\\').Replace('/', Path.DirectorySeparatorChar);
        foreach (string root in PhysicalVocabularyRoots.Value)
        {
            string diskPath = Path.Combine(root, normalizedRel);
            if (!File.Exists(diskPath))
                continue;
            try
            {
                return new FileStream(diskPath, FileMode.Open, FileAccess.Read, FileShare.Read);
            }
            catch (IOException)
            {
                // Fall back to next candidate or embedded WPF pack resource
            }
        }

        try
        {
            return Application.GetResourceStream(new Uri(Root + file.TrimStart('/', '\\').Replace('\\', '/')))?.Stream;
        }
        catch (Exception ex) when (ex is IOException or InvalidOperationException or UriFormatException)
        {
            return null;
        }
    }

    private sealed record Illustration(
        string Level,
        string Word,
        string? Pinyin,
        string[]? Meanings,
        string File,
        bool DefaultForWord,
        string? Alt,
        string? ExampleHanzi,
        string? ExampleMeaning,
        bool HasEmbeddedCaption);

    private sealed record LegacyCard(string Word, string File, string Type);
}
