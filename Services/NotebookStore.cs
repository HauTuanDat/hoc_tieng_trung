using System.IO;

namespace QuizApp.Services;

internal sealed class NotebookStore(int? userId)
{
    private string FileFor(string name) => Path.Combine(AccountSync.Folder(userId.GetValueOrDefault(), "Notebook"), name + ".json");

    internal T[] Load<T>(string name) => userId is > 0 ? GuidedLessonSession.ReadSaved<T[]>(FileFor(name)) ?? [] : [];

    internal bool Save<T>(string name, IEnumerable<T> values)
    {
        if (userId is not > 0) return false;
        try
        {
            GuidedLessonSession.WriteSaved(FileFor(name), values.ToArray());
            return true;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            System.Diagnostics.Debug.WriteLine(e);
            return false;
        }
    }
}
