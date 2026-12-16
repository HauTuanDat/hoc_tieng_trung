using System.Windows.Controls;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Diagnostics;
using System.IO;
using System.Media;
using QuizApp.Models;
using QuizApp.Services;
using QuizApp.ViewModels;

namespace QuizApp.Views;

public partial class GameMapView : UserControl
{
    public GameMapView()
    {
        InitializeComponent();
        Unloaded += (_, _) => StopFoxPreview();
    }

    private readonly Stopwatch _clock = Stopwatch.StartNew();
    private double _started = double.NegativeInfinity;
    private int _lastPose = -1;
    private CroppedBitmap[]? _poses;
    private SoundPlayer[]? _sounds;
    private float _previousTime;

    private void FoxVisibilityChanged(object sender, DependencyPropertyChangedEventArgs e)
    {
        StopFoxPreview();
        if ((bool)e.NewValue) CompositionTarget.Rendering += DrawFox;
    }

    private void StopFoxPreview()
    {
        CompositionTarget.Rendering -= DrawFox;
        _started = double.NegativeInfinity;
    }

    private void PreviewFireClaw(object sender, RoutedEventArgs e)
    {
        _started = _clock.Elapsed.TotalSeconds;
        _previousTime = 0;
    }

    private void DrawFox(object? sender, EventArgs e)
    {
        if (FoxPose == null) return;
        if (_poses == null)
        {
            var atlas = new BitmapImage(new Uri("pack://application:,,,/QuizApp;component/Assets/Arena/fire-claw.png"));
            _poses = FireClaw.Frames.Select(f => new CroppedBitmap(atlas, new Int32Rect(f.X, f.Y, f.W, f.H))).ToArray();
        }
        double now = _clock.Elapsed.TotalSeconds;
        float t = (float)(now - _started);
        int pose = FireClaw.Pose(t);
        if (_lastPose != pose)
        {
            FoxPose.Source = _poses[pose];
            FoxPose.Width = _poses[pose].PixelWidth * .248;
            FoxPose.Height = _poses[pose].PixelHeight * .248;
            _lastPose = pose;
        }
        bool reduced = DataContext is GameMapViewModel { ReduceEffects: true };
        double lift = reduced ? 0 : FireClaw.Lift(t);
        FoxMove.X = reduced ? 0 : FireClaw.Reach(t) * Math.Clamp((FoxStage.ActualWidth - FoxPose.Width) / 2, 0, 75);
        FoxMove.Y = -16 * lift;
        FoxBreath.ScaleY = pose == 0 && !reduced ? 1 + .018 * Math.Sin(now * 2.9) : 1;
        ShadowMove.X = FoxMove.X;
        ((FrameworkElement)ShadowMoveHost).Opacity = 1 - .5 * lift;
        if (!SoundService.Instance.IsMuted && _previousTime < FireClaw.Contact && t < FireClaw.Finish)
        {
            _sounds ??= [MakeSound(false), MakeSound(true)];
            if (t >= FireClaw.Contact) _sounds[1].Play();
            else if (_previousTime < FireClaw.Launch && t >= FireClaw.Launch) _sounds[0].Play();
        }
        _previousTime = t;
    }

    private static SoundPlayer MakeSound(bool impact)
    {
        var data = FireClaw.Sound(impact);
        var stream = new MemoryStream();
        using (var w = new BinaryWriter(stream, System.Text.Encoding.ASCII, true))
        {
            w.Write("RIFF"u8); w.Write(36 + data.Length * 2); w.Write("WAVEfmt "u8);
            w.Write(16); w.Write((short)1); w.Write((short)1); w.Write(FireClaw.SampleRate);
            w.Write(FireClaw.SampleRate * 2); w.Write((short)2); w.Write((short)16);
            w.Write("data"u8); w.Write(data.Length * 2);
            foreach (var sample in data) w.Write((short)(sample * short.MaxValue));
        }
        stream.Position = 0;
        return new SoundPlayer(stream);
    }
}
