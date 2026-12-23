using System.Collections.Concurrent;
using System.Data;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;

namespace QuizApp.Services;

// The JSON files are a durable write queue. A separate baseline records the last
// acknowledged server version so an interrupted upload can be retried on login.
internal sealed record RemoteDocument(string Json, long Version, DateTime ModifiedUtc);
internal interface IAccountDocuments
{
    Task<Dictionary<string, RemoteDocument>> ReadAsync();
    Task<long?> PutAsync(string key, string json, long expected, DateTime modifiedUtc);
}

internal sealed class SqlAccountDocuments(LearningProgressStore store, int userId) : IAccountDocuments
{
    internal async Task<Guid> DatabaseIdAsync()
    {
        await using var db = await store.OpenAsync();
        await using var cmd = new SqlCommand("SELECT InstanceId FROM dbo.MocNguIdentity WHERE Id=1", db);
        return (Guid)(await cmd.ExecuteScalarAsync())!;
    }

    public async Task<Dictionary<string, RemoteDocument>> ReadAsync()
    {
        await using var db = await store.OpenAsync();
        await using var cmd = new SqlCommand("SELECT ItemKey,Payload,Revision,ModifiedUtc FROM dbo.UserDocuments WHERE UserId=@u", db);
        cmd.Parameters.Add("@u", SqlDbType.Int).Value = userId;
        await using var reader = await cmd.ExecuteReaderAsync();
        Dictionary<string, RemoteDocument> result = new(StringComparer.Ordinal);
        while (await reader.ReadAsync())
            result.Add(reader.GetString(0), new(reader.GetString(1), reader.GetInt64(2), DateTime.SpecifyKind(reader.GetDateTime(3), DateTimeKind.Utc)));
        return result;
    }

    public async Task<long?> PutAsync(string key, string json, long expected, DateTime modifiedUtc)
    {
        await using var db = await store.OpenAsync();
        const string sql = """
            IF @v=0
                INSERT dbo.UserDocuments(UserId,ItemKey,Payload,Revision,ModifiedUtc)
                OUTPUT inserted.Revision
                SELECT @u,@k,@p,1,@t WHERE NOT EXISTS
                    (SELECT 1 FROM dbo.UserDocuments WITH (UPDLOCK,HOLDLOCK) WHERE UserId=@u AND ItemKey=@k);
            ELSE
                UPDATE dbo.UserDocuments SET Payload=@p,Revision=Revision+1,ModifiedUtc=@t
                OUTPUT inserted.Revision WHERE UserId=@u AND ItemKey=@k AND Revision=@v;
            """;
        await using var cmd = new SqlCommand(sql, db);
        cmd.Parameters.Add("@u", SqlDbType.Int).Value = userId;
        cmd.Parameters.Add("@k", SqlDbType.NVarChar, 128).Value = key;
        cmd.Parameters.Add("@p", SqlDbType.NVarChar, -1).Value = json;
        cmd.Parameters.Add("@v", SqlDbType.BigInt).Value = expected;
        cmd.Parameters.Add("@t", SqlDbType.DateTime2).Value = modifiedUtc;
        return await cmd.ExecuteScalarAsync() as long?;
    }
}

