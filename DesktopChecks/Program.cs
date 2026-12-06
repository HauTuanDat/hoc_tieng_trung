using System.IO;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Data.SqlClient;
using QuizApp.Models;
using QuizApp.ViewModels;
using QuizApp.Services;

static void Check(bool condition, string label)
{
    if (!condition) throw new InvalidOperationException(label);
    Console.WriteLine("PASS " + label);
}

var foods = Enumerable.Range(0,15).Select(i => new ChineseVocabulary {
    Word = new[] { "苹果", "面条", "米饭", "包子" }[i%4],
    Pinyin = new[] { "píngguǒ", "miàntiáo", "mǐfàn", "bāozi" }[i%4],
    Meaning = new[] { "táo", "mì sợi", "cơm", "bánh bao" }[i%4]
}).ToArray();
var listening = new FamilyLessonViewModel(new LessonRow(2,"Món ăn",foods,0),null,null!,()=>{},()=>{},false);
for (int i=0;i<5;i++) listening.ContinueCommand.Execute(null);
Check(listening.IsListening && listening.Vocabulary is { ShowHint:false, Answered:false }, "listening starts without revealing answer");
listening.Vocabulary!.Toggle.Execute(null);
Check(listening.Vocabulary.ShowHint && listening.Vocabulary.Target.Pinyin=="píngguǒ" && listening.CanAnswer, "Hanzi and Pinyin hint");
Check(listening.PlayCommand.CanExecute(null) && listening.PlaySlowCommand.CanExecute(null), "both playback speeds remain available");
listening.AnswerCommand.Execute("mì sợi");
Check(listening.AnswerIsWrong && listening.Vocabulary.Answered && listening.Vocabulary.Terms.Length==4,"review all four words after incorrect answer");
listening.RetryAnswerCommand.Execute(null);
Check(!listening.Vocabulary.ShowHint && !listening.Vocabulary.Answered,"retry hides vocabulary");
listening.SkipAnswerCommand.Execute(null);
Check(listening.Vocabulary.Answered,"skipping reveals vocabulary");
listening.RetryAnswerCommand.Execute(null);
listening.ShowTextCommand.Execute(null);
listening.AnswerCommand.Execute("táo");
Check(listening.AnswerIsCorrect && listening.Vocabulary.Answered,"correct answer reveals vocabulary");
var sentences = new DrillViewModel("Nghe câu",null);
await sentences.LoadAsync("ListenSentences",null!,"HSK 1");
for (int i=0;i<5;i++)
{
    Check(sentences.Vocabulary is { ShowHint:false, Terms.Length: > 0 } && sentences.Vocabulary.Terms.All(t=>t.Pinyin.Length>0 && t.Meaning.Length>0), $"sentence {i+1} vocabulary");
    sentences.Choices[0].Open.Execute(null);
    sentences.Next.Execute(null);
}

const string password = "test-only-password";
var hash = SqlServerDatabaseService.HashPassword(password);
Check(hash != SqlServerDatabaseService.HashPassword(password), "unique password salts");
Check(SqlServerDatabaseService.MatchesPassword(password, hash), "current password");
Check(!SqlServerDatabaseService.MatchesPassword("wrong", hash), "reject wrong password");
Check(SqlServerDatabaseService.MatchesPassword(password, Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(password)))), "legacy password");
Check(!SqlServerDatabaseService.MatchesPassword(password, "broken"), "malformed password record");

