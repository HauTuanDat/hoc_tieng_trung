using System.Windows.Input;
using QuizApp.Models;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public sealed record SectionLink(string Label, ICommand Open);

public partial class MainViewModel
{
    public ICommand NavigateToReviewCommand { get; }
    public bool SidebarHidden => !IsSidebarVisible;
    private string StudyLevel => Hsk30Catalog.StudyLevel(_lastStudyLevel ?? CurrentUser?.CurrentLevel ?? "HSK 1");
    public int DueCount { get; private set; }
    public bool HasDue => DueCount > 0;
    private string _reviewLevel = "HSK 1";
    private string _quizSection = "GameMap";

    public string ActiveSection => ActiveViewName switch
    {
        "StudyRoute" or "Lessons" => "Courses",
        "VocabStudy" or "Speaking" or "Listening" or "Handwriting" or "Typing" or "SentenceScramble"
            or "Reading" or "Fill" or "Match" or "ListenWords" or "ListenSentences" => "PracticeCenter",
        "Dictionary" or "VocabList" or "LearnedVocab" or "Favorites" => "Notebook",
        "Statistics" => "Settings",
        "ReviewWords" => "Review",
        "Quiz" or "Result" => _quizSection,
        _ => ActiveViewName
    };

    private static SectionLink Link(string label, Action open) => new(label, new RelayCommand(open));
    private SectionLink PracticeHome => Link("← Luyện tập", NavigateToPracticeCenter);
    public SectionLink[] SectionLinks => ActiveViewName switch
    {
        "Courses" or "StudyRoute" or "Lessons" when CurrentViewModel is CourseSelectionViewModel or DashboardViewModel or LessonsViewModel =>
            [Link("Chọn khóa", NavigateToCourseSelection), Link("Lộ trình HSK", NavigateToStudyRoute),
             Link("Bài học", () => NavigateToLessons(StudyLevel))],
        "Dictionary" or "VocabList" or "LearnedVocab" or "Favorites" =>
            [Link("Tra từ", () => NavigateToDictionary()), Link("Danh sách và thêm từ", () => NavigateToVocabList()),
             Link("Đã học", () => NavigateToLearnedVocab(StudyLevel)), Link("Yêu thích", () => OpenCards(StudyLevel, true))],
        "Settings" or "Statistics" => [Link("Hồ sơ và cài đặt", NavigateToProfileSettings), Link("Thống kê và thành tích", NavigateToStatistics)],
        "VocabStudy" or "Match" => [PracticeHome, Link("Thẻ từ", () => NavigateToVocabStudy(StudyLevel)),
            Link("Chọn nghĩa", () => StartHskQuiz((CurrentViewModel as VocabularyReviewViewModel)?.CurrentLevel ?? StudyLevel, "HanziToMeaning")), Link("Ghép từ", () => OpenDrill("Match"))],
        "SentenceScramble" or "Fill" => [PracticeHome, Link("Sắp xếp câu", () => NavigateToSentenceScramble(StudyLevel)),
            Link("Điền từ", () => OpenDrill("Fill"))],
        "Listening" or "ListenWords" or "ListenSentences" => [PracticeHome, Link("Nghe từ", () => OpenDrill("ListenWords")),
            Link("Nghe câu", () => OpenDrill("ListenSentences")), Link("Hội thoại", NavigateToListeningPractice)],
        "Handwriting" or "Typing" => [PracticeHome, Link("Viết theo nét", () => NavigateToHandwritingPractice(StudyLevel)),
            Link("Luyện gõ", () => NavigateToTypingPractice(StudyLevel))],
        "Speaking" or "Reading" => [PracticeHome],
        "ReviewWords" => [Link("← Ôn tập", () => ShowReview(_reviewLevel))],
        _ => []
    };

    private void RefreshDue()
    {
        DueCount = ReviewViewModel.CountDue(CurrentUser?.Id, DateOnly.FromDateTime(DateTime.Today));
        OnPropertyChanged(nameof(DueCount));
        OnPropertyChanged(nameof(HasDue));
    }

    private void OpenReview()
    {
        RefreshDue();
        // Only the two guided HSK 1 units currently schedule calendar reviews.
        ShowReview(HasDue ? "HSK 1" : StudyLevel);
    }

    private void ShowReview(string level)
    {
        var vm = new ReviewViewModel(_hskService, CurrentUser?.Id, level, ShowReview,
            (row, cards) =>
            {
                var session = new FamilyLessonViewModel(row, CurrentUser?.Id, _hskService,
                    () => ShowReview(level), () => NavigateToLessons(level, row.Number), true, _studyEvents)
                    { ProgressSaved = RefreshDue, BackLabel = "← Ôn tập" };
                if (cards != null) session.ReviewCards(cards);
                CurrentViewModel = session;
                ActiveViewName = "Review";
                CurrentTopicTitle = row.Title;
            },
            (row, indices) =>
            {
                var drill = new DrillViewModel("Ôn từ còn yếu", AnswerRecorder("Vocabulary"));
                drill.LoadWords(row.Words, indices, CurrentUser?.Id);
                CurrentViewModel = drill;
                _reviewLevel = level;
                ActiveViewName = "ReviewWords";
                CurrentTopicTitle = drill.Title;
            });
        CurrentViewModel = vm;
        ActiveViewName = "Review";
        CurrentTopicTitle = "Ôn tập";
        _ = vm.LoadAsync();
    }

    private void OpenDrill(string kind)
    {
        var level = (CurrentViewModel as VocabularyReviewViewModel)?.CurrentLevel ?? StudyLevel;
        var (title, skill) = kind switch
        {
            "Reading" => ("Đọc hiểu · HSK 1", "Reading"),
            "Fill" => ("Điền từ · HSK 1", "Sentence"),
            "ListenWords" => ("Nghe từ · " + level, "Listening"),
            "ListenSentences" => ("Nghe câu · HSK 1", "Listening"),
            _ => ("Ghép từ với nghĩa · " + level, "Vocabulary")
        };
        var vm = new DrillViewModel(title, AnswerRecorder(skill));
        CurrentViewModel = vm;
        ActiveViewName = kind;
        CurrentTopicTitle = title;
        _ = vm.LoadAsync(kind, _hskService, level);
    }
}