internal sealed class AccountSync
{
    private sealed record Baseline(long Version, string Hash);
    private static readonly ConcurrentDictionary<int, AccountSync> Accounts = new();
    private static readonly string Local = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "QuizApp");
    private static readonly Regex Allowed = new(@"\A(?:Notebook/(?:favorites|recent|last-course)\.json|GuidedLessons/[A-F0-9]{64}(?:\.family)?\.json(?:\.review)?)\z", RegexOptions.CultureInvariant);
    private readonly IAccountDocuments _remote;
    private readonly string _root;
    private readonly SemaphoreSlim _gate = new(1);
    private readonly Dictionary<string, Baseline> _known = new();
    private readonly ConcurrentDictionary<string, byte> _pending = new();
    internal event Action<string>? Changed;
    internal string Status { get; private set; } = "";
    internal string? ConflictFolder { get; private set; }

    internal AccountSync(string root, IAccountDocuments remote) => (_root, _remote) = (root, remote);

    internal static string Folder(int user, string category) => Accounts.TryGetValue(user, out var sync)
        ? Path.Combine(sync._root, category) : Path.Combine(Local, category, user.ToString(System.Globalization.CultureInfo.InvariantCulture));

    internal static async Task<AccountSync> ConnectAsync(IDatabaseService db, int user)
    {
        if (user <= 0) throw new ArgumentOutOfRangeException(nameof(user));
        var remote = new SqlAccountDocuments(new LearningProgressStore(db, user), user);
        var database = await remote.DatabaseIdAsync();
        string root = Path.Combine(Local, "Accounts", database.ToString("N"), user.ToString(System.Globalization.CultureInfo.InvariantCulture));
        var sync = Accounts.GetOrAdd(user, _ => new AccountSync(root, remote));
        if (sync._root != root) throw new InvalidOperationException("Hãy khởi động lại ứng dụng sau khi đổi cơ sở dữ liệu.");
        var config = new SqlConnectionStringBuilder(db.ConnectionString);
        // Only the original local database can claim old files named by numeric ID alone.
        if (config.DataSource.Equals(@".\SQLEXPRESS", StringComparison.OrdinalIgnoreCase)
            && config.InitialCatalog.Equals("QuizDb", StringComparison.OrdinalIgnoreCase))
            sync.ImportLegacy(user, database);
        await sync.RestoreAsync();
        return sync;
    }

    private void ImportLegacy(int user, Guid database)
    {
        string marker = Path.Combine(Local, "legacy-" + user + ".origin");
        if (!File.Exists(marker))
        {
            Directory.CreateDirectory(Local);
            using var stream = new FileStream(marker, FileMode.CreateNew, FileAccess.Write, FileShare.None);
            stream.Write(database.ToByteArray());
        }
        if (!File.ReadAllBytes(marker).SequenceEqual(database.ToByteArray())) return;
        foreach (string category in new[] { "Notebook", "GuidedLessons" })
        {
            string old = Path.Combine(Local, category, user.ToString(System.Globalization.CultureInfo.InvariantCulture));
            if (!Directory.Exists(old)) continue;
            foreach (string file in Directory.EnumerateFiles(old))
            {
                string key = category + "/" + Path.GetFileName(file);
                string target = Path.Combine(_root, key);
                if (!Allowed.IsMatch(key) || File.Exists(target)) continue;
                Directory.CreateDirectory(Path.GetDirectoryName(target)!);
                File.Copy(file, target);
            }
        }
    }

    private static string Hash(string json) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(json)));
    private string Stamp(string key) => Path.Combine(_root, key + ".base");
    private void Remember(string key, long version, string hash)
    {
        var entry = new Baseline(version, hash);
        GuidedLessonSession.WriteSaved(Stamp(key), entry);
        _known[key] = entry;
    }

    private void Report(string message)
    {
        Status = message;
        Changed?.Invoke(message);
    }

    private string Ready => ConflictFolder == null ? "Đã lưu bài học và sổ tay"
        : "Có bản khác trên máy. Đã giữ bản sao tại " + ConflictFolder;

    // Pull only before opening the account. Never replace an active lesson underneath the learner.
    internal async Task RestoreAsync()
    {
        await _gate.WaitAsync();
        try
        {
            var server = await _remote.ReadAsync();
            var keys = server.Keys.Concat(new[] { "GuidedLessons", "Notebook" }.SelectMany(category =>
            {
                string dir = Path.Combine(_root, category);
                return Directory.Exists(dir) ? Directory.EnumerateFiles(dir).Select(f => category + "/" + Path.GetFileName(f)) : Enumerable.Empty<string>();
            })).Where(key => Allowed.IsMatch(key)).Distinct().ToArray();
            foreach (string key in keys)
            {
                string path = Path.Combine(_root, key);
                var baseline = GuidedLessonSession.ReadSaved<Baseline>(Stamp(key));
                string? local = File.Exists(path) ? File.ReadAllText(path) : null;
                string? hash = local == null ? null : Hash(local);
                server.TryGetValue(key, out var remote);
                if (remote != null && (local == null || hash == Hash(remote.Json) || remote.Version != baseline?.Version))
                {
                    Validate(key, remote.Json);
                    if (local != null && hash != Hash(remote.Json) && hash != baseline?.Hash)
                    {
                        ConflictFolder = Path.Combine(_root, "Conflicts");
                        Directory.CreateDirectory(ConflictFolder);
                        File.Copy(path, Path.Combine(ConflictFolder, Guid.NewGuid().ToString("N") + "-" + Path.GetFileName(path)));
                    }
                    if (hash != Hash(remote.Json))
                    {
                        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                        string tmp = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
                        File.WriteAllText(tmp, remote.Json);
                        File.SetLastWriteTimeUtc(tmp, remote.ModifiedUtc);
                        File.Move(tmp, path, true);
                    }
                    Remember(key, remote.Version, Hash(remote.Json));
                }
                else if (local != null)
                {
                    _known[key] = new(remote?.Version ?? 0, remote == null ? "" : Hash(remote.Json));
                    if (!await UploadAsync(key)) throw new IOException("Dữ liệu vừa thay đổi trên máy khác. Hãy đăng nhập lại.");
                }
                _pending.TryRemove(key, out _);
            }
            Report(Ready);
        }
        finally { _gate.Release(); }
    }

    private static void Validate(string key, string json)
    {
        if (key == "Notebook/favorites.json") _ = JsonSerializer.Deserialize<int[]>(json) ?? throw new InvalidDataException();
        else if (key.StartsWith("Notebook/")) _ = JsonSerializer.Deserialize<string[]>(json) ?? throw new InvalidDataException();
        else if (key.EndsWith(".family.json")) _ = JsonSerializer.Deserialize<FamilyLessonSession>(json) ?? throw new InvalidDataException();
        else _ = JsonSerializer.Deserialize<GuidedLessonSession>(json) ?? throw new InvalidDataException();
    }

    private async Task<bool> UploadAsync(string key)
    {
        string path = Path.Combine(_root, key);
        string json = File.ReadAllText(path);
        string hash = Hash(json);
        var baseline = _known.GetValueOrDefault(key);
        if (hash == baseline?.Hash) return true;
        Validate(key, json);
        var version = await _remote.PutAsync(key, json, baseline?.Version ?? 0, File.GetLastWriteTimeUtc(path));
        if (version == null) return false;
        Remember(key, version.Value, hash);
        return true;
    }

    internal static void Saved(string path)
    {
        foreach (var sync in Accounts.Values)
        {
            string key = Path.GetRelativePath(sync._root, path).Replace('\\', '/');
            if (!Allowed.IsMatch(key)) continue;
            sync.Queue(key);
            return;
        }
    }

    internal void Queue(string key)
    {
        if (!Allowed.IsMatch(key)) throw new ArgumentException(nameof(key));
        _pending[key] = 0;
        Report("Đang lưu tiến độ…");
        _ = FlushAsync();
    }

    internal async Task FlushAsync()
    {
        await _gate.WaitAsync();
        try
        {
            foreach (string key in _pending.Keys)
            {
                if (!_pending.TryRemove(key, out _)) continue;
                try
                {
                    if (!await UploadAsync(key))
                    {
                        _pending[key] = 0;
                        Report("Có thay đổi trên máy khác. Đăng nhập lại để nhận bản máy chủ và giữ bản sao trên máy.");
                        return;
                    }
                }
                catch
                {
                    _pending[key] = 0;
                    throw;
                }
            }
            Report(_pending.IsEmpty ? Ready : "Đang lưu tiến độ…");
        }
        catch (Exception e)
        {
            System.Diagnostics.Debug.WriteLine(e.GetType().Name);
            Report("Đã lưu trên máy. Vào Hồ sơ để gửi lại hoặc đăng nhập lại.");
        }
        finally { _gate.Release(); }
    }
}
