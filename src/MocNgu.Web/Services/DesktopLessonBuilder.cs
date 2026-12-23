using System.Text;
using System.Text.RegularExpressions;

namespace MocNgu.Web;

internal sealed record DesktopBuiltLesson(string Title, Word[] Words);

internal sealed record DesktopLevelTemplate(
    Word[] BaseWords,
    DesktopBuiltLesson[] BaseLessons,
    Dictionary<int, int[]> SiblingIdsByPrimaryId,
    DateTime CachedAtUtc);

internal sealed record DesktopRawRow(
    int Id,
    string DbLevel,
    int OrderNumber,
    string RawWord,
    string Pinyin,
    string RawMeaning,
    string? ExampleHanzi,
    string? ExamplePinyin,
    string? ExampleMeaning,
    bool IsMastered,
    int PracticeCount,
    DateTime? LastPracticed);

/// <summary>
/// Exact 1:1 port of Desktop's HskService.ReadVocab + Hsk30Lessons.MergeWords + Hsk30Lessons.Build + FamilyLessonContent
/// so Mobile, Web, and Desktop share identical lesson counts, thematic lesson titles, 15-word batches, and word order.
/// </summary>
internal static class DesktopLessonBuilder
{
    public const int WordsPerLesson = 15;
    private const string MissingMeaning = "Chưa có nghĩa trong bộ dữ liệu";

    public static bool IsValidCourseLevel(int level) => level is (>= 1 and <= 6) or (>= 101 and <= 103);

    public static (string PrimaryLevel, string SecondaryLevel) ResolveDbLevels(int level) => level switch
    {
        101 => ("Công xưởng", "Công xưởng"),
        102 => ("Xuất nhập khẩu", "Xuất nhập khẩu"),
        103 => ("Kế toán", "Kế toán"),
        _ => ($"HSK {level}", $"HSK 3.0 - {level}")
    };

    private sealed record Topic(string Title, Dictionary<int, string> Words);
    private sealed record ExampleEntry(int Number, string Hanzi, string Pinyin, string Meaning);

    private sealed record PreLocalizedRow(
        DesktopRawRow Row,
        string DisplayMeaning,
        string? MeaningBeforeLoc);

    private sealed record MergedVocabItem(
        Word Word,
        string? MeaningBeforeLocalization,
        int? Hsk30OrderNumber,
        int PrimaryOrderNumber,
        int[] SiblingIds);

    private static readonly Lazy<Topic[]> PilotTopics = new(LoadPilotTopics);
    private static readonly Lazy<Dictionary<(int Order, string Word), string>> Hsk1Meanings = new(() => LoadTsvGlossary("MocNgu.Hsk30.Meanings1", cleanDigits: true));
    private static readonly Lazy<Dictionary<(int Order, string Word), string>> Hsk234Meanings = new(() => LoadTsvGlossary("MocNgu.Hsk30.Meanings234", cleanDigits: false));

