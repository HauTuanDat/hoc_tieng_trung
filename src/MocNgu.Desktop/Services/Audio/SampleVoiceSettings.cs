using System.ComponentModel;

namespace QuizApp.Services;

public sealed record SampleVoice(string Id, string Label);

public sealed class SampleVoiceSettings : INotifyPropertyChanged
{
    public static SampleVoiceSettings Instance { get; } = new();

    public IReadOnlyList<SampleVoice> Voices { get; }
    public string SetupHint =>
        "Giọng Google cần GOOGLE_TTS_ACCESS_TOKEN và GOOGLE_TTS_PROJECT. Giọng Azure cần SPEECH_KEY và SPEECH_REGION.";

    private string _selectedVoice;
    public string SelectedVoice
    {
        get => _selectedVoice;
        set
        {
            if (value == _selectedVoice || !Voices.Any(voice => voice.Id == value)) return;
            _selectedVoice = value;
            PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nameof(SelectedVoice)));
        }
    }

    public event PropertyChangedEventHandler? PropertyChanged;

    private SampleVoiceSettings()
    {
        var voices = WindowsMandarinSpeech.InstalledVoices().ToList();
        if (ChineseAudioService.IsMicrosoftSpeechConfigured)
        {
            voices.Add(new("zh-CN-XiaoyanNeural", "Xiaoyan · nữ (Azure)"));
            voices.Add(new("zh-CN-YunyeNeural", "Yunye · nam (Azure)"));
            voices.Add(new("zh-CN-YunyangNeural", "Yunyang (云扬) · nam (Azure)"));
        }
        if (ChineseAudioService.IsGoogleSpeechConfigured)
        {
            voices.Add(new("cmn-CN-Standard-A", "Standard A · nữ (Google Cloud)"));
            voices.Add(new("cmn-CN-Wavenet-A", "WaveNet A · nữ (Google Cloud)"));
            voices.Add(new("cmn-CN-Wavenet-B", "WaveNet B · nam (Google Cloud)"));
        }
        Voices = voices.AsReadOnly();
        _selectedVoice = WindowsMandarinSpeech.YaoyaoVoiceId ?? voices.FirstOrDefault()?.Id ?? string.Empty;
    }
}
