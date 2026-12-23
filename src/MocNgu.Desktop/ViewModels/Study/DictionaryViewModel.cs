using System.Collections.ObjectModel;
using System.Windows;
using System.Windows.Input;
using QuizApp.Models;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public class DictionaryViewModel : ViewModelBase
{
    private readonly IDictionaryApiService _dictionaryService;
    private readonly Action _onBack;

    private string _searchQuery = string.Empty;
    private bool _isLoading;
    private bool _hasSearched;
    private bool _isAutoPlayAudio;
    private DictionaryWordEntry? _selectedWord;
    private bool _isCopied;

    private bool _isQuickLookupModalOpen;
    private string _quickLookupInput = string.Empty;

    private CancellationTokenSource? _searchCts;
    private CancellationTokenSource? _copyFeedbackCts;

    public ObservableCollection<DictionaryWordEntry> SearchResults { get; } = new();
    public ObservableCollection<string> RecentSearches { get; } = new();

    public List<string> QuickSuggestions { get; } = new()
    {
        "你好", "学习", "谢谢", "朋友", "工作", "中国"
    };

    private readonly NotebookStore _notebook;
    public DictionaryViewModel(IDictionaryApiService dictionaryService, Action onBack, int? userId = null)
    {
        _notebook = new NotebookStore(userId);
        foreach (string word in _notebook.Load<string>("recent").Take(8)) RecentSearches.Add(word);
        _dictionaryService = dictionaryService;
        _onBack = onBack;

        SearchCommand = new RelayCommand(async () => await ExecuteSearchAsync());
        SelectWordCommand = new RelayCommand(param =>
        {
            if (param is DictionaryWordEntry entry)
            {
                SelectWord(entry);
            }
        });

        QuickSearchCommand = new RelayCommand(async param =>
        {
            if (param is string q && !string.IsNullOrWhiteSpace(q))
            {
                SearchQuery = q;
                await ExecuteSearchAsync();
            }
        });

        PlayWordNormalAudioCommand = new RelayCommand(() => PlayWordAudio("+0%"));
        PlayWordSlowAudioCommand = new RelayCommand(() => PlayWordAudio("-35%"));
        PlayExampleAudioCommand = new RelayCommand(param =>
        {
            if (param is DictionaryExample ex && !string.IsNullOrWhiteSpace(ex.Hanzi))
            {
                _ = ChineseAudioService.Instance.PlayAsync(ex.Hanzi, rate: "+0%");
            }
            else if (param is string sentence && !string.IsNullOrWhiteSpace(sentence))
            {
                _ = ChineseAudioService.Instance.PlayAsync(sentence, rate: "+0%");
            }
        });

        PlayExampleSlowAudioCommand = new RelayCommand(param =>
        {
            if (param is DictionaryExample ex && !string.IsNullOrWhiteSpace(ex.Hanzi))
            {
                _ = ChineseAudioService.Instance.PlayAsync(ex.Hanzi, rate: "-35%");
            }
            else if (param is string sentence && !string.IsNullOrWhiteSpace(sentence))
            {
                _ = ChineseAudioService.Instance.PlayAsync(sentence, rate: "-35%");
            }
        });

        CopyWordCommand = new RelayCommand(async () => await CopySelectedWordAsync());

        OpenQuickLookupCommand = new RelayCommand(() =>
        {
            QuickLookupInput = string.Empty;
            IsQuickLookupModalOpen = true;
        });

        CloseQuickLookupCommand = new RelayCommand(() => IsQuickLookupModalOpen = false);

        SubmitQuickLookupCommand = new RelayCommand(async () =>
        {
            string q = QuickLookupInput.Trim();
            IsQuickLookupModalOpen = false;
            if (!string.IsNullOrWhiteSpace(q))
            {
                SearchQuery = q;
                await ExecuteSearchAsync();
            }
        });

        ClearSearchCommand = new RelayCommand(() =>
        {
            _searchCts?.Cancel();
            SearchQuery = string.Empty;
            SearchResults.Clear();
            SelectedWord = null;
            HasSearched = false;
            IsLoading = false;
            OnPropertyChanged(nameof(HasResults));
            OnPropertyChanged(nameof(HasNoResults));
            OnPropertyChanged(nameof(ShowInitialPlaceholder));
        });

        BackCommand = new RelayCommand(_onBack);
    }

    public string SearchQuery
    {
        get => _searchQuery;
        set
        {
            if (SetProperty(ref _searchQuery, value))
            {
                OnPropertyChanged(nameof(ShowInitialPlaceholder));
                TriggerDebouncedSearch(value);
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
                OnPropertyChanged(nameof(HasNoResults));
                OnPropertyChanged(nameof(ShowInitialPlaceholder));
            }
        }
    }

    public bool HasSearched
    {
        get => _hasSearched;
        set
        {
            if (SetProperty(ref _hasSearched, value))
            {
                OnPropertyChanged(nameof(HasNoResults));
                OnPropertyChanged(nameof(ShowInitialPlaceholder));
            }
        }
    }

    public bool IsAutoPlayAudio
    {
        get => _isAutoPlayAudio;
        set => SetProperty(ref _isAutoPlayAudio, value);
    }

    public DictionaryWordEntry? SelectedWord
    {
        get => _selectedWord;
        set
        {
            if (SetProperty(ref _selectedWord, value))
            {
                IsCopied = false;
                OnPropertyChanged(nameof(HasSelectedWord));
                OnPropertyChanged(nameof(ExamplesCount));
                OnPropertyChanged(nameof(HasExamples));
                OnPropertyChanged(nameof(HasNoExamples));
            }
        }
    }

    public bool IsCopied
    {
        get => _isCopied;
        set => SetProperty(ref _isCopied, value);
    }

    public bool IsQuickLookupModalOpen
    {
        get => _isQuickLookupModalOpen;
        set => SetProperty(ref _isQuickLookupModalOpen, value);
    }

    public string QuickLookupInput
    {
        get => _quickLookupInput;
        set => SetProperty(ref _quickLookupInput, value);
    }

    public bool HasSelectedWord => SelectedWord != null;
    public bool HasResults => SearchResults.Count > 0;
    public bool HasNoResults => HasSearched && !IsLoading && !string.IsNullOrWhiteSpace(SearchQuery) && SearchResults.Count == 0;
    public bool ShowInitialPlaceholder => !IsLoading && !HasSearched && string.IsNullOrWhiteSpace(SearchQuery);
    public int ExamplesCount => SelectedWord?.Examples.Count ?? 0;
    public bool HasExamples => ExamplesCount > 0;
    public bool HasNoExamples => HasSelectedWord && ExamplesCount == 0;

    public ICommand SearchCommand { get; }
    public ICommand SelectWordCommand { get; }
    public ICommand QuickSearchCommand { get; }
    public ICommand PlayWordNormalAudioCommand { get; }
    public ICommand PlayWordSlowAudioCommand { get; }
    public ICommand PlayExampleAudioCommand { get; }
    public ICommand PlayExampleSlowAudioCommand { get; }
    public ICommand CopyWordCommand { get; }
    public ICommand OpenQuickLookupCommand { get; }
    public ICommand CloseQuickLookupCommand { get; }
    public ICommand SubmitQuickLookupCommand { get; }
    public ICommand ClearSearchCommand { get; }
    public ICommand BackCommand { get; }

    public async Task InitializeWithQueryAsync(string? query = null)
    {
        _searchCts?.Cancel();
        if (string.IsNullOrWhiteSpace(query)) return;
        string initial = query.Trim();
        _searchQuery = initial;
        OnPropertyChanged(nameof(SearchQuery));
        OnPropertyChanged(nameof(ShowInitialPlaceholder));
        await ExecuteSearchAsync();
    }

    private void TriggerDebouncedSearch(string query)
    {
        _searchCts?.Cancel();

        if (string.IsNullOrWhiteSpace(query))
        {
            SearchResults.Clear();
            SelectedWord = null;
            HasSearched = false;
            IsLoading = false;
            OnPropertyChanged(nameof(HasResults));
            OnPropertyChanged(nameof(HasNoResults));
            OnPropertyChanged(nameof(ShowInitialPlaceholder));
            return;
        }

        _searchCts = new CancellationTokenSource();
        var ct = _searchCts.Token;

        _ = Task.Run(async () =>
        {
            try
            {
                await Task.Delay(320, ct);
                await Application.Current.Dispatcher.InvokeAsync(async () =>
                {
                    if (!ct.IsCancellationRequested)
                    {
                        await ExecuteSearchAsync(ct);
                    }
                });
            }
            catch (TaskCanceledException)
            {
            }
        }, ct);
    }

    public async Task ExecuteSearchAsync(CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(SearchQuery)) return;

        string q = SearchQuery.Trim();
        IsLoading = true;
        HasSearched = true;

        try
        {
            var list = await _dictionaryService.LookupAsync(q, ct);
            if (ct.IsCancellationRequested || q != SearchQuery.Trim()) return;

            SearchResults.Clear();
            foreach (var item in list)
            {
                SearchResults.Add(item);
            }

            if (SearchResults.Count > 0)
            {
                SelectWord(SearchResults[0]);

                RecentSearches.Remove(q);
                RecentSearches.Insert(0, q);
                if (RecentSearches.Count > 8) RecentSearches.RemoveAt(RecentSearches.Count - 1);
                _notebook.Save("recent", RecentSearches);
            }
            else
            {
                SelectedWord = null;
            }
        }
        catch (OperationCanceledException)
        {
        }
        finally
        {
            IsLoading = false;
            OnPropertyChanged(nameof(HasResults));
            OnPropertyChanged(nameof(HasNoResults));
            OnPropertyChanged(nameof(ShowInitialPlaceholder));
        }
    }

    public void SelectWord(DictionaryWordEntry entry)
    {
        SelectedWord = entry;

        if (IsAutoPlayAudio && !string.IsNullOrWhiteSpace(entry.Simplified))
        {
            _ = ChineseAudioService.Instance.PlayAsync(entry.Simplified, rate: "+0%", pinyin: entry.Pinyin);
        }
    }

    public void PlayWordAudio(string rate = "+0%")
    {
        if (SelectedWord != null && !string.IsNullOrWhiteSpace(SelectedWord.Simplified))
        {
            _ = ChineseAudioService.Instance.PlayAsync(SelectedWord.Simplified, rate: rate, pinyin: SelectedWord.Pinyin);
        }
    }

    private async Task CopySelectedWordAsync()
    {
        if (SelectedWord == null || string.IsNullOrWhiteSpace(SelectedWord.Simplified)) return;

        try
        {
            Clipboard.SetText(SelectedWord.Simplified);
            IsCopied = true;

            _copyFeedbackCts?.Cancel();
            _copyFeedbackCts = new CancellationTokenSource();
            var ct = _copyFeedbackCts.Token;

            await Task.Delay(1800, ct);
            if (!ct.IsCancellationRequested)
            {
                IsCopied = false;
            }
        }
        catch
        {
        }
    }
}
