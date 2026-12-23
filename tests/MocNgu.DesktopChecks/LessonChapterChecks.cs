using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using QuizApp.Models;
using QuizApp.Services;
using QuizApp.ViewModels;
using QuizApp.Views;

internal static class LessonChapterChecks
{
    internal static void Run(string level, VocabularyLesson unit, LessonApplication task, string root, Action<bool, string> check)
    {
        var today = DateOnly.FromDateTime(DateTime.Today);
        var row = new LessonRow(1, unit.Title, unit.Words, 0) { Application = task };
        string path = GuidedLessonSession.PathFor(Path.Combine(root, level), unit.Words);
        string chapters = Path.ChangeExtension(path, ".family.json");
        FamilyLessonViewModel Open(bool review = false) => new(row, null!, () => { }, () => { }, review, path);
        void Verify(bool passed, string label) => check(passed, $"{level} {label}");

        var vm = Open();
        Verify(FamilyLessonContent.UsesChapters(level) && unit.Title.EndsWith(task.Title)
            && vm.ChapterSteps.Length == (unit.Words.Length + 4) / 5, "uses the shared chapter screen and task title");
        vm.ContinueCommand.Execute(null);
        var resumed = Open();
        Verify(vm.Word == resumed.Word && vm.Section == resumed.Section && vm.Prompt == resumed.Prompt, "resumes the learning card");
        while (vm.IsLearn) vm.ContinueCommand.Execute(null);
        if (vm.IsListening) vm.ShowTextCommand.Execute(null);
        var wrong = vm.AnswerOptions.First(item => item.Text != vm.Word!.Meaning.Trim()).Text;
        vm.AnswerCommand.Execute(wrong);
        vm = Open();
        Verify(vm.AnswerIsWrong && vm.AnswerOptions.Count(item => item.IsCorrect) == 1
            && vm.AnswerOptions.Single(item => item.IsWrong).Text == wrong, "restores the marked vocabulary answer");
        int summaries = 0;
        for (int turn = 0; turn < 120 && !vm.IsSituation; turn++)
        {
            if (vm.IsRecall && !vm.HasAnswer)
            {
                if (vm.IsListening) vm.ShowTextCommand.Execute(null);
                vm.AnswerCommand.Execute(vm.Word!.Meaning.Trim());
            }
            if (vm.IsSpeech) vm.DeferSpeechCommand.Execute(null);
            else
            {
                if (vm.IsChapterSummary) summaries++;
                vm.ContinueCommand.Execute(null);
            }
        }
        Verify(vm.IsSituationQuestion && summaries == vm.ChapterSteps.Length && Open().IsSituationQuestion,
            "finishing each chapter opens and saves the final situation for a new learner");

        // A learner upgrading after the old final vocabulary test goes straight to the situation.
        var old = GuidedLessonSession.Create(unit.Words.Length);
        old.Current = -1;
        old.Exercise = LessonExercise.Finished;
        old.Save(path);
        File.Delete(chapters);
        vm = Open();
        Verify(vm.IsSituationQuestion && !vm.IsLessonSummary && !vm.ShowTranslationButton, "resumes the pending situation without revealing its translation");
        if (task.ListenFirst)
        {
            Verify(!vm.CanAnswer && !vm.ShowSituationText, "listening starts with audio or an explicit transcript hint");
            vm.TranscriptCommand.Execute(null);
        }
        vm.AnswerCommand.Execute(task.Choices.First(value => value != task.Correct));
        vm = Open();
        Verify(vm.AnswerIsWrong && vm.AnswerDetails == task.Explanation && vm.AnswerOptions.Single(item => item.IsCorrect).Text == task.Correct,
            "restores the situation answer and Vietnamese explanation");
        vm.TranslationCommand.Execute(null);
        Verify(vm.ShowTranslation && vm.SituationVietnamese == task.ContextVietnamese, "reveals the translation after answering");
        vm.ContinueCommand.Execute(null);
        Verify(vm.IsWriting && !vm.CompareResponseCommand.CanExecute(null), "requires a response before comparing");
        vm.Response = task.Example;
        vm.Deactivate();
        vm = Open();
        Verify(vm.IsWriting && vm.Response == task.Example && !vm.FinishResponseCommand.CanExecute(null), "resumes the writing draft");
        vm.CompareResponseCommand.Execute(null);
        vm.FinishResponseCommand.Execute(null);
        Verify(Open().IsLessonSummary, "finishes only after self-check and persists completion");

        var saved = FamilyLessonSession.Load(chapters, path, unit.Words, today);
        Verify(saved.ApplicationReview.Due == today.AddDays(1) && saved.NextReview(today.AddDays(1))?.Exercise == FamilyExercise.ApplicationReview,
            "schedules a new situation for the following day");
        saved.ApplicationReview.Due = today;
        GuidedLessonSession.WriteSaved(chapters, saved);
        vm = Open(review: true);
        Verify(vm.SituationText == task.Review.Context && vm.SituationText != task.Context, "reviews the same skill with a different situation");
        if (task.ListenFirst) vm.TranscriptCommand.Execute(null);
        vm.AnswerCommand.Execute(task.Review.Correct);
        vm.ContinueCommand.Execute(null);
        Verify(FamilyLessonSession.Load(chapters, path, unit.Words, today).ApplicationReview.Due == today.AddDays(3),
            "schedules the next successful review in three days");
        foreach (bool correct in new[] { true, false })
        {
            saved = FamilyLessonSession.Load(chapters, path, unit.Words, today);
            saved.ApplicationReview.Due = today;
            GuidedLessonSession.WriteSaved(chapters, saved);
            vm = Open(review: true);
            if (task.ListenFirst) vm.TranscriptCommand.Execute(null);
            vm.AnswerCommand.Execute(correct ? task.Review.Correct : task.Review.Choices.First(choice => choice != task.Review.Correct));
            vm.ContinueCommand.Execute(null);
            int days = correct ? 7 : 1;
            Verify(FamilyLessonSession.Load(chapters, path, unit.Words, today).ApplicationReview.Due == today.AddDays(days),
                $"review after {(correct ? "success" : "error")} is due in {days} days");
        }
        File.Delete(chapters);
        old.ApplicationCompleted = true;
        old.Save(path);
        Verify(Open().IsLessonSummary, "preserves a previously completed pilot");
    }

