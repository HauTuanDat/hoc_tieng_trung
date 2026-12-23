using System.IO;
using System.Text;
using System.Text.Json;
using Microsoft.Data.SqlClient;
using QuizApp.Services;
using Windows.Media.SpeechSynthesis;

internal static class CardAudioChecks
{
    private record Card(string Source, int Level, int Id, string Word, string Reading, string Numbers);

    internal static async Task CheckAsync()
    {
        static void Require(bool pass, string label)
        {
            if (!pass) throw new InvalidOperationException(label);
        }

        static CardReading Read(string word, string pinyin) => CardReading.Parse(word, pinyin)
            ?? throw new InvalidOperationException($"{word} {pinyin}");

        var hang = Read("行", "háng");
        Require(hang == Read("行", "HANG2") && hang != Read("行", "xíng"), "polyphonic card");
        Require(Read("谁", "shéi / shuí").Numbered == "shei2", "first listed reading");
        Require(Read("哪里 (哪儿)", "nǎlǐ (nǎr)").Spoken == "na2 li3", "legacy variant");
        Require(Read("女儿", "NU:3'ER2") == Read("女儿", "nǚ’ér"), "independent er");
        Require(Read("面条儿", "miàntiáor") == Read("面条儿", "mian4 tiao2r"), "attached r");
        Require(Read("爸爸", "ba4 ba0") == Read("爸爸", "bàba"), "neutral tone");
        Require(Read("水", "shui3").ReferenceFile() != null && Read("水", "shuì").ReferenceFile() == null
            && Read("税", "shuǐ").ReferenceFile() == null, "native matching");
        Require(CardReading.Parse("行", "xing2 <x/>") == null && CardReading.Parse("行", "háng háng") == null,
            "reject malformed or unaligned input");
        Require(Read("你好", "nǐhǎo").Spoken == "ni2 hao3" && Read("不是", "bù shì").Spoken == "bu2 shi4"
            && Read("一半", "yī bàn").Spoken == "yi2 ban4" && Read("第一", "dì yī").Spoken == "di4 yi1", "sandhi");
        Require(Read("女儿", "nǚ'ér").Phoneme().Contains("nv 3 er 2") &&
            Read("妈妈", "māma").Phoneme(true).Contains("ma1 ma0"), "provider notation");
        using var azure = ChineseAudioService.CreateAzureSpeechRequest("eastasia", "test", "行", "zh-CN-YunyeNeural", "+0%", hang);
        Require((await azure.Content!.ReadAsStringAsync()).Contains("ph='hang 2'"), "Azure SSML");
        string Key(CardReading r, string voice = "A", string rate = "+0%") =>
            ChineseAudioService.CacheFileName(r.Hanzi, r, voice, rate, true);
        Require(new[] { Key(hang), Key(Read("行", "xíng")), Key(Read("航", "háng")), Key(hang, "B"),
            Key(hang, rate: "-30%") }.Distinct().Count() == 5, "cache identity");

        int count = 0, native = 0;
        foreach (var card in Catalog())
        {
            if (card is { Word: "嗯", Reading: "gǹ", Numbers: "n4" }) continue;
            var reading = Read(card.Word, card.Reading);
            Require(reading.Numbered.Replace(" ", "") == card.Numbers.ToLowerInvariant().Replace(" ", ""),
                $"Pinyin mismatch {card}");
            if (reading.ReferenceFile() != null) native++;
            count++;
        }
        Require(native == 29, "verified recordings");
        Console.WriteLine($"PASS {count} catalog readings, {native} native, SSML, sandhi and cache");
    }

    private static IEnumerable<Card> Catalog()
    {
        foreach (int level in Enumerable.Range(1, 6))
        {
            string path = Path.Combine(AppContext.BaseDirectory, "Assets", "Hsk30", $"hsk30-words-{level}.json");
            using var doc = JsonDocument.Parse(File.ReadAllBytes(path));
            foreach (var item in doc.RootElement.GetProperty("items").EnumerateArray())
            {
                var readings = item.GetProperty("official_definitions").EnumerateArray()
                    .Where(row => !string.IsNullOrWhiteSpace(row.GetProperty("pinyin").GetString())).ToArray();
                if (readings.Length == 0) readings = item.GetProperty("full_definitions").EnumerateArray().Take(1).ToArray();
                foreach (var row in readings.DistinctBy(r => r.GetProperty("pinyin").GetString()).DefaultIfEmpty())
                    yield return new("HSK3.0", level, item.GetProperty("id").GetInt32(), item.GetProperty("word").GetString()!,
                        row.ValueKind == JsonValueKind.Undefined ? "" : row.GetProperty("pinyin").GetString()!,
                        row.ValueKind == JsonValueKind.Undefined ? "" : row.GetProperty("pinyin_num").GetString()!);
            }
        }
    }

