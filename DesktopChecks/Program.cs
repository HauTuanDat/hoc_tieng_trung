using System.IO;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Data.SqlClient;
using QuizApp.Models;
using QuizApp.ViewModels;
using QuizApp.Services;

if (args is ["--sentences", var manifest])
{
    await SentenceChecks.RunAsync(manifest);
    return;
}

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
listening.Vocabulary.Toggle.Execute(null);
Check(!listening.Vocabulary.ShowHint && listening.Vocabulary.UsedHint
      && FamilyLessonViewModel.RecallSkill(true, true, listening.Vocabulary.UsedHint) == LearningProgressStore.ListeningWithHint
      && FamilyLessonViewModel.RecallSkill(true, false, listening.Vocabulary.UsedHint) == LearningProgressStore.ListeningWithHint,
    "a hint stays recorded after hiding it, even if audio plays before submitting");
Check(FamilyLessonViewModel.RecallSkill(true, true, false) == "Listening"
      && FamilyLessonViewModel.RecallSkill(false, false, false) == "Vocabulary",
    "unassisted listening and written recall keep their own statistics");
listening.Vocabulary.Toggle.Execute(null);
Check(listening.PlayCommand.CanExecute(null) && listening.PlaySlowCommand.CanExecute(null), "both playback speeds remain available");
listening.AnswerCommand.Execute("mì sợi");
Check(listening.AnswerIsWrong && listening.Vocabulary.Answered && listening.Vocabulary.Terms.Length==4,"review all four words after incorrect answer");
listening.RetryAnswerCommand.Execute(null);
Check(listening.IsRecallPractice && !listening.Vocabulary.ShowHint && !listening.Vocabulary.Answered,
    "recall retry is labeled practice and hides vocabulary");
listening.SkipAnswerCommand.Execute(null);
Check(listening.Vocabulary.Answered,"skipping reveals vocabulary");
listening.RetryAnswerCommand.Execute(null);
listening.ShowTextCommand.Execute(null);
listening.AnswerCommand.Execute("táo");
Check(listening.AnswerIsCorrect && listening.Vocabulary.Answered,"correct answer reveals vocabulary");
Check(listening.AnswerRibbon == "Luyện lại" && listening.Prompt.StartsWith("Luyện lại"),
    "practice feedback distinguishes the retried answer from the saved grade");
listening.ContinueCommand.Execute(null);
Check(!listening.IsRecallPractice, "the next graded question exits recall practice");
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
var family = FamilyLessonSession.Load(null,null,foods,today);
family.AnswerRecall(new FamilyCard(FamilyExercise.Recall,0),false,false,today,false);
string familyKey = lesson.Replace(".json",".family.json");
GuidedLessonSession.WriteSaved(Path.Combine(first,familyKey),family);
await new AccountSync(first,a).RestoreAsync();
await remote.RestoreAsync();
Check(FamilyLessonSession.Load(Path.Combine(second,familyKey),null,foods,today).ReviewsDue(today.AddDays(1))==1,"review date survives device change");

var shortLesson = FamilyLessonSession.Load(null, null, foods[..6], today);
Check(shortLesson.Plan.Chapters.SequenceEqual(new FamilyLessonPlan.Chapter[] { new(0, 5, 0, 3), new(5, 1, 3, 1) })
    && shortLesson.Plan.SpeechTargets.SequenceEqual(new FamilyLessonPlan.SpeechTarget[] { new(0), new(1), new(2), new(5) }),
    "short HSK 1 lesson has a one-word final chapter and word-only speech without examples");
for (int chapter = 0; chapter < 2; chapter++)
{
    var step = shortLesson.CurrentCard();
    for (; step.Exercise == FamilyExercise.Learn; step = shortLesson.CurrentCard())
        shortLesson.Words[step.Index].Seen = true;
    for (; step.Exercise == FamilyExercise.Recall; step = shortLesson.CurrentCard())
    {
        shortLesson.AnswerRecall(step, true, false, today, false);
        shortLesson.PendingAnswer = null;
    }
    for (; step.Exercise == FamilyExercise.Speak; step = shortLesson.CurrentCard())
        shortLesson.Speech[step.Index].Handled = true;
    Check(step.Exercise == FamilyExercise.ChapterSummary, $"chapter {chapter + 1} finishes with its summary");
    shortLesson.Chapter++;
}
Check(shortLesson.CurrentCard().Exercise == FamilyExercise.LessonSummary, "six-word lesson reaches its final summary");

var oneWord = new FamilyLessonViewModel(new LessonRow(8, "Bài ngắn", foods[..1], 0) { RecallPool = foods },
    null, null!, () => { }, () => { }, false);
Check(!oneWord.HasExample && !oneWord.PlayExampleCommand.CanExecute(null) && oneWord.ChapterSteps.Length == 1,
    "one-word lesson presents one chapter and hides missing examples");
