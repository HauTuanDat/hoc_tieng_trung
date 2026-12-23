using System.IO;
using System.Windows.Input;
using QuizApp.Models;
using QuizApp.Services;

namespace QuizApp.ViewModels;

public sealed class DrillViewModel : ViewModelBase
{
    private sealed record Question(string Prompt, string Answer, string[] Others, string? Audio = null, int Index = -1,
        Func<ListeningVocabulary>? VocabularyFactory = null, string? AudioPinyin = null);
    public ListeningVocabulary? Vocabulary { get; private set; }
    private readonly Action<bool>? _record;
    private Question[] _items = [];
    private int _index, _score, _audioRequest;
    private string? _path;
    private bool _answered, _matching;
    private readonly HashSet<string> _matched = [];
    private Question? Current => _items.ElementAtOrDefault(_index);
    public string Title { get; }
    public string Progress => _items.Length == 0 ? "" : $"Câu {Math.Min(_index + 1, _items.Length)}/{_items.Length}    ·    Đúng {_score}";
    public string Prompt => Current?.Prompt ?? (_items.Length == 0 ? "" : $"Đã hoàn thành · {_score}/{_items.Length} câu đúng");
    public string Feedback { get; private set; } = "Đang chuẩn bị bài…";
    public string AudioStatus { get; private set; } = "";
    public bool HasAudio => Current?.Audio != null;
    public bool CanNext => _answered;
    public bool? Correct { get; private set; }
    public bool Finished => _items.Length > 0 && Current == null;
    public SectionLink[] Choices { get; private set; } = [];
    public ICommand Play { get; }
    public ICommand Next { get; }
    public ICommand Again { get; }

    internal DrillViewModel(string title, Action<bool>? record)
    {
        Title = title;
        _record = record;
        Play = new RelayCommand(async () =>
        {
            if (Current?.Audio is not string audio) return;
            int request = ++_audioRequest;
            bool played = await ChineseAudioService.Instance.TryPlayAsync(audio, pinyin: Current.AudioPinyin);
            if (request != _audioRequest) return;
            AudioStatus = played ? "" : "Chưa phát được âm thanh. Kiểm tra loa và giọng đọc tiếng Trung.";
            OnPropertyChanged(nameof(AudioStatus));
        });
        Next = new RelayCommand(() => { if (_answered) { _index++; Show(); } });
        Again = new RelayCommand(() => { _index = _score = 0; _matched.Clear(); Show(); });
    }

    internal async Task LoadAsync(string kind, IHskService service, string level)
    {
        try
        {
            if (kind is "Match" or "ListenWords")
            {
                _matching = kind == "Match";
                var lessons = await service.GetStudyLessonsAsync(level);
                var words = lessons.SelectMany(l => l.Words).Where(w => !string.IsNullOrWhiteSpace(w.Word) && !string.IsNullOrWhiteSpace(w.Meaning))
                    .DistinctBy(w => w.Word).DistinctBy(w => w.Meaning).OrderBy(_ => Random.Shared.Next()).Take(_matching ? 6 : 10).ToArray();
                _items = words.Length < 2 ? [] : words.Select(w => _matching
                    ? new Question("Ghép chữ Hán với nghĩa sau\n" + w.Meaning, w.Word, words.Where(v => v != w).Select(v => v.Word).ToArray())
                    : new Question("Nghe từ rồi chọn nghĩa", w.Meaning, words.Where(v => v != w).Select(v => v.Meaning).Take(3).ToArray(), w.Word,
                        VocabularyFactory: () => ListeningVocabulary.ForWord(w, words, words.Where(v => v != w).Take(3).Append(w).Select(v => v.Meaning)),
                        AudioPinyin: w.Pinyin)).ToArray();
            }
            else _items = Examples(kind);
            Show();
        }
        catch (Exception ex)
        {
            System.Diagnostics.Debug.WriteLine(ex);
            Feedback = "Chưa tải được từ vựng. Hãy kiểm tra kết nối dữ liệu rồi mở lại bài.";
            OnPropertyChanged(nameof(Feedback));
        }
    }

    internal void LoadWords(ChineseVocabulary[] words, int[] indices, int? user)
    {
        _path = user is > 0 ? GuidedLessonSession.PathFor(user.Value, words) : null;
        _items = indices.Select(i => new Question(words[i].Word, words[i].Meaning,
            words.Select(w => w.Meaning).Distinct().Where(m => m != words[i].Meaning).OrderBy(_ => Random.Shared.Next()).Take(3).ToArray(), Index: i)).ToArray();
        Show();
    }

    private void Show()
    {
        StopAudio();
        _answered = false;
        Correct = null;
        Vocabulary = Current?.VocabularyFactory?.Invoke();
        AudioStatus = "";
        Feedback = _items.Length == 0 ? "Khóa này chưa có đủ từ để luyện." : "";
        Choices = Current is { } q ? q.Others.Append(q.Answer).Where(s => !_matched.Contains(s)).OrderBy(_ => Random.Shared.Next())
            .Select(s => new SectionLink(s, new RelayCommand(() => Answer(q, s), () => !_answered))).ToArray() : [];
        OnPropertyChanged(string.Empty);
    }

