using System.Diagnostics;
using System.IO;

namespace QuizApp.Services;

internal static class GuidedLessonMigration
{
    internal static void Import(string folder, VocabularyLesson[] previous, VocabularyLesson[] current)
    {
        if (!Directory.Exists(folder)) return;
        var destinations = current.Select(lesson => (Lesson: lesson, Path: GuidedLessonSession.PathFor(folder, lesson.Words)))
            .Where(item => !File.Exists(item.Path)).ToArray();
        if (destinations.Length == 0) return;

        var progress = new Dictionary<string, LessonWordProgress>();
        foreach (var lesson in previous)
        {
            string path = GuidedLessonSession.PathFor(folder, lesson.Words);
            if (!File.Exists(path)) continue;
            var saved = GuidedLessonSession.Load(path, lesson.Words.Length);
            for (int i = 0; i < lesson.Words.Length; i++)
            {
                var word = saved.Words[i];
                if (!word.Seen) continue;
                word.Due = 1 + (int)Math.Clamp((long)word.Due - saved.Turn, 0, 6);
                progress[SpeakingProgressStore.SourceWordKey(lesson.Words[i])] = word;
            }
        }
        if (progress.Count == 0) return;

        foreach (var (lesson, path) in destinations)
        {
            var states = lesson.Words.Select(word => progress.GetValueOrDefault(SpeakingProgressStore.SourceWordKey(word))).ToArray();
            if (states.All(word => word is null)) continue;
            var session = new GuidedLessonSession
            {
                Turn = 1,
                Words = states.Select(word => word ?? new LessonWordProgress()).ToArray()
            };
            session.ChooseNext();
            try
            {
                GuidedLessonSession.WriteSaved(path, session, overwrite: false);
            }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException)
            {
                Debug.WriteLine(error);
            }
        }
    }
}
