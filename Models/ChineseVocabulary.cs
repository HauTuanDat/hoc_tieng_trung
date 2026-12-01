using System.ComponentModel;
using System.Runtime.CompilerServices;

namespace QuizApp.Models;

public class ChineseVocabulary : INotifyPropertyChanged
{
    private bool _isMastered;
    private int _practiceCount;
    private DateTime? _lastPracticed;

    public event PropertyChangedEventHandler? PropertyChanged;

    public int Id { get; set; }
    public string Level { get; set; } = "HSK 1"; // "HSK 1" -> "HSK 6"
    public int OrderNumber { get; set; }
    public string Word { get; set; } = string.Empty; // Chữ Hán
    public string Pinyin { get; set; } = string.Empty; // Phiên âm
    public string Meaning { get; set; } = string.Empty; // Nghĩa tiếng Việt
    public string? ExampleHanzi { get; set; } // Ví dụ chữ Hán
    public string? ExamplePinyin { get; set; } // Ví dụ phiên âm
    public string? ExampleMeaning { get; set; } // Ví dụ nghĩa tiếng Việt

    public bool IsMastered
    {
        get => _isMastered;
        set
        {
            if (_isMastered != value)
            {
                _isMastered = value;
                OnPropertyChanged();
            }
        }
    }

    public int PracticeCount
    {
        get => _practiceCount;
        set
        {
            if (_practiceCount != value)
            {
                _practiceCount = value;
                OnPropertyChanged();
            }
        }
    }

    public DateTime? LastPracticed
    {
        get => _lastPracticed;
        set
        {
            if (_lastPracticed != value)
            {
                _lastPracticed = value;
                OnPropertyChanged();
                OnPropertyChanged(nameof(LearnedDateText));
            }
        }
    }

    public DateTime CreatedAt { get; set; } = DateTime.Now;

    internal int? Hsk30OrderNumber { get; init; }
    internal string? MeaningBeforeLocalization { get; init; }
    internal IReadOnlyList<string> SpeakingProgressKeys { get; init; } = [];

    public string DisplayText => $"{Word} ({Pinyin})";
    public bool IsPersonal => Level == "Cá nhân";
    public string LearnedDateText => LastPracticed.HasValue
        ? LastPracticed.Value.ToString("dd/MM/yyyy HH:mm")
        : CreatedAt.ToString("dd/MM/yyyy");

    protected void OnPropertyChanged([CallerMemberName] string? propertyName = null)
    {
        PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(propertyName));
    }
}
