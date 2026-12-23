namespace QuizApp.Services;

internal sealed record ApplicationReview(string Context, string Vietnamese, string Question,
    string[] Choices, string Correct, string Explanation);

internal sealed record LessonApplication(string Objective, string Context, string ContextVietnamese, bool ListenFirst, string Question,
    string[] Choices, string Correct, string Explanation, string Task, string Checklist, string Example, string ExampleVietnamese,
    string Title, ApplicationReview Review)
{
    internal static LessonApplication? For(string level, int lessonNumber) => lessonNumber == 1 ? level switch
    {
        "HSK 2" => Schedule,
        "HSK 3" => Experience,
        "HSK 4" => Opinion,
        _ => null
    } : null;

    private static readonly LessonApplication Schedule = new(
        "Nghe hai người đổi giờ hẹn và nói câu xác nhận.",
        "小李：我们今天下午三点见，好吗？\n小王：三点我在上课。四点可以吗？\n小李：可以，那我们四点在学校门口见。",
        "Tiểu Lý: Chiều nay mình gặp nhau lúc ba giờ nhé?\nTiểu Vương: Ba giờ mình đang học. Bốn giờ được không?\nTiểu Lý: Được, vậy bốn giờ mình gặp nhau ở cổng trường nhé.",
        true,
        "Cuối cùng họ hẹn gặp lúc mấy giờ, ở đâu?",
        ["三点，在学校门口。", "四点，在学校门口。", "四点，在车站。"],
        "四点，在学校门口。",
        "小李 đồng ý lúc 4 giờ và nhắc lại địa điểm là cổng trường.",
        "Bạn là 小王. Hãy nói câu xác nhận, rồi nhập lại câu bạn vừa nói.",
        "Câu trả lời có đủ giờ và địa điểm gặp.",
        "好，我们下午四点在学校门口见。",
        "Được, chiều nay mình gặp nhau lúc bốn giờ ở cổng trường nhé.",
        "Hẹn lại giờ gặp ở cổng trường",
        new("我们不在车站见了。明天早上八点，在书店门口见吧。", "Mình đổi chỗ hẹn nhé. Tám giờ sáng mai gặp ở cửa hiệu sách.",
            "Bạn cần đến đâu lúc tám giờ?", ["车站", "书店门口", "学校门口"], "书店门口",
            "Người nói bỏ địa điểm cũ là nhà ga và hẹn ở cửa hiệu sách."));

    private static readonly LessonApplication Experience = new(
        "Sắp xếp sự việc và kể lại một lần đi muộn.",
        "昨天早上，我出门太晚，没赶上公共汽车。后来，我给同学打了电话，告诉他我会晚到。最后，我坐地铁到了学校。",
        "Sáng hôm qua, tôi ra khỏi nhà quá muộn nên lỡ xe buýt. Sau đó tôi gọi cho bạn cùng lớp để báo mình sẽ đến muộn. Cuối cùng, tôi đi tàu điện ngầm đến trường.",
        false,
        "Người kể làm gì ngay sau khi lỡ xe buýt?",
        ["先给同学打电话。", "先坐地铁去学校。", "先回家休息。"],
        "先给同学打电话。",
        "后来 dẫn vào hành động gọi cho bạn học. Cuối cùng người kể mới đi tàu điện.",
        "Viết 3–4 câu kể lại một lần bạn đi muộn hoặc lỡ cuộc hẹn. Có thể dùng tình huống giả định.",
        "Nêu lý do, kể cách xử lý và nói kết quả. Dùng 后来, 最后 hoặc từ nối tương đương.",
        "昨天我出门太晚，没赶上公交车。后来我给朋友打了个电话。最后我坐地铁到了约好的地方。",
        "Hôm qua tôi ra khỏi nhà quá muộn nên lỡ xe buýt. Sau đó tôi gọi điện cho bạn. Cuối cùng, tôi đi tàu điện ngầm đến chỗ hẹn.",
        "Kể lại một lần lỡ xe buýt",
        new("我到图书馆才发现没带书。先给朋友打了电话，然后回家拿书。", "Đến thư viện tôi mới phát hiện mình quên mang sách. Tôi gọi cho bạn trước, rồi về nhà lấy sách.",
            "Sau khi phát hiện quên sách, người kể làm gì trước?", ["回家拿书。", "给朋友打电话。", "去买书。"], "给朋友打电话。",
            "先 đánh dấu việc đầu tiên là gọi điện. 然后 mới dẫn vào việc về nhà lấy sách."));

    private static readonly LessonApplication Opinion = new(
        "Chọn một quan điểm, giải thích lý do và đưa ví dụ.",
        "甲：我认为学校应该让学生用手机查资料，因为这样更方便。\n乙：手机也容易让人分心。我建议只在老师安排的活动中使用手机。",
        "A: Theo mình, nhà trường nên cho học sinh dùng điện thoại để tra cứu tài liệu vì như thế tiện hơn.\nB: Điện thoại cũng dễ làm người ta mất tập trung. Mình đề nghị chỉ dùng điện thoại trong những hoạt động giáo viên sắp xếp.",
        false,
        "Ý kiến của 乙 về việc dùng điện thoại trong lớp là gì?",
        ["上课时可以随时用手机。", "学校应该禁止带手机。", "只在老师安排的活动中使用手机。"],
        "只在老师安排的活动中使用手机。",
        "乙 đề nghị giới hạn thời điểm dùng điện thoại trong lớp.",
        "Viết 4–5 câu nêu quan điểm của bạn về việc dùng điện thoại để học trên lớp.",
        "Nêu lập trường, giải thích lý do bằng ví dụ cụ thể và phản hồi một lo ngại từ phía còn lại.",
        "我赞成在老师安排的活动中使用手机。比如，学新词时可以查词典。不过，手机也会让人分心，所以活动结束后应该把手机收起来。",
        "Mình đồng ý dùng điện thoại trong các hoạt động giáo viên sắp xếp. Ví dụ, khi học từ mới có thể tra từ điển. Tuy nhiên, điện thoại cũng dễ làm mình mất tập trung, nên cần cất đi sau khi hoạt động kết thúc.",
        "Có nên dùng điện thoại trong lớp?",
        new("我支持图书馆周末开放，因为很多学生平时没有时间去。不过，可以先只开半天。", "Tôi ủng hộ mở thư viện cuối tuần vì nhiều học sinh ngày thường không có thời gian đến. Ban đầu có thể chỉ mở nửa ngày.",
            "Lý do nào trực tiếp ủng hộ đề nghị mở cửa cuối tuần?", ["平时很多学生没有时间去。", "图书馆应该每天开半天。", "周末的书比较多。"], "平时很多学生没有时间去。",
            "因为 giới thiệu lý do về thời gian của học sinh. Mở nửa ngày là cách thực hiện đề nghị."));
}
