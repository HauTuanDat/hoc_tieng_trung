using System.Text.Json;

namespace QuizApp.Models;

public sealed record SentencePracticeItem(string[] Tiles, string[] Readings, string Zh, string Vi, string[] Alternatives)
{
    public string Pinyin => string.Join(' ', Readings);
    public bool Accepts(string answer) => answer == string.Concat(Tiles) || Alternatives.Contains(answer);

    public int[] ShuffleOrder()
    {
        var order = Enumerable.Range(0, Tiles.Length).ToArray();
        Random.Shared.Shuffle(order);
        if (Accepts(string.Concat(order.Select(i => Tiles[i]))))
        {
            // The last tile is never a valid opening for the curated alternatives.
            Array.Reverse(order);
        }
        return order;
    }

    public SentenceScrambleQuestion CreateQuestion(int level)
    {
        var tokens = Tiles.Select((text, index) => new SentenceWordToken
        {
            Id = index + 1, Hanzi = text, Pinyin = Readings[index]
        }).ToList();
        var pool = ShuffleOrder().Select(i => tokens[i]);
        return new SentenceScrambleQuestion
        {
            Level = $"HSK {level}", TargetSentence = Zh, TargetPinyin = Pinyin,
            VietnameseMeaning = Vi, CorrectTokens = tokens, AvailablePool = new(pool),
            AlternativeAnswers = Alternatives
        };
    }
}

public sealed record SentencePracticeTopic(int Level, string Title, string Hint, SentencePracticeItem[] Items);

public static class SentencePracticeBank
{
    private static readonly SentencePracticeTopic[] Topics = Load();

    private static SentencePracticeTopic[] Load()
    {
        using var stream = typeof(SentencePracticeBank).Assembly.GetManifestResourceStream("QuizApp.SentencePractice.json")
            ?? throw new InvalidDataException("Missing sentence practice data");
        return JsonSerializer.Deserialize<SentencePracticeTopic[]>(stream, JsonSerializerOptions.Web)
            ?? throw new InvalidDataException("Invalid sentence practice data");
    }

    public static SentencePracticeTopic[] ForLevel(int level) =>
        Topics.Where(t => t.Level == level).ToArray();
}
