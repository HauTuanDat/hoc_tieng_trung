using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows;
using QuizApp.Models;

namespace QuizApp.Services;

public sealed record VocabularyLesson(string Title, ChineseVocabulary[] Words);

internal static class Hsk30Lessons
{
    private sealed record Topic(string Title, Dictionary<int, string> Words);
    private static readonly Lazy<Topic[]> Topics = new(LoadTopics);
    private static readonly Lazy<Dictionary<(int Order, string Word), string>> Hsk1Meanings =
        new(LoadHsk1Meanings);
    private const int WordsPerLesson = 15;
    private const string MissingMeaning = "Chưa có nghĩa trong bộ dữ liệu";

    private static readonly (string Title, Regex Gloss)[] Themes =
    [
        Theme("Gia đình và xưng hô", "gia đình|cha mẹ|anh trai|em trai|chị gái|em gái|con trai|con gái|vợ chồng|bố|mẹ|cháu|family|father|mother|siblings?|brother|sister|daughter|husband|wife|relatives?"),
        Theme("Ăn uống", "món ăn|thực phẩm|đồ uống|bữa ăn|trái cây|rau củ|thịt cá|bánh mì|ăn sáng|food|fruits?|vegetables?|meal|drink|breakfast|lunch|dinner|noodles|dumpling|rice"),
        Theme("Sức khỏe và cơ thể", "bệnh|y tế|cơ thể|bác sĩ|sức khỏe|thuốc|bệnh viện|điều trị|health|illness|body|medical|hospital|medicine|treatment|doctor|patient"),
        Theme("Thời gian và số lượng", "thời gian|hôm nay|hôm qua|ngày mai|buổi sáng|buổi chiều|tuần lễ|số lượng|lượng từ|phần trăm|năm tháng|yesterday|tomorrow|today|calendar|minutes?|hours?|days?|weeks?|months?|percentage|classifier"),
        Theme("Trường học và ngôn ngữ", "trường học|học sinh|sinh viên|giáo viên|bài tập|học tập|từ vựng|phiên âm|ngôn ngữ|trường đại học|education|students?|school|university|language|grammar|pronunciation|homework|classroom|textbook"),
        Theme("Địa điểm và đi lại", "giao thông|du lịch|sân bay|nhà ga|tàu hỏa|xe buýt|bản đồ|phương hướng|hành lý|quốc gia|airport|railway|train|bus|transport|tourism|travel|country|luggage|location|city|village"),
        Theme("Thiên nhiên và môi trường", "thiên nhiên|môi trường|thời tiết|động vật|thực vật|sông|núi|mưa|khí hậu|nhiệt độ|nature|environment|weather|animals?|plants?|mountains?|rivers?|rain|climate|temperature"),
        Theme("Mua sắm và kinh tế", "mua sắm|giá cả|hóa đơn|tiền tệ|ngân hàng|kinh tế|tài chính|thương mại|lợi nhuận|doanh thu|shopping|price|bank|finance|trade|economy|money|profit|market|cost"),
        Theme("Công việc và công nghệ", "công việc|công ty|nghề nghiệp|văn phòng|máy tính|điện thoại|kỹ thuật|phần mềm|internet|nhân viên|computer|software|phone|technology|engineer|office|company|employment|employee|occupation|profession"),
        Theme("Văn hóa và giải trí", "văn hóa|nghệ thuật|thể thao|điện ảnh|âm nhạc|truyền hình|lễ hội|văn học|culture|literature|art|sport|music|film|movie|festival|television|entertainment"),
        Theme("Xã hội và pháp luật", "xã hội|pháp luật|chính phủ|chính trị|tòa án|quyền lợi|nghĩa vụ|tổ chức|society|social|law|legal|government|politics|court|organization"),
        Theme("Cảm xúc và giao tiếp", "cảm xúc|tình cảm|vui mừng|lo lắng|buồn|giao tiếp|thảo luận|ý kiến|cảm ơn|xin lỗi|feelings?|emotion|happy|worry|sad|apology|discussion|opinion|communication")
    ];

