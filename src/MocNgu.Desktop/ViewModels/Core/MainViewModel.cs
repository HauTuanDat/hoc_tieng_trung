using System.Windows.Input;
using QuizApp.Models;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public partial class MainViewModel : ViewModelBase
{
    private readonly IDatabaseService _databaseService;
    private IHskService _hskService;
    private LearningProgressStore? _studyEvents;
    private readonly IDictionaryApiService _dictionaryApiService;

    private ViewModelBase? _currentViewModel;
    private string _activeViewName = "Dashboard";
    private string _currentTopicTitle = "Mộc Ngữ • Học tiếng Trung";
    private string _globalSearchQuery = string.Empty;

    private User? _currentUser;
    private ChatViewModel? _chat;
    private string? _lastStudyLevel;
    private bool _isLoggedIn = false;
    private bool _isSidebarVisible = true;

    public MainViewModel()
    {
        _databaseService = new SqlServerDatabaseService();
        _hskService = new HskService(_databaseService);
        _dictionaryApiService = new DictionaryApiService(_databaseService);

        RetrySyncCommand = new RelayCommand(async () => { if (_sync != null) await _sync.FlushAsync(); });
        NavigateToReviewCommand = new RelayCommand(OpenReview);
        // Navigation Commands
        NavigateToDashboardCommand = new RelayCommand(NavigateToDashboard);
        NavigateToStudyRouteCommand = new RelayCommand(NavigateToStudyRoute);
        NavigateToLessonsCommand = new RelayCommand(value => NavigateToLessons(value as string ?? StudyLevel));
        NavigateToCoursesCommand = new RelayCommand(NavigateToCourseSelection);
        NavigateToPracticeCenterCommand = new RelayCommand(NavigateToPracticeCenter);
        NavigateToGameMapCommand = new RelayCommand(NavigateToGameMap);
        NavigateToChatCommand = new RelayCommand(NavigateToChat);
        NavigateToVocabListCommand = new RelayCommand(() => NavigateToVocabList("ALL"));
        NavigateToDictionaryCommand = new RelayCommand(param =>
        {
            string q = param as string ?? GlobalSearchQuery;
            NavigateToDictionary(q);
        });
        NavigateToLearnedVocabCommand = new RelayCommand(() => NavigateToLearnedVocab(StudyLevel));
        NavigateToStatisticsCommand = new RelayCommand(NavigateToStatistics);
        NavigateToProfileSettingsCommand = new RelayCommand(NavigateToProfileSettings);

        // Sub-skill commands
        NavigateToListeningCommand = new RelayCommand(NavigateToListeningPractice);
        NavigateToHandwritingCommand = new RelayCommand(() => NavigateToHandwritingPractice());
        NavigateToSpeakingCommand = new RelayCommand(NavigateToSpeakingPractice);
        NavigateToVocabStudyCommand = new RelayCommand(param =>
        {
            string lvl = param as string ?? "HSK 1";
            NavigateToVocabStudy(lvl);
        });
        NavigateToQuizCommand = new RelayCommand(param =>
        {
            string lvl = param as string ?? "HSK 1";
            StartHskQuiz(lvl, "MeaningToHanzi");
        });
        NavigateToSentenceScrambleCommand = new RelayCommand(param =>
        {
            string level = param as string ?? "HSK 1";
            NavigateToSentenceScramble(level);
        });
        NavigateToTypingCommand = new RelayCommand(param =>
        {
            string lvl = param as string ?? "HSK 1";
            NavigateToTypingPractice(lvl);
        });
        NavigateToManageQuestionsCommand = new RelayCommand(NavigateToQuestionManagement);

        // App-wide actions
        GlobalSearchCommand = new RelayCommand(() =>
        {
            if (!string.IsNullOrWhiteSpace(GlobalSearchQuery))
            {
                NavigateToDictionary(GlobalSearchQuery);
            }
        });
        LogoutCommand = new RelayCommand(Logout);
        ToggleSoundCommand = new RelayCommand(() => IsSoundMuted = !IsSoundMuted);
        ToggleSidebarCommand = new RelayCommand(() => IsSidebarVisible = !IsSidebarVisible);

        // Start at Login View
        NavigateToLogin();
    }

    public ViewModelBase? CurrentViewModel
    {
        get => _currentViewModel;
        private set
        {
            if (!ReferenceEquals(_currentViewModel, value))
            {
                (_currentViewModel as SpeakingPracticeViewModel)?.Deactivate();
                (_currentViewModel as QuizViewModel)?.Deactivate();
                (_currentViewModel as DashboardViewModel)?.StopAudio();
                (_currentViewModel as DrillViewModel)?.StopAudio();
                (_currentViewModel as LessonVocabularyViewModel)?.StopAudio();
                (_currentViewModel as GuidedLessonViewModel)?.StopAudio();
                (_currentViewModel as PetBattleArenaViewModel)?.Deactivate();
                (_currentViewModel as FamilyLessonViewModel)?.Deactivate();
                (_currentViewModel as VocabularyReviewViewModel)?.StopAudio();
                if (IsLoggedIn && _currentViewModel is VocabStudyViewModel study)
                    _lastStudyLevel = study.CurrentLevel;
            }

            if (SetProperty(ref _currentViewModel, value))
            {
                OnPropertyChanged(nameof(SectionLinks));
                OnPropertyChanged(nameof(IsOnLoginView));
                OnPropertyChanged(nameof(IsOnQuizView));
                OnPropertyChanged(nameof(IsOnDashboard));
            }
        }
    }

    public string ActiveViewName
    {
        get => _activeViewName;
        private set
        {
            SetProperty(ref _activeViewName, value);
            OnPropertyChanged(nameof(ActiveSection));
            OnPropertyChanged(nameof(SectionLinks));
        }
    }

    public string CurrentTopicTitle
    {
        get => _currentTopicTitle;
        private set => SetProperty(ref _currentTopicTitle, value);
    }

    public string GlobalSearchQuery
    {
        get => _globalSearchQuery;
        set
        {
            if (SetProperty(ref _globalSearchQuery, value) && CurrentViewModel is PracticeCenterViewModel practice)
                practice.SearchQuery = value;
        }
    }

    public User? CurrentUser
    {
        get => _currentUser;
        private set
        {
            if (SetProperty(ref _currentUser, value))
            {
                OnPropertyChanged(nameof(UserDisplayName));
            }
        }
    }

    public string UserDisplayName => CurrentUser?.FullName ?? "Khách";

    public bool IsLoggedIn
    {
        get => _isLoggedIn;
        private set => SetProperty(ref _isLoggedIn, value);
    }

    public bool IsOnLoginView => CurrentViewModel is LoginViewModel;
    public bool IsOnQuizView => CurrentViewModel is QuizViewModel;
    public bool IsOnDashboard => CurrentViewModel is DashboardViewModel;

    private bool _isSoundMuted;
    public bool IsSoundMuted
    {
        get => _isSoundMuted;
        set
        {
            if (SetProperty(ref _isSoundMuted, value))
            {
                SoundService.Instance.IsMuted = value;
                (CurrentViewModel as SpeakingPracticeViewModel)?.SetSoundMuted(value);
                (CurrentViewModel as FamilyLessonViewModel)?.SetSoundMuted(value);
                if (CurrentViewModel is ProfileSettingsViewModel settings)
                    settings.IsSoundEnabled = !value;
                OnPropertyChanged(nameof(SoundToggleIcon));
                OnPropertyChanged(nameof(SoundToggleTooltip));
            }
        }
    }

    public string SoundToggleIcon => IsSoundMuted ? "🔇" : "🔊";
    public string SoundToggleTooltip => IsSoundMuted ? "Âm thanh: Đang tắt" : "Âm thanh: Đang bật";

    public bool IsSidebarVisible
    {
        get => _isSidebarVisible;
        set
        {
            if (SetProperty(ref _isSidebarVisible, value))
            {
                OnPropertyChanged(nameof(SidebarToggleTooltip));
                OnPropertyChanged(nameof(SidebarHidden));
            }
        }
    }

    public string SidebarToggleTooltip => IsSidebarVisible ? "Thu gọn thanh bên (Ctrl+B)" : "Mở rộng thanh bên (Ctrl+B)";
    public ICommand ToggleSidebarCommand { get; }
    public ICommand NavigateToDashboardCommand { get; }
    public ICommand NavigateToStudyRouteCommand { get; }
    public ICommand NavigateToLessonsCommand { get; }
    public ICommand NavigateToCoursesCommand { get; }
    public ICommand NavigateToPracticeCenterCommand { get; }
    public ICommand NavigateToGameMapCommand { get; }
    public ICommand NavigateToChatCommand { get; }
    public ICommand NavigateToVocabListCommand { get; }
    public ICommand NavigateToDictionaryCommand { get; }
    public ICommand NavigateToLearnedVocabCommand { get; }
    public ICommand NavigateToStatisticsCommand { get; }
    public ICommand NavigateToProfileSettingsCommand { get; }
    public ICommand NavigateToListeningCommand { get; }
    public ICommand NavigateToHandwritingCommand { get; }
    public ICommand NavigateToSpeakingCommand { get; }
    public ICommand NavigateToVocabStudyCommand { get; }
    public ICommand NavigateToQuizCommand { get; }
    public ICommand NavigateToSentenceScrambleCommand { get; }
    public ICommand NavigateToTypingCommand { get; }
    public ICommand NavigateToManageQuestionsCommand { get; }
    public ICommand GlobalSearchCommand { get; }
    public ICommand LogoutCommand { get; }
    public ICommand ToggleSoundCommand { get; }

    public void NavigateToLogin()
    {
        _chat?.ResetConversation();
        _chat = null;
        IsLoggedIn = false;
        ActiveViewName = "Login";
        CurrentTopicTitle = "Đăng nhập • Mộc Ngữ";
        CurrentViewModel = new LoginViewModel(_databaseService, OnLoginSuccess);
    }

    private void NavigateToDatabaseSettings()
    {
        CurrentViewModel = new DatabaseSettingsViewModel(_databaseService, changed =>
        {
            if (changed)
                Logout();
            else
                NavigateToProfileSettings();
        });
        ActiveViewName = "DatabaseSettings";
        CurrentTopicTitle = "Cấu hình máy chủ CSDL • Mộc Ngữ";
    }

    private AccountSync? _sync;
    public ICommand RetrySyncCommand { get; }
    public string SyncStatus { get; private set; } = "";
    private void ShowSync(string text)
    {
        SyncStatus = text;
        OnPropertyChanged(nameof(SyncStatus));
    }

    private async Task OnLoginSuccess(User user)
    {
        var login = CurrentViewModel;
        AccountSync sync;
        try { sync = await AccountSync.ConnectAsync(_databaseService, user.Id); }
        catch (Exception ex)
        {
            System.Diagnostics.Debug.WriteLine(ex);
            throw new InvalidOperationException("Đã xác thực tài khoản nhưng chưa đồng bộ được hồ sơ. Hãy thử đăng nhập lại.", ex);
        }
        if (!ReferenceEquals(login, CurrentViewModel)) return;
        _sync = sync;
        _sync.Changed += ShowSync;
        ShowSync(sync.Status);
        string? savedLevel = new NotebookStore(user.Id).Load<string>("last-course").FirstOrDefault();
        _lastStudyLevel = LessonsViewModel.CourseLevels.Contains(savedLevel) ? savedLevel : null;
        CurrentUser = user;
        _hskService = new HskService(_databaseService, user.Id);
        _studyEvents = new LearningProgressStore(_databaseService, user.Id);
        IsLoggedIn = true;
        RefreshDue();
        NavigateToDashboard();
    }

    public void Logout()
    {
        if (_sync != null) { _sync.Changed -= ShowSync; _ = _sync.FlushAsync(); _sync = null; }
        ShowSync("");
        _lastStudyLevel = null;
        CurrentUser = null;
        GlobalSearchQuery = "";
        RefreshDue();
        _studyEvents = null;
        _hskService = new HskService(_databaseService);
        NavigateToLogin();
    }

    public void NavigateToDashboard() => OpenDashboard(showStudyRoute: false);

    private void NavigateToStudyRoute() => OpenDashboard(showStudyRoute: true);

    private void OpenDashboard(bool showStudyRoute)
    {
        RefreshDue();
        var lastStudy = CurrentViewModel as VocabStudyViewModel;
        var vm = new DashboardViewModel(
            _hskService, lastStudy?.CurrentLevel ?? _lastStudyLevel ?? CurrentUser?.CurrentLevel,
            CurrentUser, showStudyRoute,
            openLesson: (level, lesson, _) => NavigateToLessons(level, lesson, openSelected: true),
            openCourses: NavigateToCourseSelection,
            openSpeaking: NavigateToSpeakingPractice,
            openListening: NavigateToListeningPractice,
            openTyping: NavigateToHandwritingPractice,
            openScramble: NavigateToSentenceScramble
        ) { ProgressStore = _studyEvents };
        CurrentViewModel = vm;
        ActiveViewName = showStudyRoute ? "StudyRoute" : "Dashboard";
        CurrentTopicTitle = showStudyRoute ? "Lộ trình HSK • Mộc Ngữ" : "Tổng quan • Mộc Ngữ";
        _ = vm.InitializeAsync(lastStudy?.PendingProgress);
    }

    public void NavigateToCourseSelection()
    {
        var vm = new CourseSelectionViewModel(
            _hskService,
            onSelectCourse: lvl => NavigateToLessons(lvl),
            onBack: NavigateToDashboard
        );
        CurrentViewModel = vm;
        ActiveViewName = "Courses";
        CurrentTopicTitle = "Chọn khóa học • Mộc Ngữ";
    }

    public void NavigateToPracticeCenter()
    {
        var vm = new PracticeCenterViewModel(
            _hskService,
            onNavigateToSkill: skill =>
            {
                switch (skill)
                {
                    case "Speaking": NavigateToSpeakingPractice(); break;
                    case "VocabStudy": NavigateToVocabStudy(StudyLevel); break;
                    case "Listening": NavigateToListeningPractice(); break;
                    case "Typing": NavigateToHandwritingPractice(StudyLevel); break;
                    case "Reading": OpenDrill("Reading"); break;
                    case "Scramble": NavigateToSentenceScramble(StudyLevel); break;
                    default: NavigateToDashboard(); break;
                }
            },
            onGoToCourses: NavigateToCourseSelection,
            onGoToLeaderboard: NavigateToGameMap
        ) { ProgressStore = _studyEvents, Level = StudyLevel };
        CurrentViewModel = vm;
        ActiveViewName = "PracticeCenter";
        LocalPronunciationService.Instance.StartWarmUp();
        FunAsrTranscriptionService.Instance.StartWarmUp();
        CurrentTopicTitle = "Trung tâm luyện tập • Mộc Ngữ";
        _ = vm.InitializeAsync();
    }

    private void NavigateToLessons(string level, int? selectedLesson = null, bool openSelected = false)
    {
        level = Hsk30Catalog.StudyLevel(level);
        IReadOnlyList<LessonRow> loadedLessons = [];

        void OpenListening(LessonRow row, Action back)
        {
            ActiveViewName = "Lessons";
            CurrentTopicTitle = "Luyện nghe theo bài";
            CurrentViewModel = new ListeningPracticeScreen(row.Title, row.Words, back, ListeningRecorder());
        }

        void OpenVocabulary(LessonRow row, ChineseVocabulary? initialWord = null)
        {
            ActiveViewName = "Lessons";
            CurrentTopicTitle = row.Title;
            CurrentViewModel = new LessonVocabularyViewModel(row,
                () => OpenGuided(row),
                () => OpenListening(row, () => OpenVocabulary(row, initialWord)),
                word => NavigateToSpeakingPractice(word, () => OpenVocabulary(row, word), row.Words, row.Title),
                word => NavigateToVocabStudy(level, row.Number, word.Id, () => OpenVocabulary(row, word)), initialWord);
        }

        void OpenGuided(LessonRow row, bool review = false)
        {
            if (row.UsesChapters)
            {
                ActiveViewName = "Lessons";
                CurrentTopicTitle = row.Title;
                var next = loadedLessons.FirstOrDefault(lesson => lesson.Number == row.Number + 1 && lesson.UsesChapters);
                CurrentViewModel = new FamilyLessonViewModel(row, CurrentUser?.Id, _hskService,
                    () => NavigateToLessons(level, row.Number), () => OpenVocabulary(row), review, _studyEvents,
                    next is null ? null : () => NavigateToLessons(level, next.Number, openSelected: true), RefreshDue)
                {
                    ChallengeCommand = AppointmentChallenge.Available(level, row.Number) ? new RelayCommand(PlayAppointment) : null
                };
                return;
            }

            GuidedLessonViewModel? session = null;
            void Resume()
            {
                ActiveViewName = "Lessons";
                CurrentTopicTitle = row.Title;
                CurrentViewModel = session!;
            }
            var hsk = _hskService;
            var events = _studyEvents;
            session = new GuidedLessonViewModel(row, CurrentUser?.Id, () => NavigateToLessons(level, row.Number),
                (word, sentence) => NavigateToSpeakingPractice(word, Resume, row.Words, row.Title, sentence),
                () => OpenVocabulary(row), (word, correct, listening, final) =>
                {
                    if (events is not null) _ = events.RecordAsync(listening ? "Listening" : "Vocabulary", correct ? 1 : 0, 1);
                    if (correct && final) _ = hsk.MarkMasteredAsync(word.Id, true);
                },
                key => { if (events is not null) _ = events.RecordAsync("Lesson", key: key); });
            Resume();
        }

        var vm = new LessonsViewModel(level, next => NavigateToLessons(next), row => OpenGuided(row),
            row => OpenListening(row, () => NavigateToLessons(level, row.Number)),
            row => NavigateToSpeakingPractice(row.Words[0], () => NavigateToLessons(level, row.Number), row.Words, row.Title),
            row => OpenGuided(row, review: true), PlayAppointment);
        _lastStudyLevel = vm.Level;
        if (CurrentUser is { Id: > 0 } user) new NotebookStore(user.Id).Save("last-course", new[] { vm.Level });
        CurrentViewModel = vm;
        ActiveViewName = "Lessons";
        CurrentTopicTitle = vm.Heading;
        _ = LoadLessonsAsync();

        async Task LoadLessonsAsync()
        {
            var userId = CurrentUser?.Id;
            await vm.LoadAsync(_hskService.GetStudyLessonsAsync, selectedLesson, userId);
            loadedLessons = vm.Lessons;
            if (!ReferenceEquals(CurrentViewModel, vm)) return;

            if (openSelected && vm.Selected is { } requested && requested.Number == selectedLesson)
            {
                OpenGuided(requested);
                return;
            }

            await vm.LoadProgressAsync(userId, selectedLesson);
            loadedLessons = vm.Lessons;
            if (openSelected && ReferenceEquals(CurrentViewModel, vm) && vm.Selected is { } row)
                OpenGuided(row);
        }
    }

    public void NavigateToVocabStudy(string level = "HSK 1") => OpenCards(level, false);

    private void OpenCards(string level, bool favorites)
    {
        string page = favorites ? "Favorites" : "VocabStudy";
        var vm = new VocabularyReviewViewModel(_hskService, favorites ? () => NavigateToDictionary() : NavigateToPracticeCenter,
            (review, selectedLevel, lesson, wordId) => NavigateToVocabStudy(selectedLevel, lesson, wordId, () =>
            {
                var pending = (CurrentViewModel as VocabStudyViewModel)?.PendingProgress ?? Task.CompletedTask;
                CurrentViewModel = review;
                ActiveViewName = page;
                CurrentTopicTitle = $"Học từ vựng • {selectedLevel}";
                _ = review.RefreshProgressAsync(pending);
            }),
            initialLevel: Hsk30Catalog.StudyLevel(level), onGoToCourses: NavigateToCourseSelection, currentUser: CurrentUser);
        if (_studyEvents != null) _ = vm.RefreshStreakAsync(_studyEvents);
        if (favorites) vm.ActiveTab = "marked";
        CurrentViewModel = vm;
        ActiveViewName = page;
        CurrentTopicTitle = $"Học từ vựng • {level}";
    }

    private void NavigateToVocabStudy(string level, int lesson, int? wordId) => NavigateToVocabStudy(level, lesson, wordId, null);

    private void NavigateToVocabStudy(string level, int lesson, int? wordId, Action? onBack)
    {
        var vm = new VocabStudyViewModel(_hskService, _databaseService, onBack: onBack ?? NavigateToDashboard,
            initialLevel: level, initialLesson: lesson, initialWordId: wordId, startQuiz: onBack is not null,
            onAnswer: AnswerRecorder("Vocabulary"));
        CurrentViewModel = vm;
        ActiveViewName = ActiveSection == "Notebook" ? "Favorites" : ActiveSection == "Courses" && onBack != null ? "Lessons" : "VocabStudy";
        CurrentTopicTitle = $"Học từ vựng • {level}";
    }

    public void NavigateToSpeakingPractice() => NavigateToSpeakingPractice(null);

    private void NavigateToSpeakingPractice(ChineseVocabulary? word) => NavigateToSpeakingPractice(word, null, null, null);

    private void NavigateToSpeakingPractice(ChineseVocabulary? word, Action? onBack, IReadOnlyList<ChineseVocabulary>? lessonWords, string? lessonTitle,
        bool startInSentenceMode = false)
    {
        var progress = CurrentUser is { Id: > 0 } user
            ? new SpeakingProgressStore(_databaseService, user.Id)
            : null;
        var events = _studyEvents;
        var vm = new SpeakingPracticeViewModel(_hskService, onBack: onBack ?? NavigateToPracticeCenter,
            initialWord: word, progressStore: progress, lessonWords: lessonWords, lessonTitle: lessonTitle,
            startInSentenceMode: startInSentenceMode, lessonAssessment: result =>
            {
                if (events is not null && SpeakingPracticeViewModel.CountsAsWordPractice(result, sentenceMode: false))
                    _ = events.RecordAsync("Speaking");
            });
        CurrentViewModel = vm;
        ActiveViewName = onBack is null ? "Speaking" : "Lessons";
        CurrentTopicTitle = "Luyện nói tiếng Trung • Mộc Ngữ";
    }

    public void NavigateToVocabList(string level = "ALL")
    {
        var vm = new VocabListViewModel(_hskService, onBack: NavigateToDashboard, onStartQuiz: lvl => StartHskQuiz(lvl, "MeaningToHanzi"), initialLevel: level);
        CurrentViewModel = vm;
        ActiveViewName = "VocabList";
        CurrentTopicTitle = "Danh sách Từ vựng";
        _ = vm.InitializeAsync();
    }

    public void NavigateToDictionary(string query = "")
    {
        var vm = new DictionaryViewModel(_dictionaryApiService, NavigateToDashboard, CurrentUser?.Id);
        CurrentViewModel = vm;
        ActiveViewName = "Dictionary";
        CurrentTopicTitle = "Sổ tay từ vựng";
        _ = vm.InitializeWithQueryAsync(string.IsNullOrWhiteSpace(query) ? null : query);
    }

    private void NavigateToChat()
    {
        CurrentViewModel = _chat ??= new ChatViewModel();
        ActiveViewName = "Chat";
        CurrentTopicTitle = "Trợ lý AI • Mộc Ngữ";
    }

    public void NavigateToLearnedVocab(string level = "HSK 1")
    {
        var vm = new LearnedVocabViewModel(_hskService, onBack: NavigateToDashboard, onStartQuiz: StartHskQuiz, initialLevel: level);
        CurrentViewModel = vm;
        ActiveViewName = "LearnedVocab";
        CurrentTopicTitle = $"Tiến độ học tập • {level}";
        _ = vm.InitializeAsync();
    }

    public void NavigateToStatistics()
    {
        var vm = new StatisticsViewModel(_databaseService, _hskService, CurrentUser,
            onOpenSkillDetails: () => NavigateToLearnedVocab(StudyLevel));
        CurrentViewModel = vm;
        ActiveViewName = "Statistics";
        CurrentTopicTitle = "Thống kê • Mộc Ngữ";
        _ = vm.InitializeAsync();
    }

    public void NavigateToProfileSettings()
    {
        if (CurrentUser is not { } user) return;
        var vm = new ProfileSettingsViewModel(_databaseService, user, onLogout: Logout, onBack: NavigateToDashboard,
            onSoundEnabledChanged: enabled => IsSoundMuted = !enabled);
        if (_studyEvents != null) _ = vm.LoadSummaryAsync(_studyEvents, _hskService);
        vm.ProfileSaved = () => { OnPropertyChanged(nameof(UserDisplayName)); OnPropertyChanged(nameof(CurrentUser)); };
        CurrentViewModel = vm;
        ActiveViewName = "Settings";
        CurrentTopicTitle = "Hồ sơ cá nhân & Cài đặt";
    }

    public void NavigateToSentenceScramble(string level = "HSK 1")
    {
        var vm = new SentenceScrambleViewModel(_hskService, onBack: NavigateToPracticeCenter,
            initialLevel: level, onAnswer: AnswerRecorder("Sentence"));
        CurrentViewModel = vm;
        ActiveViewName = "SentenceScramble";
        CurrentTopicTitle = $"Xếp câu phản xạ • {level}";
        _ = vm.InitializeAsync();
    }

    public void NavigateToListeningPractice()
    {
        ActiveViewName = "Listening";
        CurrentTopicTitle = "Luyện nghe hội thoại";
        CurrentViewModel = new ListeningPracticeScreen(onCompleted: ListeningRecorder(), level: StudyLevel);
    }

    public void NavigateToHandwritingPractice(string level = "HSK 1")
    {
        ActiveViewName = "Handwriting";
        CurrentTopicTitle = "Luyện viết chữ Hán";
        CurrentViewModel = new HandwritingPracticeScreen(() => NavigateToTypingPractice(level), AnswerRecorder("Handwriting"));
    }

    public void NavigateToTypingPractice(string level = "HSK 1")
    {
        var vm = new TypingPracticeViewModel(_hskService, onBack: NavigateToPracticeCenter,
            level: level, onAnswer: AnswerRecorder("Typing"));
        CurrentViewModel = vm;
        ActiveViewName = "Typing";
        CurrentTopicTitle = $"Luyện viết & gõ HSK • {level}";
        _ = vm.InitializeAsync();
    }

    private Action<bool>? AnswerRecorder(string skill) => _studyEvents is { } events
        ? correct => { _ = events.RecordAsync(skill, correct ? 1 : 0, 1); } : null;

    private Action<int, int>? ListeningRecorder() => _studyEvents is { } events
        ? (correct, total) => { _ = events.RecordAsync("Listening", correct, total); } : null;

    public void NavigateToQuestionManagement()
    {
        var mgmtVm = new QuestionManagementViewModel(_databaseService, onBack: NavigateToDashboard);
        CurrentViewModel = mgmtVm;
        ActiveViewName = "Management";
        _ = mgmtVm.InitializeAsync();
    }

    private string _selectedArenaPet = ArenaCompanion.All[0].Id;

    private void PlayAppointment() => StartArenaBattle(new ArenaSetup("HSK 2", AppointmentChallenge.Mode,
        _selectedArenaPet, null, true, 0, false, ArenaGraphicsPreferences.Read()));

    private IReadOnlySet<string>? _recentArenaWords;

    private void NavigateToGameMap()
    {
        var arena = new GameMapViewModel(StartArenaBattle, NavigateToDashboard, CurrentUser, _selectedArenaPet,
            _hskService.GetStudyLessonsAsync, _recentArenaWords)
        {
            ProgressStore = _studyEvents
        };
        CurrentViewModel = arena;
        arena.PropertyChanged += (_, change) =>
        {
            if (change.PropertyName == nameof(arena.SelectedPetId)) _selectedArenaPet = arena.SelectedPetId;
        };
        _ = arena.RefreshStandingsAsync();
        ActiveViewName = "GameMap";
        CurrentTopicTitle = "Đấu trường HSK • Mộc Ngữ";
    }

    public void StartArenaBattle(ArenaSetup setup)
    {
        _selectedArenaPet = setup.Pet;
        _ = StartArenaBattleAsync(setup);
    }

    private bool _startingArenaBattle;

    private async Task StartArenaBattleAsync(ArenaSetup setup)
    {
        if (_startingArenaBattle) return;
        _startingArenaBattle = true;
        try { await RunArenaBattleAsync(setup); }
        finally { _startingArenaBattle = false; }
    }

    private async Task RunArenaBattleAsync(ArenaSetup setup)
    {
        string level = setup.Level;
        string mode = setup.Mode;
        string? exePath = PetBattleBridge.FindPetBattleExecutable();
        if (exePath == null)
        {
            System.Windows.MessageBox.Show(
                "Thiếu bản build Pet Battle trong thư mục Game. Cần có PetBattle.exe, UnityPlayer.dll và thư mục PetBattle_Data.",
                "Thiếu bản build Pet Battle 3D",
                System.Windows.MessageBoxButton.OK,
                System.Windows.MessageBoxImage.Information);
            return;
        }

        var source = CurrentViewModel;
        string previousView = ActiveViewName;
        string previousTitle = CurrentTopicTitle;
        var user = CurrentUser;
        var hsk = _hskService;
        List<Question> questions;
        string?[] audioPaths = [];
        bool appointment = mode == AppointmentChallenge.Mode;
        if (appointment || setup.Round != null || setup.Lesson is not null)
        {
            var round = appointment ? AppointmentChallenge.Create(DateOnly.FromDateTime(DateTime.Today))
                : setup.Round ?? PetBattleLessonQuestions.Create(setup.Lesson!, mode);
            questions = round.Select(item => item.Question).ToList();
            audioPaths = round.Select(item => item.Audio).ToArray();
        }
        else
        {
            var (batch, _, completed) = await hsk.GetNextQuizBatchAsync(level, 20, mode);
            questions = completed || batch.Count == 0
                ? await hsk.GenerateReviewQuizForLearnedWordsAsync(level, 20, mode)
                : batch;
        }

        if (!ReferenceEquals(CurrentViewModel, source) || !ReferenceEquals(CurrentUser, user)) return;

        if (questions.Count == 0)
        {
            System.Windows.MessageBox.Show(
                mode == "ListeningToMeaning" ? "Bài này chưa có đủ từ và âm thanh để tạo câu hỏi nghe."
                    : $"Chưa có đủ từ để tạo câu hỏi cho {setup.Lesson?.Title ?? level}.",
                "Đấu trường HSK",
                System.Windows.MessageBoxButton.OK,
                System.Windows.MessageBoxImage.Warning);
            return;
        }

        string playerName = CurrentUser?.FullName ?? "Người học";
        var payload = PetBattleBridge.BuildPayload(playerName, level, mode, setup.Pet, questions) with
        {
            LessonTitle = appointment ? AppointmentChallenge.Title : setup.DialogueTitle ?? setup.Lesson?.Title ?? "",
            QuestionSeconds = setup.Seconds,
            IsPractice = setup.Practice,
            ReduceEffects = setup.ReduceEffects, GraphicsTier = setup.GraphicsTier, Muted = SoundService.Instance.IsMuted
        };
        for (int index = 0; index < audioPaths.Length; index++)
        {
            if (audioPaths[index] != null)
                payload.Questions[index] = payload.Questions[index] with { HasAudio = true };
        }

        if (!PetBattlePreloader.Instance.TryStartMatch(payload, out var bridge, out var resultTask, audioPaths) ||
            bridge == null || resultTask == null)
        {
            System.Windows.MessageBox.Show(
                "Không khởi động được PetBattle.exe.",
                "Đấu trường HSK",
                System.Windows.MessageBoxButton.OK,
                System.Windows.MessageBoxImage.Warning);
            return;
        }

        if (!appointment)
            _recentArenaWords = questions.Select(q => q.AudioHanzi).OfType<string>().ToHashSet();
        var arenaVm = new PetBattleArenaViewModel(bridge);
        CurrentViewModel = arenaVm;
        ActiveViewName = "GameMap";
        CurrentTopicTitle = $"Đấu trường 3D • {level}";

        var result = await resultTask;
        if (!setup.Practice && result.Completed && !result.Aborted && result.ScoreEligible && result.TotalAnswered > 0
            && result.TotalAnswered <= payload.Questions.Length && result.CorrectCount >= 0
            && result.CorrectCount <= result.TotalAnswered)
        {
            var quizResult = new QuizResult
            {
                Mode = mode,
                Level = level,
                ArenaMatchId = Guid.ParseExact(payload.MatchId, "N"),
                TotalQuestions = result.TotalAnswered,
                CorrectCount = result.CorrectCount,
                Duration = TimeSpan.FromSeconds(Math.Max(1, result.DurationSeconds)),
                CompletedAt = DateTime.Now
            };
            await _databaseService.SaveQuizResultAsync(quizResult, user?.Id ?? 0);

        }

        if (ReferenceEquals(CurrentViewModel, arenaVm))
        {
            if (appointment)
            {
                CurrentViewModel = source;
                ActiveViewName = previousView;
                CurrentTopicTitle = previousTitle;
            }
            else NavigateToGameMap();
            if (result.RuntimeFailed)
            {
                System.Windows.MessageBox.Show(
                    "Cửa sổ 3D đã đóng trước khi trận kết thúc. Bạn có thể thử mở lại trận.",
                    "Đấu trường HSK",
                    System.Windows.MessageBoxButton.OK,
                    System.Windows.MessageBoxImage.Warning);
            }
        }
    }

    public void StartHskQuiz(string level, string mode)
    {
        _quizSection = ActiveSection is "PracticeCenter" or "Notebook" ? ActiveSection : "GameMap";
        var hsk = _hskService;
        var quizVm = new QuizViewModel(_databaseService, OnQuizCompleted, OnQuizExit, hsk, CurrentUser?.Id ?? 0);
        CurrentViewModel = quizVm;
        ActiveViewName = "Quiz";
        CurrentTopicTitle = $"Trắc nghiệm • {level}";

        _ = LoadAsync();
        async Task LoadAsync()
        {
            try
            {
                var (questions, ids, completed) = await hsk.GetNextQuizBatchAsync(level, 20, mode);
                if (completed)
                {
                    questions = await hsk.GenerateReviewQuizForLearnedWordsAsync(level, 20, mode);
                    ids = questions.Select(q => q.Id).ToList();
                }
                if (ReferenceEquals(CurrentViewModel, quizVm)) quizVm.StartWithBatch(questions, ids, level, mode);
            }
            catch (Exception ex)
            {
                System.Diagnostics.Debug.WriteLine(ex.GetType().Name);
                if (ReferenceEquals(CurrentViewModel, quizVm)) quizVm.StartWithBatch([], [], level, mode);
            }
        }
    }

    private void OnQuizCompleted(QuizResult result)
    {
        CurrentViewModel = new ResultViewModel(
            result,
            onRetryBatch: () => StartHskQuiz(result.Level, result.Mode),
            onContinueNextBatch: (lvl, mode) => StartHskQuiz(lvl, mode),
            onBackToHome: NavigateToDashboard
        );
        ActiveViewName = "Result";
    }

    private void OnQuizExit()
    {
        NavigateToDashboard();
    }

    public void HandleKeyDown(Key key)
    {
        if (key == Key.B && Keyboard.Modifiers == ModifierKeys.Control)
        {
            ToggleSidebarCommand.Execute(null);
            return;
        }

        if (CurrentViewModel is QuizViewModel quizVm)
        {
            quizVm.HandleKeyboardInput(key);
        }
    }
}
