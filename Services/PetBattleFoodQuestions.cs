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

    internal static List<(Question Question, string? Audio)> Create(VocabularyLesson lesson, string mode)
    {
        bool listening = mode == "ListeningToMeaning";
        bool characters = mode == "MeaningToHanzi";
        bool pinyin = mode == "PinyinToMeaning";
        string Answer(ChineseVocabulary word) => (characters ? word.Word : word.Meaning).Trim().Normalize();
        var words = lesson.Words.Where(word => !string.IsNullOrWhiteSpace(word.Word)
            && !string.IsNullOrWhiteSpace(word.Meaning) && !word.Meaning.StartsWith("[EN]", StringComparison.OrdinalIgnoreCase)
            && word.Meaning != "Chưa có nghĩa trong bộ dữ liệu").ToArray();
        var targets = words.DistinctBy(word => (word.Word.Trim().Normalize(), word.Pinyin.Trim().Normalize())).ToArray();
        Random.Shared.Shuffle(targets);
        var result = new List<(Question, string?)>();
        foreach (var word in targets)
        {
            string? audio = listening ? ListeningAudio(word) : null;
            if ((listening && audio == null) || (pinyin && string.IsNullOrWhiteSpace(word.Pinyin))) continue;
            string correct = Answer(word);
            var distractors = words.Where(other => !string.Equals(other.Word, word.Word, StringComparison.Ordinal)
                    && (!(listening || pinyin) || !string.Equals(other.Pinyin.Trim().Normalize(), word.Pinyin.Trim().Normalize(),
                        StringComparison.OrdinalIgnoreCase)))
                .Select(Answer).Where(answer => !string.Equals(answer, correct, StringComparison.OrdinalIgnoreCase))
                .Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
            if (distractors.Length < 3) continue;
            Random.Shared.Shuffle(distractors);
            string[] options = [correct, distractors[0], distractors[1], distractors[2]];
            Random.Shared.Shuffle(options);
            result.Add((new Question
            {
                Id = word.Id,
                Prompt = listening ? "Nghe từ rồi chọn đáp án" : characters ? word.Meaning : pinyin ? word.Pinyin : word.Word,
                Explanation = listening || characters || pinyin ? string.Empty : word.Pinyin,
                QuestionText = listening ? "Nghe và chọn nghĩa tiếng Việt." : characters ? "Chọn chữ Hán phù hợp."
                    : pinyin ? "Chọn nghĩa tiếng Việt của phiên âm." : "Chọn nghĩa tiếng Việt của chữ Hán.",
                OptionA = options[0], OptionB = options[1],
                OptionC = options[2], OptionD = options[3],
                CorrectAnswer = "ABCD"[Array.IndexOf(options, correct)].ToString()
            }, audio));
            if (result.Count == 10) break;
        }
        return result;
    }
}
