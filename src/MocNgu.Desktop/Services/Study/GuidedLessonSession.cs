using System.Diagnostics;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using QuizApp.Models;

namespace QuizApp.Services;

internal enum LessonExercise { Learn, Meaning, Recall, Listen, Final, Finished }

internal sealed class LessonWordProgress
{
    public bool Seen { get; set; }
    public int Attempts { get; set; }
    public int Correct { get; set; }
    public int Due { get; set; }
    public bool NeedsReview { get; set; }
    public bool FinalPassed { get; set; }
}

internal sealed class GuidedLessonSession
{
    public int Turn { get; set; }
    public int Current { get; set; } = -1;
    public LessonExercise Exercise { get; set; }
    public bool ApplicationCompleted { get; set; }
    public LessonWordProgress[] Words { get; set; } = [];

    internal bool IsComplete(LessonApplication? application) =>
        Exercise == LessonExercise.Finished && (application is null || ApplicationCompleted);

    public bool IsQuestion => Current >= 0 && Exercise != LessonExercise.Learn;
    private static bool NeedsPractice(LessonWordProgress word) => word.Correct < 2 || word.Attempts < 3;

    public void ChooseNext()
    {
        int due = Array.FindIndex(Words, word => word.Seen && NeedsPractice(word) && word.Due <= Turn);
        int unseen = Array.FindIndex(Words, word => !word.Seen);
        Current = due >= 0 ? due : unseen;
        if (Current < 0)
            Current = Enumerable.Range(0, Words.Length).Where(i => NeedsPractice(Words[i]))
                .OrderBy(i => Words[i].Due).FirstOrDefault(-1);
        if (Current >= 0)
        {
            var word = Words[Current];
            Exercise = !word.Seen ? LessonExercise.Learn : (word.Attempts % 3) switch
            {
                0 => LessonExercise.Meaning,
                1 => LessonExercise.Recall,
                _ => LessonExercise.Listen
            };
            return;
        }

        Current = Array.FindIndex(Words, word => !word.FinalPassed);
        Exercise = Current < 0 ? LessonExercise.Finished : LessonExercise.Final;
    }

    public void Advance(bool correct = false, bool confident = false)
    {
        if (Current < 0) return;
        var word = Words[Current];
        switch (Exercise)
        {
            case LessonExercise.Learn:
                word.Seen = true;
                word.Due = Turn + 3;
                break;
            case LessonExercise.Final:
                word.FinalPassed = correct;
                if (!correct)
                {
                    word.NeedsReview = true;
                    word.Correct = 1;
                    word.Due = Turn + 2;
                }
                break;
            default:
                word.Attempts++;
                if (correct) word.Correct++;
                else word.NeedsReview = true;
                word.Due = Turn + (correct ? confident ? 6 : 4 : 2);
                break;
        }

        Turn++;
        ChooseNext();
    }

    internal static string Folder(int userId) => AccountSync.Folder(userId, "GuidedLessons");

    internal static string PathFor(int userId, ChineseVocabulary[] words) => PathFor(Folder(userId), words);

    internal static string PathFor(string folder, ChineseVocabulary[] words)
    {
        string signature = string.Join("|", words.Select(word => SpeakingProgressStore.SourceWordKey(word)));
        string key = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(signature)));
        return Path.Combine(folder, key + ".json");
    }

    internal static GuidedLessonSession Load(string path, int count)
    {
        if (ReadSaved<GuidedLessonSession>(path) is { Words: { } words } saved
            && words.Length == count && words.All(word => word is not null)
            && saved.Current >= -1 && saved.Current < count
            && (saved.Current == -1) == (saved.Exercise == LessonExercise.Finished))
            return saved;
        return Create(count);
    }

    internal static T? ReadSaved<T>(string path) where T : class
    {
        try
        {
            return File.Exists(path) ? JsonSerializer.Deserialize<T>(File.ReadAllText(path)) : null;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException)
        {
            Debug.WriteLine(error);
        }
        return null;
    }

    internal static GuidedLessonSession Create(int count)
    {
        var session = new GuidedLessonSession { Words = Enumerable.Range(0, count).Select(_ => new LessonWordProgress()).ToArray() };
        session.ChooseNext();
        return session;
    }

    internal void Save(string path) => WriteSaved(path, this);

    internal static void WriteSaved<T>(string path, T progress, bool overwrite = true)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        string temporary = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            File.WriteAllText(temporary, JsonSerializer.Serialize(progress));
            File.Move(temporary, path, overwrite);
            AccountSync.Saved(path);
        }
        finally
        {
            File.Delete(temporary);
        }
    }
}
