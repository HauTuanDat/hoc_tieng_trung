using System.IO;
using QuizApp.Models;

namespace QuizApp.Services;

internal enum FamilyExercise { Learn, Recall, Speak, ChapterSummary, LessonSummary, Application, ApplicationReview }
internal enum FamilySpeechResult { InsufficientEvidence, NeedsPractice, Passed }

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
    public bool? LastListen { get; set; }
    public FamilyReviewDate Review { get; set; } = new();
}

internal sealed record SpeechIssue(int? TargetIndex, string? Hanzi, string? Pinyin, string Outcome)
{
    internal string Description => Outcome switch
    {
        "extra" => "đọc thêm âm",
        "missing" => $"thiếu {Hanzi} (âm {TargetIndex + 1})",
        "tone_mismatch" => $"thanh điệu của {Hanzi} {Pinyin} (âm {TargetIndex + 1})",
        _ => $"cách đọc {Hanzi} {Pinyin} (âm {TargetIndex + 1})"
    };
}

internal sealed class FamilySpeechProgress
{
    public bool Handled { get; set; }
    public bool Assessed { get; set; }
    public bool NeedsPractice { get; set; }
    public SpeechIssue[] Issues { get; set; } = [];
    public FamilyReviewDate Review { get; set; } = new();
}

internal sealed class FamilyLessonPlan
{
    private const int WordsPerChapter = 5;

    internal sealed record Chapter(int WordStart, int WordCount, int SpeechStart, int SpeechCount);
    internal sealed record SpeechTarget(int WordIndex, bool Sentence = false);

    internal FamilyLessonPlan(ChineseVocabulary[] words)
    {
        List<Chapter> chapters = [];
        List<SpeechTarget> speech = [];
        for (int start = 0; start < words.Length; start += WordsPerChapter)
        {
            int count = Math.Min(WordsPerChapter, words.Length - start);
            int speechStart = speech.Count;
            speech.Add(new(start));
            if (count >= 2) speech.Add(new(start + 1));
            if (count >= 3)
            {
                var example = Enumerable.Range(start, count)
                    .Prepend(start + 1)
                    .FirstOrDefault(index => !string.IsNullOrWhiteSpace(words[index].ExampleHanzi)
                        && !string.IsNullOrWhiteSpace(words[index].ExamplePinyin), -1);
                speech.Add(example >= 0 ? new(example, Sentence: true) : new(start + 2));
            }
            chapters.Add(new(start, count, speechStart, speech.Count - speechStart));
        }
        Chapters = chapters.ToArray();
        SpeechTargets = speech.ToArray();
    }

    internal Chapter[] Chapters { get; }
    internal SpeechTarget[] SpeechTargets { get; }
}

internal sealed class FamilyLessonSession
{
    private const int RecallAttempts = 2;
    public int Chapter { get; set; }
    public int Turn { get; set; }
    public FamilyAnswer? PendingAnswer { get; set; }
    public bool ApplicationCompleted { get; set; }
    public string? ApplicationChoice { get; set; }
    public bool WritingResponse { get; set; }
    public string Response { get; set; } = "";
    public bool ComparedResponse { get; set; }
    public FamilyReviewDate ApplicationReview { get; set; } = new();
    public FamilyRecallProgress[] Words { get; set; } = [];
    public FamilySpeechProgress[] Speech { get; set; } = [];

    internal FamilyLessonPlan Plan { get; private set; } = null!;
    internal bool ImportedGuidedProgress { get; private set; }
    internal int ChapterCount => Plan.Chapters.Length;
    internal FamilyLessonPlan.Chapter CurrentChapter => Plan.Chapters[Chapter];
    internal bool Finished => Chapter >= ChapterCount;
    internal bool IsComplete(LessonApplication? application) => Finished && (application is null || ApplicationCompleted);
    internal bool Started => Chapter > 0 || Words.Any(word => word.Seen);
    internal bool HasDeferredSpeech => Speech.Any(entry => entry.Handled && !entry.Assessed);

    internal FamilyCard CurrentCard()
    {
        if (Finished) return new(FamilyExercise.LessonSummary);
        if (PendingAnswer is { } answer) return answer.Card;

        var chapter = CurrentChapter;
        var indices = Enumerable.Range(chapter.WordStart, chapter.WordCount);
        int unseen = indices.FirstOrDefault(index => !Words[index].Seen, -1);
        if (unseen >= 0) return new(FamilyExercise.Learn, unseen);

        var remaining = indices.Where(index => !Words[index].Remembered && Words[index].Attempts < RecallAttempts);
        int recall = remaining.FirstOrDefault(index => Words[index].Attempts > 0 && Words[index].RetryAt <= Turn, -1);
        if (recall < 0) recall = remaining.FirstOrDefault(index => Words[index].Attempts == 0, -1);
        if (recall < 0) recall = remaining.OrderBy(index => Words[index].RetryAt).FirstOrDefault(-1);
        if (recall >= 0) return new(FamilyExercise.Recall, recall, (recall + Words[recall].Attempts) % 2 == 0);

        int speech = Array.FindIndex(Speech, chapter.SpeechStart, chapter.SpeechCount, entry => !entry.Handled);
        return speech >= 0 ? new(FamilyExercise.Speak, speech) : new(FamilyExercise.ChapterSummary);
    }

