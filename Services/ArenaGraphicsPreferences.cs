using System.IO;

namespace QuizApp.Services;

internal static class ArenaGraphicsPreferences
{
    private static readonly string FilePath = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "QuizApp", "arena-graphics.txt");

    public static int Read()
    {
        try { return int.TryParse(File.ReadAllText(FilePath), out var tier) && tier is >= 0 and <= 2 ? tier : 1; }
        catch (IOException) { return 1; }
        catch (UnauthorizedAccessException) { return 1; }
    }

    public static void Save(int tier)
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(FilePath)!);
            File.WriteAllText(FilePath, tier.ToString());
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { System.Diagnostics.Debug.WriteLine(e); }
    }
}
