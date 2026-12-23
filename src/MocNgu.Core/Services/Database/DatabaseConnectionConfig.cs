using System.IO;
using System.Text.Json;

namespace QuizApp.Services;

/// <summary>
/// Persists the user-configured SQL Server connection string per Windows user.
/// </summary>
public static class DatabaseConnectionConfig
{
    private sealed record StoredConfig(string? ConnectionString);

    public static string DefaultFilePath => Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "QuizApp",
        "database-config.json");

    public static string? Load(string? path = null)
    {
        string targetPath = path ?? DefaultFilePath;
        try
        {
            if (!File.Exists(targetPath)) return null;
            string json = File.ReadAllText(targetPath);
            var stored = JsonSerializer.Deserialize<StoredConfig>(json);
            return string.IsNullOrWhiteSpace(stored?.ConnectionString)
                ? null
                : stored.ConnectionString.Trim();
        }
        catch
        {
            return null;
        }
    }

    public static void Save(string connectionString, string? path = null)
    {
        if (string.IsNullOrWhiteSpace(connectionString))
            throw new ArgumentException("Chuỗi kết nối không được để trống.", nameof(connectionString));

        string targetPath = path ?? DefaultFilePath;
        string? directory = Path.GetDirectoryName(targetPath);
        if (!string.IsNullOrEmpty(directory))
            Directory.CreateDirectory(directory);

        string json = JsonSerializer.Serialize(new StoredConfig(connectionString.Trim()));
        File.WriteAllText(targetPath, json);
    }

    public static void Clear(string? path = null)
    {
        string targetPath = path ?? DefaultFilePath;
        if (File.Exists(targetPath))
            File.Delete(targetPath);
    }
}