oneWord.ContinueCommand.Execute(null);
Check(oneWord.AnswerOptions.Count == 4 && oneWord.AnswerOptions.Any(option => option.Text == foods[0].Meaning),
    "a short lesson can use other HSK 1 words as distractors");
oneWord.ShowTextCommand.Execute(null);
oneWord.AnswerCommand.Execute(foods[0].Meaning);
Check(oneWord.Vocabulary?.Terms.Length == 4, "listening feedback includes the extra distractors");

int[] familyOrders = [3, 114, 58, 31, 92, 123, 48, 153, 68, 87, 86, 235, 146, 221, 150];
int[] foodOrders = [8, 90, 84, 125, 126, 127, 151, 192, 16, 17, 159, 193, 21, 77, 72];
foreach (var orders in new[] { familyOrders, foodOrders })
{
    var existingWords = orders.Select(number => FamilyLessonContent.WithExample(
        new ChineseVocabulary { Level = "HSK 1", Hsk30OrderNumber = number })).ToArray();
    var plan = new FamilyLessonPlan(existingWords);
    Check(plan.Chapters.Length == 3 && plan.SpeechTargets.Where(item => item.Sentence).Select(item => item.WordIndex)
        .SequenceEqual(new[] { 1, 6, 11 }), $"existing lesson {orders[0]} retains its saved speaking slots");
}

string legacyPath = Path.Combine(root, "legacy", "lesson.json");
var legacyLesson = GuidedLessonSession.Create(6);
legacyLesson.Words[0].Seen = true;
legacyLesson.Words[0].Correct = 2;
legacyLesson.Words[5].Seen = true;
legacyLesson.Words[5].NeedsReview = true;
legacyLesson.Save(legacyPath);
File.SetLastWriteTime(legacyPath, today.AddDays(-2).ToDateTime(TimeOnly.MinValue));
var migrated = FamilyLessonSession.Load(null, legacyPath, foods[..6], today);
Check(migrated.ImportedGuidedProgress && migrated.CurrentCard() == new FamilyCard(FamilyExercise.Learn, 1)
    && migrated.Words[0].Remembered && migrated.Words[5].Attempts == 1 && migrated.ReviewsDue(today) == 2,
    "upgrading retains seen words, recall strengths, and pending reviews from the old lesson flow");
legacyLesson.Current = -1;
legacyLesson.Exercise = LessonExercise.Finished;
legacyLesson.Save(legacyPath);
var completed = FamilyLessonSession.Load(null, legacyPath, foods[..6], today);
Check(completed.Finished && completed.HasDeferredSpeech, "completed old lesson keeps its completion and offers new speaking practice");

static PronunciationSyllable SpeechRow(int? index, string outcome) =>
    new(null, null, null, null, outcome, null, null, null, null, null, null, index);

var speech = FamilyLessonSession.Load(null, null, foods[..1], today);
var wrongAndUncertain = new PronunciationAssessment("ok", [SpeechRow(0, "tone_mismatch"), SpeechRow(1, "tone_uncertain")]);
Check(speech.AssessSpeech(0, wrongAndUncertain, today, false, 0) == FamilySpeechResult.InsufficientEvidence
      && !speech.Speech[0].Assessed && speech.ReviewsDue(today.AddDays(1)) == 0,
    "a partial recording with uncertain tones gives feedback without changing the saved grade");
foreach (var issue in new[] { SpeechRow(1, "missing"), SpeechRow(null, "extra") })
{
    var result = new PronunciationAssessment("ok", [SpeechRow(0, "match"), issue], TotalScore: 70);
    Check(speech.AssessSpeech(0, result, today, false, 0) == FamilySpeechResult.NeedsPractice
          && speech.Speech[0].NeedsPractice && speech.ReviewsDue(today.AddDays(1)) == 1,
        $"confirmed {issue.Outcome} syllable is saved and scheduled for review");
}
Check(speech.AssessSpeech(0, wrongAndUncertain, today, false, 0) == FamilySpeechResult.InsufficientEvidence
      && speech.Speech[0].NeedsPractice, "an uncertain retry preserves the earlier grade");
var validSpeech = new PronunciationAssessment("ok", [SpeechRow(0, "match")], TotalScore: 95);
Check(speech.AssessSpeech(0, validSpeech, today.AddDays(1), true, 0) == FamilySpeechResult.Passed
      && speech.Speech[0] is { Assessed: true, NeedsPractice: false } && speech.Speech[0].Review.Due == today.AddDays(4),
    "a passed speaking review advances the review interval");
var toneCoverage = new PronunciationCriterion(null, 25, 1, 2, 0);
var scoreSummary = SpeakingPracticeViewModel.BuildScoreSummary(null, [new("Âm tiết", new(18, 20, 2, 2, null))],
    toneCoverage, hasUnscoredRhoticSuffix: true);
Check(scoreSummary.Title == "Điểm một phần" && scoreSummary.Value == "18/20"
      && scoreSummary.Coverage.Contains("0/2") && scoreSummary.Coverage.Contains("-r"),
    "partial score shows its label, recorded pitch coverage and the rhotic suffix limit");
