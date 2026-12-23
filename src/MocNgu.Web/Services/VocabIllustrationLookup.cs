using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace MocNgu.Web.Services;

public sealed record VocabIllustrationHit(string Url, string Alt, bool CropContextScene);

public static class VocabIllustrationLookup
{
    private sealed class ManifestRow
    {
        public string? Level { get; set; }
        public string? Word { get; set; }
        public string? Pinyin { get; set; }
        public List<string>? Meanings { get; set; }
        public string? File { get; set; }
        public bool DefaultForWord { get; set; }
        public string? Alt { get; set; }
    }

    private const string MediaCacheVersion = "v=2";

    private static readonly Lazy<Dictionary<string, List<ManifestRow>>> IndexByWord = new(LoadIndex);
    private static readonly Regex TrailingDigitsRegex = new(@"[0-9]+$", RegexOptions.Compiled);
    private static readonly Regex ParenSuffixRegex = new(@"[（(][^）)]*[）)]", RegexOptions.Compiled);
    private static readonly Regex TokenSplitRegex = new(@"[,;/()：:，；]+", RegexOptions.Compiled);

    private static Dictionary<string, List<ManifestRow>> LoadIndex()
    {
        var map = new Dictionary<string, List<ManifestRow>>(StringComparer.Ordinal);
        string[] candidatePaths =
        [
            Path.Combine(AppContext.BaseDirectory, "wwwroot", "vocab-media", "illustrations.json"),
            Path.Combine(Directory.GetCurrentDirectory(), "wwwroot", "vocab-media", "illustrations.json"),
            Path.Combine(Directory.GetCurrentDirectory(), "..", "MocNgu.Desktop", "Assets", "Vocabulary", "illustrations.json"),
            Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "MocNgu.Desktop", "Assets", "Vocabulary", "illustrations.json"),
        ];

        string? resolvedPath = candidatePaths.FirstOrDefault(File.Exists);
        if (resolvedPath is not null)
        {
            try
            {
                var json = File.ReadAllText(resolvedPath, Encoding.UTF8);
                var rows = JsonSerializer.Deserialize<List<ManifestRow>>(json, new JsonSerializerOptions
                {
                    PropertyNameCaseInsensitive = true
                });

                if (rows is not null)
                {
                    foreach (var row in rows)
                    {
                        var clean = CleanHanzi(row.Word);
                        if (string.IsNullOrEmpty(clean) || string.IsNullOrWhiteSpace(row.File))
                            continue;

                        if (!map.TryGetValue(clean, out var list))
                        {
                            list = [];
                            map[clean] = list;
                        }
                        list.Add(row);
                    }
                }
            }
            catch
            {
                // Fallback gracefully if manifest is malformed
            }
        }

        // Compound demo aliases
        AddAlias(map, "HSK1", "家庭", ["gia đình"], "HSK30-1/illustrations/family.jpg", "Gia đình sum họp ấm áp bên nhau");
        AddAlias(map, "HSK1", "你好", ["xin chào", "chào bạn"], "HSK1/illustrations/photo-hello.jpg", "Hai người bạn vẫy tay chào nhau");
        AddAlias(map, "HSK1", "喝茶", ["uống trà"], "HSK1/illustrations/tea.jpg", "Thưởng thức tách trà nóng");

        return map;
    }

    private static void AddAlias(
        Dictionary<string, List<ManifestRow>> map,
        string level,
        string word,
        List<string> meanings,
        string file,
        string alt)
    {
        var clean = CleanHanzi(word);
        if (map.ContainsKey(clean))
            return;
        map[clean] =
        [
            new ManifestRow
            {
                Level = level,
                Word = clean,
                Meanings = meanings,
                File = file,
                DefaultForWord = true,
                Alt = alt
            }
        ];
    }

    private static string CleanHanzi(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return string.Empty;
        var s = ParenSuffixRegex.Replace(raw.Trim(), string.Empty);
        s = TrailingDigitsRegex.Replace(s, string.Empty).Trim();
        return s.Normalize(NormalizationForm.FormC);
    }

    private static string NormalizePinyinKey(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return string.Empty;
        return Regex.Replace(raw.Trim().Normalize(NormalizationForm.FormC).ToLowerInvariant(), @"[\s'’]+", "");
    }

    public static VocabIllustrationHit? Resolve(int level, string? hanzi, string? meaning, string? pinyin = null)
    {
        var cleanWord = CleanHanzi(hanzi);
        if (string.IsNullOrEmpty(cleanWord))
            return null;

        if (!IndexByWord.Value.TryGetValue(cleanWord, out var allForWord) || allForWord.Count == 0)
        {
            if (cleanWord == "大")
                return new VocabIllustrationHit($"/images/da-large.png?{MediaCacheVersion}", "Một con voi lớn đứng cạnh một con thỏ nhỏ", false);
            return null;
        }

        string hskKey = $"HSK{level}";
        string hsk30Key = $"HSK3.0-{level}";
        var levelPool = allForWord
            .Where(r => string.Equals(r.Level, hskKey, StringComparison.OrdinalIgnoreCase)
                     || string.Equals(r.Level, hsk30Key, StringComparison.OrdinalIgnoreCase))
            .ToList();
        var pool = levelPool.Count > 0 ? levelPool : allForWord;

        ManifestRow? pyMatch = null;
        var normPy = NormalizePinyinKey(pinyin);
        if (!string.IsNullOrEmpty(normPy) && pool.Count > 1)
        {
            var pyHits = pool.Where(c => !string.IsNullOrWhiteSpace(c.Pinyin)
                && NormalizePinyinKey(c.Pinyin) == normPy).ToList();
            if (pyHits.Count == 1)
                pyMatch = pyHits[0];
        }

        var rawMeaning = (meaning ?? string.Empty).Trim().Normalize(NormalizationForm.FormC);
        if (rawMeaning.StartsWith("[EN] ", StringComparison.OrdinalIgnoreCase))
            rawMeaning = rawMeaning[5..].Trim();

        var lowerMeaning = rawMeaning.ToLowerInvariant();
        var tokens = TokenSplitRegex
            .Split(lowerMeaning)
            .Select(t => t.Trim())
            .Where(t => t.Length > 0)
            .ToHashSet(StringComparer.Ordinal);

        var aliasMatch = pyMatch ?? pool.FirstOrDefault(candidate =>
            candidate.Meanings is not null &&
            candidate.Meanings.Any(alias =>
            {
                var normAlias = alias.Trim().Normalize(NormalizationForm.FormC).ToLowerInvariant();
                return normAlias == lowerMeaning
                    || tokens.Contains(normAlias)
                    || (normAlias.Length >= 3 && lowerMeaning.Contains(normAlias, StringComparison.Ordinal));
            }));

        var chosen = aliasMatch
            ?? pool.FirstOrDefault(c => c.DefaultForWord)
            ?? (pool.Count >= 1 ? pool[0] : null);

        if (chosen?.File is null)
            return null;

        var relFile = chosen.File.TrimStart('/').Replace('\\', '/');
        bool isContextScene = relFile.Contains("/context-", StringComparison.OrdinalIgnoreCase);
        var alt = !string.IsNullOrWhiteSpace(chosen.Alt) && chosen.Alt!.Trim() != cleanWord
            ? chosen.Alt!
            : $"Minh họa từ {cleanWord} ({meaning})";

        return new VocabIllustrationHit($"/vocab-media/{relFile}?{MediaCacheVersion}", alt, isContextScene);
    }
}
