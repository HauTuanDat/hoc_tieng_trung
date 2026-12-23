using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Data.SqlClient;
using QuizApp.Models;
using QuizApp.ViewModels;
using QuizApp.Services;

if (args is ["--sentence-bank"])
{
    var bankSentences = new HashSet<string>();
    for (int level = 1; level <= 6; level++)
    {
        var vm = new SentenceScrambleViewModel(null!, () => { }, $"HSK {level}");
        var topics = SentencePracticeBank.ForLevel(level);
        if (topics.Length != 4 || vm.LessonItems.Count != 5) throw new InvalidDataException("Missing topics");
        foreach (var topicLesson in vm.LessonItems.Take(4))
        {
            vm.SelectLessonCommand.Execute(topicLesson);
            var group = topics[topicLesson.Number - 1];
            if (vm.TotalQuestions != 5 || vm.TopicHint != group.Hint || vm.CompletionRate != 0 ||
                vm.CorrectCount + vm.WrongCount != 0) throw new InvalidDataException(group.Title);
            foreach (var (q, item) in vm.Questions.Zip(group.Items))
            {
                if (!bankSentences.Add(q.TargetSentence) || q.TargetSentence != item.Zh ||
                    q.AvailablePool.Count != item.Tiles.Length ||
                    q.Accepts(string.Concat(q.AvailablePool.Select(t => t.Hanzi))) ||
                    !q.Accepts(string.Concat(item.Tiles)) || q.Accepts("") ||
                    item.Alternatives.Any(a => !q.Accepts(a) || !item.Accepts(a)))
                    throw new InvalidDataException(item.Zh);
            }
        }
    }
    Console.WriteLine($"Sentence practice passed: {bankSentences.Count} sentences, 24 topics, 6 levels.");
    return;
}

if (args is ["--filter-transcripts", var audioManifest, var filteredFolder])
{
    using var cases = JsonDocument.Parse(File.ReadAllText(audioManifest));
    var recognizer = FunAsrTranscriptionService.Instance;
    var filterProgress = new Progress<string>();
    foreach (var item in cases.RootElement.EnumerateArray())
    {
        string name = item.GetProperty("id").GetString()! + ".wav";
        string raw = Path.Combine(Path.GetDirectoryName(audioManifest)!, name);
        var transcript = await recognizer.TranscribeAsync(Path.Combine(filteredFolder, name), filterProgress, default, raw);
        Console.WriteLine(string.Join('\t', name, item.GetProperty("hanzi").GetString(),
            transcript.OriginalText, transcript.Text));
    }
    return;
}

if (args is ["--card-audio"])
{
    await CardAudioChecks.CheckAsync();
    return;
}

if (args is ["--recheck-initials", var reviewFolder])
{
    await CardAudioChecks.RecheckAsync(reviewFolder);
    return;
}

if (args is ["--audit-samples", var sampleFolder, ..] && (args.Length == 2 || args is [_, _, "--database"]))
{
    await CardAudioChecks.ExportAsync(sampleFolder, args.Length == 3);
    return;
}

if (args is ["--sentence-audit", var auditManifest, var predictions])
{
    await SentenceChecks.ExportAsync(auditManifest, predictions);
    return;
}

if (args is ["--speaking-speed"])
{
    await SpeakingSpeedChecks.RunAsync();
    return;
}

if (args is ["--speaking-cancel"])
{
    await SpeakingSpeedChecks.CheckCancellationAsync();
    return;
}

if (args is ["--speaking-open"])
{
    SpeakingSpeedChecks.MeasureOpen();
    return;
}