    internal static IEnumerable<IGrouping<(string Word, string Reading), ChineseVocabulary>> GroupWords(
        IEnumerable<ChineseVocabulary> words) => words.GroupBy(word =>
        (WrittenWord(word), ReadingKey(word.Pinyin, word.Id)));

    internal static List<ChineseVocabulary> MergeWords(string level, List<ChineseVocabulary> words)
    {
        string? source = Hsk30Catalog.SourceLevelFor(level);
        if (source is null) return words;

        return GroupWords(words)
            .Select(group =>
            {
                var primary = group.FirstOrDefault(word => word.Level == level) ?? group.First();
                var example = !string.IsNullOrWhiteSpace(primary.ExampleHanzi) ? primary
                    : group.FirstOrDefault(word => !string.IsNullOrWhiteSpace(word.ExampleHanzi)) ?? primary;
                int? hsk30Order = group.Where(word => word.Level == source).Select(word => (int?)word.OrderNumber).Min();
                string meaning = MergeMeaning(group);
                string? vietnamese = level == "HSK 1" && hsk30Order is int order
                    ? LocalizeHsk1Meaning(order, group.Key.Word, meaning) : null;
                string pinyin = level == "HSK 1" && group.Key.Word == "东西" && primary.Pinyin == "dōngxī"
                    && (vietnamese ?? meaning).StartsWith("đồ vật", StringComparison.OrdinalIgnoreCase)
                    ? "dōngxi" : primary.Pinyin;
                return new ChineseVocabulary
                {
                    Id = primary.Id, Level = level, OrderNumber = primary.OrderNumber,
                    Word = group.Key.Word, Pinyin = pinyin, Meaning = vietnamese ?? meaning,
                    MeaningBeforeLocalization = vietnamese is null ? null : meaning,
                    ExampleHanzi = example.ExampleHanzi, ExamplePinyin = example.ExamplePinyin, ExampleMeaning = example.ExampleMeaning,
                    IsMastered = group.Any(word => word.IsMastered),
                    PracticeCount = group.Max(word => word.PracticeCount),
                    LastPracticed = group.Max(word => word.LastPracticed), CreatedAt = primary.CreatedAt,
                    Hsk30OrderNumber = hsk30Order,
                    SpeakingProgressKeys = [SpeakingProgressStore.SourceWordKey(primary), .. group
                        .Where(word => word != primary).Select(SpeakingProgressStore.SourceWordKey).Distinct()]
                };
            })
            .OrderBy(word => word.Hsk30OrderNumber ?? int.MaxValue)
            .ThenBy(word => word.OrderNumber)
            .ThenBy(word => word.Id)
            .ToList();
    }

