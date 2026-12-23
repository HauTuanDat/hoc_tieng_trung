using System.Runtime.InteropServices;
using System.Text;
using NAudio.MediaFoundation;
using NAudio.Wave;
using QuizApp.Services;

namespace MocNgu.Web;

internal static class MobilePronunciationAudioHelper
{
    internal static bool TryEnsureStandardWav(string inputPath, string outputWavPath, ILogger logger, out string error)
    {
        error = "";
        try
        {
            if (Path.GetExtension(inputPath).Equals(".wav", StringComparison.OrdinalIgnoreCase))
            {
                try
                {
                    using var waveReader = new WaveFileReader(inputPath);
                    if (waveReader.WaveFormat.Encoding == WaveFormatEncoding.Pcm &&
                        waveReader.WaveFormat.SampleRate == 16000 &&
                        waveReader.WaveFormat.Channels == 1 &&
                        waveReader.WaveFormat.BitsPerSample == 16)
                    {
                        WaveFileWriter.CreateWaveFile(outputWavPath, waveReader);
                        return true;
                    }
                }
                catch
                {
                    // Fall through to MediaFoundationReader below
                }
            }

            using (var fs = File.OpenRead(inputPath))
            {
                if (IsPcmWave(fs))
                {
                    File.Copy(inputPath, outputWavPath, overwrite: true);
                    return true;
                }
            }

            if (!OperatingSystem.IsWindows())
            {
                error = "Máy chủ không chạy Windows nên chỉ chấp nhận định dạng WAV PCM 16-bit.";
                return false;
            }

            MediaFoundationApi.Startup();
            using var reader = new MediaFoundationReader(inputPath);
            var targetFormat = new WaveFormat(16000, 16, 1);
            using var resampler = new MediaFoundationResampler(reader, targetFormat) { ResamplerQuality = 60 };
            WaveFileWriter.CreateWaveFile(outputWavPath, resampler);
            return true;
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Failed to decode mobile audio file: {InputPath}", inputPath);
            error = "Không đọc được định dạng âm thanh từ thiết bị di động.";
            return false;
        }
    }

    internal static object ToCriterionDto(PronunciationCriterion c) => new
    {
        c.Score,
        c.Maximum,
        c.Evaluated,
        c.Targets
    };

    internal static bool TryHighPassMobileRescue(string input, string output)
    {
        try
        {
            using var reader = new WaveFileReader(input);
            var format = reader.WaveFormat;
            if (format.Encoding != WaveFormatEncoding.Pcm || format.Channels != 1 ||
                format.BitsPerSample != 16 || format.SampleRate != 16000 ||
                reader.Length < 4800 || reader.Length > 30 * format.AverageBytesPerSecond)
                return false;

            var bytes = new byte[reader.Length];
            reader.ReadExactly(bytes);
            var pcm = MemoryMarshal.Cast<byte, short>(bytes);
            var signal = new double[pcm.Length];
            for (int i = 0; i < pcm.Length; i++)
                signal[i] = pcm[i] / 32768.0;

            ApplyButterworthHighPass(signal, format.SampleRate, 85.0);
            Array.Reverse(signal);
            ApplyButterworthHighPass(signal, format.SampleRate, 85.0);
            Array.Reverse(signal);

            double peak = 0;
            foreach (double sample in signal)
                peak = Math.Max(peak, Math.Abs(sample));
            if (peak < 0.002) return false;

            double gain = Math.Min(6.0, 0.65 / peak);
            for (int i = 0; i < pcm.Length; i++)
            {
                double scaled = Math.Clamp(signal[i] * gain * 32768.0, -32767.0, 32767.0);
                pcm[i] = (short)Math.Round(scaled);
            }

            using var writer = new WaveFileWriter(output, format);
            writer.Write(bytes, 0, bytes.Length);
            return true;
        }
        catch
        {
            return false;
        }
    }