if (args is ["--words"])
{
    var engine = LocalPronunciationService.Instance;
    var voice = WindowsMandarinSpeech.YaoyaoVoiceId ?? throw new InvalidOperationException("Yaoyao unavailable");
    var clean = Path.Combine(Path.GetTempPath(), Guid.NewGuid() + ".wav");
    int failures = 0;
    try
    {
        foreach (var (word, reading) in new[] { ("哪", "nǎ"), ("呢", "ne"), ("哪个", "nǎge"), ("一半", "yíbàn"), ("先生", "xiānsheng") })
        {
            var context = WindowsMandarinSpeech.GetYaoyaoContextSample(word, reading)!;
            var file = await engine.IsolatedSampleAsync(voice, context, word, reading);
            Console.WriteLine($"Sample {word} {file ?? "fallback"}");
            if (file == null) failures++;
        }
        foreach (var (id, word, reading, wrong) in new[] {
            (16, "采", "cǎi", true), (221, "握", "wò", true), (192, "谁", "shéi / shuí", true),
            (221, "我", "wǒ", false), (131, "哪", "nǎ", false), (127, "面条儿", "miàntiáor", false), (3, "爸爸", "bàba", false) })
        {
            string raw = Path.Combine(AppContext.BaseDirectory, "Assets", "Hsk30", "ReferenceAudio", $"{id}.wav");
            var prep = await engine.PrepareAudioAsync(raw, clean, default);
            var wordProgress = new Progress<string>();
            var recognition = FunAsrTranscriptionService.Instance.TranscribeAsync(clean, wordProgress, default, raw, true);
            var result = await engine.AssessRecordingAsync(clean, word, reading, recognition, wordProgress, default, raw,
                prep.TrimStartSeconds, prep.RumbleDominant, sentenceMode: false);
            bool ok = wrong ? result.TotalScore is <= 69 && result.Syllables!.Any(r => r.Outcome == "tone_mismatch")
                : result.TotalScore is >= 80 && result.Syllables!.All(r => r.Outcome == "match");
            if (word == "我") ok &= result.Scores is { Initials.Targets: 0, Naturalness.Targets: 0 };
            if (word == "面条儿") ok &= result.Syllables!.Any(r => r.Rhotic != null);
            Console.WriteLine($"{(ok ? "PASS" : "FAIL")} {word} {result.TotalScore} {result.HeardPinyin}");
            if (!ok) failures++;
        }
    }
    finally { engine.StopWorker(); File.Delete(clean); }
    if (failures > 0) throw new InvalidOperationException($"{failures} word checks failed");
    return;
}

if (args is ["--sentences", var manifest])
{
    await SentenceChecks.RunAsync(manifest);
    return;
}

if (args is ["--lesson-ui"])
{
    LessonChapterChecks.CheckView();
    return;
}

if (args is ["--play-listening", var dialogueId])
{
    var thread = new Thread(() =>
    {
        var app = new QuizApp.App();
        app.InitializeComponent();
        ListeningChecks.PlayDialogue(dialogueId);
    });
    thread.SetApartmentState(ApartmentState.STA);
    thread.Start();
    thread.Join();
    return;
}

if (args is ["--listening-audio", var destination])
{
    await ListeningChecks.RenderAsync(destination);
    return;
}

if (args is ["--arena-questions"])
{
    ArenaQuestionChecks.Run();
    return;
}

