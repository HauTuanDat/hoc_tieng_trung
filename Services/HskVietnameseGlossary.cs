using System.IO;
using System.Windows;

namespace QuizApp.Services;

internal static class HskVietnameseGlossary
{
    private static readonly Lazy<Dictionary<(int Number, string Word), string>> Entries = new(Load);

    internal static string? Lookup(string sourceLevel, int number, string word) =>
        sourceLevel is "HSK 3.0 - 2" or "HSK 3.0 - 3" or "HSK 3.0 - 4"
            ? Entries.Value.GetValueOrDefault((number, word.TrimEnd().Normalize()))
            : null;

    private static Dictionary<(int, string), string> Load()
    {
        var uri = new Uri("pack://application:,,,/QuizApp;component/Assets/Hsk30/hsk234-meanings-vi.tsv");
        using var reader = new StreamReader(Application.GetResourceStream(uri).Stream);
        var meanings = new Dictionary<(int, string), string>();
        while (reader.ReadLine() is { } line)
        {
            string[] columns = line.Split('\t', 3);
            meanings.Add((int.Parse(columns[0]), columns[1].Normalize()), columns[2]);
        }
        return meanings;
    }
}
