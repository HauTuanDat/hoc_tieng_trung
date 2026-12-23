using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using QuizApp.Services;
using QuizApp.Models;

namespace MocNgu.Web;

[Authorize]
public sealed class PracticeController(IStudyStore store, ILogger<PracticeController> logger) : Controller
{
    private static readonly SemaphoreSlim SpeakingSlot = new(1);
    private const int MaxWaveBytes = 2_900_000;

    public IActionResult Writing() => View();

    [HttpGet]
    public async Task<IActionResult> Speaking(int level = 1, int page = 1, int? wordId = null,
        CancellationToken token = default)
    {
        if (!ModelState.IsValid || level is < 1 or > 6 || page < 1) return BadRequest();
        if (!TryUser(out var userId)) return Challenge();
        var lesson = await store.GetLessonAsync(userId, level, page, token);
        var word = lesson.Words.FirstOrDefault(item => item.Id == wordId) ?? lesson.Words.FirstOrDefault();
        return View(new SpeakingScreen(lesson, word));
    }

    [HttpPost]
    [EnableRateLimiting("account")]
    [RequestSizeLimit(MaxWaveBytes + 32768)]
    public async Task<IActionResult> Assess(int level, int page, int wordId, IFormFile? recording, CancellationToken token)
    {
        if (!ModelState.IsValid || level is < 1 or > 6 || page < 1 ||
            recording is null || recording.Length is < 46 or > MaxWaveBytes) return BadRequest();
        if (!TryUser(out var userId)) return Challenge();
        var lesson = await store.GetLessonAsync(userId, level, page, token);
        var word = lesson.Words.FirstOrDefault(item => item.Id == wordId);
        if (word is null) return BadRequest();
        if (!await SpeakingSlot.WaitAsync(0, token))
            return StatusCode(429, new { message = "Bộ chấm đang xử lý một bản thu khác. Hãy thử lại sau." });

        var path = Path.Combine(Path.GetTempPath(), $"mocngu-web-{Guid.NewGuid():N}.wav");
        try
        {
            await using (var output = new FileStream(path, FileMode.CreateNew, FileAccess.ReadWrite))
            {
                await recording.CopyToAsync(output, token);
                output.Position = 0;
                if (!IsSupportedWave(output)) return BadRequest(new { message = "Bản thu WAV không hợp lệ." });
            }

            var result = await LocalPronunciationService.Instance.AssessAsync(
                path, word.Hanzi, word.Pinyin, new Progress<string>(), token);
            return Json(new
            {
                result.Status, result.TotalScore, result.HeardPinyin,
                syllables = result.Syllables?.Select(row => new { row.Target, row.Feedback, row.PracticeTip })
            });
        }
        catch (System.ComponentModel.Win32Exception ex)
        {
            logger.LogWarning(ex, "Pronunciation worker could not start.");
            return Json(new { status = "engine_unavailable" });
        }
        finally
        {
            try { System.IO.File.Delete(path); }
            finally { SpeakingSlot.Release(); }
        }
    }

    [HttpGet]
    public async Task<IActionResult> Sentences(int level = 1, int page = 1, int? wordId = null, int? topic = null,
        CancellationToken token = default)
    {
        if (!ModelState.IsValid || level is < 1 or > 6 || page < 1) return BadRequest();
        if (!TryUser(out var userId)) return Challenge();
        var lesson = await store.GetLessonAsync(userId, level, page, token);
        int group = topic ?? (wordId.HasValue ? 0 : 1);
        if (group < 0 || group > SentencePracticeBank.ForLevel(level).Length) return BadRequest();
        return View(CreateSentence(lesson, wordId, group));
    }

    [HttpPost]
    public async Task<IActionResult> CheckSentence(int level, int page, int wordId, string? answer,
        CancellationToken token, int topic = 0)
    {
        if (!ModelState.IsValid || level is < 1 or > 6 || page < 1 || answer is null || answer.Length > 120)
            return BadRequest();
        if (topic < 0 || topic > SentencePracticeBank.ForLevel(level).Length) return BadRequest();
        if (!TryUser(out var userId)) return Challenge();
        var lesson = await store.GetLessonAsync(userId, level, page, token);
        var exercise = CreateSentence(lesson, wordId, topic);
        if (exercise.Word?.Id != wordId || exercise.Expected is null) return BadRequest();
        string clean = new(answer.Where(c => !char.IsWhiteSpace(c) && !"，。！？,.!?".Contains(c)).ToArray());
        return View(nameof(Sentences), exercise with { Correct = exercise.Item?.Accepts(clean) ?? clean == exercise.Expected });
    }

    private static SentenceScreen CreateSentence(Lesson lesson, int? wordId, int topic)
    {
        if (topic > 0)
        {
            var group = SentencePracticeBank.ForLevel(lesson.Level)[topic - 1];
            var examples = group.Items.Select((item, i) => new Word(-(i + 1), item.Zh, item.Pinyin,
                item.Vi, item.Zh, item.Vi, false, $"HSK {lesson.Level}", ExamplePinyin: item.Pinyin)).ToArray();
            var selected = examples.FirstOrDefault(w => w.Id == wordId) ?? examples[0];
            var item = group.Items[-selected.Id - 1];
            var shuffled = item.ShuffleOrder().Select(i => item.Tiles[i]).ToArray();
            return new(lesson, selected, string.Concat(item.Tiles), shuffled, examples, Topic: topic, Item: item);
        }
        var exercises = lesson.Words.Where(item => SentenceText(item).Length is >= 3 and <= 24).ToArray();
        var word = exercises.FirstOrDefault(item => item.Id == wordId) ?? exercises.FirstOrDefault();
        if (word is null) return new(lesson, null, null, [], exercises);
        string expected = SentenceText(word);
        var tiles = expected.Select(character => character.ToString()).ToArray();
        Random.Shared.Shuffle(tiles);
        if (string.Concat(tiles) == expected) tiles = [.. tiles.Skip(1), tiles[0]];
        return new(lesson, word, expected, tiles, exercises);
    }

    private static string SentenceText(Word item) =>
        new((item.Example ?? "").Where(char.IsLetter).ToArray());

    private bool TryUser(out int userId) => int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out userId) && userId > 0;

    private static bool IsSupportedWave(Stream stream)
    {
        using var reader = new BinaryReader(stream, Encoding.ASCII, leaveOpen: true);
        bool Header(string id) => Encoding.ASCII.GetString(reader.ReadBytes(4)) == id;
        if (!Header("RIFF") || reader.ReadUInt32() != stream.Length - 8 || !Header("WAVE") ||
            !Header("fmt ") || reader.ReadUInt32() != 16 || reader.ReadUInt16() != 1 ||
            reader.ReadUInt16() != 1) return false;
        uint rate = reader.ReadUInt32();
        if (rate is < 8000 or > 48000 || reader.ReadUInt32() != rate * 2 ||
            reader.ReadUInt16() != 2 || reader.ReadUInt16() != 16 || !Header("data")) return false;
        uint length = reader.ReadUInt32();
        return length % 2 == 0 && length <= rate * 60 && length == stream.Length - 44;
    }
}

public sealed record SpeakingScreen(Lesson Lesson, Word? Current);
public sealed record SentenceScreen(Lesson Lesson, Word? Word, string? Expected, string[] Tiles,
    IReadOnlyList<Word> Exercises, bool? Correct = null, int Topic = 0, SentencePracticeItem? Item = null);