    private void Answer(Question question, string selected)
    {
        if (_answered || Current != question) return;
        _answered = true;
        Vocabulary?.Complete();
        bool correct = selected == question.Answer;
        Correct = correct;
        if (correct) _score++;
        if (_matching) _matched.Add(question.Answer);
        _record?.Invoke(correct);
        Feedback = (correct ? "✓ Chính xác!  " : "✕ Chưa đúng. Đáp án là ") +
            question.Answer;
        if (Vocabulary is { Target: var target })
            Feedback += $"\n{target.Hanzi} · {target.Pinyin}" + (target.Meaning == question.Answer ? "" : $" · {target.Meaning}");
        if (_path != null)
        {
            try
            {
                var saved = GuidedLessonSession.ReadSaved<GuidedLessonSession>(_path);
                if (saved != null && question.Index >= 0 && question.Index < saved.Words.Length)
                {
                    saved.Words[question.Index].NeedsReview = !correct;
                    saved.Save(_path);
                }
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
                Feedback += " · Chưa lưu được kết quả trên máy.";
            }
        }
        OnPropertyChanged(string.Empty);
        CommandManager.InvalidateRequerySuggested();
    }

    internal void StopAudio()
    {
        if (_audioRequest > 0 || Vocabulary != null) { ++_audioRequest; ChineseAudioService.Instance.Stop(); }
    }

    private static Question Sentence(string prompt, string answer, string[] others, ListeningTerm sentence, params ListeningTerm[] terms) =>
        new(prompt, answer, others, sentence.Hanzi, VocabularyFactory: () => new ListeningVocabulary(sentence, terms));

    private static Question[] Examples(string kind) => kind switch
    {
        "Reading" => [
            new("我叫小明。我家有四口人，爸爸、妈妈、妹妹和我。\nGia đình Tiểu Minh có mấy người?", "Bốn người", ["Hai người", "Ba người", "Năm người"]),
            new("今天是星期六。小雨上午去学校，下午和妈妈去商店。\nBuổi chiều Tiểu Vũ đi đâu?", "Cửa hàng", ["Trường học", "Bệnh viện", "Nhà bạn"]),
            new("哥哥喜欢喝茶，不喜欢喝咖啡。我喜欢喝水。\nAnh trai thích uống gì?", "Trà", ["Cà phê", "Nước", "Sữa"]),
            new("现在八点了。小王九点去上课，十二点回家吃饭。\nTiểu Vương về nhà lúc mấy giờ?", "12 giờ", ["8 giờ", "9 giờ", "10 giờ"]),
            new("桌子上有一本书和一个杯子。我的猫在桌子下面。\nCon mèo ở đâu?", "Dưới bàn", ["Trên bàn", "Trong cốc", "Trên ghế"])],
        "Fill" => [
            new("我 ___ 越南人。\nTôi là người Việt Nam.", "是", ["在", "有", "喝"]),
            new("你喜欢喝茶 ___？\nBạn thích uống trà không?", "吗", ["的", "很", "和"]),
            new("这是我 ___ 书。\nĐây là sách của tôi.", "的", ["吗", "在", "也"]),
            new("桌子上 ___ 一个杯子。\nTrên bàn có một chiếc cốc.", "有", ["喝", "去", "很"]),
            new("她 ___ 学校学习。\nCô ấy học ở trường.", "在", ["是", "和", "的"]),
            new("我 ___ 妹妹都喜欢吃饺子。\nTôi và em gái đều thích ăn sủi cảo.", "和", ["很", "吗", "在"])],
        "ListenSentences" => [
            Sentence("Người nói muốn uống gì?", "Trà", ["Cà phê", "Nước", "Sữa"], new("我想喝茶。", "Wǒ xiǎng hē chá.", "Tôi muốn uống trà."),
                new("我", "wǒ", "tôi"), new("想", "xiǎng", "muốn"), new("喝", "hē", "uống"), new("茶", "chá", "trà")),
            Sentence("Người nói đi đâu?", "Trường học", ["Nhà", "Cửa hàng", "Bệnh viện"], new("我现在去学校。", "Wǒ xiànzài qù xuéxiào.", "Bây giờ tôi đi đến trường."),
                new("我", "wǒ", "tôi"), new("现在", "xiànzài", "bây giờ"), new("去", "qù", "đi"), new("学校", "xuéxiào", "trường học")),
            Sentence("Bây giờ là mấy giờ?", "8 giờ", ["6 giờ", "7 giờ", "9 giờ"], new("现在八点。", "Xiànzài bā diǎn.", "Bây giờ là tám giờ."),
                new("现在", "xiànzài", "bây giờ"), new("八", "bā", "tám"), new("点", "diǎn", "giờ")),
            Sentence("Ai thích ăn táo?", "Em gái", ["Chị gái", "Mẹ", "Bố"], new("我妹妹喜欢吃苹果。", "Wǒ mèimei xǐhuan chī píngguǒ.", "Em gái tôi thích ăn táo."),
                new("我", "wǒ", "tôi"), new("妹妹", "mèimei", "em gái"), new("喜欢", "xǐhuan", "thích"), new("吃", "chī", "ăn"), new("苹果", "píngguǒ", "táo")),
            Sentence("Quyển sách ở đâu?", "Trên bàn", ["Dưới bàn", "Trên ghế", "Trong túi"], new("书在桌子上。", "Shū zài zhuōzi shang.", "Sách ở trên bàn."),
                new("书", "shū", "sách"), new("在", "zài", "ở"), new("桌子", "zhuōzi", "bàn"), new("上", "shang", "trên"))],
        _ => throw new ArgumentOutOfRangeException(nameof(kind))
    };
}
