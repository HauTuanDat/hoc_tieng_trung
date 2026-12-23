using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace MocNgu.Web;

public sealed record LessonScreen(Lesson Lesson, Word? Current, int? PreviousId, int? NextId,
    IReadOnlyList<Word> Choices, bool Quiz, bool? Correct = null);
public sealed record DashboardScreen(StudyPosition? Position, string? CurrentWord, int Streak, bool StudiedToday);

[Authorize]
public sealed class StudyController(IStudyStore store) : Controller
{
    public async Task<IActionResult> Index(CancellationToken token)
    {
        if (!TryGetUserId(out int userId)) return Challenge();
        var activity = await store.GetActivityAsync(userId, token);
        var position = ReadPosition(userId) ?? activity.LastLearned;
        string? currentWord = null;
        if (position is not null)
        {
            var lesson = await store.GetLessonAsync(userId, position.Level, position.Page, token);
            var screen = BuildScreen(lesson, position.WordId, position.Quiz);
            position = screen.Current is { } word
                ? new(lesson.Level, lesson.Page, word.Id, screen.Quiz) : null;
            currentWord = screen.Current?.Hanzi;
        }

        var today = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7));
        var days = activity.Days.ToHashSet();
        bool studiedToday = days.Contains(today);
        var day = studiedToday ? today : today.AddDays(-1);
        int streak = 0;
        while (days.Contains(day))
        {
            streak++;
            day = day.AddDays(-1);
        }
        return View(new DashboardScreen(position, currentWord, streak, studiedToday));
    }

    [HttpGet]
    public async Task<IActionResult> Lesson(int level = 1, int page = 1, int? wordId = null, bool quiz = false,
        CancellationToken token = default)
    {
        if (!ModelState.IsValid || level is < 1 or > 6) return BadRequest();
        if (!TryGetUserId(out int userId)) return Challenge();
        var lesson = await store.GetLessonAsync(userId, level, page, token);
        var screen = BuildScreen(lesson, wordId, quiz);
        if (screen.Current is { } word)
        {
            Response.Cookies.Append(PositionCookie(userId), $"{lesson.Level}.{lesson.Page}.{word.Id}.{(screen.Quiz ? 1 : 0)}",
                new CookieOptions { HttpOnly = true, Secure = Request.IsHttps, SameSite = SameSiteMode.Lax,
                    MaxAge = TimeSpan.FromDays(90), Path = Url.Content("~/") });
        }
        return View(screen);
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

    private static string PositionCookie(int userId) => $"MocNgu.StudyPosition.{userId}";

    private StudyPosition? ReadPosition(int userId)
    {
        var parts = Request.Cookies[PositionCookie(userId)]?.Split('.');
        if (parts is not { Length: 4 } ||
            !int.TryParse(parts[0], out int level) || level is < 1 or > 6 ||
            !int.TryParse(parts[1], out int page) || page < 1 ||
            !int.TryParse(parts[2], out int wordId) || wordId < 1 ||
            parts[3] is not ("0" or "1"))
            return null;
        return new(level, page, wordId, parts[3] == "1");
    }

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
