namespace QuizApp.Models;

public sealed record ListeningQuestion(string Prompt, string[] Options, int Correct);
public sealed record ListeningLesson(string Title, string Dialogue, string Translation, ListeningQuestion[] Questions);

public static class ListeningCatalog
{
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
             new("Họ gặp nhau ở đâu?", ["Ở nhà ga", "Trước cửa rạp phim", "Trong công viên"], 1)])
    ];

}