if (args is ["--arena-pets"])
{
    var thread = new Thread(() =>
    {
        var app = new QuizApp.App();
        app.InitializeComponent();
        ArenaSetup? launched = null;
        var lobby = new GameMapViewModel(match => launched = match, () => { }, null, null, null);
        var view = new QuizApp.Views.GameMapView { DataContext = lobby };
        using var surface = new System.Windows.Interop.HwndSource(
            new System.Windows.Interop.HwndSourceParameters("Arena lobby check") { Width = 1100, Height = 680, WindowStyle = 0 });
        surface.RootVisual = view;
        view.UpdateLayout();
        var preview = (System.Windows.Controls.Image)view.FindName("FoxPose");
        var wait = System.Diagnostics.Stopwatch.StartNew();
        while (preview.Source is null && wait.ElapsedMilliseconds < 2000)
            view.Dispatcher.Invoke(() => { }, System.Windows.Threading.DispatcherPriority.ApplicationIdle);
        Check(preview.Source is System.Windows.Media.Imaging.CroppedBitmap resting &&
              resting.PixelWidth == FireClaw.Frames[0].W, "lobby renders the full idle fox pose");
        Check(FireClaw.Pose(0) == 1 && FireClaw.Pose(FireClaw.Contact) == 2 &&
              Math.Abs(FireClaw.Reach(FireClaw.Contact) - 1) < .0001 && FireClaw.Pose(FireClaw.Finish) == 0,
              "claw reaches the target on impact and returns to idle");
        foreach (var pet in lobby.AvailablePets)
        {
            lobby.OpenPetModalCommand.Execute(null);
            view.Measure(new System.Windows.Size(1100, 680));
            view.Arrange(new System.Windows.Rect(0, 0, 1100, 680));
            view.UpdateLayout();
            Check(lobby.IsPetModalOpen && pet.Portrait.PixelWidth > 200, $"load portrait {pet.Name}");
            lobby.SelectPetCommand.Execute(pet);
            lobby.AppointmentCommand.Execute(null);
            Check(!lobby.IsPetModalOpen && lobby.AvailablePets.Single(x => x.IsSelected) == pet &&
                launched?.Pet == pet.Id && launched.GraphicsTier == lobby.GraphicsTier &&
                PetBattleBridge.PickBotPet(pet.Id) != pet.Id, $"select and launch {pet.Name}");
        }
        Check(lobby.AvailablePets.Length == 6, "six lobby companions");
        ArenaQuestionChecks.CheckLobby(view);
        ListeningChecks.CheckLessons();
    });
    thread.SetApartmentState(ApartmentState.STA);
    thread.Start();
    thread.Join();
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
var webHasher = new Microsoft.AspNetCore.Identity.PasswordHasher<string>();
var legacyWebHash = webHasher.HashPassword("legacy-web-user", password);
Check(UnifiedPassword.Verify("legacy-web-user", password, legacyWebHash, out bool webHashNeedsUpgrade) && webHashNeedsUpgrade,
    "old web passwords work on desktop and are upgraded on sign-in");
var registration = new AccountRegistration
{
    Email = " student.contact@example.com ",
    Username = " student_1 ",
    Password = password,
    ConfirmPassword = "different"
};
Check(registration.Validate().Any(e => e.MemberNames.Contains(nameof(AccountRegistration.ConfirmPassword))),
    "registration rejects a mismatched password confirmation");
registration.ConfirmPassword = password;
Check(registration.Validate().Count == 0 &&
      registration.Email == "student.contact@example.com" && registration.Username == "student_1",
    "registration keeps email and username independent");

string root = Directory.CreateTempSubdirectory("MocNguChecks-").FullName;
var roadmapTitles = new HashSet<string>();
foreach (int grade in new[] { 2, 3, 4 })
{
    string level = $"HSK {grade}";
    using var catalog = JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory,
        "Assets", "Hsk30", $"hsk30-words-{grade}.json")));
    var catalogWords = catalog.RootElement.GetProperty("items").EnumerateArray().Select(item => new ChineseVocabulary
    {
        Id = item.GetProperty("id").GetInt32(),
        Level = level,
        Word = item.GetProperty("word").GetString()!,
        Meaning = string.Join(", ", item.GetProperty("full_definitions").EnumerateArray()
            .SelectMany(definition => definition.GetProperty("meanings").EnumerateArray())
            .Select(meaning => meaning.GetString()))
    }).ToList();
    var roadmap = Hsk30Lessons.Build(level, catalogWords);
    string sourceLevel = Hsk30Catalog.SourceLevelFor(level)!;
    Check(catalogWords.All(word => HskVietnameseGlossary.Lookup(sourceLevel, word.Id, word.Word) is { Length: > 0 }) &&
          HskVietnameseGlossary.Lookup(sourceLevel, catalogWords[0].Id, "不存在") is null,
        $"{level} bundled Vietnamese glosses cover every entry and check written form");
    var translations = Hsk30Lessons.MergeWords(level, catalogWords.Select(word => new ChineseVocabulary
    {
        Id = word.Id, OrderNumber = word.Id, Level = sourceLevel, Word = word.Word, Pinyin = $"test {word.Id}",
        Meaning = HskVietnameseGlossary.Lookup(sourceLevel, word.Id, word.Word)!,
        MeaningBeforeLocalization = word.Meaning
    }).ToList());
    var translatedRoadmap = Hsk30Lessons.Build(level, translations);
    Check(translatedRoadmap.SelectMany(lesson => lesson.Words).Select(word => word.Id)
        .SequenceEqual(roadmap.SelectMany(lesson => lesson.Words).Select(word => word.Id)),
        $"{level} translated glosses preserve the vocabulary order");
    string iconWord = grade == 2 ? "咖啡" : grade == 3 ? "衬衫" : "爱情";
    var icon = VocabularyImages.Load(new ChineseVocabulary { Level = level, Word = iconWord });
    Check(icon?.Image is { PixelWidth: 600, PixelHeight: 450 }
          && !string.IsNullOrWhiteSpace(icon.Alt) && icon.Alt != iconWord,
        $"{level} curated semantic illustrations replace legacy English caption cards");
    Check(roadmap.All(lesson => lesson.Words.Length is > 0 and <= 15) &&
          roadmap.SelectMany(lesson => lesson.Words).Select(word => word.Id).Order()
              .SequenceEqual(catalogWords.Select(word => word.Id).Order()),
        $"{level} roadmap covers all {catalogWords.Count} catalog entries in {roadmap.Length} lessons");
    Check(roadmap.All(lesson => roadmapTitles.Add(lesson.Title[(lesson.Title.IndexOf(": ", StringComparison.Ordinal) + 2)..])),
        $"{level} roadmap titles are distinct");
    var previous = Hsk30Lessons.BuildPrevious(level, catalogWords);
    Check(!roadmap.Select(lesson => lesson.Words.Select(word => word.Id).First())
        .SequenceEqual(previous.Select(lesson => lesson.Words.Select(word => word.Id).First())),
        $"{level} has its own lesson grouping");
    var application = LessonApplication.For(level, 1)!;
    LessonChapterChecks.Run(level, roadmap[0], application, root, Check);
    var pilotWord = new ChineseVocabulary { Word = "时间", Pinyin = "shíjiān", Meaning = "thời gian" };
    var pilot = new GuidedLessonViewModel(new LessonRow(1, roadmap[0].Title, [pilotWord], 0)
        { Application = application }, null, () => { }, (_, _) => { }, () => { });
    pilot.ContinueCommand.Execute(null);
    for (int turn = 0; turn < 4; turn++)
    {
        pilot.Answer = pilotWord.Word;
        pilot.CheckCommand.Execute(null);
        pilot.ContinueCommand.Execute(null);
    }
    Check(pilot.IsApplication && !pilot.IsFinished && pilot.ShowContext == (grade != 2)
          && LessonApplication.For(level, 2) is null, $"{level} pilot opens its own application after vocabulary");
    if (grade == 2) pilot.ToggleTranscriptCommand.Execute(null);
    pilot.ToggleVietnameseCommand.Execute(null);
    Check(pilot.ShowVietnamese && !string.IsNullOrWhiteSpace(pilot.ContextVietnamese)
          && !string.IsNullOrWhiteSpace(pilot.ExampleVietnamese), $"{level} application exposes the Vietnamese translation");
    pilot.ApplicationChoiceCommand.Execute(application.Choices.First(choice => choice != application.Correct));
    Check(!pilot.ShowResponse && !pilot.CompleteApplicationCommand.CanExecute(null), $"{level} lets the learner retry comprehension");
    pilot.ApplicationChoiceCommand.Execute(application.Correct);
    pilot.Response = application.Example;
    Check(pilot.ShowResponse && !pilot.CompleteApplicationCommand.CanExecute(null), $"{level} waits for the learner to compare responses");
    pilot.ShowExampleCommand.Execute(null);
    pilot.CompleteApplicationCommand.Execute(null);
    Check(pilot.IsFinished && !pilot.IsApplication, $"{level} completes the lesson after the application");

    var finishedWords = new GuidedLessonSession { Exercise = LessonExercise.Finished };
    Check(!finishedWords.IsComplete(application) && finishedWords.IsComplete(null),
        $"{level} keeps previous vocabulary completion and opens the new activity");
    var applicationFile = Path.Combine(root, $"application-{grade}.json");
    finishedWords.ApplicationCompleted = true;
    finishedWords.Save(applicationFile);
    Check(GuidedLessonSession.Load(applicationFile, 0).IsComplete(application),
        $"{level} retains completion after reloading");
}

