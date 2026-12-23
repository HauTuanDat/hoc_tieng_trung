using System.Text;
using System.Text.RegularExpressions;

namespace MocNgu.Web;

internal static partial class HskVietnameseDictionary
{
    private const string MissingMeaning = "Chưa có nghĩa trong bộ dữ liệu";

    [GeneratedRegex(@"(?<=[\u3400-\u9fff])[0-9]+$")]
    private static partial Regex TrailingHomographDigits();

    [GeneratedRegex(@"([a-zü]+)([0-5])")]
    private static partial Regex NumberedPinyinSyllable();

    private static readonly Lazy<Dictionary<(int Order, string CleanWord), string>> Glossary = new(LoadAll);

    public static string CleanWord(string raw) =>
        TrailingHomographDigits().Replace((raw ?? "").Trim().Normalize(), "");

    public static bool IsUntranslatedEnglish(string? meaning)
    {
        if (string.IsNullOrWhiteSpace(meaning)) return true;
        string trimmed = meaning.Trim();
        return trimmed == MissingMeaning || trimmed.StartsWith("[EN]", StringComparison.OrdinalIgnoreCase);
    }

    public static string ResolveMeaning(string dbLevel, int orderNumber, string rawWord, string rawMeaning)
    {
        string trimmed = (rawMeaning ?? "").Trim();
        if (!IsUntranslatedEnglish(trimmed))
            return trimmed;

        if (dbLevel.StartsWith("HSK 3.0 - ", StringComparison.Ordinal))
        {
            string clean = CleanWord(rawWord);
            if (Glossary.Value.TryGetValue((orderNumber, clean), out var vi))
                return vi;
        }
        return trimmed;
    }

    public static string ReadingKey(string pinyin, int fallbackId)
    {
        var readings = (pinyin ?? "").Trim().ToLowerInvariant().Normalize()
            .Replace("u:", "ü").Replace('v', 'ü')
            .Split(['/', '／'], StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
            .Select(reading => NumberedPinyinSyllable().Replace(reading, match =>
            {
                string syllable = match.Groups[1].Value;
                int tone = match.Groups[2].Value[0] - '0';
                if (tone is 0 or 5) return syllable;
                int vowel = syllable.IndexOf('a');
                if (vowel < 0) vowel = syllable.IndexOf('e');
                if (vowel < 0) vowel = syllable.IndexOf("ou", StringComparison.Ordinal);
                if (vowel < 0) vowel = syllable.LastIndexOfAny(['i', 'o', 'u', 'ü']);
                return vowel < 0 ? match.Value : syllable.Insert(vowel + 1, "\u0304\u0301\u030C\u0300"[tone - 1].ToString());
            }))
            .Select(reading => string.Concat(reading.Normalize().Where(char.IsLetterOrDigit)))
            .Where(reading => reading.Length > 0)
            .Distinct(StringComparer.Ordinal)
            .Order(StringComparer.Ordinal);

        string key = string.Join("/", readings);
        return key.Length == 0 ? $"#{fallbackId}" : key;
    }

    private static Dictionary<(int Order, string CleanWord), string> LoadAll()
    {
        var dict = new Dictionary<(int Order, string CleanWord), string>();
        LoadResource("MocNgu.Hsk30.Meanings1", dict);
        LoadResource("MocNgu.Hsk30.Meanings234", dict);
        return dict;
    }

    private static void LoadResource(string logicalName, Dictionary<(int, string), string> target)
    {
        using var stream = typeof(HskVietnameseDictionary).Assembly.GetManifestResourceStream(logicalName);
        if (stream is null) return;
        using var reader = new StreamReader(stream, Encoding.UTF8);
        while (reader.ReadLine() is { } line)
        {
            if (string.IsNullOrWhiteSpace(line)) continue;
            var cols = line.Split('\t', 3);
            if (cols.Length == 3 && int.TryParse(cols[0], out int order))
            {
                target[(order, CleanWord(cols[1]))] = cols[2].Trim();
            }
        }
    }
}