string root = Directory.CreateTempSubdirectory("MocNguChecks-").FullName;
string first = Path.Combine(root, "device1", "A"), second = Path.Combine(root, "device2", "A");
string other = Path.Combine(root, "device1", "B");
const string favorites = "Notebook/favorites.json";
string lesson = "GuidedLessons/" + new string('A',64) + ".json";
var a = new MemoryDocuments();
var b = new MemoryDocuments();
var local = new AccountSync(first, a);
var remote = new AccountSync(second, a);
var accountB = new AccountSync(other, b);
Directory.CreateDirectory(Path.Combine(first, "Notebook"));
Directory.CreateDirectory(Path.Combine(first, "GuidedLessons"));
File.WriteAllText(Path.Combine(first, favorites), "[11,12]");
File.WriteAllText(Path.Combine(first, "Notebook/recent.json"), "[\"姐姐\"]");
File.WriteAllText(Path.Combine(first, "Notebook/last-course.json"), "[\"HSK 2\"]");
var progress = GuidedLessonSession.Create(4);
progress.Advance();
progress.Save(Path.Combine(first, lesson));
progress.Save(Path.Combine(first, lesson + ".review"));
File.WriteAllText(Path.Combine(first, "Notebook/unrelated.json"), "[]");
await local.RestoreAsync();
Check(a.Rows.Count == 5, "import only supported files");
await remote.RestoreAsync();
Check(File.ReadAllText(Path.Combine(second, favorites)) == "[11,12]", "restore favorites on second device");
Check(File.ReadAllText(Path.Combine(second,"Notebook/recent.json")) == "[\"姐姐\"]", "restore Chinese history");
Check(GuidedLessonSession.Load(Path.Combine(second,lesson),4).Turn == progress.Turn, "resume lesson");
Check(File.Exists(Path.Combine(second,lesson+".review")), "restore review");
await accountB.RestoreAsync();
Check(!File.Exists(Path.Combine(other,favorites)) && b.Rows.Count == 0, "B cannot see A");
Directory.CreateDirectory(Path.Combine(other,"Notebook"));
File.WriteAllText(Path.Combine(other,favorites),"[32]");
accountB.Queue(favorites);
await accountB.FlushAsync();
Check(b.Rows[favorites].Json == "[32]" && a.Rows[favorites].Json == "[11,12]", "independent account writes");
a.Offline = true;
File.WriteAllText(Path.Combine(first,favorites),"[]");
local.Queue(favorites);
await local.FlushAsync();
Check(a.Rows[favorites].Json == "[11,12]" && local.Status.Contains("Đã lưu trên máy"), "offline change retained");
a.Offline = false;
await new AccountSync(first,a).RestoreAsync();
Check(a.Rows[favorites].Json=="[]", "retry after restart and propagate removal");
File.WriteAllText(Path.Combine(second,favorites),"[99]");
remote.Queue(favorites);
await remote.FlushAsync();
Check(a.Rows[favorites].Json=="[]", "reject stale write");
await remote.RestoreAsync();
Check(File.ReadAllText(Path.Combine(second,favorites))=="[]" && File.ReadAllText(Directory.GetFiles(remote.ConflictFolder!).Single())=="[99]", "preserve both conflicting versions");
a.Rows["../escaped.json"]=new("[]",1,DateTime.UtcNow);
await remote.RestoreAsync();
Check(!File.Exists(Path.Combine(second,"../escaped.json")), "ignore paths outside account");
var today = DateOnly.FromDateTime(DateTime.Today);
var family = FamilyLessonSession.Load(null,null,15,today);
family.AnswerRecall(new FamilyCard(FamilyExercise.Recall,0),false,false,today,false);
string familyKey = lesson.Replace(".json",".family.json");
GuidedLessonSession.WriteSaved(Path.Combine(first,familyKey),family);
await new AccountSync(first,a).RestoreAsync();
await remote.RestoreAsync();
Check(FamilyLessonSession.Load(Path.Combine(second,familyKey),null,15,today).ReviewsDue(today.AddDays(1))==1,"review date survives device change");

string dbConfigPath = Path.Combine(root, "db-config.json");
Check(DatabaseConnectionConfig.Load(dbConfigPath) == null, "missing db config returns null");
DatabaseConnectionConfig.Save("  Server=tcp:example.database.windows.net,1433;Database=QuizDb;  ", dbConfigPath);
Check(DatabaseConnectionConfig.Load(dbConfigPath) == "Server=tcp:example.database.windows.net,1433;Database=QuizDb;", "save and load db config");
DatabaseConnectionConfig.Clear(dbConfigPath);
Check(DatabaseConnectionConfig.Load(dbConfigPath) == null, "clear db config");