    internal static bool TryEstimatePartialScore(PronunciationAssessment result, out int estimated, out int? lowerBound, out int? upperBound)
    {
        estimated = 0;
        lowerBound = null;
        upperBound = null;

        if (result.ScoreLower is int sLow && result.ScoreUpper is int sHigh)
        {
            estimated = (sLow + sHigh + 1) / 2;
            lowerBound = sLow;
            upperBound = sHigh;
            return true;
        }

        if (result.Status is not ("ok" or "model_disagreement") || result.Scores is not PronunciationScores scores)
            return false;

        var targetRows = (result.Syllables ?? [])
            .Where(r => r.Hanzi is not null)
            .ToArray();
        if (targetRows.Length == 0)
            return false;

        int recognizedRows = targetRows.Count(r =>
            r.Outcome is "match" or "tone_mismatch" or "tone_uncertain" or "syllable_mismatch");
        if (recognizedRows == 0 || recognizedRows * 2 < targetRows.Length)
            return false;

        var applicable = new[]
        {
            (Criterion: scores.Initials, IsTone: false),
            (Criterion: scores.Finals, IsTone: false),
            (Criterion: scores.Tones, IsTone: true),
            (Criterion: scores.Syllables, IsTone: false),
            (Criterion: scores.Naturalness, IsTone: false)
        }.Where(x => x.Criterion.Targets > 0).ToArray();

        int totalMax = applicable.Sum(x => x.Criterion.Maximum);
        int scoredMax = applicable.Where(x => x.Criterion.Score.HasValue).Sum(x => x.Criterion.Maximum);
        if (totalMax <= 0 || scoredMax * 2 < totalMax)
            return false;

        int toneEligibleUnmeasured = targetRows.Count(r => r.Outcome == "tone_uncertain");
        double lowPoints = 0;
        double highPoints = 0;

        foreach (var (c, isTone) in applicable)
        {
            if (c.Score is int cScore && c.Evaluated >= c.Targets)
            {
                lowPoints += cScore;
                highPoints += cScore;
            }
            else if (c.Score is int partialScore && c.Evaluated > 0 && c.Targets > 0)
            {
                double knownRatio = (double)c.Evaluated / c.Targets;
                int unmeasured = Math.Max(0, c.Targets - c.Evaluated);
                int optimisticUnmeasured = isTone ? Math.Min(unmeasured, toneEligibleUnmeasured) : unmeasured;
                double measuredPoints = partialScore * knownRatio;
                lowPoints += measuredPoints;
                highPoints += measuredPoints + c.Maximum * ((double)optimisticUnmeasured / c.Targets);
            }
            else if (c.Targets > 0)
            {
                int optimisticUnmeasured = isTone ? Math.Min(c.Targets, toneEligibleUnmeasured) : c.Targets;
                highPoints += c.Maximum * ((double)optimisticUnmeasured / c.Targets);
            }
        }

        int low = Math.Clamp((int)Math.Round(100.0 * lowPoints / totalMax) - result.ExtraPenalty, 0, 100);
        int high = Math.Clamp((int)Math.Round(100.0 * highPoints / totalMax) - result.ExtraPenalty, low, 100);

        bool hasToneMismatch = result.ToneCap || targetRows.Any(r =>
            r.Outcome == "tone_mismatch" || r.ToneFeedback is "different" or "partial");
        if (hasToneMismatch)
        {
            low = Math.Min(low, 69);
            high = Math.Min(high, 69);
        }

        lowerBound = low;
        upperBound = high;
        estimated = (low + high + 1) / 2;
        return true;
    }

