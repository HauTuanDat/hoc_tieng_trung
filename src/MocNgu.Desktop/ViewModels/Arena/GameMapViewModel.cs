using System.Windows.Input;
using QuizApp.Models;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public sealed record ArenaModeItem(string Title, string TagText, string Description, string QuizMode, bool RequiresLesson = false);
public sealed record ArenaLessonOption(string Title, VocabularyLesson? Lesson, ListeningLesson? Dialogue = null);
public sealed record ArenaSetup(string Level, string Mode, string Pet, VocabularyLesson? Lesson, bool Practice,
    int Seconds, bool ReduceEffects, int GraphicsTier = 1)
{
    internal string? DialogueTitle { get; init; }
    internal IReadOnlyList<(Question Question, string? Audio)>? Round { get; init; }
}

public sealed class ArenaHskLevelOption(string level) : ViewModelBase
{
    public string Level => level;
    private bool _selected;
    public bool IsSelected { get => _selected; set => SetProperty(ref _selected, value); }
}

public sealed class ArenaPetOption(ArenaCompanion pet) : ViewModelBase
{
    private static readonly Lazy<System.Windows.Media.Imaging.BitmapImage> Atlas = new(() =>
    {
        var bitmap = new System.Windows.Media.Imaging.BitmapImage(new Uri("pack://application:,,,/QuizApp;component/Assets/Arena/companions.png"));
        bitmap.Freeze();
        return bitmap;
    });
    public string Id => pet.Id;
    public string Name => pet.Name;
    public string Role => pet.Role;
    public System.Windows.Media.Imaging.CroppedBitmap Portrait { get; } = new(Atlas.Value,
        new System.Windows.Int32Rect(pet.X, pet.Y, pet.Width, pet.Height));
    private bool _selected;
    public bool IsSelected { get => _selected; set => SetProperty(ref _selected, value); }
}

public class GameMapViewModel : StandingsViewModel
{
    private static readonly ArenaLessonOption General = new("Tổng hợp theo cấp độ", null);
    private readonly Func<string, Task<VocabularyLesson[]>>? _loadLessons;
    private readonly Dictionary<string, VocabularyLesson[]> _lessonsByLevel = new();
    private int _lessonRequest;
    private IReadOnlyList<(Question Question, string? Audio)> _round = [];
    private readonly IReadOnlySet<string>? _recent;
    public string PlayerName { get; }
    public ArenaHskLevelOption[] AvailableHskLevels { get; } =
        Enumerable.Range(1, 6).Select(i => new ArenaHskLevelOption($"HSK {i}")).ToArray();

    public ArenaPetOption[] AvailablePets { get; } = ArenaCompanion.All.Select(pet => new ArenaPetOption(pet)).ToArray();

    public string SelectedMatchLevel { get; private set; } = "HSK 1";
    public string SelectedPetId { get; private set; } = ArenaCompanion.All[0].Id;
    public string SelectedPetDisplayName => AvailablePets.Single(p => p.Id == SelectedPetId).Name;

    public ArenaModeItem? SelectedMode { get; private set; }
    public bool IsModeModalOpen => SelectedMode != null;
    public bool CanChangeLevel => SelectedMode?.QuizMode is not ("Hsk1Food" or "ListeningToMeaning");
    public IReadOnlyList<ArenaLessonOption> LessonOptions { get; private set; } = [General];
    private ArenaLessonOption? _selectedLesson = General;
    public ArenaLessonOption? SelectedLesson
    {
        get => _selectedLesson;
        set
        {
            if (!SetProperty(ref _selectedLesson, value)) return;
            if (!_loadingLessons) PrepareRound();
            CommandManager.InvalidateRequerySuggested();
        }
    }