var migrationWords = new[] { "时间", "火车", "医院" }.Select((word, i) => new ChineseVocabulary
    { Word = word, Id = i + 1, Level = "HSK 2" }).ToArray();
var lessonUnits = migrationWords.Select((word, index) => new VocabularyLesson($"Bài {index + 1}", [word])).ToArray();
LessonRow? openedLesson = null;
var lessonList = new LessonsViewModel("HSK 3", _ => { }, row => openedLesson = row, _ => { }, _ => { }, _ => { });
const int lessonListTestUser = int.MaxValue;
await lessonList.LoadAsync(_ => Task.FromResult(lessonUnits), selectedLesson: null, userId: lessonListTestUser);
Check(lessonList.Lessons.Count == 3 && !lessonList.HasProgress && lessonList.Selected?.Status == "1 từ"
    && lessonList.VocabularyCommand.CanExecute(null), "lesson list can open a lesson before loading saved progress");
lessonList.Selected = lessonList.Lessons[1];
lessonList.VocabularyCommand.Execute(null);
Check(openedLesson?.Number == 2 && openedLesson.UsesChapters && openedLesson.RecallPool.Count == 3,
    "opening early retains the selected lesson and its chapter material");
lessonList.Selected = lessonList.Lessons[2];
await lessonList.LoadProgressAsync(lessonListTestUser, selectedLesson: null);
Check(lessonList.HasProgress && lessonList.Selected?.Number == 3 && !lessonList.Selected.IsProgressPending,
    "loading progress keeps the learner's current selection");