    internal static string BuildAssessmentMessage(PronunciationAssessment result, int? finalScore, bool isEstimated)
    {
        var rows = result.Syllables ?? [];
        bool hasSyllableMismatch = rows.Any(s => s.Outcome is "syllable_mismatch" or "missing");
        bool hasToneMismatch = result.ToneCap || rows.Any(s =>
            s.Outcome == "tone_mismatch" || s.ToneFeedback is "different" or "partial");

        if (finalScore is int score)
        {
            if (hasSyllableMismatch)
                return "Một số âm tiết chưa khớp mẫu. Xem chỉ dẫn từng chữ bên dưới để chỉnh lại.";
            if (hasToneMismatch)
                return "Âm tiết đã đúng nhưng thanh điệu cần chỉnh lại (xem chỉ dẫn bên dưới).";
            if (isEstimated)
                return "Phát âm khá rõ! Một âm ngắn/thanh nhẹ được ước tính điểm thanh điệu.";
            if (score >= 85)
                return "Phát âm rất chuẩn và rõ thanh điệu!";
            if (score >= 70)
                return "Phát âm khá tốt! Hãy nghe lại để trau chuốt độ tự nhiên.";
            return "Hãy bấm Nghe mẫu rồi đọc chậm, rõ từng âm hơn nhé.";
        }

        if (result.Status is "ok" or "model_disagreement" && result.Scores is PronunciationScores partial)
        {
            var missing = new[]
            {
                partial.Initials.Targets > 0 && (partial.Initials.Score is null || partial.Initials.Evaluated < partial.Initials.Targets) ? "phụ âm đầu" : null,
                partial.Finals.Targets > 0 && (partial.Finals.Score is null || partial.Finals.Evaluated < partial.Finals.Targets) ? "phần vần" : null,
                partial.Tones.Targets > 0 && (partial.Tones.Score is null || partial.Tones.Evaluated < partial.Tones.Targets) ? "thanh điệu" : null
            }.OfType<string>().ToArray();

            if (missing.Length > 0)
                return $"Chưa đo đủ dữ liệu về {string.Join(", ", missing)}. Hãy đọc rõ và đều giọng hơn.";
        }

        return DescribeStatus(result.Status);
    }

    internal static string BuildSyllableCoachNote(PronunciationSyllable s)
    {
        if (s.Outcome == "match") return string.Empty;
        string label = string.IsNullOrWhiteSpace(s.Hanzi)
            ? (s.Pinyin ?? "Âm này")
            : (string.IsNullOrWhiteSpace(s.Pinyin) ? s.Hanzi : $"{s.Hanzi} ({s.Pinyin})");

        int expectedTone = DetectExpectedTone(s.Pinyin);
        return s.Outcome switch
        {
            "tone_mismatch" when s.Tone is int actual && actual != expectedTone =>
                $"Âm {s.Hanzi ?? label} đọc giống {FormatToneName(actual)}, cần {FormatToneAdvice(expectedTone)} ({s.Pinyin}).",
            "tone_mismatch" =>
                $"Âm {label}: cần {FormatToneAdvice(expectedTone)}.",
            "tone_uncertain" when expectedTone == 5 =>
                $"Âm {label} là thanh nhẹ: hãy đọc ngắn, nhẹ và hạ nhỏ giọng hơn chữ đứng trước.",
            "tone_uncertain" =>
                $"Âm {label}: chưa đo rõ đường cao độ, hãy kéo rõ nguyên âm để giữ {FormatToneName(expectedTone)}.",
            "syllable_mismatch" when !string.IsNullOrWhiteSpace(s.SegmentFeedback) =>
                $"Âm {label}: {s.SegmentFeedback}.",
            "syllable_mismatch" =>
                $"Âm {label}: phụ âm đầu hoặc phần vần chưa khớp mẫu.",
            "missing" =>
                $"Chưa nghe rõ âm {label} trong bản thu.",
            "extra" =>
                "Phát hiện âm đọc thừa ngoài nội dung thẻ.",
            _ =>
                $"Âm {label}: tín hiệu chưa thật rõ, hãy nghe mẫu rồi đọc chậm lại."
        };
    }