    private string _lessonStatus = string.Empty;
    public string LessonStatus { get => _lessonStatus; private set => SetProperty(ref _lessonStatus, value); }
    private bool _loadingLessons;
    private bool _isPractice;
    public bool IsPractice
    {
        get => _isPractice;
        set
        {
            if (!SetProperty(ref _isPractice, value)) return;
            OnPropertyChanged(nameof(StartLabel));
            OnPropertyChanged(nameof(RoundSummary));
        }
    }
    public string StartLabel => IsPractice ? "Bắt đầu tự luyện" : "Bắt đầu đấu hạng";
    public string RoundSummary => _round.Count == 0 ? "" : IsPractice
        ? $"{_round.Count} câu · Không tính hạng · Có thể ôn lại câu sai"
        : $"{_round.Count} câu · 60 giây mỗi câu · Tính điểm xếp hạng";
    private int _questionSeconds = 60;
    public int QuestionSeconds { get => _questionSeconds; set => SetProperty(ref _questionSeconds, value); }
    public int[] TimeOptions { get; } = [0, 30, 60, 90];
    public bool ReduceEffects { get; set; }
    public string[] GraphicsOptions { get; } = ["Nhẹ · 30 FPS", "Cân bằng · 60 FPS", "Cao · 60 FPS"];
    private int _graphicsTier = ArenaGraphicsPreferences.Read();
    public int GraphicsTier
    {
        get => _graphicsTier;
        set
        {
            if (value is < 0 or > 2 || !SetProperty(ref _graphicsTier, value)) return;
            ArenaGraphicsPreferences.Save(value);
            OnPropertyChanged(nameof(GraphicsDetails));
        }
    }
    public string GraphicsDetails => GraphicsTier switch
    {
        0 => "Ảnh nền nhẹ, bóng chân cố định, tắt cánh hoa bay.",
        2 => "Ảnh nền chi tiết, nhiều cánh hoa và ánh lửa phản chiếu khi ra đòn.",
        _ => "Bóng chân theo bước nhảy và cánh hoa bay nhẹ."
    };

    private bool _isPetModalOpen;
    public bool IsPetModalOpen
    {
        get => _isPetModalOpen;
        private set => SetProperty(ref _isPetModalOpen, value);
    }

    public ICommand SelectLeaderboardPeriodCommand { get; }
    public ICommand OpenModeModalCommand { get; }
    public ICommand CloseModeModalCommand { get; }
    public ICommand SelectMatchLevelCommand { get; }
    public ICommand StartArenaMatchCommand { get; }
    public ICommand AppointmentCommand { get; }
    public ICommand OpenPetModalCommand { get; }
    public ICommand ClosePetModalCommand { get; }
    public ICommand SelectPetCommand { get; }
    public ICommand BackCommand { get; }

    public GameMapViewModel(Action<string, string, string> start, Action back, User? user = null, string? initialPet = null)
        : this(setup => start(setup.Level, setup.Mode, setup.Pet), back, user, initialPet, null) { }

    public GameMapViewModel(Action<ArenaSetup> start, Action back, User? user, string? initialPet,
        Func<string, Task<VocabularyLesson[]>>? loadLessons, IReadOnlySet<string>? recent = null)
    {
        _loadLessons = loadLessons;
        _recent = recent;
        PlayerName = user?.FullName ?? "Người học";
        SelectLevel(AvailableHskLevels.FirstOrDefault(x => x.Level == user?.CurrentLevel) ?? AvailableHskLevels[0]);
        SelectPet(AvailablePets.FirstOrDefault(p => p.Id == initialPet) ?? AvailablePets[0]);

        BackCommand = new RelayCommand(back);
        AppointmentCommand = new RelayCommand(() => start(new ArenaSetup("HSK 2", AppointmentChallenge.Mode,
            SelectedPetId, null, true, 0, ReduceEffects, GraphicsTier)));
        SelectLeaderboardPeriodCommand = new RelayCommand(value => SelectedLeaderboardPeriod = value as string ?? "Tuần này");
        SelectMatchLevelCommand = new RelayCommand(value =>
        {
            if (value is ArenaHskLevelOption item && item.Level != SelectedMatchLevel && CanChangeLevel)
            {
                SelectLevel(item);
                _ = LoadLessonsAsync();
            }
        });
        OpenModeModalCommand = new RelayCommand(value => OpenMode(value as string));
        CloseModeModalCommand = new RelayCommand(() => SetMode(null));
        OpenPetModalCommand = new RelayCommand(() => IsPetModalOpen = true);
        ClosePetModalCommand = new RelayCommand(() => IsPetModalOpen = false);
        SelectPetCommand = new RelayCommand(value =>
        {
            if (value is ArenaPetOption pet)
            {
                SelectPet(pet);
                IsPetModalOpen = false;
            }
        });
        StartArenaMatchCommand = new RelayCommand(() =>
        {
            if (!CanStart() || SelectedMode is not { } mode) return;
            var setup = new ArenaSetup(SelectedMatchLevel, mode.QuizMode, SelectedPetId, SelectedLesson?.Lesson,
                IsPractice, IsPractice && TimeOptions.Contains(QuestionSeconds) ? QuestionSeconds : 60, ReduceEffects, GraphicsTier)
            {
                Round = _round.Count == 0 ? null : _round,
                DialogueTitle = SelectedLesson?.Dialogue?.Title
            };
            SetMode(null);
            start(setup);
        }, CanStart);
    }

