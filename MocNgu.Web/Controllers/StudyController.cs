using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace MocNgu.Web;

public sealed record LessonScreen(Lesson Lesson, Word? Current, int? PreviousId, int? NextId,
    IReadOnlyList<Word> Choices, bool Quiz, bool? Correct = null);

[Authorize]
public sealed class StudyController(IStudyStore store) : Controller
{
    public IActionResult Index() => View();

    [HttpGet]
    public async Task<IActionResult> Lesson(int level = 1, int page = 1, int? wordId = null, bool quiz = false,
        CancellationToken token = default)
    {
        if (!ModelState.IsValid || level is < 1 or > 6) return BadRequest();
        if (!TryGetUserId(out int userId)) return Challenge();
        var lesson = await store.GetLessonAsync(userId, level, page, token);
        return View(BuildScreen(lesson, wordId, quiz));
    }

    [HttpPost]
    public async Task<IActionResult> CheckMeaning(int level, int page, int wordId, int answerId, CancellationToken token)
    {
        if (!ModelState.IsValid || level is < 1 or > 6 || page < 1) return BadRequest();
        if (!TryGetUserId(out int userId)) return Challenge();
        var lesson = await store.GetLessonAsync(userId, level, page, token);
        var screen = BuildScreen(lesson, wordId, true);
        var answer = lesson.Words.FirstOrDefault(word => word.Id == answerId);
        if (screen.Current?.Id != wordId || answer is null || !screen.Quiz) return BadRequest();
        return View(nameof(Lesson), screen with
        {
            Correct = string.Equals(answer.Meaning.Trim(), screen.Current.Meaning.Trim(), StringComparison.OrdinalIgnoreCase)
        });
    }

    [HttpPost]
    public async Task<IActionResult> Progress(int wordId, int level, int page, bool learned, CancellationToken token)
    {
        if (!ModelState.IsValid || level is < 1 or > 6 || wordId <= 0 || page < 1) return BadRequest();
        if (!TryGetUserId(out int userId)) return Challenge();
        await store.SaveProgressAsync(userId, wordId, level, learned, token);
        return RedirectToAction(nameof(Lesson), new { level, page, wordId });
    }

    [AllowAnonymous]
    public IActionResult Error() => View();

    private bool TryGetUserId(out int id) =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out id) && id > 0;

    private static LessonScreen BuildScreen(Lesson lesson, int? wordId, bool quiz)
    {
        if (lesson.Words.Count == 0) return new(lesson, null, null, null, [], false);

        var word = lesson.Words.FirstOrDefault(item => item.Id == wordId) ?? lesson.Words[0];
        int index = lesson.Words.TakeWhile(item => item.Id != word.Id).Count();
        var otherMeanings = lesson.Words
            .Where(item => !string.IsNullOrWhiteSpace(item.Meaning) &&
                !string.Equals(item.Meaning.Trim(), word.Meaning.Trim(), StringComparison.OrdinalIgnoreCase))
            .DistinctBy(item => item.Meaning.Trim(), StringComparer.OrdinalIgnoreCase)
            .ToArray();
        Random.Shared.Shuffle(otherMeanings);
        var choices = otherMeanings.Take(3).Append(word).ToArray();
        Random.Shared.Shuffle(choices);
        return new(lesson, word, index == 0 ? null : lesson.Words[index - 1].Id,
            index + 1 == lesson.Words.Count ? null : lesson.Words[index + 1].Id,
            choices, quiz && choices.Length > 1);
    }
}