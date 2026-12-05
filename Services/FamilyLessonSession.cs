using System.IO;
using QuizApp.Models;

namespace QuizApp.Services;

internal enum FamilyExercise { Learn, Recall, Speak, ChapterSummary, LessonSummary }

internal sealed record FamilyCard(FamilyExercise Exercise, int Index = -1, bool Listen = false);
internal sealed record FamilyAnswer(FamilyCard Card, bool Correct, bool Skipped)
{
    public string? Selected { get; init; }
    public string[]? Choices { get; init; }
}

internal sealed class FamilyReviewDate
{
    public DateOnly? Due { get; set; }
    public int Stage { get; set; }

    internal void Schedule(DateOnly today, bool passed, bool reviewed, int startingStage = 0)
    {
        Stage = reviewed && passed ? startingStage + 1 : 0;
        Due = Stage switch
        {
            0 => today.AddDays(1),
            1 => today.AddDays(3),
            2 => today.AddDays(7),
            _ => null
        };
    }
}

internal sealed class FamilyRecallProgress
{
    public bool Seen { get; set; }
    public bool Remembered { get; set; }
    public int Attempts { get; set; }
    public int RetryAt { get; set; }
    public FamilyReviewDate Review { get; set; } = new();
}

internal sealed class FamilySpeechProgress
{
    public bool Handled { get; set; }
    public bool Assessed { get; set; }
    public bool NeedsPractice { get; set; }
    public FamilyReviewDate Review { get; set; } = new();
}

internal sealed class FamilyLessonSession
{
    private const int RecallAttempts = 2;
    public int Chapter { get; set; }
    public int Turn { get; set; }
    public FamilyAnswer? PendingAnswer { get; set; }
    public FamilyRecallProgress[] Words { get; set; } = [];
    public FamilySpeechProgress[] Speech { get; set; } = [];

    internal bool Finished => Chapter >= FamilyLessonContent.ChapterCount;
    internal bool Started => Chapter > 0 || Words.Any(word => word.Seen);
    internal bool HasDeferredSpeech => Speech.Any(entry => entry.Handled && !entry.Assessed);

    internal FamilyCard CurrentCard()
    {
        if (Finished) return new(FamilyExercise.LessonSummary);
        if (PendingAnswer is { } answer) return answer.Card;

        int start = Chapter * FamilyLessonContent.WordsPerChapter;
        var indices = Enumerable.Range(start, FamilyLessonContent.WordsPerChapter);
        int unseen = indices.FirstOrDefault(index => !Words[index].Seen, -1);
        if (unseen >= 0) return new(FamilyExercise.Learn, unseen);

        var remaining = indices.Where(index => !Words[index].Remembered && Words[index].Attempts < RecallAttempts);
        int recall = remaining.FirstOrDefault(index => Words[index].Attempts > 0 && Words[index].RetryAt <= Turn, -1);
        if (recall < 0) recall = remaining.FirstOrDefault(index => Words[index].Attempts == 0, -1);
        if (recall < 0) recall = remaining.OrderBy(index => Words[index].RetryAt).FirstOrDefault(-1);
        if (recall >= 0) return new(FamilyExercise.Recall, recall, (recall + Words[recall].Attempts) % 2 == 0);

        int speech = Array.FindIndex(Speech, Chapter * FamilyLessonContent.SpeechPerChapter,
            FamilyLessonContent.SpeechPerChapter, entry => !entry.Handled);
        return speech >= 0 ? new(FamilyExercise.Speak, speech) : new(FamilyExercise.ChapterSummary);
    }

    internal FamilyAnswer AnswerRecall(FamilyCard card, bool correct, bool skipped, DateOnly today, bool review,
        string? selected = null, string[]? choices = null)
    {
        var word = Words[card.Index];
        word.Remembered = correct;
        word.Review.Schedule(today, correct, review, word.Review.Stage);
        var answer = new FamilyAnswer(card, correct, skipped) { Selected = selected, Choices = choices };
        if (!review)
        {
            word.Attempts++;
            word.RetryAt = ++Turn + 2;
            PendingAnswer = answer;
        }
        return answer;
    }

    internal void AssessSpeech(int index, bool needsPractice, DateOnly today, bool review, int startingStage)
    {
        var entry = Speech[index];
        entry.Assessed = true;
        entry.NeedsPractice = needsPractice;
        if (review || needsPractice)
            entry.Review.Schedule(today, !needsPractice, review, startingStage);
        else
        {
            entry.Review.Stage = 0;
            entry.Review.Due = null;
        }
    }

    internal int ReviewsDue(DateOnly today) =>
        Words.Count(word => word.Review.Due <= today) + Speech.Count(entry => entry.Review.Due <= today);

    internal FamilyCard? NextReview(DateOnly today)
    {
        int word = Array.FindIndex(Words, item => item.Review.Due <= today);
        if (word >= 0) return new(FamilyExercise.Recall, word, (word + Words[word].Review.Stage) % 2 == 0);

        int speech = Array.FindIndex(Speech, item => item.Review.Due <= today);
        return speech >= 0 ? new(FamilyExercise.Speak, speech) : null;
    }

    internal static string PathFor(int userId, ChineseVocabulary[] words) =>
        Path.ChangeExtension(GuidedLessonSession.PathFor(userId, words), ".family.json");

    internal static FamilyLessonSession Load(string? path, string? legacyPath, int count, DateOnly today)
    {
        int speechCount = FamilyLessonContent.ChapterCount * FamilyLessonContent.SpeechPerChapter;
        if (path is not null && GuidedLessonSession.ReadSaved<FamilyLessonSession>(path) is { } saved
            && saved.Words?.Length == count && saved.Words.All(word => word?.Review is not null)
            && saved.Speech?.Length == speechCount && saved.Speech.All(entry => entry?.Review is not null)
            && saved.Chapter >= 0 && saved.Chapter <= FamilyLessonContent.ChapterCount
            && (saved.PendingAnswer is null || saved.PendingAnswer.Card is { Exercise: FamilyExercise.Recall } card
                && card.Index >= 0 && card.Index < count && card.Index / FamilyLessonContent.WordsPerChapter == saved.Chapter))
            return saved;

        var session = new FamilyLessonSession
        {
            Words = Enumerable.Range(0, count).Select(_ => new FamilyRecallProgress()).ToArray(),
            Speech = Enumerable.Range(0, speechCount).Select(_ => new FamilySpeechProgress()).ToArray()
        };
        if (legacyPath is null || !File.Exists(legacyPath)) return session;

        var legacy = GuidedLessonSession.Load(legacyPath, count);
        if (legacy.Exercise == LessonExercise.Finished)
        {
            session.Chapter = FamilyLessonContent.ChapterCount;
            foreach (var entry in session.Speech) entry.Handled = true;
        }
        for (int index = 0; index < count; index++)
        {
            var previous = legacy.Words[index];
            session.Words[index].Seen = previous.Seen;
            session.Words[index].Remembered = previous.FinalPassed || previous.Correct >= 2;
            if (previous.NeedsReview || session.Words[index].Remembered)
                session.Words[index].Review.Schedule(today, false, false);
        }
        return session;
    }
}