    internal FamilyAnswer AnswerRecall(FamilyCard card, bool correct, bool skipped, DateOnly today, bool review,
        string? selected = null, string[]? choices = null)
    {
        var word = Words[card.Index];
        word.LastListen = card.Listen;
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

    internal FamilySpeechResult AssessSpeech(int index, PronunciationAssessment assessment, DateOnly today,
        bool review, int startingStage)
    {
        if (assessment.Status is not ("ok" or "model_disagreement") ||
            assessment.Syllables is not { Count: > 0 } syllables || !syllables.Any(row => row.TargetIndex is not null))
            return FamilySpeechResult.InsufficientEvidence;

        var issues = syllables.Where(row => row.Outcome is "tone_mismatch" or "syllable_mismatch" or "missing" or "extra")
            .Select(row => new SpeechIssue(row.TargetIndex, row.Hanzi, row.Pinyin, row.Outcome)).ToList();
        if (issues.Count == 0 && (assessment.Status != "ok" || syllables.Any(row => row.Outcome != "match")))
            return FamilySpeechResult.InsufficientEvidence;

        var entry = Speech[index];
        bool needsPractice = issues.Count > 0;
        if (needsPractice)
        {
            // A new uncertain reading cannot clear an earlier confirmed error at that position.
            var uncertain = syllables.Where(row => row.Outcome is "uncertain" or "model_disagreement" or "tone_uncertain")
                .Select(row => row.TargetIndex).ToHashSet();
            issues.AddRange(entry.Issues.Where(issue => issue.TargetIndex.HasValue && uncertain.Contains(issue.TargetIndex)));
        }
        entry.Issues = issues.ToArray();
        entry.Assessed = true;
        entry.NeedsPractice = needsPractice;
        if (review || needsPractice)
            entry.Review.Schedule(today, !needsPractice, review, startingStage);
        else
        {
            entry.Review.Stage = 0;
            entry.Review.Due = null;
        }
        return needsPractice ? FamilySpeechResult.NeedsPractice : FamilySpeechResult.Passed;
    }

    internal int ReviewsDue(DateOnly today) =>
        Words.Count(word => word.Review.Due <= today) + Speech.Count(entry => entry.Review.Due <= today)
        + (ApplicationReview.Due <= today ? 1 : 0);

    internal FamilyCard? NextReview(DateOnly today)
    {
        if (ApplicationReview.Due <= today) return new(FamilyExercise.ApplicationReview);
        int word = Array.FindIndex(Words, item => item.Review.Due <= today);
        if (word >= 0) return new(FamilyExercise.Recall, word, Words[word].LastListen is bool listened
            ? !listened : (word + Words[word].Review.Stage) % 2 == 0);

        int speech = Array.FindIndex(Speech, item => item.Review.Due <= today);
        return speech >= 0 ? new(FamilyExercise.Speak, speech) : null;
    }

    internal static string PathFor(int userId, ChineseVocabulary[] words) =>
        Path.ChangeExtension(GuidedLessonSession.PathFor(userId, words), ".family.json");

    internal static FamilyLessonSession Load(string? path, string? legacyPath, ChineseVocabulary[] words, DateOnly today)
    {
        int count = words.Length;
        var plan = new FamilyLessonPlan(words);
        int speechCount = plan.SpeechTargets.Length;
        if (path is not null && GuidedLessonSession.ReadSaved<FamilyLessonSession>(path) is { } saved
            && saved.Words?.Length == count && saved.Words.All(word => word?.Review is not null)
            && saved.Speech?.Length == speechCount && saved.Speech.All(entry => entry?.Review is not null)
            && saved.Chapter >= 0 && saved.Chapter <= plan.Chapters.Length
            && (saved.PendingAnswer is null || saved.PendingAnswer.Card is { Exercise: FamilyExercise.Recall } card
                && saved.Chapter < plan.Chapters.Length
                && card.Index >= plan.Chapters[saved.Chapter].WordStart
                && card.Index < plan.Chapters[saved.Chapter].WordStart + plan.Chapters[saved.Chapter].WordCount))
        {
            saved.Plan = plan;
            return saved;
        }

        var session = new FamilyLessonSession
        {
            Plan = plan,
            Words = Enumerable.Range(0, count).Select(_ => new FamilyRecallProgress()).ToArray(),
            Speech = Enumerable.Range(0, speechCount).Select(_ => new FamilySpeechProgress()).ToArray()
        };
        if (legacyPath is null || !File.Exists(legacyPath)) return session;

        var legacy = GuidedLessonSession.Load(legacyPath, count);
        session.ImportedGuidedProgress = legacy.Exercise == LessonExercise.Finished || legacy.Words.Any(word => word.Seen);
        var lastStudy = DateOnly.FromDateTime(File.GetLastWriteTime(legacyPath));
        if (lastStudy > today) lastStudy = today;
        if (legacy.Exercise == LessonExercise.Finished)
        {
            session.ApplicationCompleted = legacy.ApplicationCompleted;
            if (session.ApplicationCompleted) session.ApplicationReview.Schedule(lastStudy, true, false);
            session.Chapter = session.ChapterCount;
            foreach (var entry in session.Speech) entry.Handled = true;
        }
        for (int index = 0; index < count; index++)
        {
            var previous = legacy.Words[index];
            var migrated = session.Words[index];
            migrated.Seen = previous.Seen;
            migrated.Remembered = previous.FinalPassed || previous.Correct >= 2;
            if (previous.NeedsReview && !migrated.Remembered) migrated.Attempts = 1;
            if (previous.NeedsReview || migrated.Remembered)
                migrated.Review.Schedule(lastStudy, false, false);
        }
        return session;
    }
}
