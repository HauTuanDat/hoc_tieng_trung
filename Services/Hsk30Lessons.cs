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

    private static readonly (string Title, Regex Gloss)[] Hsk2Themes =
    [
        Theme("Sắp xếp một ngày và hẹn giờ", "ngày mai|buổi sáng|thời gian|hôm nay|hôm qua|tuần|hẹn|giờ|tomorrow|yesterday|today|morning|time|appointment|week|clock|late|early"),
        Theme("Hỏi đường và chọn phương tiện", "hỏi đường|đi lại|tàu|xe|đường|trạm|trái|phải|station|bus|train|subway|taxi|road|street|stop|bicycle|left|right|direction|turn"),
        Theme("Gọi món và thanh toán", "gọi món|ăn|uống|cơm|nhà hàng|bữa ăn|trà|noodles|food|drink|meal|vegetables?|fruits?|rice|restaurant|menu|tea|breakfast"),
        Theme("Hỏi giá và chọn đồ dùng", "giá|mua|bán|tiền|quần áo|màu sắc|color|shopping|buy|sell|price|money|clothes|dress|shoes?|cheap|expensive"),
        Theme("Nói về người thân và sinh hoạt", "gia đình|cha mẹ|anh trai|chị gái|em gái|nhà|family|father|mother|siblings?|brother|sister|wife|husband|home|room|house"),
        Theme("Mô tả thời tiết và sức khỏe", "thời tiết|bệnh|khỏe|ốm|mưa|nắng|weather|rain|snow|wind|cold|warm|fever|illness|medicine|health|hospital|doctor"),
        Theme("Kể về lớp học và sở thích", "lớp học|bài tập|giáo viên|sở thích|thể thao|study|school|class|books?|teacher|exam|sports?|swim|games?|movie|song|hobby")
    ];

    private static readonly (string Title, Regex Gloss)[] Hsk3Themes =
    [
        Theme("Kể lại trải nghiệm và thay đổi", "trải nghiệm|kỷ niệm|thay đổi|trước đây|experience|remember|memory|change|used to|past|happen|grow|begin|finish"),
        Theme("Lên kế hoạch và giải thích lý do", "kế hoạch|nguyên nhân|kết quả|lý do|dự định|plans?|reason|cause|result|decide|prepare|because|therefore|intend|arrange"),
        Theme("Xử lý sự cố khi đi xa", "hành lý|du lịch|khách sạn|sân bay|hộ chiếu|travel|trip|hotel|airport|luggage|passport|ticket|lost|visit|journey|transport"),
        Theme("So sánh và đưa lời khuyên", "so sánh|lựa chọn|đề nghị|khuyên|chất lượng|compare|choice|choose|suggest|advice|prefer|quality|better|worse|price|shopping"),
        Theme("Phối hợp học tập và công việc", "công việc|trách nhiệm|bài tập|thi cử|phân công|work|job|office|company|colleagues?|task|exam|class|meeting|team|school|learn"),
        Theme("Chia sẻ cảm xúc và giữ liên lạc", "cảm xúc|xin lỗi|cảm ơn|bạn bè|tình cảm|feelings?|emotion|happy|sad|worry|friends?|contact|sorry|thank|relationship|trust|hope"),
        Theme("Giải thích thói quen và lối sống", "thói quen|lối sống|môi trường|sức khỏe|habits?|lifestyle|health|exercise|environment|custom|culture|food|diet|daily")
    ];

    private static readonly (string Title, Regex Gloss)[] Hsk4Themes =
    [
        Theme("Trình bày quan điểm và dẫn chứng", "quan điểm|lập luận|dẫn chứng|ý kiến|viewpoints?|opinions?|evidence|arguments?|express|explain|perspective|believe|discuss"),
        Theme("Phân tích nguyên nhân và tác động", "nguyên nhân|tác động|hệ quả|phân tích|cause|reason|effects?|results?|influence|consequence|impact|analy[sz]e|affect|lead to"),
        Theme("Cân nhắc lựa chọn và thương lượng", "thương lượng|quyết định|thỏa thuận|so sánh|negotiat[a-z]*|agreement|decision|compare|options?|advantages?|conditions?|trade|price|offer"),
        Theme("Góp ý và giải quyết bất đồng", "góp ý|mâu thuẫn|phản hồi|bất đồng|feedback|disagreement|conflict|critic[a-z]*|suggest|advice|complain[a-z]*|apolog[a-z]*|forgive"),
        Theme("Trao đổi về công việc và công nghệ", "công nghệ|chuyên môn|công ty|văn phòng|technology|technical|software|internet|computers?|jobs?|projects?|office|company|employee|industry|career"),
        Theme("Thảo luận vấn đề xã hội và môi trường", "xã hội|môi trường|pháp luật|chính sách|society|social|community|law|government|environment|pollution|education|economy|culture|public"),
        Theme("Đề xuất giải pháp và trình bày kế hoạch", "giải pháp|đề xuất|mục tiêu|trình bày|solutions?|goals?|plans?|proposal|strategy|improve|measures?|presentation|problems?|methods?|develop")
    ];

    private static (string Title, Regex Gloss)[] ThemesFor(string level) => level switch
    {
        "HSK 2" => Hsk2Themes,
        "HSK 3" => Hsk3Themes,
        "HSK 4" => Hsk4Themes,
        _ => Themes
    };

    internal static string RoadmapCaption(string level) => level switch
    {
        "HSK 2" => "Xoay xở hằng ngày",
        "HSK 3" => "Kể chuyện và trao đổi",
        "HSK 4" => "Trình bày và thuyết phục",
        _ => ""
    };

    private static readonly Regex ActionGloss = new(@"(?:^|;s*|[EN]s*)tos+[a-z]", RegexOptions.IgnoreCase);
    private static readonly Regex ConnectorGloss = new(@"(?:particle|conjunction|adverb|classifier|measure word|preposition|pronoun)",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static string[] SupplementTitles(string level) => level switch
    {
        "HSK 2" => ["Từ nối trong hội thoại ngắn", "Những việc làm hằng ngày", "Từ bổ trợ cho tình huống thường gặp"],
        "HSK 3" => ["Nối các ý khi kể chuyện", "Diễn tả hành động và diễn biến", "Từ bổ trợ khi kể lại trải nghiệm"],
        _ => ["Liên kết lập luận và làm rõ ý", "Diễn đạt hành động và quá trình", "Từ bổ trợ khi trình bày quan điểm"]
    };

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
                string meaning = MergeMeaning(group, useOriginal: true);
                string? localized = level is ("HSK 2" or "HSK 3" or "HSK 4") &&
                    group.Any(word => word.MeaningBeforeLocalization is not null) ? MergeMeaning(group, useOriginal: false) : null;
                string? vietnamese = level == "HSK 1" && hsk30Order is int order
                    ? LocalizeHsk1Meaning(order, group.Key.Word, meaning) : null;
                string pinyin = level == "HSK 1" && group.Key.Word == "东西" && primary.Pinyin == "dōngxī"
                    && (vietnamese ?? meaning).StartsWith("đồ vật", StringComparison.OrdinalIgnoreCase)
                    ? "dōngxi" : primary.Pinyin;
                return new ChineseVocabulary
                {
                    Id = primary.Id, Level = level, OrderNumber = primary.OrderNumber,
                    Word = group.Key.Word, Pinyin = pinyin, Meaning = vietnamese ?? localized ?? meaning,
                    MeaningBeforeLocalization = vietnamese is null && localized is null ? null : meaning,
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

    internal static VocabularyLesson[] Build(string level, List<ChineseVocabulary> words) =>
        Build(level, words, ThemesFor(level));

    internal static VocabularyLesson[] BuildPrevious(string level, List<ChineseVocabulary> words) =>
        Build(level, words, Themes);

    private static VocabularyLesson[] Build(string level, List<ChineseVocabulary> words,
        (string Title, Regex Gloss)[] themes)
    {
        bool dedicated = !ReferenceEquals(themes, Themes);
        var lessons = new List<VocabularyLesson>();
        void Add(IEnumerable<ChineseVocabulary> group, string? topic, bool supplement = false)
        {
            var batches = group.Chunk(WordsPerLesson).ToArray();
            for (int i = 0; i < batches.Length; i++)
            {
                var batch = batches[i];
                string title = topic ?? (level switch
                {
                    "HSK 1" => Hsk1ReviewTitle(batch[0].Word),
                    "HSK 2" => Hsk2ReviewTitle(batch[0].Word),
                    _ => $"Ôn từ vựng tổng hợp · Phần {lessons.Count + 1}"
                });
                if (dedicated && batches.Length > 1)
                    title += $" · Phần {i + 1}";
                if (supplement)
                    title += $" · {batch[0].Word}";
                if (dedicated && LessonApplication.For(level, lessons.Count + 1) is { } application)
                    title = application.Title;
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

        var buckets = words.ToLookup(word => Array.FindIndex(themes,
            theme => theme.Gloss.IsMatch(word.MeaningBeforeLocalization ?? word.Meaning)));
        for (int index = 0; index < themes.Length; index++)
            Add(buckets[index], themes[index].Title);
        if (dedicated)
        {
            var supplements = buckets[-1].ToLookup(word =>
            {
                string meaning = word.MeaningBeforeLocalization ?? word.Meaning;
                if (ConnectorGloss.IsMatch(meaning)) return 0;
                return ActionGloss.IsMatch(meaning) ? 1 : 2;
            });
            var titles = SupplementTitles(level);
            for (int i = 0; i < titles.Length; i++)
                Add(supplements[i], titles[i], supplement: true);
        }
        else
        {
            Add(buckets[-1], null);
        }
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

    private static string MergeMeaning(IEnumerable<ChineseVocabulary> group, bool useOriginal)
    {
        var meanings = group.Select(word => (useOriginal ? word.MeaningBeforeLocalization ?? word.Meaning : word.Meaning).Trim())
            .Where(value => value.Length > 0 && value != MissingMeaning).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        var vietnamese = meanings.Where(value => !value.StartsWith("[EN] ", StringComparison.Ordinal)).ToArray();
        if (vietnamese.Length > 0) return string.Join("; ", vietnamese);
        return meanings.Length == 0 ? MissingMeaning : meanings[0];
    }

    internal static string? LocalizeHsk1Meaning(int orderNumber, string word, string meaning) =>
        meaning.StartsWith("[EN] ", StringComparison.Ordinal) || meaning == MissingMeaning || string.IsNullOrWhiteSpace(meaning)
            ? Hsk1Meanings.Value.GetValueOrDefault((orderNumber, Hsk1GlossKey(word)))
            : null;

    private static string Hsk1GlossKey(string word) => Regex.Replace(word.Trim().Normalize(), @"(?<=[\u3400-\u9fff])[0-9]+$", "");

    private static Dictionary<(int Order, string Word), string> LoadHsk1Meanings()
    {
        var uri = new Uri("pack://application:,,,/QuizApp;component/Assets/Hsk30/hsk1-meanings-vi.tsv");
        using var reader = new StreamReader(Application.GetResourceStream(uri).Stream);
        var meanings = new Dictionary<(int, string), string>();
        while (reader.ReadLine() is string line)
        {
            string[] columns = line.Split('\t', 3);
            meanings.Add((int.Parse(columns[0]), Hsk1GlossKey(columns[1])), columns[2]);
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