    private static IEnumerable<Card> Database()
    {
        using var connection = new SqlConnection(new SqlServerDatabaseService().ConnectionString);
        connection.Open();
        using var cmd = new SqlCommand("""
            SELECT Level, OrderNumber, Word, Pinyin FROM dbo.ChineseVocabularies
            WHERE Level LIKE N'HSK [1-6]' OR Level LIKE N'HSK 3.0 - [1-6]' ORDER BY Level, OrderNumber
            """, connection);
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            string level = reader.GetString(0);
            foreach (string reading in reader.GetString(3).Split(['/', '／'], StringSplitOptions.TrimEntries))
                yield return new(level.Length == 5 ? "Legacy" : "SQL3.0", level[^1] - '0', reader.GetInt32(1),
                    reader.GetString(2), reading, "");
        }
    }

    internal static async Task RecheckAsync(string folder)
    {
        var voice = WindowsMandarinSpeech.YaoyaoVoiceId ?? throw new InvalidOperationException("Yaoyao unavailable");
        using var synth = new SpeechSynthesizer { Voice = SpeechSynthesizer.AllVoices.Single(v => "windows:" + v.Id == voice) };
        synth.Options.SpeakingRate = .7;
        using var lines = File.ReadLines(Path.Combine(folder, "review.tsv")).GetEnumerator();
        if (!lines.MoveNext()) throw new InvalidDataException("Empty audit file");
        var header = lines.Current.Split('\t');
        var seen = new HashSet<string>();
        while (lines.MoveNext())
        {
            var fields = lines.Current.Split('\t');
            string Field(string key) => fields[Array.IndexOf(header, key)];
            if (!Field("result").Contains("initial") || Field("mode") != "Yaoyao") continue;
            var wav = Path.GetFileName(Field("wav"));
            if (!seen.Add(wav)) continue;
            var reading = CardReading.Parse(Field("hanzi"), Field("pinyin")) ?? throw new InvalidDataException(wav);
            var data = await WindowsMandarinSpeech.RenderAsync(synth, reading.Hanzi, reading, CancellationToken.None);
            if (data is not { Length: > 200 }) throw new InvalidDataException(wav);
            await File.WriteAllBytesAsync(Path.Combine(folder, "slow-" + wav), data);
        }
        Console.WriteLine($"Slow recheck: {seen.Count} WAV");
    }

    internal static async Task ExportAsync(string folder, bool database)
    {
        Directory.CreateDirectory(folder);
        var cards = Catalog().Concat(database ? Database() : []).ToArray();
        var voice = WindowsMandarinSpeech.YaoyaoVoiceId ?? throw new InvalidOperationException("Yaoyao unavailable");
        var tasks = cards.Select(c => (Card: c, Reading: CardReading.Parse(c.Word, c.Reading)))
            .GroupBy(x => x.Reading).ToArray();
        using var output = new StreamWriter(Path.Combine(folder, "samples.tsv"), false, new UTF8Encoding(false)) { AutoFlush = true };
        output.WriteLine("source\tlevel\tid\thanzi\tpinyin\tnumbers\tparsed\tspoken\tmode\twav");
        int count = 0;
        using var synth = new SpeechSynthesizer { Voice = SpeechSynthesizer.AllVoices.Single(v => "windows:" + v.Id == voice) };
        foreach (var group in tasks)
        {
            var reading = group.Key;
            string file = "", mode = "invalid";
            if (reading != null)
            {
                string? reference = reading.ReferenceFile();
                file = "sample-" + count + ".wav";
                string target = Path.Combine(folder, file);
                if (reference != null)
                {
                    mode = "native";
                    File.Copy(reference, target, true);
                }
                else
                {
                    var data = await WindowsMandarinSpeech.RenderAsync(synth, reading.Hanzi, reading, CancellationToken.None);
                    mode = data is { Length: > 200 } ? "Yaoyao" : "failed";
                    if (mode == "failed") file = "";
                    else await File.WriteAllBytesAsync(target, data!);
                }
            }
            foreach (var (card, _) in group)
            {
                string Clean(string s) => s.Replace('\t', ' ').ReplaceLineEndings(" ");
                output.WriteLine(string.Join('\t', card.Source, card.Level, card.Id, Clean(card.Word), Clean(card.Reading),
                    card.Numbers, reading?.Numbered, reading?.Spoken, mode, file));
            }
            if (++count % 500 == 0) Console.WriteLine($"{count}/{tasks.Length}");
        }
        Console.WriteLine($"{cards.Length} readings incl. duplicates, {tasks.Length} groups. Voice: {voice}");
    }
}