    internal static VocabularyLesson[] Build(string level, List<ChineseVocabulary> words)
    {
        var lessons = new List<VocabularyLesson>();
        void Add(IEnumerable<ChineseVocabulary> group, string? topic)
        {
            foreach (var batch in group.Chunk(WordsPerLesson))
            {
                string title = topic ?? (level switch
                {
                    "HSK 1" => Hsk1ReviewTitle(batch[0].Word),
                    "HSK 2" => Hsk2ReviewTitle(batch[0].Word),
                    _ => $"Ôn từ vựng tổng hợp · Phần {lessons.Count + 1}"
                });
                lessons.Add(new VocabularyLesson($"Bài {lessons.Count + 1}: {title}", batch));
            }
        }

        if (Hsk30Catalog.SourceLevelFor(level) is null)
        {
            string[] topics = level switch
            {
                "Công xưởng" => ["Dây chuyền, thiết bị", "Quy trình sản xuất", "An toàn lao động", "Kiểm tra chất lượng (QC)", "Bảo trì máy móc", "Bàn giao ca kíp"],
                "Kế toán" => ["Hóa đơn, chứng từ", "Khai báo thuế, sổ sách", "Báo cáo tài chính", "Tiền lương, chi phí", "Công nợ, thanh toán", "Kiểm toán ngân hàng"],
                "Xuất nhập khẩu" => ["Logistics, vận tải", "Hải quan, thông quan", "Hợp đồng thương mại", "Thanh toán quốc tế L/C", "Đóng gói, lưu kho", "Bảo hiểm, khiếu nại"],
                _ => ["Từ vựng cơ bản", "Hội thoại hàng ngày", "Giao tiếp nâng cao", "Ứng dụng thực tế", "Kỹ năng chuyên sâu", "Tổng hợp phản xạ"]
            };
            return words.Chunk(WordsPerLesson).Select((batch, index) => new VocabularyLesson(
                index < topics.Length ? $"Bài {index + 1}: {topics[index]}" : $"Bài {index + 1}", batch)).ToArray();
        }

        if (level == "HSK 1")
        {
            var byCatalogNumber = words.ToLookup(word => word.Hsk30OrderNumber);
            foreach (var topic in Topics.Value)
            {
                var batch = topic.Words.Keys.SelectMany(number => byCatalogNumber[number]).Select(FamilyLessonContent.WithExample).ToArray();
                Add(batch, topic.Title);
            }
            var used = lessons.SelectMany(lesson => lesson.Words).Select(word => word.Id).ToHashSet();
            words = words.Where(word => !used.Contains(word.Id)).ToList();
        }

        var buckets = words.ToLookup(word => Array.FindIndex(Themes,
            theme => theme.Gloss.IsMatch(word.MeaningBeforeLocalization ?? word.Meaning)));
        for (int index = 0; index < Themes.Length; index++)
            Add(buckets[index], Themes[index].Title);
        Add(buckets[-1], null);
        return lessons.ToArray();
    }

    private static string Hsk1ReviewTitle(string firstWord) => firstWord switch
    {
        "爱" => "Số đếm, đồ dùng và đi lại",
        "大家" => "Giải trí, mua sắm và số thứ tự",
        "飞机" => "Phút, bài hát và tiếng Hán",
        "和" => "Năm nay, cảm nhận và khả năng",
        "课" => "Mua bán, lượng từ và câu hỏi",
        "没事" => "Giới thiệu tên, hỏi và chỉ nơi chốn",
        "男" => "Chào hỏi, bạn bè và giá cả",
        "前" => "Hỏi đường, đi học và đi làm",
        "少" => "Câu hỏi, tuổi tác và sinh hoạt",
        "他" => "Đại từ, bạn học và hoạt động buổi tối",
        "问题" => "Sở thích, giờ giấc và ngày trong tuần",
        "星期天" => "Ngày nghỉ, đồ dùng và số lượng",
        "有点儿" => "Buổi sáng, chào tạm biệt và chỉ vị trí",
        "这儿" => "Nơi ở, đồ vật và việc đang làm",
        "饭馆" => "Chỉ đường và xưng hô lịch sự",
        _ => "Từ vựng tổng hợp"
    };

    private static string Hsk2ReviewTitle(string firstWord) => firstWord switch
    {
        "啊" => "Sở thích, lớp học và lời nhờ giúp",
        "出去" => "Ra ngoài, gọi xe và đi tàu điện",
        "点" => "Nhà hàng, dáng người và đón Tết",
        "黑色" => "Màu sắc, vé máy bay và lớp học",
        "进来" => "Hướng di chuyển, khách sạn và kỳ thi",
        "累" => "Vị trí, đường đi và trà xanh",
        "拿" => "Người thân, chạy bộ và vị trí",
        "球" => "Sinh nhật, quà tặng và cảm giác",
        "踢" => "Hoạt động, câu hỏi và việc hằng ngày",
        "下去" => "Tuổi thơ, họ tên và màu sắc",
        "阴" => "Thời tiết, bơi lội và vận động",
        "自己" => "Đi bộ, bóng đá và sinh hoạt",
        "大家" => "Phòng ở, cân nặng và giá cả",
        "红" => "Chào hỏi, lớp học và mua bán",
        "起床" => "Buổi sáng, đi làm và thời gian",
        "休息" => "Nghỉ ngơi, tuyết và đi xe đạp",
        _ => "Ôn từ vựng tổng hợp"
    };

