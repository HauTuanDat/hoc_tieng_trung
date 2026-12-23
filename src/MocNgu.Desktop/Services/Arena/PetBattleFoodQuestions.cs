using QuizApp.Models;

namespace QuizApp.Services;

internal static class PetBattleFoodQuestions
{
    internal static bool IsFoodLesson(VocabularyLesson lesson) =>
        lesson.Title.EndsWith("Món ăn và đồ uống", StringComparison.OrdinalIgnoreCase);
}

internal static class PetBattleLessonQuestions
{
    internal static string? ListeningAudio(ChineseVocabulary word) =>
        word.Level == "HSK 1" ? FamilyLessonContent.ReferenceAudio(word) : null;

    private static readonly string[] MixedKinds =
        ["Cloze", "HanziToMeaning", "MeaningToHanzi", "HanziToPinyin", "PinyinToMeaning"];

    private sealed record Entry(ChineseVocabulary Source, string Hanzi, string Reading, string Meaning)
    {
        internal string Sound { get; } = Reading.Replace(" ", "");
        internal string[] Glosses { get; } = Meaning.Split([',', ';', '/'],
            StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
    }

    private static string Clean(string? value) => (value ?? "").Trim().Normalize();

    private static readonly Lazy<Dictionary<string, string>> Examples = new(() =>
    {
        using var stream = typeof(PetBattleLessonQuestions).Assembly.GetManifestResourceStream("QuizApp.ArenaSentences.json");
        return System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, string>>(stream!)!;
    });

    private static string? GapSentence(Entry word)
    {
        string[] sentences = [Clean(word.Source.ExampleHanzi), Examples.Value.GetValueOrDefault(word.Hanzi, "")];
        Random.Shared.Shuffle(sentences);
        foreach (var sentence in sentences)
        {
            if (sentence.Length is 0 or > 24) continue;
            var parts = sentence.Split(word.Hanzi, StringSplitOptions.None);
            if (parts.Length == 2 && parts.Any(part => part.Any(c => c is >= '\u3400' and <= '\u9fff')))
                return string.Join("___", parts);
        }
        return null;
    }

    internal static List<(Question Question, string? Audio)> Create(VocabularyLesson lesson, string mode,
        int limit = 10, IReadOnlySet<string>? recent = null)
    {
        var words = lesson.Words
            .Select(w => new Entry(w, Clean(w.Word), Clean(w.Pinyin), Clean(w.Meaning)))
            .Where(w => w.Hanzi.Length > 0 && w.Meaning.Length > 0 &&
                !w.Meaning.StartsWith("[EN]", StringComparison.OrdinalIgnoreCase) &&
                w.Meaning != "Chưa có nghĩa trong bộ dữ liệu")
            .DistinctBy(w => w.Hanzi).ToArray();
        if (words.Length < 4) return [];
        Random.Shared.Shuffle(words);
        var targets = words.OrderBy(w => recent?.Contains(w.Hanzi) == true).ToList();
        string[] formats = mode == "Mixed" ? [.. MixedKinds] : [mode];
        Random.Shared.Shuffle(formats);
        var kinds = new Queue<string>(formats);
        var prompts = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var result = new List<(Question, string?)>();
        while (result.Count < limit && targets.Count > 0 && kinds.TryDequeue(out string? kind))
        {
            // Retire a format when no remaining target supports it.
            for (int i = 0; i < targets.Count; i++)
            {
                var entry = targets[i];
                var item = TryCreate(entry, kind, words, prompts);
                if (item == null) continue;
                result.Add(item.Value);
                targets.RemoveAt(i);
                kinds.Enqueue(kind);
                break;
            }
        }
        return result;
    }

    private static (Question, string?)? TryCreate(Entry word, string kind, Entry[] pool, HashSet<string> prompts)
    {
        bool listening = kind == "ListeningToMeaning";
        bool bySound = listening || kind == "PinyinToMeaning";
        bool reading = kind == "HanziToPinyin";
        bool characters = kind is "MeaningToHanzi" or "Cloze";
        if ((reading || kind == "PinyinToMeaning") && word.Reading.Length == 0) return null;
        string? audio = listening ? ListeningAudio(word.Source) : null;
        if (listening && audio == null) return null;
        var (prompt, hint, instruction) = kind switch
        {
            "Cloze" => (GapSentence(word), word.Meaning, "Điền từ vào chỗ trống theo nghĩa gợi ý."),
            "HanziToPinyin" => (word.Hanzi, "", "Chọn Pinyin của chữ Hán."),
            "MeaningToHanzi" => (word.Meaning, "", "Chọn chữ Hán phù hợp."),
            "ListeningToMeaning" => ("Nghe từ rồi chọn đáp án", "", "Nghe và chọn nghĩa tiếng Việt."),
            "PinyinToMeaning" => (word.Reading, "", "Chọn nghĩa tiếng Việt của phiên âm."),
            _ => (word.Hanzi, word.Reading, "Chọn nghĩa tiếng Việt của chữ Hán.")
        };
        if (prompt == null) return null;
        string key = bySound && word.Sound.Length > 0 ? word.Sound : prompt;
        if (prompts.Contains(key)) return null;

        string Answer(Entry e) => characters ? e.Hanzi : reading ? e.Reading : e.Meaning;
        string AnswerKey(Entry e) => reading ? e.Sound : Answer(e);
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { AnswerKey(word) };
        var options = new List<string> { Answer(word) };
        // Start at a random point in the shuffled pool. Stop as soon as all options are valid.
        int start = Random.Shared.Next(pool.Length);
        for (int i = 0; i < pool.Length && options.Count < 4; i++)
        {
            var other = pool[(start + i) % pool.Length];
            if (other == word || Answer(other).Length == 0) continue;
            if (bySound && string.Equals(other.Sound, word.Sound, StringComparison.OrdinalIgnoreCase)) continue;
            if (!reading && word.Glosses.Intersect(other.Glosses, StringComparer.OrdinalIgnoreCase).Any()) continue;
            if (seen.Add(AnswerKey(other))) options.Add(Answer(other));
        }
        if (options.Count < 4) return null;
        prompts.Add(key);
        var answers = options.ToArray();
        Random.Shared.Shuffle(answers);
        return (new Question
        {
            Id = word.Source.Id, AudioHanzi = word.Hanzi, AudioPinyin = word.Reading,
            Prompt = prompt, Explanation = hint, QuestionText = instruction,
            OptionA = answers[0], OptionB = answers[1], OptionC = answers[2], OptionD = answers[3],
            CorrectAnswer = "ABCD"[Array.IndexOf(answers, Answer(word))].ToString()
        }, audio);
    }
}
