using System.Windows;
using System.Windows.Controls;
using System.Windows.Ink;
using System.Windows.Media;
using System.Windows.Shapes;
using QuizApp.ViewModels;

namespace QuizApp.Views;

public partial class HandwritingPracticeView : UserControl
{
    private sealed record Character(string Label, string Hanzi, Point[][] Strokes);

    // Coordinates match the 280 x 280 writing grid, in standard stroke order.
    private static readonly Character[] Characters =
    [
        new("一 · yī · một", "一", [[new(54, 146), new(226, 135)]]),
        new("二 · èr · hai", "二", [[new(84, 93), new(196, 87)], [new(50, 192), new(230, 181)]]),
        new("三 · sān · ba", "三", [[new(79, 76), new(202, 69)], [new(94, 133), new(186, 128)], [new(46, 208), new(234, 196)]]),
        new("十 · shí · mười", "十", [[new(54, 121), new(227, 111)], [new(141, 47), new(136, 230)]]),
        new("人 · rén · người", "人", [[new(144, 50), new(137, 112), new(109, 170), new(53, 221)], [new(138, 109), new(166, 158), new(223, 219)]]),
        new("口 · kǒu · miệng", "口", [[new(76, 82), new(84, 205)], [new(76, 82), new(207, 75), new(193, 195)], [new(84, 197), new(193, 192)]]),
        new("木 · mù · cây", "木", [[new(52, 105), new(228, 97)], [new(143, 45), new(138, 235)], [new(135, 106), new(104, 155), new(52, 198)], [new(143, 108), new(174, 155), new(224, 197)]])
    ];

    private Character? _character;
    private int _accepted;

    public HandwritingPracticeView()
    {
        InitializeComponent();
        WritingSurface.DefaultDrawingAttributes = new DrawingAttributes
        {
            Color = Color.FromRgb(19, 79, 58),
            Width = 7,
            Height = 7,
            IgnorePressure = true
        };
        CharacterPicker.ItemsSource = Characters;
        CharacterPicker.SelectedIndex = 0;
    }

    private void OnCharacterChanged(object sender, SelectionChangedEventArgs e)
    {
        if (CharacterPicker.SelectedItem is not Character character) return;
        _character = character;
        CharacterText.Text = character.Hanzi;
        Reset();
    }

    private void OnStrokeCollected(object sender, InkCanvasStrokeCollectedEventArgs e)
    {
        if (_character is null || _accepted >= _character.Strokes.Length) return;

        var points = e.Stroke.StylusPoints.Select(point => point.ToPoint()).ToArray();
        if (!MatchesStroke(points, _character.Strokes[_accepted]))
        {
            WritingSurface.Strokes.Remove(e.Stroke);
            Feedback.Text = $"Nét {_accepted + 1} chưa đúng. Hãy kiểm tra vị trí, hướng và thứ tự nét rồi thử lại.";
            return;
        }

        _accepted++;
        if (_accepted == _character.Strokes.Length && DataContext is HandwritingPracticeScreen screen)
            screen.Completed?.Invoke(true);
        UpdateGuide();
        Feedback.Text = _accepted == _character.Strokes.Length
            ? "Hoàn thành! Bạn đã viết đúng thứ tự nét."
            : "Đúng rồi. Viết tiếp nét kế tiếp nhé.";
    }

    internal static bool MatchesStroke(Point[] input, Point[] template)
    {
        double inputLength = Measure(input);
        double templateLength = Measure(template);
        if (inputLength < templateLength * 0.6 || inputLength > templateLength * 1.6) return false;
        if ((input[0] - template[0]).Length > 35 || (input[^1] - template[^1]).Length > 35) return false;

        var actual = Sample(input, inputLength);
        var expected = Sample(template, templateLength);
        var distances = actual.Zip(expected, (first, second) => (first - second).Length).ToArray();
        return distances.Average() <= 24 && distances.Max() <= 45;
    }

    private static double Measure(Point[] points)
    {
        double length = 0;
        for (int i = 1; i < points.Length; i++)
            length += (points[i] - points[i - 1]).Length;
        return length;
    }

    private static Point[] Sample(Point[] points, double length)
    {
        var samples = new Point[13];
        samples[0] = points[0];
        samples[^1] = points[^1];
        int segment = 1;
        double traveled = 0;
        double segmentLength = (points[1] - points[0]).Length;

        for (int i = 1; i < samples.Length - 1; i++)
        {
            double target = length * i / (samples.Length - 1);
            while (segment < points.Length - 1 && traveled + segmentLength < target)
            {
                traveled += segmentLength;
                segment++;
                segmentLength = (points[segment] - points[segment - 1]).Length;
            }

            samples[i] = points[segment - 1] +
                (points[segment] - points[segment - 1]) * ((target - traveled) / segmentLength);
        }

        return samples;
    }

    private void Reset()
    {
        _accepted = 0;
        WritingSurface.Strokes.Clear();
        Feedback.Text = "Bắt đầu từ nét đầu tiên. Chấm tròn là điểm đặt bút khi bật gợi ý.";
        UpdateGuide();
    }

    private void UpdateGuide()
    {
        if (_character is null) return;
        Guides.Children.Clear();
        int total = _character.Strokes.Length;
        bool complete = _accepted == total;
        ProgressText.Text = $"Đã viết {_accepted}/{total} nét";
        NextButton.IsEnabled = complete;
        WritingSurface.EditingMode = complete ? InkCanvasEditingMode.None : InkCanvasEditingMode.Ink;
        if (complete || ShowHint.IsChecked != true) return;

        var expected = _character.Strokes[_accepted];
        Guides.Children.Add(new Polyline
        {
            Points = new PointCollection(expected),
            Stroke = Brushes.MediumSeaGreen,
            StrokeThickness = 4,
            StrokeDashArray = new DoubleCollection([2, 2])
        });
        var start = new Ellipse { Width = 12, Height = 12, Fill = Brushes.SeaGreen };
        Canvas.SetLeft(start, expected[0].X - 6);
        Canvas.SetTop(start, expected[0].Y - 6);
        Guides.Children.Add(start);
    }

    private void OnHintChanged(object sender, RoutedEventArgs e) => UpdateGuide();
    private void OnReset(object sender, RoutedEventArgs e) => Reset();
    private void OnNext(object sender, RoutedEventArgs e) =>
        CharacterPicker.SelectedIndex = (CharacterPicker.SelectedIndex + 1) % Characters.Length;
    private void OnTyping(object sender, RoutedEventArgs e)
    {
        if (DataContext is HandwritingPracticeScreen screen) screen.OpenTyping();
    }
}