using System.IO;
using NAudio.Wave;
using QuizApp.Models;
using QuizApp.Services;
using QuizApp.ViewModels;
using System.Windows.Controls;

internal static class ListeningChecks
{
    // Manual Unity smoke test with the regular lobby and bridge, isolated from user scores.
    internal static void PlayDialogue(string id)
    {
        var item = ListeningCatalog.Dialogues.Single(d => d.Id == id);
        ArenaSetup? setup = null;
        var lobby = new GameMapViewModel(s => setup = s, () => { }, null, null, null);
        lobby.OpenModeModalCommand.Execute("dialogue");
        lobby.SelectMatchLevelCommand.Execute(lobby.AvailableHskLevels[item.Level - 1]);
        lobby.SelectedLesson = lobby.LessonOptions.Single(o => o.Dialogue?.Id == id);
        lobby.StartArenaMatchCommand.Execute(null);
        var round = setup?.Round ?? throw new InvalidOperationException("No audio for " + id);
        var payload = PetBattleBridge.BuildPayload("Luyện nghe", setup.Level, setup.Mode, setup.Pet,
            round.Select(q => q.Question)) with
        {
            LessonTitle = item.TopicTitle, IsPractice = true, QuestionSeconds = 0
        };
        for (int i = 0; i < round.Count; i++)
            payload.Questions[i] = payload.Questions[i] with { HasAudio = round[i].Audio != null };
        using var bridge = new PetBattleBridge(payload, round.Select(q => q.Audio).ToArray());
        var exe = PetBattleBridge.FindPetBattleExecutable() ?? throw new FileNotFoundException("PetBattle.exe");
        using var player = System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(exe)
        {
            WorkingDirectory = Path.GetDirectoryName(exe)!,
            Arguments = $"-screen-fullscreen 0 -screen-width 1100 -screen-height 680 -mocnguPort {bridge.Port}",
            UseShellExecute = false
        }) ?? throw new InvalidOperationException("Cannot start Unity");
        Console.WriteLine($"Listening practice {id}, Unity PID {player.Id}");
        var ended = Task.WhenAny(bridge.ResultTask, player.WaitForExitAsync()).GetAwaiter().GetResult();
        if (ended != bridge.ResultTask) throw new InvalidOperationException("Unity closed before returning results");
        var result = bridge.ResultTask.GetAwaiter().GetResult();
        Console.WriteLine(result);
        if (!result.Completed || result.Aborted || result.ScoreEligible || result.TotalAnswered != round.Count)
            Environment.ExitCode = 1;
    }

    internal static void CheckLessons()
    {
        ArenaSetup? match = null;
        var lobby = new GameMapViewModel(s => match = s, () => {}, null, null,
            _ => throw new InvalidOperationException("Listening should not query SQL"));
        var view = new QuizApp.Views.ListeningPracticeView();
        var levels = (ComboBox)view.FindName("LevelPicker");
        var topics = (ComboBox)view.FindName("LessonPicker");
        var checkedFiles = new HashSet<string>();
        double seconds = 0;
        for (int level = 1; level <= 6; level++)
        {
            view.DataContext = new ListeningPracticeScreen(level: $"HSK {level}");
            if (levels.SelectedIndex != level - 1 || topics.Items.Count != (level == 1 ? 12 : level == 2 ? 11 : 10))
                throw new InvalidOperationException("Listening level selection");
            lobby.OpenModeModalCommand.Execute("dialogue");
            lobby.SelectMatchLevelCommand.Execute(lobby.AvailableHskLevels[level - 1]);
            if (lobby.LessonOptions.Count != 10) throw new InvalidOperationException("Dialogue count");
            for (int i = 0; i < 10; i++)
            {
                var lesson = lobby.LessonOptions[i];
                var entry = lesson.Dialogue!;
                if (entry.Level != level || !topics.Items.Contains(entry)) throw new InvalidOperationException(entry.Title);
                topics.SelectedItem = entry;
                if (((ListBox)view.FindName("Answers")).Items.Count != 4) throw new InvalidOperationException(entry.Title);
                lobby.SelectedLesson = lesson;
                match = null;
                lobby.StartArenaMatchCommand.Execute(null);
                if (match is not { Mode: "Dialogue", Practice: true, Round.Count: 2 } || match.DialogueTitle != entry.Title)
                    throw new InvalidOperationException("Dialogue setup");
                var file = ListeningCatalog.AudioFile(entry.Id!);
                if (!checkedFiles.Add(file)) throw new InvalidOperationException("Repeated file " + file);
                for (int j = 0; j < 2; j++)
                {
                    var (question, path) = match.Round[j];
                    var expected = entry.Questions[j];
                    if (path != file || question.GetOptionText(question.CorrectAnswer) != expected.Options[expected.Correct]
                        || question.Explanation.Length == 0) throw new InvalidOperationException(entry.Title);
                }
                using var wave = new WaveFileReader(file);
                if (wave.TotalTime.TotalSeconds < 3 || wave.WaveFormat.Channels != 1 || wave.WaveFormat.SampleRate < 16000)
                    throw new InvalidDataException(file);
                seconds += wave.TotalTime.TotalSeconds;
                lobby.OpenModeModalCommand.Execute("dialogue");
            }
        }
        Console.WriteLine($"PASS 6 HSK levels, {checkedFiles.Count} WAV files ({seconds:F1}s), 120 arena questions");
    }

    // Run from the repo root with --listening-audio shared/listening.
    internal static async Task RenderAsync(string folder)
    {
        var voices = WindowsMandarinSpeech.InstalledVoices();
        string Voice(string name) => voices.First(v => v.Id.Contains(name, StringComparison.OrdinalIgnoreCase)).Id;
        var female = Voice("Yaoyao");
        var male = Voice("Kangkang");
        var alternate = Voice("Huihui");
        Directory.CreateDirectory(folder);
        foreach (var item in ListeningCatalog.Dialogues)
        {
            using var output = new MemoryStream();
            WaveFileWriter? writer = null;
            foreach (var turn in item.Turns)
            {
                string voice = turn.Gender == "male" ? male : turn.Speaker == "A" ? female : alternate;
                double speed = item.Level switch { 1 => .78, 2 => .83, 3 => .88, 4 => .93, _ => 1 };
                var bytes = await WindowsMandarinSpeech.SynthesizeAsync(voice, turn.Hanzi, speed, default)
                    ?? throw new InvalidOperationException("Không tạo được âm thanh " + item.Id);
                using var source = new WaveFileReader(new MemoryStream(bytes));
                writer ??= new WaveFileWriter(output, source.WaveFormat);
                if (!source.WaveFormat.Equals(writer.WaveFormat)) throw new InvalidDataException(item.Id);
                source.CopyTo(writer);
                int pause = source.WaveFormat.SampleRate / 3 * source.WaveFormat.BlockAlign;
                writer.Write(new byte[pause], 0, pause);
            }
            writer!.Dispose();
            var file = Path.Combine(folder, item.Id + ".wav");
            await File.WriteAllBytesAsync(file, output.ToArray());
            Console.WriteLine($"Rendered {item.Id}");
        }
    }
}