var dbServiceForVm = new SqlServerDatabaseService { ConnectionString = "Server=localhost;Database=QuizDb;Trusted_Connection=True;TrustServerCertificate=True;" };
var dbSettingsVm = new DatabaseSettingsViewModel(dbServiceForVm, _ => { });
Check(dbSettingsVm.ServerHost == "localhost" && dbSettingsVm.DatabaseName == "QuizDb" && dbSettingsVm.UseWindowsAuth, "parse connection string into fields");
dbSettingsVm.UseWindowsAuth = false;
dbSettingsVm.ServerHost = "cloud.example.com,1433";
dbSettingsVm.SqlUsername = "mocngu";
dbSettingsVm.SqlPassword = "secret";
var parsedBuilt = new SqlConnectionStringBuilder(dbSettingsVm.ConnectionString);
Check(parsedBuilt.DataSource == "cloud.example.com,1433" && !parsedBuilt.IntegratedSecurity && parsedBuilt.UserID == "mocngu" && parsedBuilt.Password == "secret", "rebuild connection string from fields");
Check(dbServiceForVm.ConnectionString.Contains("localhost"), "editing settings does not mutate active service before save");

string? pickedLevel = null; string? pickedMode = null; string? pickedPet = null;
var arenaVm = new GameMapViewModel((lvl, mode, pet) => { pickedLevel = lvl; pickedMode = mode; pickedPet = pet; }, () => { });
Check(arenaVm.SelectedPetId == "Carrot", "default arena pet is Carrot");
arenaVm.SelectPetCommand.Execute(arenaVm.AvailablePets.Single(p => p.Id == "Frog"));
Check(arenaVm.SelectedPetId == "Frog", "select Frog pet");
arenaVm.OpenModeModalCommand.Execute("quick");
arenaVm.SelectMatchLevelCommand.Execute(arenaVm.AvailableHskLevels[0]);
arenaVm.StartArenaMatchCommand.Execute(null);
Check(pickedLevel == "HSK 1" && pickedMode == "HanziToMeaning" && pickedPet == "Frog", "start arena passes level, mode, and selected pet");

var sampleQ = new Question { Prompt = "你好", Explanation = "nǐ hǎo", OptionA = "Xin chào", OptionB = "Tạm biệt", OptionC = "Cảm ơn", OptionD = "Xin lỗi", CorrectAnswer = "A" };
using (var bridge = new PetBattleBridge(PetBattleBridge.BuildPayload("Tester", "HSK 1", "HanziToMeaning", "Frog", [sampleQ])))
{
    using var http = new System.Net.Http.HttpClient();
    string matchJson = await http.GetStringAsync($"http://127.0.0.1:{bridge.Port}/match");
    Check(matchJson.Contains("\"playerPet\":\"Frog\"") && matchJson.Contains("你好"), "bridge serves match payload");
    var postResp = await http.PostAsync($"http://127.0.0.1:{bridge.Port}/result",
        new System.Net.Http.StringContent("{\"completed\":true,\"aborted\":false,\"scoreEligible\":false,\"correctCount\":2,\"totalAnswered\":7,\"durationSeconds\":30,\"playerWon\":false}", Encoding.UTF8, "application/json"));
    Check(postResp.IsSuccessStatusCode, "bridge accepts match result");
    var res = await bridge.ResultTask;
    Check(res.Completed && !res.Aborted && !res.ScoreEligible && res.CorrectCount == 2 && res.TotalAnswered == 7 && !res.PlayerWon, "bridge parses match result and scoreEligible");
}