    private static readonly Dictionary<int, ExampleEntry> FamilyAndFoodExamples = new ExampleEntry[]
    {
        // Lesson 1: Gia đình và cách xưng hô
        new(3, "这是我爸爸。", "Zhè shì wǒ bàba.", "Đây là bố mình."),
        new(114, "这是我妈妈。", "Zhè shì wǒ māma.", "Đây là mẹ mình."),
        new(58, "他是我哥哥。", "Tā shì wǒ gēge.", "Anh ấy là anh trai mình."),
        new(31, "他是我弟弟。", "Tā shì wǒ dìdi.", "Em ấy là em trai mình."),
        new(92, "她是我姐姐。", "Tā shì wǒ jiějie.", "Chị ấy là chị gái mình."),
        new(123, "我有一个妹妹。", "Wǒ yǒu yí ge mèimei.", "Mình có một em gái."),
        new(48, "这是他的儿子。", "Zhè shì tā de érzi.", "Đây là con trai anh ấy."),
        new(153, "这是她的女儿。", "Zhè shì tā de nǚ’ér.", "Đây là con gái cô ấy."),
        new(68, "这个孩子五岁。", "Zhè ge háizi wǔ suì.", "Đứa trẻ này năm tuổi."),
        new(87, "这是我的家人。", "Zhè shì wǒ de jiārén.", "Đây là người nhà của mình."),
        new(86, "我在家。", "Wǒ zài jiā.", "Mình đang ở nhà."),
        new(235, "你好，小朋友！", "Nǐ hǎo, xiǎopéngyǒu!", "Chào em!"),
        new(146, "你好吗？", "Nǐ hǎo ma?", "Bạn khỏe không?"),
        new(221, "我是学生。", "Wǒ shì xuésheng.", "Mình là học sinh."),
        new(150, "您好！", "Nín hǎo!", "Cháu chào ạ!"),
        // Lesson 2: Món ăn và đồ uống
        new(8, "我想吃包子。", "Wǒ xiǎng chī bāozi.", "Mình muốn ăn bánh bao."),
        new(90, "我们吃饺子吧。", "Wǒmen chī jiǎozi ba.", "Chúng mình ăn sủi cảo nhé."),
        new(84, "我吃一个鸡蛋。", "Wǒ chī yí ge jīdàn.", "Mình ăn một quả trứng gà."),
        new(125, "你想吃米饭吗？", "Nǐ xiǎng chī mǐfàn ma?", "Bạn muốn ăn cơm không?"),
        new(126, "我买了面包。", "Wǒ mǎi le miànbāo.", "Mình đã mua bánh mì."),
        new(127, "他在吃面条儿。", "Tā zài chī miàntiáor.", "Anh ấy đang ăn mì."),
        new(151, "我每天喝牛奶。", "Wǒ měitiān hē niúnǎi.", "Mình uống sữa bò mỗi ngày."),
        new(192, "请喝水。", "Qǐng hē shuǐ.", "Mời bạn uống nước."),
        new(16, "这个菜很好吃。", "Zhè ge cài hěn hǎochī.", "Món này rất ngon."),
        new(17, "你喝茶吗？", "Nǐ hē chá ma?", "Bạn uống trà không?"),
        new(159, "这是一个苹果。", "Zhè shì yí ge píngguǒ.", "Đây là một quả táo."),
        new(193, "我喜欢吃水果。", "Wǒ xǐhuan chī shuǐguǒ.", "Mình thích ăn trái cây."),
        new(21, "我们一起吃饭吧。", "Wǒmen yìqǐ chīfàn ba.", "Chúng mình ăn cơm cùng nhau nhé."),
        new(77, "我想喝水。", "Wǒ xiǎng hē shuǐ.", "Mình muốn uống nước."),
        new(72, "这个包子很好吃。", "Zhè ge bāozi hěn hǎochī.", "Cái bánh bao này rất ngon.")
    }.ToDictionary(e => e.Number);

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

