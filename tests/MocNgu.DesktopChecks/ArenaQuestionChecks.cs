using QuizApp.Models;
using QuizApp.Services;
using QuizApp.ViewModels;

internal static class ArenaQuestionChecks
{
    private static void Require(bool ok, string detail)
    {
        if (!ok) throw new InvalidOperationException(detail);
    }

    private static VocabularyLesson Lesson() => new("Trường học", Enumerable.Range(1, 24)
        .Select(i => new ChineseVocabulary
        {
            Id = i, Word = $"词{i}", Meaning = $"từ {i}", Pinyin = $"cí{i}", ExampleHanzi = $"第{i}课学过词{i}。"
        }).ToArray());

    internal static void Run()
    {
        var lesson = Lesson();
        for (int i = 0; i < 50; i++)
        {
            var round = PetBattleLessonQuestions.Create(lesson, "Mixed").Select(q => q.Question).ToList();
            Require(round.Count == 10 && round.Select(q => q.Id).Distinct().Count() == 10, "unique targets");
            Require(round.GroupBy(q => q.QuestionText).Count(g => g.Count() == 2) == 5, "balanced formats");
            foreach (var q in round)
            {
                var word = lesson.Words[q.Id - 1];
                var answer = q.GetOptionText(q.CorrectAnswer);
                Require("ABCD".Select(c => q.GetOptionText(c.ToString())).Distinct().Count() == 4, "distinct options");
                if (q.Prompt.Contains("___"))
                    Require(q.Prompt.Replace("___", answer) == word.ExampleHanzi && q.Explanation == word.Meaning, "cloze");
                else if (q.Prompt == word.Meaning) Require(answer == word.Word, "hanzi");
                else if (q.Prompt == word.Word && q.Explanation == "") Require(answer == word.Pinyin, "reading");
                else Require(answer == word.Meaning, "meaning");
            }
            var recent = round.Select(q => q.AudioHanzi!).ToHashSet();
            Require(PetBattleLessonQuestions.Create(lesson, "Mixed", 10, recent)
                .All(q => !recent.Contains(q.Question.AudioHanzi!)), "avoid recent words");
        }
        var tiny = new VocabularyLesson("Ví dụ", [
            new() { Word = "苹果", Meaning = "táo", Pinyin = "píngguǒ" },
            new() { Word = "饭", Meaning = "cơm", Pinyin = "fàn", ExampleHanzi = "饭和饭" },
            new() { Word = "米饭", Meaning = "CƠM ", Pinyin = "mǐfàn" },
            new() { Word = "水", Meaning = "nước", Pinyin = "shuǐ" },
            new() { Word = "茶", Meaning = "trà", Pinyin = "chá" }
        ]);
        var gap = PetBattleLessonQuestions.Create(tiny, "Cloze").Single().Question;
        Require(gap.GetOptionText(gap.CorrectAnswer) == "苹果" && gap.Prompt.Contains("___"), "shared sentence");
        var reverse = PetBattleLessonQuestions.Create(tiny, "MeaningToHanzi");
        var rice = reverse.Single(q => q.Question.Prompt.Equals("cơm", StringComparison.OrdinalIgnoreCase)).Question;
        Require("ABCD".Count(c => rice.GetOptionText(c.ToString()) is "饭" or "米饭") == 1, "synonyms");
        Require(PetBattleLessonQuestions.Create(new("short", tiny.Words[..3]), "Mixed").Count == 0, "small pool");
        Console.WriteLine("PASS arena questions, 50 mixed rounds, rematches, shared examples and synonyms");
    }

    internal static void CheckLobby(QuizApp.Views.GameMapView view)
    {
        ArenaSetup? setup = null;
        var empty = new VocabularyLesson("Thiếu ví dụ", Lesson().Words.Select(w => new ChineseVocabulary
            { Id = w.Id, Word = w.Word, Meaning = w.Meaning }).ToArray());
        var lobby = new GameMapViewModel(match => setup = match, () => { }, null, null,
            _ => Task.FromResult(new[] { Lesson(), empty }));
        view.DataContext = lobby;
        lobby.OpenModeModalCommand.Execute("mixed");
        view.UpdateLayout();
        Require(lobby.RoundSummary.Contains("20 câu") && lobby.IsPractice, "preview general");
        lobby.SelectedLesson = lobby.LessonOptions[1];
        lobby.StartArenaMatchCommand.Execute(null);
        Require(setup is { Mode: "Mixed", Round.Count: 10 }, "prepared lesson");
        lobby.OpenModeModalCommand.Execute("cloze");
        lobby.SelectedLesson = lobby.LessonOptions[2];
        Require(!lobby.StartArenaMatchCommand.CanExecute(null) && lobby.LessonStatus.Length > 0, "missing examples");
        lobby.SelectedLesson = lobby.LessonOptions[1];
        Require(lobby.StartArenaMatchCommand.CanExecute(null) && lobby.LessonStatus == "", "recover selection");
        Console.WriteLine("PASS round preview and lesson switching");
    }
}