    private void OpenMode(string? key)
    {
        ArenaModeItem? mode = key switch
        {
            "mixed" => new("Thử thách tổng hợp", "TỐI ĐA 5 DẠNG CÂU", "Luân phiên nhận mặt chữ, tìm nghĩa, đọc và chọn Pinyin, điền từ vào câu. Không cần bật âm thanh.", "Mixed"),
            "cloze" => new("Điền từ vào câu", "NGỮ CẢNH", "Dựa vào nghĩa tiếng Việt để điền chữ Hán còn thiếu trong câu mẫu.", "Cloze"),
            "reading" => new("Chọn Pinyin", "CÁCH ĐỌC", "Nhìn chữ Hán và chọn cách đọc đúng dấu thanh.", "HanziToPinyin"),
            "quick" => new("Nhận diện chữ Hán", "CHỮ HÁN", "Nhìn chữ Hán và chọn nghĩa tiếng Việt.", "HanziToMeaning"),
            "tournament" => new("Tìm chữ Hán", "TỪ VỰNG", "Chọn chữ Hán phù hợp với nghĩa tiếng Việt.", "MeaningToHanzi"),
            "food" => new ArenaModeItem("Món ăn và đồ uống", "HSK 1 · TỐI ĐA 10 CÂU", "Chọn nghĩa của từ trong bài Món ăn và đồ uống.", "Hsk1Food", true),
            "lesson" => new("Đấu theo bài học", "TỪ VỰNG THEO BÀI", "Chọn một bài để làm tối đa 10 câu khác nhau.", "HanziToMeaning", true),
            "dialogue" => new("Nghe hội thoại HSK", "HSK 1–6 · 2 CÂU MỖI BÀI", "Chọn chủ đề, nghe hai người nói rồi trả lời từng câu. Nhấn phím cách để nghe lại.", "Dialogue", true),
            "listening" => new("Nghe và chọn nghĩa", "NGHE HIỂU", "Nghe bản thu HSK 1 rồi chọn nghĩa tiếng Việt. Nhấn phím cách để nghe lại.", "ListeningToMeaning", true),
            "special" => new("Đọc Pinyin", "PHIÊN ÂM", "Đọc phiên âm và chọn nghĩa tiếng Việt.", "PinyinToMeaning"),
            _ => null
        };
        if (mode is null) return;
        if (key is "food" or "listening") SelectLevel(AvailableHskLevels[0]);
        IsPractice = key is "dialogue" or "lesson" or "listening" or "mixed" or "cloze" or "reading";
        SetMode(mode);
        _ = LoadLessonsAsync();
    }

    private bool CanStart() => SelectedMode is { } mode && !_loadingLessons &&
        (!mode.RequiresLesson || SelectedLesson?.Lesson != null || SelectedLesson?.Dialogue != null) &&
        (_round.Count > 0 || (_loadLessons == null && mode.QuizMode != "Dialogue"));

    private void PrepareRound()
    {
        _round = [];
        if (SelectedLesson?.Dialogue is { Id: not null } dialogue)
        {
            string file = ListeningCatalog.AudioFile(dialogue.Id);
            if (System.IO.File.Exists(file))
                _round = dialogue.Questions.Select(q => (new Question
                {
                    Prompt = q.Prompt, Explanation = q.Explanation, QuestionText = "Nghe và chọn đáp án đúng",
                    OptionA = q.Options[0], OptionB = q.Options[1], OptionC = q.Options[2], OptionD = q.Options[3],
                    CorrectAnswer = "ABCD"[q.Correct].ToString()
                }, (string?)file)).ToArray();
            LessonStatus = _round.Count > 0 ? "" : "Thiếu tệp âm thanh cho bài này.";
        }
        else if (SelectedMode is { } mode && SelectedLesson is { } option &&
            _lessonsByLevel.TryGetValue(SelectedMatchLevel, out var lessons))
        {
            var source = option.Lesson ?? new VocabularyLesson(General.Title, lessons.SelectMany(l => l.Words).ToArray());
            _round = PetBattleLessonQuestions.Create(source, mode.QuizMode, option.Lesson == null ? 20 : 10, _recent);
            LessonStatus = _round.Count > 0 ? "" : mode.QuizMode == "Cloze"
                ? "Bài này chưa đủ câu mẫu. Hãy chọn bài khác hoặc thử chế độ tổng hợp."
                : "Chưa đủ đáp án khác nhau. Hãy chọn bài hoặc cấp độ khác.";
        }
        OnPropertyChanged(nameof(RoundSummary));
    }

