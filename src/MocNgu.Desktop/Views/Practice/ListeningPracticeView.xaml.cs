using System.Windows;
using System.Windows.Controls;
using QuizApp.Services;
using QuizApp.Models;
using QuizApp.ViewModels;

namespace QuizApp.Views;

public partial class ListeningPracticeView : UserControl
{
    private ListeningLesson? _lesson;
    private int _questionIndex;
    private int _score;
    private bool _answered;
    private bool _finished;
    private int _playRequest;
    private bool _requestedPlayback;

    public ListeningPracticeView()
    {
        InitializeComponent();
        LevelPicker.ItemsSource = Enumerable.Range(1, 6).Select(i => $"HSK {i}").ToArray();
        LevelPicker.SelectedIndex = 0;
        DataContextChanged += (_, args) =>
        {
            if (args.NewValue is not ListeningPracticeScreen screen) return;
            if (screen.Words is not { } words)
            {
                LevelPicker.Visibility = Visibility.Visible;
                PlayButton.Content = "Nghe hội thoại";
                Heading.Text = "Luyện nghe hội thoại";
                Instructions.Text = "Chọn cấp HSK và chủ đề. Nghe rồi trả lời từng câu hỏi.";
                int index = LevelPicker.Items.IndexOf(screen.Level);
                if (LevelPicker.SelectedIndex == Math.Max(index, 0)) LoadLevel();
                else LevelPicker.SelectedIndex = Math.Max(index, 0);
                return;
            }
            LevelPicker.Visibility = Visibility.Collapsed;
            var targets = words.Where(word => !string.IsNullOrWhiteSpace(word.Word) &&
                !string.IsNullOrWhiteSpace(word.Meaning)).DistinctBy(word => word.Word).Take(5).ToArray();
            if (targets.Length == 0)
            {
                LessonPicker.ItemsSource = Array.Empty<ListeningLesson>();
                _lesson = null;
                PlayButton.IsEnabled = ActionButton.IsEnabled = false;
                QuestionText.Text = "Bài này chưa có từ để luyện nghe.";
                return;
            }

            var questions = targets.Select((word, index) =>
            {
                var choices = words.Select(item => item.Meaning)
                    .Where(meaning => !string.IsNullOrWhiteSpace(meaning) && meaning != word.Meaning)
                    .Distinct().Take(3).Append(word.Meaning).ToArray();
                Random.Shared.Shuffle(choices);
                return new ListeningQuestion($"Từ thứ {index + 1} có nghĩa là gì?", choices, Array.IndexOf(choices, word.Meaning));
            }).ToArray();
            LessonPicker.ItemsSource = new[] { new ListeningLesson(screen.Title ?? "Bài luyện nghe",
                string.Join("。", targets.Select(word => word.Word)) + "。",
                string.Join(Environment.NewLine, targets.Select(word => $"{word.Word} — {word.Meaning}")), questions) };
            LessonPicker.SelectedIndex = 0;
            PlayButton.Content = "Nghe các từ";
            Heading.Text = "Luyện nghe theo bài";
            Instructions.Text = "Nghe các từ theo thứ tự rồi chọn nghĩa tương ứng.";
        };
    }

    private void OnLevelChanged(object sender, SelectionChangedEventArgs e) => LoadLevel();

    private void LoadLevel()
    {
        int level = LevelPicker.SelectedIndex + 1;
        LessonPicker.ItemsSource = ListeningCatalog.Lessons.Where(item => item.Level == level).ToArray();
        LessonPicker.SelectedIndex = 0;
    }

    private void OnLessonChanged(object sender, SelectionChangedEventArgs e)
    {
        if (LessonPicker.SelectedItem is not ListeningLesson lesson) return;
        StopPlayback();
        _lesson = lesson;
        Restart();
    }

    private void Restart()
    {
        _score = 0;
        _questionIndex = 0;
        _finished = false;
        TranscriptPanel.IsExpanded = false;
        TranscriptPanel.Visibility = Visibility.Collapsed;
        ShowQuestion();
    }