var migrationFolder = Path.Combine(root, "roadmap");
var oldRoadmap = new[] { new VocabularyLesson("Cũ", migrationWords[..2]) };
var newRoadmap = new[] { new VocabularyLesson("Mới", migrationWords[1..]) };
var oldProgress = GuidedLessonSession.Create(2);
oldProgress.Turn = 10;
oldProgress.Words[1] = new LessonWordProgress { Seen = true, Correct = 2, Attempts = 3, NeedsReview = true, FinalPassed = true, Due = 14 };
oldProgress.Save(GuidedLessonSession.PathFor(migrationFolder, migrationWords[..2]));
GuidedLessonMigration.Import(migrationFolder, oldRoadmap, newRoadmap);
var newPath = GuidedLessonSession.PathFor(migrationFolder, migrationWords[1..]);
var movedProgress = GuidedLessonSession.Load(newPath, 2);
Check(movedProgress.Words[0] is { Seen: true, Correct: 2, Attempts: 3, NeedsReview: true, FinalPassed: true } &&
      !movedProgress.Words[1].Seen && movedProgress.Current == 1, "moved vocabulary keeps guided progress");
movedProgress.Words[0].Correct = 4;
movedProgress.Save(newPath);
GuidedLessonMigration.Import(migrationFolder, oldRoadmap, newRoadmap);
Check(GuidedLessonSession.Load(newPath, 2).Words[0].Correct == 4, "roadmap migration preserves newer progress");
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
Check(speech.AssessSpeech(0, wrongAndUncertain, today, false, 0) == FamilySpeechResult.NeedsPractice
      && speech.Speech[0].Assessed && speech.ReviewsDue(today.AddDays(1)) == 1
      && speech.Speech[0].Issues is [{ TargetIndex: 0, Outcome: "tone_mismatch" }],
    "save only the confirmed mistake and schedule review even when another tone is uncertain");
var mixed = new PronunciationAssessment("model_disagreement",
    [SpeechRow(0, "model_disagreement"), SpeechRow(1, "syllable_mismatch") with { Hanzi = "你", Pinyin = "nǐ" }]);
Check(speech.AssessSpeech(0, mixed, today, false, 0) == FamilySpeechResult.NeedsPractice
      && speech.Speech[0].Issues.Length == 2, "keep earlier unresolved errors alongside new confirmed errors");
string speechPath = Path.Combine(root, "speech.json");
GuidedLessonSession.WriteSaved(speechPath, speech);
speech = FamilyLessonSession.Load(speechPath, null, foods[..1], today);
Check(speech.Speech[0].Issues.Any(issue => issue.Description.Contains("你") && issue.TargetIndex == 1)
      && speech.Speech[0].Review.Due == today.AddDays(1), "speech issues and review date survive reload");
foreach (var issue in new[] { SpeechRow(1, "missing"), SpeechRow(null, "extra") })
{
    var result = new PronunciationAssessment("ok", [SpeechRow(0, "match"), issue], TotalScore: 70);
    Check(speech.AssessSpeech(0, result, today, false, 0) == FamilySpeechResult.NeedsPractice
          && speech.Speech[0].NeedsPractice && speech.ReviewsDue(today.AddDays(1)) == 1,
        $"confirmed {issue.Outcome} syllable is saved and scheduled for review");
}
var uncertainOnly = new PronunciationAssessment("ok", [SpeechRow(0, "tone_uncertain")]);
Check(speech.AssessSpeech(0, uncertainOnly, today, false, 0) == FamilySpeechResult.InsufficientEvidence
      && speech.Speech[0].NeedsPractice, "an uncertain retry preserves the earlier grade");
var validSpeech = new PronunciationAssessment("ok", [SpeechRow(0, "match")], TotalScore: 95);
Check(speech.AssessSpeech(0, validSpeech, today.AddDays(1), true, 0) == FamilySpeechResult.Passed
      && speech.Speech[0] is { Assessed: true, NeedsPractice: false, Issues.Length: 0 } && speech.Speech[0].Review.Due == today.AddDays(4),
    "a passed speaking review advances the review interval");
