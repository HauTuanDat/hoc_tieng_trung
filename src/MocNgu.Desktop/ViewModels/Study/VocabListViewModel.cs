using System.Collections.ObjectModel;
using System.Windows.Input;
using QuizApp.Models;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public class VocabListViewModel : ViewModelBase
{
    private readonly IHskService _hskService;
    private readonly Action _onBack;
    private readonly Action<string> _onStartQuiz;
    private const string AllLevels = "Tất cả cấp độ";
    private string _selectedLevel;

    private string _filterMode = "All"; // "All" | "Learned" | "Unlearned"
    private string _searchQuery = string.Empty;
    private bool _isLoading;
    private int _totalItems;

    private int _currentPage = 1;
    private const int PageSize = 20;
    private int _totalPages = 1;

    private bool _isAddModalOpen;
    private string _newWordChinese = string.Empty;
    private string _newWordPinyin = string.Empty;
    private string _newWordMeaning = string.Empty;
    private string _addModalError = string.Empty;
    private bool _isSavingNewWord;

    private List<ChineseVocabulary> _allWords = new();
    private List<ChineseVocabulary> _filteredWords = new();

    public ObservableCollection<ChineseVocabulary> Vocabularies { get; } = new();
    public string[] Levels { get; } = [AllLevels, "HSK 1", "HSK 2", "HSK 3", "HSK 4", "HSK 5", "HSK 6", "Công xưởng", "Kế toán", "Xuất nhập khẩu", "Cá nhân"];

    public ICommand BackCommand { get; }
    public ICommand StartQuizCommand { get; }
    public ICommand SetFilterCommand { get; }
    public ICommand ClearSearchCommand { get; }
    public ICommand ToggleMasteredCommand { get; }
    public ICommand PlayAudioCommand { get; }
    public ICommand DeleteWordCommand { get; }
    public ICommand OpenAddModalCommand { get; }
    public ICommand CloseAddModalCommand { get; }
    public ICommand SaveNewWordCommand { get; }
    public ICommand NextPageCommand { get; }
    public ICommand PrevPageCommand { get; }

    public VocabListViewModel(IHskService hskService, Action onBack, Action<string> onStartQuiz, string initialLevel = "ALL")
    {
        _hskService = hskService;
        _onBack = onBack;
        _onStartQuiz = onStartQuiz;
        _selectedLevel = Levels.Contains(Hsk30Catalog.StudyLevel(initialLevel))
            ? Hsk30Catalog.StudyLevel(initialLevel) : AllLevels;

        BackCommand = new RelayCommand(_onBack);
        StartQuizCommand = new RelayCommand(() => _onStartQuiz(SelectedLevel == AllLevels ? "ALL" : SelectedLevel));

        SetFilterCommand = new RelayCommand(param =>
        {
            if (param is string mode && !string.IsNullOrWhiteSpace(mode))
            {
                FilterMode = mode;
            }
        });

        ClearSearchCommand = new RelayCommand(() => SearchQuery = string.Empty);

        ToggleMasteredCommand = new RelayCommand(async param =>
        {
            if (param is ChineseVocabulary vocab)
            {
                vocab.IsMastered = !vocab.IsMastered;
                if (vocab.Id > 0)
                {
                    await _hskService.MarkMasteredAsync(vocab.Id, vocab.IsMastered);
                }

                if (FilterMode != "All")
                {
                    ApplyFilters();
                }
            }
        });

        PlayAudioCommand = new RelayCommand(param =>
        {
            if (param is ChineseVocabulary vocab)
            {
                _ = ChineseAudioService.Instance.PlayAsync(vocab.Word, pinyin: vocab.Pinyin);
            }
        });

        DeleteWordCommand = new RelayCommand(async param =>
        {
            if (param is ChineseVocabulary { IsPersonal: true, Id: > 0 } vocab &&
                System.Windows.MessageBox.Show($"Xóa từ «{vocab.Word}» khỏi danh sách?", "Xóa từ vựng",
                    System.Windows.MessageBoxButton.YesNo, System.Windows.MessageBoxImage.Question,
                    System.Windows.MessageBoxResult.No) == System.Windows.MessageBoxResult.Yes)
            {
                if (!await _hskService.DeleteVocabularyAsync(vocab.Id))
                {
                    System.Windows.MessageBox.Show("Chưa xóa được từ. Vui lòng thử lại.");
                    return;
                }

                _allWords.Remove(vocab);
                ApplyFilters();
                OnPropertyChanged(nameof(HasAnyWords));
                OnPropertyChanged(nameof(EmptyTitle));
                OnPropertyChanged(nameof(EmptySubtitle));
            }
        });

        OpenAddModalCommand = new RelayCommand(() =>
        {
            NewWordChinese = string.Empty;
            NewWordPinyin = string.Empty;
            NewWordMeaning = string.Empty;
            AddModalError = string.Empty;
            IsAddModalOpen = true;
        });

        CloseAddModalCommand = new RelayCommand(() =>
        {
            AddModalError = string.Empty;
            IsAddModalOpen = false;
        });

        SaveNewWordCommand = new RelayCommand(async () => await SaveNewWordAsync());

        NextPageCommand = new RelayCommand(() =>
        {
            if (CurrentPage < TotalPages)
            {
                CurrentPage++;
                ApplyPagination();
            }
        });

        PrevPageCommand = new RelayCommand(() =>
        {
            if (CurrentPage > 1)
            {
                CurrentPage--;
                ApplyPagination();
            }
        });
    }

    public string SelectedLevel
    {
        get => _selectedLevel;
        set
        {
            if (!SetProperty(ref _selectedLevel, value)) return;
            CurrentPage = 1;
            ApplyFilters();
        }
    }

    public string FilterMode
    {
        get => _filterMode;
        set
        {
            if (SetProperty(ref _filterMode, value))
            {
                OnPropertyChanged(nameof(IsFilterAll));
                OnPropertyChanged(nameof(IsFilterPersonal));
                OnPropertyChanged(nameof(IsFilterLearned));
                OnPropertyChanged(nameof(IsFilterUnlearned));
                CurrentPage = 1;
                ApplyFilters();
            }
        }
    }

    public bool IsFilterPersonal => FilterMode == "Personal";
    public bool IsFilterAll => FilterMode == "All";
    public bool IsFilterLearned => FilterMode == "Learned";
    public bool IsFilterUnlearned => FilterMode == "Unlearned";

    public string SearchQuery
    {
        get => _searchQuery;
        set
        {
            if (SetProperty(ref _searchQuery, value))
            {
                CurrentPage = 1;
                ApplyFilters();
            }
        }
    }

    public bool IsLoading
    {
        get => _isLoading;
        set
        {
            if (SetProperty(ref _isLoading, value))
            {
                OnPropertyChanged(nameof(IsEmpty));
            }
        }
    }

    public int TotalItems
    {
        get => _totalItems;
        set => SetProperty(ref _totalItems, value);
    }

    public int CurrentPage
    {
        get => _currentPage;
        set => SetProperty(ref _currentPage, value);
    }

    public int TotalPages
    {
        get => _totalPages;
        set
        {
            if (SetProperty(ref _totalPages, value))
            {
                OnPropertyChanged(nameof(ShowPagination));
            }
        }
    }

    public bool ShowPagination => TotalPages > 1;
    public bool HasAnyWords => _allWords.Count > 0;
    public bool IsEmpty => Vocabularies.Count == 0 && !IsLoading;

    public string EmptyTitle => HasAnyWords ? "Không tìm thấy từ vựng" : "Chưa có từ vựng nào";
    public string EmptySubtitle => HasAnyWords
        ? "Thử tìm kiếm bằng từ khóa khác nhé!"
        : "Hãy thêm từ mới để bắt đầu học nhé!";

    public bool IsAddModalOpen
    {
        get => _isAddModalOpen;
        set => SetProperty(ref _isAddModalOpen, value);
    }

    public string NewWordChinese
    {
        get => _newWordChinese;
        set
        {
            if (SetProperty(ref _newWordChinese, value) && !string.IsNullOrEmpty(AddModalError))
            {
                AddModalError = string.Empty;
            }
        }
    }

    public string NewWordPinyin
    {
        get => _newWordPinyin;
        set
        {
            if (SetProperty(ref _newWordPinyin, value) && !string.IsNullOrEmpty(AddModalError))
            {
                AddModalError = string.Empty;
            }
        }
    }

    public string NewWordMeaning
    {
        get => _newWordMeaning;
        set
        {
            if (SetProperty(ref _newWordMeaning, value) && !string.IsNullOrEmpty(AddModalError))
            {
                AddModalError = string.Empty;
            }
        }
    }

    public string AddModalError
    {
        get => _addModalError;
        set => SetProperty(ref _addModalError, value);
    }

    public async Task InitializeAsync()
    {
        await LoadVocabulariesAsync();
    }

    private async Task LoadVocabulariesAsync()
    {
        try
        {
            IsLoading = true;
            var list = await _hskService.GetVocabulariesAsync(limit: int.MaxValue);
            _allWords = list
                .OrderByDescending(v => string.Equals(v.Level, "Cá nhân", StringComparison.OrdinalIgnoreCase))
                .ThenBy(v => v.OrderNumber)
                .ToList();

            OnPropertyChanged(nameof(HasAnyWords));
            OnPropertyChanged(nameof(EmptyTitle));
            OnPropertyChanged(nameof(EmptySubtitle));
            ApplyFilters();
        }
        catch
        {
            _allWords = new List<ChineseVocabulary>();
            ApplyFilters();
        }
        finally
        {
            IsLoading = false;
        }
    }

    private async Task SaveNewWordAsync()
    {
        if (_isSavingNewWord) return;
        string chinese = NewWordChinese.Trim();
        string pinyin = NewWordPinyin.Trim();
        string meaning = NewWordMeaning.Trim();

        if (string.IsNullOrWhiteSpace(chinese) ||
            string.IsNullOrWhiteSpace(pinyin) ||
            string.IsNullOrWhiteSpace(meaning))
        {
            AddModalError = "Vui lòng nhập đầy đủ Chữ Hán, Phiên âm và Nghĩa tiếng Việt.";
            return;
        }

        ChineseVocabulary? created;
        _isSavingNewWord = true;
        try
        {
            created = await _hskService.AddVocabularyAsync(chinese, pinyin, meaning);
        }
        finally
        {
            _isSavingNewWord = false;
        }
        if (created is null)
        {
            AddModalError = "Chưa lưu được từ vựng. Vui lòng thử lại.";
            return;
        }

        _allWords.Insert(0, created);
        if (SelectedLevel != AllLevels) SelectedLevel = created.Level;
        CurrentPage = 1;
        IsAddModalOpen = false;
        NewWordChinese = string.Empty;
        NewWordPinyin = string.Empty;
        NewWordMeaning = string.Empty;
        AddModalError = string.Empty;

        OnPropertyChanged(nameof(HasAnyWords));
        OnPropertyChanged(nameof(EmptyTitle));
        OnPropertyChanged(nameof(EmptySubtitle));
        ApplyFilters();
    }

    private void ApplyFilters()
    {
        IEnumerable<ChineseVocabulary> query = _allWords;
        if (SelectedLevel != AllLevels)
            query = query.Where(word => Hsk30Catalog.StudyLevel(word.Level) == SelectedLevel);

        if (!string.IsNullOrWhiteSpace(SearchQuery))
        {
            string keyword = SearchQuery.Trim();
            query = query.Where(w =>
                w.Word.Contains(keyword, StringComparison.OrdinalIgnoreCase) ||
                w.Pinyin.Contains(keyword, StringComparison.OrdinalIgnoreCase) ||
                w.Meaning.Contains(keyword, StringComparison.OrdinalIgnoreCase));
        }

        if (FilterMode == "Personal") query = query.Where(w => w.IsPersonal);
        else if (FilterMode == "Learned")
        {
            query = query.Where(w => w.IsMastered);
        }
        else if (FilterMode == "Unlearned")
        {
            query = query.Where(w => !w.IsMastered);
        }

        _filteredWords = query.ToList();
        TotalItems = _filteredWords.Count;
        TotalPages = Math.Max(1, (int)Math.Ceiling(TotalItems / (double)PageSize));
        if (CurrentPage > TotalPages) CurrentPage = 1;

        ApplyPagination();
    }

    private void ApplyPagination()
    {
        Vocabularies.Clear();
        int skip = (CurrentPage - 1) * PageSize;
        foreach (var item in _filteredWords.Skip(skip).Take(PageSize))
        {
            Vocabularies.Add(item);
        }

        OnPropertyChanged(nameof(IsEmpty));
        OnPropertyChanged(nameof(EmptyTitle));
        OnPropertyChanged(nameof(EmptySubtitle));
    }
}
