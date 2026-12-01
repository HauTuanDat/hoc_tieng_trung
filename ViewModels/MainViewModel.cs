using System.Windows.Input;
using QuizApp.Models;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public class MainViewModel : ViewModelBase
{
    private readonly IDatabaseService _databaseService;
    private readonly IHskService _hskService;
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

    // Track active quiz batch for retrying
    private List<Question> _lastBatchQuestions = new();
    private List<int> _lastBatchWordIds = new();

    public MainViewModel()
    {
        _databaseService = new SqlServerDatabaseService();
        _hskService = new HskService(_databaseService);
        _dictionaryApiService = new DictionaryApiService(_databaseService);

        // Navigation Commands
        NavigateToDashboardCommand = new RelayCommand(NavigateToDashboard);
        NavigateToStudyRouteCommand = new RelayCommand(NavigateToStudyRoute);
        NavigateToLessonsCommand = new RelayCommand(() => NavigateToLessons(_lastStudyLevel ?? CurrentUser?.CurrentLevel ?? "HSK 1"));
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
        NavigateToLearnedVocabCommand = new RelayCommand(() => NavigateToLearnedVocab("HSK 1"));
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
                (_currentViewModel as GameMapViewModel)?.Deactivate();
                (_currentViewModel as DashboardViewModel)?.StopAudio();
                (_currentViewModel as LessonVocabularyViewModel)?.StopAudio();
                (_currentViewModel as VocabularyReviewViewModel)?.StopAudio();
                if (IsLoggedIn && _currentViewModel is VocabStudyViewModel study)
                    _lastStudyLevel = study.CurrentLevel;
            }

            if (SetProperty(ref _currentViewModel, value))
            {
                OnPropertyChanged(nameof(IsOnLoginView));
                OnPropertyChanged(nameof(IsOnQuizView));
                OnPropertyChanged(nameof(IsOnDashboard));
            }
        }
    }

    public string ActiveViewName
    {
        get => _activeViewName;
        private set => SetProperty(ref _activeViewName, value);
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
                OnPropertyChanged(nameof(SidebarToggleTooltip));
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

    private void OnLoginSuccess(User user)
    {
        _lastStudyLevel = null;
        CurrentUser = user;
        IsLoggedIn = true;
        NavigateToDashboard();
    }

    public void Logout()
    {
        CurrentUser = null;
        NavigateToLogin();
    }

    public void NavigateToDashboard() => OpenDashboard(showStudyRoute: false);

    private void NavigateToStudyRoute() => OpenDashboard(showStudyRoute: true);

    private void OpenDashboard(bool showStudyRoute)
    {
        var lastStudy = CurrentViewModel as VocabStudyViewModel;
        var vm = new DashboardViewModel(
            _hskService, lastStudy?.CurrentLevel ?? _lastStudyLevel ?? CurrentUser?.CurrentLevel,
            CurrentUser, showStudyRoute,
            openLesson: NavigateToVocabStudy,
            openCourses: NavigateToCourseSelection,
            openSpeaking: NavigateToSpeakingPractice,
            openListening: NavigateToListeningPractice,
            openTyping: NavigateToHandwritingPractice,
            openScramble: NavigateToSentenceScramble
        );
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
                    case "VocabStudy": NavigateToVocabStudy("HSK 1"); break;
                    case "Listening": NavigateToListeningPractice(); break;
                    case "Typing": NavigateToHandwritingPractice(); break;
                    case "Reading": StartHskQuiz("HSK 1", "MeaningToHanzi"); break;
                    case "Scramble": NavigateToSentenceScramble("HSK 1"); break;
                    default: NavigateToDashboard(); break;
                }
            },
            onGoToCourses: NavigateToCourseSelection,
            onGoToLeaderboard: NavigateToGameMap
        );
        vm.SearchQuery = GlobalSearchQuery;
        CurrentViewModel = vm;
        ActiveViewName = "PracticeCenter";
        CurrentTopicTitle = "Trung tâm luyện tập • Mộc Ngữ";
        _ = vm.InitializeAsync();
    }

    private void NavigateToLessons(string level, int? selectedLesson = null)
    {
        level = Hsk30Catalog.StudyLevel(level);

        void OpenListening(LessonRow row, Action back)
        {
            ActiveViewName = "Lessons";
            CurrentTopicTitle = "Luyện nghe theo bài";
            CurrentViewModel = new ListeningPracticeScreen(row.Title, row.Words, back);
        }

        void OpenVocabulary(LessonRow row, ChineseVocabulary? initialWord = null)
        {
            ActiveViewName = "Lessons";
            CurrentTopicTitle = row.Title;
            CurrentViewModel = new LessonVocabularyViewModel(row,
                () => NavigateToLessons(level, row.Number),
                () => OpenListening(row, () => OpenVocabulary(row, initialWord)),
                word => NavigateToSpeakingPractice(word, () => OpenVocabulary(row, word), row.Words, row.Title),
                word => NavigateToVocabStudy(level, row.Number, word.Id, () => OpenVocabulary(row, word)), initialWord);
        }

        var vm = new LessonsViewModel(level, next => NavigateToLessons(next), row => OpenVocabulary(row),
            row => OpenListening(row, () => NavigateToLessons(level, row.Number)),
            row => NavigateToSpeakingPractice(row.Words[0], () => NavigateToLessons(level, row.Number), row.Words, row.Title));
        _lastStudyLevel = vm.Level;
        CurrentViewModel = vm;
        ActiveViewName = "Lessons";
        CurrentTopicTitle = vm.Heading;
        _ = vm.LoadAsync(_hskService, selectedLesson);
    }

    public void NavigateToVocabStudy(string level = "HSK 1")
    {
        var vm = new VocabularyReviewViewModel(_hskService, NavigateToDashboard,
            (review, selectedLevel, lesson, wordId) => NavigateToVocabStudy(selectedLevel, lesson, wordId, () =>
            {
                var pending = (CurrentViewModel as VocabStudyViewModel)?.PendingProgress ?? Task.CompletedTask;
                CurrentViewModel = review;
                ActiveViewName = "VocabStudy";
                CurrentTopicTitle = $"Học từ vựng • {selectedLevel}";
                _ = review.RefreshProgressAsync(pending);
            }),
            initialLevel: Hsk30Catalog.StudyLevel(level), onGoToCourses: NavigateToCourseSelection, currentUser: CurrentUser);
        CurrentViewModel = vm;
        ActiveViewName = "VocabStudy";
        CurrentTopicTitle = $"Học từ vựng • {level}";
    }

    private void NavigateToVocabStudy(string level, int lesson, int? wordId) => NavigateToVocabStudy(level, lesson, wordId, null);

    private void NavigateToVocabStudy(string level, int lesson, int? wordId, Action? onBack)
    {
        var vm = new VocabStudyViewModel(_hskService, _databaseService, onBack: onBack ?? NavigateToDashboard,
            initialLevel: level, initialLesson: lesson, initialWordId: wordId, startQuiz: onBack is not null);
        CurrentViewModel = vm;
        ActiveViewName = onBack is null ? "VocabStudy" : "Lessons";
        CurrentTopicTitle = $"Học từ vựng • {level}";
    }

    public void NavigateToSpeakingPractice() => NavigateToSpeakingPractice(null);

    private void NavigateToSpeakingPractice(ChineseVocabulary? word) => NavigateToSpeakingPractice(word, null, null, null);

    private void NavigateToSpeakingPractice(ChineseVocabulary? word, Action? onBack, IReadOnlyList<ChineseVocabulary>? lessonWords, string? lessonTitle)
    {
        var progress = CurrentUser is { Id: > 0 } user
            ? new SpeakingProgressStore(_databaseService, user.Id)
            : null;
        var vm = new SpeakingPracticeViewModel(_hskService, onBack: onBack ?? NavigateToDashboard,
            initialWord: word, progressStore: progress, lessonWords: lessonWords, lessonTitle: lessonTitle);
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
        var vm = new DictionaryViewModel(_dictionaryApiService, onBack: NavigateToDashboard);
        CurrentViewModel = vm;
        ActiveViewName = "Dictionary";
        CurrentTopicTitle = "Tra cứu Từ điển Tiếng Trung";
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
            onOpenSkillDetails: () => NavigateToLearnedVocab("HSK 1"));
        CurrentViewModel = vm;
        ActiveViewName = "Statistics";
        CurrentTopicTitle = "Thống kê • Mộc Ngữ";
        _ = vm.InitializeAsync();
    }

    public void NavigateToProfileSettings()
    {
        var user = CurrentUser ?? new User { FullName = "Minh Đạt", Email = "minhdat@gmail.com", CurrentLevel = "HSK 3" };
        var vm = new ProfileSettingsViewModel(_databaseService, user, onLogout: Logout, onBack: NavigateToDashboard,
            onSoundEnabledChanged: enabled => IsSoundMuted = !enabled);
        CurrentViewModel = vm;
        ActiveViewName = "Settings";
        CurrentTopicTitle = "Hồ sơ cá nhân & Cài đặt";
    }

    public void NavigateToSentenceScramble(string level = "HSK 1")
    {
        var vm = new SentenceScrambleViewModel(_hskService, onBack: NavigateToDashboard, initialLevel: level);
        CurrentViewModel = vm;
        ActiveViewName = "SentenceScramble";
        CurrentTopicTitle = $"Xếp câu phản xạ • {level}";
        _ = vm.InitializeAsync();
    }

    public void NavigateToListeningPractice()
    {
        ActiveViewName = "Listening";
        CurrentTopicTitle = "Luyện nghe hội thoại";
        CurrentViewModel = new ListeningPracticeScreen();
    }

    public void NavigateToHandwritingPractice(string level = "HSK 1")
    {
        ActiveViewName = "Handwriting";
        CurrentTopicTitle = "Luyện viết chữ Hán";
        CurrentViewModel = new HandwritingPracticeScreen(() => NavigateToTypingPractice(level));
    }

    public void NavigateToTypingPractice(string level = "HSK 1")
    {
        var vm = new TypingPracticeViewModel(_hskService, onBack: NavigateToDashboard, level: level);
        CurrentViewModel = vm;
        ActiveViewName = "Typing";
        CurrentTopicTitle = $"Luyện viết & gõ HSK • {level}";
        _ = vm.InitializeAsync();
    }

    public void NavigateToQuestionManagement()
    {
        var mgmtVm = new QuestionManagementViewModel(_databaseService, onBack: NavigateToDashboard);
        CurrentViewModel = mgmtVm;
        ActiveViewName = "Management";
        _ = mgmtVm.InitializeAsync();
    }

    private void NavigateToGameMap()
    {
        CurrentViewModel = new GameMapViewModel(StartHskQuiz, NavigateToDashboard, CurrentUser);
        ActiveViewName = "GameMap";
        CurrentTopicTitle = "Đấu trường HSK • Mộc Ngữ";
    }

    public void StartHskQuiz(string level, string mode)
    {
        var quizVm = new QuizViewModel(_databaseService, OnQuizCompleted, OnQuizExit, _hskService);
        CurrentViewModel = quizVm;
        ActiveViewName = "Quiz";
        CurrentTopicTitle = $"Trắc nghiệm • {level}";

        _ = Task.Run(async () =>
        {
            var (batchQuestions, batchWordIds, isAllCompleted) = await _hskService.GetNextQuizBatchAsync(level, batchSize: 20, mode: mode);
            _lastBatchQuestions = new List<Question>(batchQuestions);
            _lastBatchWordIds = new List<int>(batchWordIds);

            App.Current.Dispatcher.Invoke(() =>
            {
                if (batchQuestions.Count > 0)
                {
                    quizVm.StartWithBatch(batchQuestions, batchWordIds, level, mode);
                }
                else
                {
                    _ = quizVm.StartQuizAsync();
                }
            });
        });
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