var toneCoverage = new PronunciationCriterion(null, 25, 1, 2, 0);
var questionInfo = new SentenceProsody("question", 4, 3, 3, -2, 1, "好 (2)");
Check(questionInfo.Describe().Contains("Câu hỏi") && questionInfo.Describe().Contains("Âm cuối đi xuống")
      && questionInfo.Describe().Contains("好 (2)"), "question feedback describes the measured ending and prominence");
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
Check(arenaVm.SelectedPetId == "FireFox", "default arena pet is Hỏa Hồ Ly");
arenaVm.SelectPetCommand.Execute(arenaVm.AvailablePets.Single(p => p.Id == "IceWolf"));
Check(arenaVm.SelectedPetId == "IceWolf", "select Băng Lang");
arenaVm.AppointmentCommand.Execute(null);
Check(pickedLevel == "HSK 2" && pickedMode == AppointmentChallenge.Mode && pickedPet == "IceWolf", "appointment challenge starts directly with the selected pet");
Check(AppointmentChallenge.Available("HSK 2", 1) && !AppointmentChallenge.Available("HSK 2", 2)
    && !AppointmentChallenge.Available("HSK 1", 1), "lesson challenge belongs to HSK 2 lesson one");
var appointment = AppointmentChallenge.Create(today);
var tomorrowRound = AppointmentChallenge.Create(today.AddDays(1));
Check(appointment.Count == 3 && appointment.Select(x => x.Question.QuestionText).SequenceEqual(tomorrowRound.Select(x => x.Question.QuestionText)) &&
    !appointment.Select(x => x.Audio).Intersect(tomorrowRound.Select(x => x.Audio)).Any(), "next day practises the same skills in different situations");
foreach (var item in appointment.Concat(tomorrowRound))
{
    using var wave = new NAudio.Wave.WaveFileReader(item.Audio!);
    Check(wave.TotalTime.TotalSeconds > 2 && wave.WaveFormat.Channels == 1 && wave.WaveFormat.SampleRate >= 16000 &&
        "ABCD".Select(c => item.Question.GetOptionText(c.ToString())).Distinct().Count() == 4 &&
        item.Question.Explanation.Length > 15, "playable Mandarin WAV and four choices for " + Path.GetFileName(item.Audio));
}
var practice = new PetBattle.PracticeRound(3);
practice.Record(false);
Check(practice.Advance() && practice.Question == 1, "practice continues after an error");
practice.Record(null);
Check(practice.Advance() && practice.Question == 2, "skipping failed audio advances without an answer");
practice.Record(true);
Check(!practice.Advance() && practice.FirstCorrect == 1 && practice.FirstAnswered == 2 && practice.Skipped == 1 &&
    practice.Retry.SequenceEqual([0, 1]), "first pass excludes unavailable audio and retains missed questions");
practice.RetryMissed();
practice.Record(true);
Check(practice.Advance() && practice.Question == 1, "retry targets the original audio index");
practice.Record(true);
Check(!practice.Advance() && practice.Retry.Count == 0 && practice.PassCorrect == 2 && practice.FirstCorrect == 1 &&
    practice.FirstAnswered == 2, "retries keep the original score");
arenaVm.OpenModeModalCommand.Execute("quick");
arenaVm.SelectMatchLevelCommand.Execute(arenaVm.AvailableHskLevels[0]);
arenaVm.StartArenaMatchCommand.Execute(null);
Check(pickedLevel == "HSK 1" && pickedMode == "HanziToMeaning" && pickedPet == "IceWolf", "start arena passes level, mode, and selected pet");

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
var listeningVm = new GameMapViewModel(value => setup = value, () => { }, null, "WaterDragon",
    _ => Task.FromResult(new[] { arenaLesson }));
listeningVm.OpenModeModalCommand.Execute("listening");
listeningVm.QuestionSeconds = 30;
listeningVm.ReduceEffects = true;
listeningVm.StartArenaMatchCommand.Execute(null);
Check(setup is { Practice: true, Seconds: 30, ReduceEffects: true, Pet: "WaterDragon", Mode: "ListeningToMeaning" }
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
var one = await db.RegisterAsync(new AccountRegistration
{
    Username = "a" + token,
    Email = $"contact-{token}@example.com",
    FullName = "Test A",
    Password = secret,
    ConfirmPassword = secret
});
var two = await db.RegisterAsync("Test B", "b"+token, secret);
Check(one.Success && two.Success && one.User!.Id != two.User!.Id, "SQL registration");
var emailLogin = await db.LoginAsync($"CONTACT-{token}@example.com", secret);
Check((await db.LoginAsync("a"+token, secret)).Success && emailLogin.User?.Id == one.User!.Id &&
      !(await db.LoginAsync("b"+token, "wrong")).Success, "SQL authentication with username or email");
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
