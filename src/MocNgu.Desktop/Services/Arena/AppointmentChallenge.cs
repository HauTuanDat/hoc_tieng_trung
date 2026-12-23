using System.IO;
using QuizApp.Models;

namespace QuizApp.Services;

internal static class AppointmentChallenge
{
    internal const string Mode = "Hsk2Appointment";
    internal const string Title = "Đến đúng cuộc hẹn";
    internal static bool Available(string level, int lesson) => level == "HSK 2" && lesson == 1;

    private sealed record Clip(string File, string Skill, string Prompt, string Correct, string[] Others, string Explanation);

    private static readonly Clip[][] Sets =
    [
        [
            new("school-time", "Giờ hẹn", "Cuối cùng hai bạn gặp lúc mấy giờ?", "4 giờ chiều", ["3 giờ chiều", "4 giờ sáng", "3 giờ sáng"],
                "Ba giờ bạn ấy còn học. Hai bạn thống nhất gặp lúc bốn giờ chiều."),
            new("bookshop", "Địa điểm", "Bạn cần đến đâu để gặp bạn mình?", "Cửa hiệu sách", ["Nhà ga", "Cổng trường", "Thư viện"],
                "Người nói bỏ điểm hẹn cũ ở nhà ga và chọn cửa hiệu sách."),
            new("sunday", "Xác nhận lịch", "Tin nhắn nào xác nhận đúng lịch mới?", "Chiều Chủ nhật đi công viên.", ["Chiều thứ Bảy đi công viên.", "Sáng Chủ nhật đi công viên.", "Chiều Chủ nhật đến lớp."],
                "Thứ Bảy còn có lớp. Hai bạn đồng ý đi công viên vào chiều Chủ nhật.")
        ],
        [
            new("morning", "Giờ hẹn", "Cuối cùng hai người chọn giờ nào?", "10 giờ sáng", ["9 giờ sáng", "10 giờ tối", "9 giờ tối"],
                "Chín giờ là đề xuất đầu. Câu cuối xác nhận mười giờ sáng."),
            new("park", "Địa điểm", "Hai bạn sẽ đợi nhau ở đâu?", "Cổng công viên", ["Cổng trường", "Nhà ga", "Hiệu sách"],
                "Vì cổng trường đông người, hai bạn chuyển đến cổng công viên."),
            new("library", "Xác nhận lịch", "Bạn nên nhắn lại thế nào?", "Sáng mai gặp ở thư viện.", ["Chiều nay gặp ở thư viện.", "Sáng nay gặp ở bệnh viện.", "Chiều mai gặp ở trường."],
                "Lịch được chốt là sáng mai cùng đến thư viện. Buổi chiều hôm nay đã có hẹn với bác sĩ.")
        ]
    ];

    internal static List<(Question Question, string? Audio)> Create(DateOnly day)
    {
        var result = new List<(Question, string?)>();
        foreach (var clip in Sets[day.DayNumber % Sets.Length])
        {
            string[] choices = [clip.Correct, .. clip.Others];
            Random.Shared.Shuffle(choices);
            result.Add((new Question
            {
                QuestionText = clip.Skill, Prompt = clip.Prompt, Explanation = clip.Explanation,
                OptionA = choices[0], OptionB = choices[1], OptionC = choices[2], OptionD = choices[3],
                CorrectAnswer = ((char)('A' + Array.IndexOf(choices, clip.Correct))).ToString()
            }, Path.Combine(AppContext.BaseDirectory, "Assets", "Arena", "Appointments", clip.File + ".wav")));
        }
        return result;
    }
}
