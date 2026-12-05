using System.IO;
using QuizApp.Models;

namespace QuizApp.Services;

internal static class FamilyLessonContent
{
    internal const string Title = "Gia đình và cách xưng hô";
    private const string FoodTitle = "Món ăn và đồ uống";
    internal const int WordsPerChapter = 5;
    internal const int SpeechPerChapter = 3;

    private sealed record Entry(int Number, string Hanzi, string Pinyin, string Meaning);

    private static readonly Entry[] Family =
    [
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
        new(150, "您好！", "Nín hǎo!", "Cháu chào ạ!")
    ];

    private static readonly Entry[] Food =
    [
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
    ];

    private static readonly Dictionary<int, Entry> Examples = Family.Concat(Food).ToDictionary(entry => entry.Number);
    internal static int ChapterCount => Family.Length / WordsPerChapter;

    internal static bool Matches(string level, string title, ChineseVocabulary[] words) =>
        level == "HSK 1" && (MatchesTopic(title, words, Title, Family) || MatchesTopic(title, words, FoodTitle, Food));

    internal static ChineseVocabulary WithExample(ChineseVocabulary word)
    {
        if (word.Level != "HSK 1" || word.Hsk30OrderNumber is not int number || !Examples.TryGetValue(number, out var example))
            return word;
        return new ChineseVocabulary
        {
            Id = word.Id, Level = word.Level, OrderNumber = word.OrderNumber, Word = word.Word, Pinyin = word.Pinyin, Meaning = word.Meaning,
            Hsk30OrderNumber = word.Hsk30OrderNumber, MeaningBeforeLocalization = word.MeaningBeforeLocalization,
            ExampleHanzi = example.Hanzi, ExamplePinyin = example.Pinyin, ExampleMeaning = example.Meaning,
            PracticeCount = word.PracticeCount, LastPracticed = word.LastPracticed, IsMastered = word.IsMastered,
            CreatedAt = word.CreatedAt, SpeakingProgressKeys = word.SpeakingProgressKeys
        };
    }

    internal static string? ReferenceAudio(ChineseVocabulary? word)
    {
        if (word?.Hsk30OrderNumber is not int number) return null;
        string file = Path.Combine(AppContext.BaseDirectory, "Assets", "Hsk30", "ReferenceAudio", $"{number}.wav");
        return File.Exists(file) ? file : null;
    }

    private static bool MatchesTopic(string title, ChineseVocabulary[] words, string topic, Entry[] entries)
    {
        return title.EndsWith(": " + topic, StringComparison.Ordinal) &&
            words.Select(word => word.Hsk30OrderNumber).SequenceEqual(entries.Select(example => (int?)example.Number));
    }

    internal static (int WordIndex, bool Sentence) SpeechTarget(int index)
    {
        int slot = index % SpeechPerChapter;
        return (index / SpeechPerChapter * WordsPerChapter + Math.Min(slot, 1), slot == 2);
    }
}