var estimated = SpeakingPracticeViewModel.BuildScoreSummary(null, [], new(25, 25, 4, 5, 5),
    estimate: 83, lower: 80, upper: 85, extraPenalty: 15);
Check(estimated.Title == "Điểm ước tính" && estimated.Value == "8,3/10"
      && estimated.Coverage.Contains("8,0–8,5") && estimated.Coverage.Contains("4/5")
      && estimated.Coverage.Contains("1,5"), "estimated sentence shows bounds, coverage and repeat deduction");
var bounded = SpeakingPracticeViewModel.BuildScoreSummary(null, [], toneCoverage, lower: 65, upper: 90);
Check(bounded.Title == "Khoảng điểm" && bounded.Value == "6,5–9,0/10", "sparse evidence shows only bounds");
var repeated = SpeakingPracticeViewModel.BuildScoreSummary(85, [], toneCoverage, extraPenalty: 15);
Check(repeated.Title == "Tổng điểm" && repeated.Value == "8,5/10" && repeated.Coverage.Contains("1,5"),
    "confirmed sentence shows repeat deduction once");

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

var arenaLesson = new VocabularyLesson("Bài 2: Món ăn và đồ uống",
[
    new() { Word = "米饭", Pinyin = "mǐfàn", Meaning = "cơm", Hsk30OrderNumber = 125 },
    new() { Word = "饺子", Pinyin = "jiǎozi", Meaning = "sủi cảo", Hsk30OrderNumber = 90 },
    new() { Word = "水", Pinyin = "shuǐ", Meaning = "nước", Hsk30OrderNumber = 192 },
    new() { Word = "茶", Pinyin = "chá", Meaning = "trà", Hsk30OrderNumber = 17 },
    new() { Word = "饭", Pinyin = "fàn", Meaning = "cơm" }
]);
var lessonRound = PetBattleLessonQuestions.Create(arenaLesson, "HanziToMeaning");
Check(lessonRound.Count == 5 && lessonRound.All(item =>
    "ABCD".Select(key => item.Question.GetOptionText(key.ToString())).Distinct().Count() == 4),
    "lesson matches use the selected lesson and have four distinct options");
var listenRound = PetBattleLessonQuestions.Create(arenaLesson, "ListeningToMeaning");
Check(listenRound.Count == 4 && listenRound.All(item => item.Audio != null &&
    item.Question.Prompt == "Nghe từ rồi chọn đáp án" && item.Question.Explanation.Length == 0),
    "listening uses bundled recordings and hides the target text");
Check(PetBattleLessonQuestions.ListeningAudio(new ChineseVocabulary { Level = "HSK 2", Hsk30OrderNumber = 125 }) == null,
    "listening cannot play an HSK 1 recording for a reused number in HSK 2");

ArenaSetup? setup = null;
var listeningVm = new GameMapViewModel(value => setup = value, () => { }, null, "Dragon",
    _ => Task.FromResult(new[] { arenaLesson }));
listeningVm.OpenModeModalCommand.Execute("listening");
listeningVm.QuestionSeconds = 30;
listeningVm.ReduceEffects = true;
listeningVm.StartArenaMatchCommand.Execute(null);
Check(setup is { Practice: true, Seconds: 30, ReduceEffects: true, Pet: "Dragon", Mode: "ListeningToMeaning" }
    && setup.Lesson == arenaLesson, "listening setup carries lesson, practice time and reduced effects");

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
    bridge.CancelIfPending(runtimeFailed: true);
    Check(ReferenceEquals(res, await bridge.ResultTask), "player exit preserves the completed result");
}

using (var audioBridge = new PetBattleBridge(
    PetBattleBridge.BuildPayload("Tester", "HSK 1", "ListeningToMeaning", "Frog", [listenRound[0].Question]),
    [listenRound[0].Audio]))
{
    using var http = new System.Net.Http.HttpClient();
    var file = await File.ReadAllBytesAsync(listenRound[0].Audio!);
    using var audio = await http.GetAsync($"http://127.0.0.1:{audioBridge.Port}/audio/0");
    Check(audio.Content.Headers.ContentType?.MediaType == "audio/wav"
        && file.SequenceEqual(await audio.Content.ReadAsByteArrayAsync()), "Unity receives the exact bundled audio WAV");
    using var invalid = await http.GetAsync($"http://127.0.0.1:{audioBridge.Port}/audio/3");
    Check(invalid.StatusCode == System.Net.HttpStatusCode.NotFound, "unavailable audio returns 404");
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

using (var failedBridge = new PetBattleBridge(PetBattleBridge.BuildPayload("Tester", "HSK 1", "HanziToMeaning", "Frog", [sampleQ])))
{
    failedBridge.CancelIfPending(runtimeFailed: true);
    var failed = await failedBridge.ResultTask;
    Check(failed.RuntimeFailed && failed.Aborted && !failed.Completed, "player exit releases a pending match");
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