using (var standbyBridge = new PetBattleBridge())
{
    using var http = new System.Net.Http.HttpClient();
    var idleResp = await http.GetAsync($"http://127.0.0.1:{standbyBridge.Port}/match");
    Check(idleResp.StatusCode == System.Net.HttpStatusCode.NoContent, "standby bridge returns 204 before match");
    var nextTask = standbyBridge.StartMatch(PetBattleBridge.BuildPayload("Tester", "HSK 1", "HanziToMeaning", "Dragon", [sampleQ]));
    var activeResp = await http.GetAsync($"http://127.0.0.1:{standbyBridge.Port}/match");
    Check(activeResp.IsSuccessStatusCode && (await activeResp.Content.ReadAsStringAsync()).Contains("Dragon"), "standby bridge serves match once started");
    standbyBridge.CancelIfPending();
    var cancelled = await nextTask;
    Check(cancelled.Aborted && !cancelled.Completed, "standby bridge cancels cleanly");
}

if (Environment.GetEnvironmentVariable("MOCNGU_CHECK_SQL") is not { Length: > 0 } connection)
{
    Console.WriteLine("SKIP real SQL integration (requires dedicated MocNguChecks database)");
    return;
}
if (new SqlConnectionStringBuilder(connection).InitialCatalog != "MocNguChecks")
    throw new InvalidOperationException("Use only a dedicated MocNguChecks test database.");
var db = new SqlServerDatabaseService { ConnectionString = connection };
string token = Guid.NewGuid().ToString("N");
string secret = Convert.ToHexString(RandomNumberGenerator.GetBytes(24));
var one = await db.RegisterAsync("Test A", "a"+token, secret);
var two = await db.RegisterAsync("Test B", "b"+token, secret);
Check(one.Success && two.Success && one.User!.Id != two.User!.Id, "SQL registration");
Check((await db.LoginAsync("a"+token,secret)).Success && !(await db.LoginAsync("b"+token,"wrong")).Success,"SQL authentication");
int uid = one.User!.Id, otherId = two.User!.Id;
var store = new LearningProgressStore(db,uid);
var sqlA = new SqlAccountDocuments(store,uid);
var sqlB = new SqlAccountDocuments(new LearningProgressStore(db,otherId),otherId);
Check(await sqlA.PutAsync(favorites,"[21]",0,DateTime.UtcNow)==1,"SQL insert");
Check(await sqlA.PutAsync(favorites,"[22]",1,DateTime.UtcNow)==2,"SQL update");
Check(await sqlA.PutAsync(favorites,"[]",1,DateTime.UtcNow)==null,"SQL stale write");
Check((await sqlA.ReadAsync())[favorites].Json=="[22]" && !(await sqlB.ReadAsync()).ContainsKey(favorites),"SQL isolation");
await db.SaveQuizResultAsync(new QuizResult{TotalQuestions=10,CorrectCount=8},uid);
Check((await store.StandingsAsync("Tuần này")).Single(r=>r.IsMe).Points==8,"SQL ranking");
await store.RecordAsync("Reading",1,1);
Check((await store.GetDailyAsync()).Exercises==2 && (await new LearningProgressStore(db,otherId).GetDailyAsync()).Exercises==0,"SQL daily totals");

sealed class MemoryDocuments : IAccountDocuments
{
    internal Dictionary<string,RemoteDocument> Rows { get; } = [];
    internal bool Offline;
    public Task<Dictionary<string,RemoteDocument>> ReadAsync() => Task.FromResult(new Dictionary<string,RemoteDocument>(Rows));
    public Task<long?> PutAsync(string key,string json,long expected,DateTime modifiedUtc)
    {
        if (Offline) throw new IOException();
        if ((Rows.GetValueOrDefault(key)?.Version ?? 0)!=expected) return Task.FromResult<long?>(null);
        Rows[key]=new(json,expected+1,modifiedUtc);
        return Task.FromResult<long?>(expected+1);
    }
}
