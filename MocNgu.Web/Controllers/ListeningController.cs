using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuizApp.Models;

namespace MocNgu.Web;

public sealed record ListeningScreen(int Selected, ListeningLesson Lesson, int[]? Answers = null);

[Authorize]
public sealed class ListeningController : Controller
{
    [HttpGet]
    public IActionResult Index(int lesson = 0)
    {
        if (!ModelState.IsValid || lesson < 0 || lesson >= ListeningCatalog.Lessons.Count) return BadRequest();
        return View(new ListeningScreen(lesson, ListeningCatalog.Lessons[lesson]));
    }

    [HttpPost]
    public IActionResult Check(int lesson, int[] answers)
    {
        if (!ModelState.IsValid || lesson < 0 || lesson >= ListeningCatalog.Lessons.Count) return BadRequest();
        var current = ListeningCatalog.Lessons[lesson];
        if (answers.Length != current.Questions.Length) return BadRequest();
        if (current.Questions.Where((question, index) => answers[index] < 0 || answers[index] >= question.Options.Length).Any())
            return BadRequest();
        return View(nameof(Index), new ListeningScreen(lesson, current, answers));
    }
}