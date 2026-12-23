using System.Text.Json;

namespace QuizApp.Models;

public sealed record ListeningQuestion(string Prompt, string[] Options, int Correct, string Explanation = "");
public sealed record ListeningLesson(string Title, string Dialogue, string Translation, ListeningQuestion[] Questions, int Level = 1, string? Id = null);

public sealed record DialogueTurn(string Speaker, string Gender, string Hanzi, string Pinyin, string Vi);
public sealed record DialogueWord(string Hanzi, string Pinyin, string Meaning);
public sealed record DialogueQuiz(string Prompt, string[] Options, int CorrectIndex, string Explanation);
public sealed record ListeningDialogue(string Id, int Level, string TopicTitle, DialogueTurn[] Turns,
    DialogueQuiz[] Questions, DialogueWord[] Vocab);

public static class ListeningCatalog
{
    public static IReadOnlyList<ListeningDialogue> Dialogues { get; } = Load();

    public static string AudioFile(string id) => Path.Combine(AppContext.BaseDirectory, "Listening", id + ".wav");

    private static ListeningDialogue[] Load()
    {
        using var stream = typeof(ListeningCatalog).Assembly.GetManifestResourceStream("QuizApp.ListeningDialogues.json")
            ?? throw new InvalidOperationException("Thiếu dữ liệu hội thoại HSK.");
        return JsonSerializer.Deserialize<ListeningDialogue[]>(stream, JsonSerializerOptions.Web)!;
    }

    private static ListeningLesson ToLesson(ListeningDialogue item) => new(
        $"HSK {item.Level} · {item.TopicTitle}",
        string.Join("\n", item.Turns.Select(t => t.Hanzi)),
        string.Join("\n\n", item.Turns.Select(t => $"{t.Speaker} · {t.Hanzi}\n{t.Pinyin}\n{t.Vi}"))
            + "\n\nTừ vựng\n" + string.Join("\n", item.Vocab.Select(v => $"{v.Hanzi} ({v.Pinyin}) · {v.Meaning}")),
        item.Questions.Select(q => new ListeningQuestion(q.Prompt, q.Options, q.CorrectIndex, q.Explanation)).ToArray(),
        item.Level, item.Id);

    // Preserve the indices of existing web lesson URLs.
    public static IReadOnlyList<ListeningLesson> Lessons { get; } =
    [
        new("HSK 1 · Gặp bạn ở trường",
            "你今天去学校吗？我去学校。你几点去？我八点去。我们一起去吧！好！",
            "A: Hôm nay bạn có đến trường không?\nB: Mình có đến trường.\nA: Bạn đi lúc mấy giờ?\nB: Mình đi lúc tám giờ.\nA: Chúng ta đi cùng nhé!\nB: Được!",
            [new("Hôm nay B đi đâu?", ["Về nhà", "Đến trường", "Đến cửa hàng"], 1),
             new("B đi lúc mấy giờ?", ["8 giờ", "9 giờ", "10 giờ"], 0),
             new("A đề nghị điều gì?", ["Đi ngày mai", "Gọi điện thoại", "Đi cùng nhau"], 2)]),
        new("HSK 1 · Mua trái cây",
            "你想买什么？我想买苹果。你要几个？我要三个。一个苹果多少钱？一个苹果三块钱。",
            "A: Bạn muốn mua gì?\nB: Mình muốn mua táo.\nA: Bạn lấy mấy quả?\nB: Mình lấy ba quả. Một quả táo giá bao nhiêu?\nA: Một quả giá ba tệ.",
            [new("B muốn mua gì?", ["Táo", "Chuối", "Cam"], 0),
             new("B lấy mấy quả?", ["Hai quả", "Bốn quả", "Ba quả"], 2),
             new("Một quả giá bao nhiêu?", ["Hai tệ", "Ba tệ", "Năm tệ"], 1)]),
        new("HSK 2 · Hẹn đi xem phim",
            "明天你有时间吗？我上午要上班，下午有时间。我们下午三点去看电影，怎么样？好啊！我们在电影院门口见吧。",
            "A: Ngày mai bạn có thời gian không?\nB: Sáng mình đi làm, chiều thì rảnh.\nA: Ba giờ chiều chúng ta đi xem phim nhé?\nB: Được! Gặp nhau ở cửa rạp nhé.",
            [new("Sáng mai B làm gì?", ["Đi làm", "Đi xem phim", "Đi mua sách"], 0),
             new("Họ hẹn vào lúc nào?", ["Ba giờ sáng", "Hai giờ chiều", "Ba giờ chiều"], 2),
             new("Họ gặp nhau ở đâu?", ["Ở nhà ga", "Trước cửa rạp phim", "Trong công viên"], 1)], Level: 2),
        .. Dialogues.Select(ToLesson)
    ];

}