    internal static void CheckView()
    {
        Exception? failure = null;
        var thread = new Thread(() =>
        {
            try
            {
                var app = new QuizApp.App();
                app.InitializeComponent();
                foreach (string level in new[] { "HSK 2", "HSK 3", "HSK 4" })
                {
                    var task = LessonApplication.For(level, 1)!;
                    var row = new LessonRow(1, task.Title, [], 0) { Application = task };
                    var vm = new FamilyLessonViewModel(row, null, null!, () => { }, () => { }, false);
                    var view = new FamilyLessonView { DataContext = vm };
                    using var surface = new System.Windows.Interop.HwndSource(new System.Windows.Interop.HwndSourceParameters("Lesson layout check")
                        { Width = 1000, Height = 820, WindowStyle = 0 });
                    surface.RootVisual = view;
                    void Layout()
                    {
                        view.Dispatcher.Invoke(() => { }, System.Windows.Threading.DispatcherPriority.ApplicationIdle);
                        view.Measure(new Size(1000, 820));
                        view.Arrange(new Rect(0, 0, 1000, 820));
                        view.UpdateLayout();
                    }
                    Layout();
                    if (task.ListenFirst)
                    {
                        vm.TranscriptCommand.Execute(null);
                        Layout();
                    }
                    var choices = Descendants(view).OfType<Button>().Where(b => b.Command == vm.AnswerCommand).ToArray();
                    if (choices.Length != task.Choices.Length)
                    {
                        var items = Descendants(view).OfType<ItemsControl>().Select(i => $"{i.Items.Count} items ({i.Visibility}, {i.ActualWidth})");
                        var buttons = Descendants(view).OfType<Button>().Select(b => $"{b.CommandParameter ?? b.Content} ({b.Command?.GetType().Name})");
                        throw new InvalidOperationException($"{level} rendered {choices.Length}/{task.Choices.Length} answer buttons. VM {vm.Prompt}, {vm.AnswerOptions.Count}. Items {string.Join(", ", items)}. Buttons {string.Join(", ", buttons)}");
                    }
                    var button = choices.First(b => !Equals(b.CommandParameter, task.Correct));
                    button.Command.Execute(button.CommandParameter);
                    Layout();
                    if (!Descendants(view).OfType<TextBlock>().Any(t => t.Text == task.Explanation && t.ActualWidth > 0))
                        throw new InvalidOperationException($"{level} missing feedback");
                    Console.WriteLine($"PASS {level} WPF question, choice buttons and feedback layout");
                }
            }
            catch (Exception ex) { failure = ex; }
        });
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
        thread.Join();
        if (failure is not null) throw new InvalidOperationException("Lesson view check failed", failure);
    }

    private static IEnumerable<DependencyObject> Descendants(DependencyObject parent)
    {
        for (int i = 0; i < VisualTreeHelper.GetChildrenCount(parent); i++)
        {
            var child = VisualTreeHelper.GetChild(parent, i);
            yield return child;
            foreach (var item in Descendants(child)) yield return item;
        }
    }
}