    // Identical regex behavior to Desktop's Hsk30Lessons.cs lines 85-87
    private static readonly Regex ActionGloss = new(@"(?:^|;s*|[EN]s*)tos+[a-z]", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    private static readonly Regex ConnectorGloss = new("\u0008(?:particle|conjunction|adverb|classifier|measure word|preposition|pronoun)\u0008", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    public static (List<Word> MergedWords, DesktopBuiltLesson[] Lessons) BuildLevel(int levelNum, IReadOnlyList<DesktopRawRow> rawRows)
    {
        var (levelName, sourceLevel) = ResolveDbLevels(levelNum);
        bool isSpecialty = levelNum is >= 101 and <= 103;

        // Step 1: Apply exact ReadVocab localization per row (keeping MeaningBeforeLocalization)
        var preLocalized = rawRows.Select(r =>
        {
            string trimmed = (r.RawMeaning ?? "").Trim();
            string? vi = r.DbLevel == "HSK 3.0 - 1"
                ? LocalizeHsk1Meaning(r.OrderNumber, r.RawWord, trimmed)
                : null;
            if (trimmed is "" or MissingMeaning || trimmed.StartsWith("[EN] ", StringComparison.Ordinal))
            {
                if (r.DbLevel is "HSK 3.0 - 2" or "HSK 3.0 - 3" or "HSK 3.0 - 4")
                {
                    vi ??= Hsk234Meanings.Value.GetValueOrDefault((r.OrderNumber, r.RawWord.TrimEnd().Normalize()));
                }
            }
            return new PreLocalizedRow(r, vi ?? r.RawMeaning ?? "", vi is null ? null : r.RawMeaning);
        }).ToList();

        // Step 2: MergeWords (exact match with Hsk30Lessons.MergeWords)
        var mergedItems = preLocalized
            .GroupBy(x => (
                CleanWord: WrittenWord(x.Row.DbLevel, x.Row.RawWord),
                Reading: HskVietnameseDictionary.ReadingKey(x.Row.Pinyin, x.Row.Id)))
            .Select(group =>
            {
                var primary = group.FirstOrDefault(x => x.Row.DbLevel == levelName) ?? group.First();
                var example = !string.IsNullOrWhiteSpace(primary.Row.ExampleHanzi)
                    ? primary
                    : group.FirstOrDefault(x => !string.IsNullOrWhiteSpace(x.Row.ExampleHanzi)) ?? primary;
                int? hsk30Order = isSpecialty
                    ? null
                    : group
                        .Where(x => x.Row.DbLevel == sourceLevel)
                        .Select(x => (int?)x.Row.OrderNumber)
                        .Min();

                string originalMerged = MergeMeaning(group.Select(x => x.MeaningBeforeLoc ?? x.DisplayMeaning));
                string? localized = levelName is ("HSK 2" or "HSK 3" or "HSK 4") && group.Any(x => x.MeaningBeforeLoc is not null)
                    ? MergeMeaning(group.Select(x => x.DisplayMeaning))
                    : null;
                string? vietnamese = levelName == "HSK 1" && hsk30Order is int ord
                    ? LocalizeHsk1Meaning(ord, group.Key.CleanWord, originalMerged)
                    : null;

                string finalMeaning = vietnamese ?? localized ?? originalMerged;
                string? meaningBeforeLoc = (vietnamese is null && localized is null) ? null : originalMerged;

                string pinyin = levelName == "HSK 1"
                    && group.Key.CleanWord == "东西"
                    && primary.Row.Pinyin == "dōngxī"
                    && finalMeaning.StartsWith("đồ vật", StringComparison.OrdinalIgnoreCase)
                    ? "dōngxi"
                    : primary.Row.Pinyin;

                // Exact Desktop learned formula: IsMastered || PracticeCount > 0
                bool isLearned = group.Any(x => x.Row.IsMastered || x.Row.PracticeCount > 0);

                var word = new Word(
                    Id: primary.Row.Id,
                    Hanzi: group.Key.CleanWord,
                    Pinyin: pinyin,
                    Meaning: CleanEnglishTagForDisplay(finalMeaning),
                    Example: example.Row.ExampleHanzi,
                    Translation: example.Row.ExampleMeaning,
                    Learned: isLearned,
                    Level: levelName,
                    OrderNumber: primary.Row.OrderNumber,
                    ExamplePinyin: example.Row.ExamplePinyin,
                    PracticeCount: group.Max(x => x.Row.PracticeCount),
                    LastPracticed: group.Max(x => x.Row.LastPracticed));

                return new MergedVocabItem(
                    word,
                    meaningBeforeLoc ?? finalMeaning,
                    hsk30Order,
                    primary.Row.OrderNumber,
                    group.Select(x => x.Row.Id).Distinct().ToArray());
            })
            .OrderBy(item => item.Hsk30OrderNumber ?? int.MaxValue)
            .ThenBy(item => item.PrimaryOrderNumber)
            .ThenBy(item => item.Word.Id)
            .ToList();

        // Step 3: Build thematic lessons identically to Desktop's Hsk30Lessons.Build
        if (isSpecialty)
        {
            string[] topics = levelName switch
            {
                "Công xưởng" => ["Dây chuyền, thiết bị", "Quy trình sản xuất", "An toàn lao động", "Kiểm tra chất lượng (QC)", "Bảo trì máy móc", "Bàn giao ca kíp"],
                "Kế toán" => ["Hóa đơn, chứng từ", "Khai báo thuế, sổ sách", "Báo cáo tài chính", "Tiền lương, chi phí", "Công nợ, thanh toán", "Kiểm toán ngân hàng"],
                "Xuất nhập khẩu" => ["Logistics, vận tải", "Hải quan, thông quan", "Hợp đồng thương mại", "Thanh toán quốc tế L/C", "Đóng gói, lưu kho", "Bảo hiểm, khiếu nại"],
                _ => ["Từ vựng cơ bản", "Hội thoại hàng ngày", "Giao tiếp nâng cao", "Ứng dụng thực tế", "Kỹ năng chuyên sâu", "Tổng hợp phản xạ"]
            };
            var spLessons = mergedItems
                .Chunk(WordsPerLesson)
                .Select((batch, index) => new DesktopBuiltLesson(
                    index < topics.Length ? $"Bài {index + 1}: {topics[index]}" : $"Bài {index + 1}",
                    batch.Select(b => b.Word).ToArray()))
                .ToArray();
            return (mergedItems.Select(m => m.Word).ToList(), spLessons);
        }

        var themes = levelName switch
        {
            "HSK 2" => Hsk2Themes,
            "HSK 3" => Hsk3Themes,
            "HSK 4" => Hsk4Themes,
            _ => Themes
        };
        bool dedicated = !ReferenceEquals(themes, Themes);
        var lessons = new List<DesktopBuiltLesson>();

        void Add(IEnumerable<MergedVocabItem> items, string? topic, bool supplement = false)
        {
            var batches = items.Chunk(WordsPerLesson).ToArray();
            for (int i = 0; i < batches.Length; i++)
            {
                var batch = batches[i];
                string title = topic ?? (levelName switch
                {
                    "HSK 1" => Hsk1ReviewTitle(batch[0].Word.Hanzi),
                    "HSK 2" => Hsk2ReviewTitle(batch[0].Word.Hanzi),
                    _ => $"Ôn từ vựng tổng hợp · Phần {lessons.Count + 1}"
                });
                if (dedicated && batches.Length > 1)
                    title += $" · Phần {i + 1}";
                if (supplement)
                    title += $" · {batch[0].Word.Hanzi}";
                if (dedicated && ApplicationLessonOneTitle(levelName, lessons.Count + 1) is { } appTitle)
                    title = appTitle;

                lessons.Add(new DesktopBuiltLesson($"Bài {lessons.Count + 1}: {title}", batch.Select(b => b.Word).ToArray()));
            }
        }

        var workingPool = mergedItems;
        if (levelName == "HSK 1")
        {
            var byCatalogNumber = workingPool.ToLookup(x => x.Hsk30OrderNumber);
            foreach (var topic in PilotTopics.Value)
            {
                var batch = topic.Words.Keys
                    .SelectMany(number => byCatalogNumber[(int?)number])
                    .Select(WithFamilyExample)
                    .ToArray();
                Add(batch, topic.Title);
            }
            var usedIds = lessons.SelectMany(l => l.Words).Select(w => w.Id).ToHashSet();
            workingPool = workingPool.Where(x => !usedIds.Contains(x.Word.Id)).ToList();
        }

        var buckets = workingPool.ToLookup(item => Array.FindIndex(themes,
            theme => theme.Gloss.IsMatch(item.MeaningBeforeLocalization ?? item.Word.Meaning)));

        for (int idx = 0; idx < themes.Length; idx++)
        {
            Add(buckets[idx], themes[idx].Title);
        }

        if (dedicated)
        {
            var supplements = buckets[-1].ToLookup(item =>
            {
                string gloss = item.MeaningBeforeLocalization ?? item.Word.Meaning;
                if (ConnectorGloss.IsMatch(gloss)) return 0;
                return ActionGloss.IsMatch(gloss) ? 1 : 2;
            });
            var supTitles = SupplementTitles(levelName);
            for (int i = 0; i < supTitles.Length; i++)
            {
                Add(supplements[i], supTitles[i], supplement: true);
            }
        }
        else
        {
            Add(buckets[-1], null);
        }

        return (mergedItems.Select(m => m.Word).ToList(), lessons.ToArray());
    }

    public static DesktopLevelTemplate BuildTemplate(int levelNum, IReadOnlyList<DesktopRawRow> baseRows)
    {
        var (_, lessons) = BuildLevel(levelNum, baseRows);
        var siblingMap = baseRows
            .GroupBy(r => (
                CleanWord: WrittenWord(r.DbLevel, r.RawWord),
                Reading: HskVietnameseDictionary.ReadingKey(r.Pinyin, r.Id)))
            .Select(g =>
            {
                var (levelName, _) = ResolveDbLevels(levelNum);
                var primary = g.FirstOrDefault(x => x.DbLevel == levelName) ?? g.First();
                return (PrimaryId: primary.Id, Siblings: g.Select(x => x.Id).Distinct().ToArray());
            })
            .ToDictionary(x => x.PrimaryId, x => x.Siblings);

        var allLessonWords = lessons.SelectMany(l => l.Words).ToArray();
        return new DesktopLevelTemplate(allLessonWords, lessons, siblingMap, DateTime.UtcNow);
    }

    private static MergedVocabItem WithFamilyExample(MergedVocabItem item)
    {
        if (item.Word.Level != "HSK 1" || item.Hsk30OrderNumber is not int num || !FamilyAndFoodExamples.TryGetValue(num, out var ex))
            return item;

        return item with
        {
            Word = item.Word with
            {
                Example = ex.Hanzi,
                ExamplePinyin = ex.Pinyin,
                Translation = ex.Meaning
            }
        };
    }

    private static string? ApplicationLessonOneTitle(string level, int lessonNumber) => lessonNumber == 1
        ? level switch
        {
            "HSK 2" => "Hẹn lại giờ gặp ở cổng trường",
            "HSK 3" => "Kể lại một lần lỡ xe buýt",
            "HSK 4" => "Có nên dùng điện thoại trong lớp?",
            _ => null
        }
        : null;

    private static string[] SupplementTitles(string level) => level switch
    {
        "HSK 2" => ["Từ nối trong hội thoại ngắn", "Những việc làm hằng ngày", "Từ bổ trợ cho tình huống thường gặp"],
        "HSK 3" => ["Nối các ý khi kể chuyện", "Diễn tả hành động và diễn biến", "Từ bổ trợ khi kể lại trải nghiệm"],
        _ => ["Liên kết lập luận và làm rõ ý", "Diễn đạt hành động và quá trình", "Từ bổ trợ khi trình bày quan điểm"]
    };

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

    private static string WrittenWord(string dbLevel, string rawWord)
    {
        string text = (rawWord ?? "").Trim().Normalize();
        return dbLevel.StartsWith("HSK 3.0 - ", StringComparison.Ordinal)
            ? HskVietnameseDictionary.CleanWord(text)
            : text;
    }

    private static string MergeMeaning(IEnumerable<string> rawMeanings)
    {
        var meanings = rawMeanings
            .Select(m => (m ?? "").Trim())
            .Where(m => m.Length > 0 && m != MissingMeaning)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToArray();
        var vietnamese = meanings
            .Where(m => !m.StartsWith("[EN] ", StringComparison.Ordinal))
            .ToArray();
        if (vietnamese.Length > 0)
            return string.Join("; ", vietnamese);
        return meanings.Length == 0 ? MissingMeaning : meanings[0];
    }

    private static string CleanEnglishTagForDisplay(string meaning) =>
        meaning.StartsWith("[EN] ", StringComparison.Ordinal)
            ? meaning[5..].Trim()
            : meaning;

    private static string? LocalizeHsk1Meaning(int orderNumber, string word, string meaning) =>
        meaning.StartsWith("[EN] ", StringComparison.Ordinal) || meaning == MissingMeaning || string.IsNullOrWhiteSpace(meaning)
            ? Hsk1Meanings.Value.GetValueOrDefault((orderNumber, HskVietnameseDictionary.CleanWord(word)))
            : null;

    private static (string Title, Regex Gloss) Theme(string title, string keywords) =>
        (title, new Regex($@"(?<![\p{{L}}\p{{N}}])(?:{keywords})(?![\p{{L}}\p{{N}}])",
            RegexOptions.IgnoreCase | RegexOptions.CultureInvariant));

    private static Topic[] LoadPilotTopics()
    {
        using var stream = typeof(DesktopLessonBuilder).Assembly.GetManifestResourceStream("MocNgu.Hsk30.PilotLessons");
        if (stream is null) return [];
        using var reader = new StreamReader(stream, Encoding.UTF8);
        return reader.ReadToEnd()
            .Split('\n', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
            .Select(line =>
            {
                var columns = line.Split('\t');
                var words = columns[1]
                    .Split('|')
                    .Select(entry => entry.Split(':', 2))
                    .ToDictionary(entry => int.Parse(entry[0]), entry => entry[1]);
                return new Topic(columns[0], words);
            })
            .ToArray();
    }

    private static Dictionary<(int Order, string Word), string> LoadTsvGlossary(string logicalName, bool cleanDigits)
    {
        var dict = new Dictionary<(int Order, string Word), string>();
        using var stream = typeof(DesktopLessonBuilder).Assembly.GetManifestResourceStream(logicalName);
        if (stream is null) return dict;
        using var reader = new StreamReader(stream, Encoding.UTF8);
        while (reader.ReadLine() is { } line)
        {
            if (string.IsNullOrWhiteSpace(line)) continue;
            var cols = line.Split('\t', 3);
            if (cols.Length == 3 && int.TryParse(cols[0], out int order))
            {
                string keyWord = cleanDigits ? HskVietnameseDictionary.CleanWord(cols[1]) : cols[1].TrimEnd().Normalize();
                dict[(order, keyWord)] = cols[2].Trim();
            }
        }
        return dict;
    }
}