    private static (string Title, Regex Gloss) Theme(string title, string keywords) =>
        (title, new Regex($@"(?<![\p{{L}}\p{{N}}])(?:{keywords})(?![\p{{L}}\p{{N}}])",
            RegexOptions.IgnoreCase | RegexOptions.CultureInvariant));

    private static string WrittenWord(ChineseVocabulary word)
    {
        string text = word.Word.Trim().Normalize();
        return Hsk30Catalog.IsLevel(word.Level) ? Regex.Replace(text, @"(?<=[\u3400-\u9fff])[0-9]+$", "") : text;
    }

    private static string ReadingKey(string pinyin, int id)
    {
        var readings = pinyin.Trim().ToLowerInvariant().Normalize().Replace("u:", "ü").Replace('v', 'ü')
            .Split(['/', '／'], StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
            .Select(reading => Regex.Replace(reading, @"([a-zü]+)([0-5])", match =>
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
            .Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal);
        string key = string.Join("/", readings);
        return key.Length == 0 ? $"#{id}" : key;
    }

    private static string MergeMeaning(IEnumerable<ChineseVocabulary> group)
    {
        var meanings = group.Select(word => (word.MeaningBeforeLocalization ?? word.Meaning).Trim())
            .Where(value => value.Length > 0 && value != MissingMeaning).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        var vietnamese = meanings.Where(value => !value.StartsWith("[EN] ", StringComparison.Ordinal)).ToArray();
        if (vietnamese.Length > 0) return string.Join("; ", vietnamese);
        return meanings.Length == 0 ? MissingMeaning : meanings[0];
    }

    internal static string? LocalizeHsk1Meaning(int orderNumber, string word, string meaning) =>
        meaning.StartsWith("[EN] ", StringComparison.Ordinal) || meaning == MissingMeaning
            ? Hsk1Meanings.Value.GetValueOrDefault((orderNumber, word))
            : null;

    private static Dictionary<(int Order, string Word), string> LoadHsk1Meanings()
    {
        var uri = new Uri("pack://application:,,,/QuizApp;component/Assets/Hsk30/hsk1-meanings-vi.tsv");
        using var reader = new StreamReader(Application.GetResourceStream(uri).Stream);
        var meanings = new Dictionary<(int, string), string>();
        while (reader.ReadLine() is string line)
        {
            string[] columns = line.Split('\t', 3);
            meanings.Add((int.Parse(columns[0]), columns[1]), columns[2]);
        }
        return meanings;
    }

    internal static string? VietnameseMeaning(int orderNumber) =>
        Topics.Value.Select(topic => topic.Words.GetValueOrDefault(orderNumber)).FirstOrDefault(value => value is not null)
        ?? orderNumber switch
        {
            10 => "quyển, cuốn (lượng từ cho sách)",
            33 => "giờ; điểm",
            78 => "và, với",
            82 => "biết làm, có thể",
            111 => "hai (dùng trước lượng từ)",
            218 => "a lô (khi nghe hoặc gọi điện thoại)",
            _ => null
        };

    private static Topic[] LoadTopics()
    {
        var uri = new Uri("pack://application:,,,/QuizApp;component/Assets/Hsk30/pilot-lessons.tsv");
        using var reader = new StreamReader(Application.GetResourceStream(uri).Stream);
        return reader.ReadToEnd().Split('\n', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
            .Select(line =>
            {
                var columns = line.Split('\t');
                var words = columns[1].Split('|').Select(entry => entry.Split(':', 2))
                    .ToDictionary(entry => int.Parse(entry[0]), entry => entry[1]);
                return new Topic(columns[0], words);
            }).ToArray();
    }
}
