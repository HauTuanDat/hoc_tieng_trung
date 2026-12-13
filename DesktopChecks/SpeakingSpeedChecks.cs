using System.Diagnostics;
using System.IO;
using System.Text.Json;
using QuizApp.Services;
using QuizApp.Models;
using QuizApp.ViewModels;
using QuizApp.Views;

internal static class SpeakingSpeedChecks
{
    public static async Task CheckCancellationAsync()
    {
        var engine = LocalPronunciationService.Instance;
        string raw = Path.Combine(AppContext.BaseDirectory, "Assets", "Hsk30", "ReferenceAudio", "131.wav");
        using var request = new CancellationTokenSource();
        var progress = new Progress<string>(stage =>
        {
            if (stage == "phonemes") request.Cancel();
        });
        try
        {
            try
            {
                await engine.AssessAsync(raw, "哪", "nǎ", progress, request.Token);
                throw new InvalidOperationException("In-flight grading completed despite cancellation");
            }
            catch (OperationCanceledException) when (request.IsCancellationRequested) { }
            engine.StartWarmUp();
            var retry = await engine.AssessAsync(raw, "哪", "nǎ", new Progress<string>(), default);
            if (retry.Syllables is not [{ Outcome: "match" }] || retry.TotalScore is null)
                throw new InvalidOperationException($"Retry failed: {retry.Status} {retry.HeardPinyin}");
            Console.WriteLine($"PASS cancel during phoneme analysis and retry: {retry.HeardPinyin}, {retry.TotalScore}/100");
        }
        finally { engine.StopWorker(); }
    }
    public static void MeasureOpen()
    {
        Exception? failure = null;
        var thread = new Thread(() =>
        {
            try
            {
                var app = new QuizApp.App();
                app.InitializeComponent();
                var word = new ChineseVocabulary { Word = "爸爸", Pinyin = "bàba", Meaning = "bố", Level = "HSK 1" };
                var clock = Stopwatch.StartNew();
                var vm = new SpeakingPracticeViewModel(null!, () => { }, word, lessonWords: [word]);
                var view = new SpeakingPracticeView { DataContext = vm };
                view.Measure(new System.Windows.Size(1000, 820));
                view.Arrange(new System.Windows.Rect(0, 0, 1000, 820));
                view.UpdateLayout();
                if (!vm.ToggleRecordCommand.CanExecute(null)) throw new InvalidOperationException("Recording unavailable");
                Console.WriteLine($"Speaking lesson displayed with recording enabled: {clock.ElapsedMilliseconds} ms");
                vm.Deactivate();
            }
            catch (Exception error) { failure = error; }
            finally { LocalPronunciationService.Instance.StopWorker(shuttingDown: true); }
        });
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
        thread.Join();
        if (failure is not null) throw new InvalidOperationException("Opening the speaking lesson failed", failure);
    }

    public static async Task RunAsync()
    {
        var engine = LocalPronunciationService.Instance;
        var asr = FunAsrTranscriptionService.Instance;
        var clean = Path.Combine(Path.GetTempPath(), Guid.NewGuid() + ".wav");
        var progress = new Progress<string>();
        var watch = Stopwatch.StartNew();
        engine.StartWarmUp();
        asr.StartWarmUp();
        try
        {
            for (int pass = 0; pass < 4; pass++)
            foreach (var (label, file, hanzi, pinyin, sentence) in new[]
            {
                ("word", "Hsk30/ReferenceAudio/3.wav", "爸爸", "bàba", false),
                ("sentence", "Arena/Appointments/bookshop.wav", "我们不在车站见了。明天早上八点，在书店门口见吧。",
                    "wǒmen bú zài chēzhàn jiàn le. míngtiān zǎoshang bā diǎn, zài shūdiàn ménkǒu jiàn ba.", true)
            })
            {
                var raw = Path.Combine(AppContext.BaseDirectory, "Assets", file);
                long start = watch.ElapsedMilliseconds;
                var prep = await engine.PrepareAudioAsync(raw, clean, default);
                if (prep.Status != "ok") throw new InvalidOperationException($"{label}: {prep.Status}");
                long prepared = watch.ElapsedMilliseconds;
                var recognition = asr.TranscribeAsync(clean, progress, default, raw, checkShortWord: !sentence);
                var grade = await engine.AssessRecordingAsync(clean, hanzi, pinyin, recognition, progress, default,
                    raw, prep.TrimStartSeconds, prep.RumbleDominant, sentence);
                var transcript = await recognition;
                if (grade.Syllables is not { Count: > 0 } || transcript.Candidates.Count == 0)
                    throw new InvalidOperationException($"{label}: {grade.Status}");
                var fingerprint = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(
                    JsonSerializer.SerializeToUtf8Bytes(new { grade, transcript })));
                var end = watch.ElapsedMilliseconds;
                Console.WriteLine($"{label} pass={pass} prep={prepared-start} analysis={end-prepared} total={end-start} ms result={fingerprint}");
            }
        }
        finally { engine.StopWorker(); File.Delete(clean); }
    }
}