    internal static string DescribeStatus(string status) => status switch
    {
        "ok" => "Chưa đủ tín hiệu thanh điệu để chấm trọn vẹn, hãy đọc rõ và đều giọng hơn.",
        "model_disagreement" => "Nhận dạng âm vị chưa thống nhất rõ, hãy đọc lại rõ ràng hơn.",
        "ipa_uncertain" => "Chưa tách rõ âm tiết hoặc thanh điệu. Hãy đọc chậm bằng giọng tự nhiên.",
        "no_speech" or "too_short" => "Bản thu quá ngắn hoặc chưa có tiếng nói.",
        "too_quiet" or "noise_only" => "Giọng đọc quá nhỏ hoặc tiếng ồn nền lớn. Hãy đưa mic gần hơn.",
        "low_frequency_noise" => "Có tiếng ù trầm lấn át giọng nói. Hãy thu lại ở nơi yên tĩnh hơn.",
        "clipped" => "Âm lượng bị rè/vỡ tiếng. Hãy để điện thoại cách miệng khoảng 15–20 cm.",
        "too_long" => "Bản thu dài quá 30 giây.",
        "timeout" => "Bộ chấm phản hồi quá lâu, vui lòng thử lại với bản thu ngắn hơn.",
        "not_installed" => "Bộ chấm phát âm AI trên máy chủ hiện chưa sẵn sàng.",
        _ => "Chưa đủ tín hiệu rõ để tính tổng điểm, hãy thử thu âm lại."
    };

    internal static void TryDelete(string path)
    {
        try { if (File.Exists(path)) File.Delete(path); } catch { }
    }

    private static bool IsPcmWave(Stream stream)
    {
        if (stream.Length < 44) return false;
        using var reader = new BinaryReader(stream, Encoding.ASCII, leaveOpen: true);
        bool Header(string id) => Encoding.ASCII.GetString(reader.ReadBytes(4)) == id;
        if (!Header("RIFF")) return false;
        reader.ReadUInt32();
        if (!Header("WAVE") || !Header("fmt ")) return false;
        uint fmtLen = reader.ReadUInt32();
        ushort formatTag = reader.ReadUInt16();
        ushort channels = reader.ReadUInt16();
        uint rate = reader.ReadUInt32();
        return fmtLen >= 16 && formatTag == 1 && channels is 1 or 2 && rate is >= 8000 and <= 48000;
    }

    private static void ApplyButterworthHighPass(double[] samples, int rate, double cutoffHz)
    {
        double k = Math.Tan(Math.PI * cutoffHz / rate);
        double scale = 1.0 / (1.0 + Math.Sqrt(2.0) * k + k * k);
        double a1 = 2.0 * (k * k - 1.0) * scale;
        double a2 = (1.0 - Math.Sqrt(2.0) * k + k * k) * scale;
        double x1 = samples[0], x2 = x1, y1 = 0, y2 = 0;
        for (int i = 0; i < samples.Length; i++)
        {
            double x = samples[i];
            double y = scale * (x - 2.0 * x1 + x2) - a1 * y1 - a2 * y2;
            samples[i] = y;
            x2 = x1;
            x1 = x;
            y2 = y1;
            y1 = y;
        }
    }

    private static int DetectExpectedTone(string? pinyin)
    {
        if (string.IsNullOrWhiteSpace(pinyin)) return 5;
        foreach (char ch in pinyin)
        {
            if ("āēīōūǖĀĒĪŌŪǕ".Contains(ch)) return 1;
            if ("áéíóúǘÁÉÍÓÚǗ".Contains(ch)) return 2;
            if ("ǎěǐǒǔǚǍĚǏǑǓǙ".Contains(ch)) return 3;
            if ("àèìòùǜÀÈÌÒÙǛ".Contains(ch)) return 4;
        }
        char last = pinyin.Trim()[^1];
        return last is >= '1' and <= '5' ? last - '0' : 5;
    }

    private static string FormatToneName(int tone) => tone == 5 ? "thanh nhẹ" : $"thanh {tone}";

    private static string FormatToneAdvice(int tone) => tone switch
    {
        1 => "giữ giọng cao đều thanh 1",
        2 => "đưa giọng đi lên rõ thanh 2",
        3 => "hạ thấp giọng tự nhiên thanh 3",
        4 => "nhấn dứt khoát từ cao xuống thấp thanh 4",
        _ => "đọc ngắn và nhẹ ở thanh nhẹ"
    };
}
