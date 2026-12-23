using System.IO;
using System.Runtime.InteropServices;
using NAudio.Wave;

namespace QuizApp.Services;

internal static class MicrophoneSignal
{
    // The desktop recorder writes mono PCM16. Keep the time axis intact for tone alignment.
    internal static bool TryRemoveDrift(string input, string output)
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
        double originalEnergy = 0;
        int railRun = 0, clipped = 0;
        for (int i = 0; i < pcm.Length; i++)
        {
            double sample = pcm[i] / 32768.0;
            signal[i] = sample;
            originalEnergy += sample * sample;
            // Leave sustained clipping for the existing recording quality check.
            if (Math.Abs(sample) < 0.999) railRun = 0;
            else if (i == 0 || Math.Sign(pcm[i]) != Math.Sign(pcm[i - 1])) railRun = 1;
            else railRun++;
            if (railRun >= 3 && ++clipped >= 0.004 * format.SampleRate) return false;
        }

        HighPass(signal, format.SampleRate);
        Array.Reverse(signal);
        HighPass(signal, format.SampleRate);
        Array.Reverse(signal);

        double energy = 0, peak = 0;
        foreach (double sample in signal)
        {
            energy += sample * sample;
            peak = Math.Max(peak, Math.Abs(sample));
        }
        if (peak < 0.001 || energy >= 0.1225 * originalEnergy) return false;

        double gain = Math.Min(8, 0.65 / peak);
        for (int i = 0; i < pcm.Length; i++)
            pcm[i] = (short)Math.Round(signal[i] * gain * 32768);
        using var writer = new WaveFileWriter(output, format);
        writer.Write(bytes, 0, bytes.Length);
        return true;
    }

    // A second-order Butterworth applied in both directions avoids shifting syllables.
    private static void HighPass(double[] samples, int rate)
    {
        double k = Math.Tan(Math.PI * 65 / rate);
        double scale = 1 / (1 + Math.Sqrt(2) * k + k * k);
        double a1 = 2 * (k * k - 1) * scale;
        double a2 = (1 - Math.Sqrt(2) * k + k * k) * scale;
        double x1 = samples[0], x2 = x1, y1 = 0, y2 = 0;
        for (int i = 0; i < samples.Length; i++)
        {
            double x = samples[i];
            double y = scale * (x - 2 * x1 + x2) - a1 * y1 - a2 * y2;
            samples[i] = y;
            x2 = x1;
            x1 = x;
            y2 = y1;
            y1 = y;
        }
    }
}