    private void ShowQuestion()
    {
        var question = _lesson!.Questions[_questionIndex];
        _answered = false;
        ProgressText.Text = $"Câu {_questionIndex + 1}/{_lesson.Questions.Length}";
        QuestionText.Text = question.Prompt;
        Answers.ItemsSource = question.Options;
        Answers.SelectedIndex = -1;
        Answers.IsEnabled = true;
        Answers.Visibility = Visibility.Visible;
        Feedback.Text = "";
        ActionButton.Content = "Kiểm tra";
        ActionButton.IsEnabled = false;
    }

    private void OnAnswerChanged(object sender, SelectionChangedEventArgs e)
    {
        if (_lesson is null) return;
        ActionButton.IsEnabled = !_answered && Answers.SelectedIndex >= 0;
    }

    private void OnAction(object sender, RoutedEventArgs e)
    {
        if (_lesson is null) return;
        if (_finished)
        {
            Restart();
            return;
        }

        if (!_answered)
        {
            if (Answers.SelectedIndex < 0) return;
            var question = _lesson.Questions[_questionIndex];
            bool correct = Answers.SelectedIndex == question.Correct;
            if (correct) _score++;
            _answered = true;
            Answers.IsEnabled = false;
            Feedback.Text = correct ? "Chính xác!" : $"Đáp án đúng: {question.Options[question.Correct]}.";
            if (question.Explanation.Length > 0) Feedback.Text += "\n" + question.Explanation;
            ActionButton.Content = _questionIndex + 1 == _lesson.Questions.Length ? "Xem kết quả" : "Câu tiếp theo";
            return;
        }

        _questionIndex++;
        if (_questionIndex < _lesson.Questions.Length)
        {
            ShowQuestion();
            return;
        }

        _finished = true;
        if (DataContext is ListeningPracticeScreen screen) screen.OnCompleted?.Invoke(_score, _lesson.Questions.Length);
        ProgressText.Text = "Kết quả";
        QuestionText.Text = $"Bạn trả lời đúng {_score}/{_lesson.Questions.Length} câu.";
        Answers.Visibility = Visibility.Collapsed;
        Feedback.Text = "Bạn có thể nghe lại và đối chiếu với lời thoại bên dưới.";
        TranscriptText.Text = _lesson.Id == null ? _lesson.Dialogue + "\n\n" + _lesson.Translation : _lesson.Translation;
        TranscriptPanel.Visibility = Visibility.Visible;
        ActionButton.Content = "Làm lại bài";
    }

    private async void OnPlay(object sender, RoutedEventArgs e)
    {
        if (_lesson is null) return;
        int request = ++_playRequest;
        _requestedPlayback = true;
        PlayButton.IsEnabled = false;
        PlaybackStatus.Text = "Đang chuẩn bị âm thanh…";
        var audio = ChineseAudioService.Instance;
        var rate = SlowAudio.IsChecked == true ? ChineseAudioService.SlowRate : audio.SelectedSpeed;
        bool started = _lesson.Id != null && audio.TryPlayReference(ListeningCatalog.AudioFile(_lesson.Id), rate);
        if (!started) started = await audio.TryPlayAsync(_lesson.Dialogue, rate: rate);
        if (request != _playRequest) return;
        PlayButton.IsEnabled = true;
        PlaybackStatus.Text = started ? "" : ChineseAudioService.Instance.IsMuted
            ? "Âm thanh đang tắt. Hãy bật loa trên thanh công cụ rồi thử lại."
            : "Không phát được âm thanh. Hãy kiểm tra kết nối mạng rồi thử lại.";
    }

    private void OnStop(object sender, RoutedEventArgs e) => StopPlayback();
    private void OnUnloaded(object sender, RoutedEventArgs e) => StopPlayback();

    private void StopPlayback()
    {
        ++_playRequest;
        if (_requestedPlayback) ChineseAudioService.Instance.Stop();
        _requestedPlayback = false;
        PlayButton.IsEnabled = true;
        PlaybackStatus.Text = "";
    }
}
