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

    [HttpGet]
    public IActionResult Audio(int lesson)
    {
        if (!ModelState.IsValid || (uint)lesson >= ListeningCatalog.Lessons.Count) return BadRequest();
        var id = ListeningCatalog.Lessons[lesson].Id;
        if (id == null) return NotFound();
        var path = ListeningCatalog.AudioFile(id);
        return System.IO.File.Exists(path) ? PhysicalFile(path, "audio/wav", enableRangeProcessing: true) : NotFound();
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