    private async Task LoadLessonsAsync()
    {
        if (SelectedMode is not { } mode) return;
        int request = ++_lessonRequest;
        if (mode.QuizMode == "Dialogue")
        {
            _loadingLessons = true;
            LessonOptions = ListeningCatalog.Lessons
                .Where(l => l.Id != null && $"HSK {l.Level}" == SelectedMatchLevel)
                .Select(l => new ArenaLessonOption(l.Title, null, l)).ToArray();
            OnPropertyChanged(nameof(LessonOptions));
            SelectedLesson = LessonOptions.FirstOrDefault();
            _loadingLessons = false;
            PrepareRound();
            CommandManager.InvalidateRequerySuggested();
            return;
        }
        _loadingLessons = _loadLessons != null;
        _round = [];
        OnPropertyChanged(nameof(RoundSummary));
        LessonOptions = mode.RequiresLesson ? [] : [General];
        OnPropertyChanged(nameof(LessonOptions));
        SelectedLesson = LessonOptions.FirstOrDefault();
        LessonStatus = _loadingLessons ? "Đang tải bài học…" : string.Empty;
        CommandManager.InvalidateRequerySuggested();
        if (_loadLessons is null) return;
        try
        {
            string level = SelectedMatchLevel;
            if (!_lessonsByLevel.TryGetValue(level, out var lessons))
                _lessonsByLevel[level] = lessons = await _loadLessons(level);
            if (request != _lessonRequest) return;
            IEnumerable<VocabularyLesson> available = lessons.Where(lesson => lesson.Words.Length >= 4);
            if (mode.QuizMode == "Hsk1Food") available = available.Where(PetBattleFoodQuestions.IsFoodLesson);
            if (mode.QuizMode == "ListeningToMeaning")
                available = available.Where(lesson => lesson.Words.Any(word => PetBattleLessonQuestions.ListeningAudio(word) != null));
            var options = available.Select(lesson => new ArenaLessonOption(lesson.Title, lesson));
            LessonOptions = mode.RequiresLesson ? options.ToArray() : [General, .. options];
            LessonStatus = LessonOptions.Count == 0 ? "Chưa có bài phù hợp ở cấp độ này." : string.Empty;
        }
        catch (Exception error)
        {
            if (request != _lessonRequest) return;
            System.Diagnostics.Debug.WriteLine(error);
            LessonOptions = [];
            LessonStatus = "Chưa tải được bài học. Hãy đóng cửa sổ này và thử lại.";
        }
        OnPropertyChanged(nameof(LessonOptions));
        SelectedLesson = LessonOptions.FirstOrDefault();
        _loadingLessons = false;
        PrepareRound();
        CommandManager.InvalidateRequerySuggested();
    }

    private void SelectLevel(ArenaHskLevelOption item)
    {
        foreach (var option in AvailableHskLevels) option.IsSelected = option == item;
        SelectedMatchLevel = item.Level;
        OnPropertyChanged(nameof(SelectedMatchLevel));
    }

    private void SelectPet(ArenaPetOption pet)
    {
        foreach (var option in AvailablePets) option.IsSelected = option == pet;
        SelectedPetId = pet.Id;
        OnPropertyChanged(nameof(SelectedPetId));
        OnPropertyChanged(nameof(SelectedPetDisplayName));
    }

    private void SetMode(ArenaModeItem? mode)
    {
        SelectedMode = mode;
        if (mode is null) _lessonRequest++;
        OnPropertyChanged(nameof(SelectedMode));
        OnPropertyChanged(nameof(IsModeModalOpen));
        OnPropertyChanged(nameof(CanChangeLevel));
    }
}
