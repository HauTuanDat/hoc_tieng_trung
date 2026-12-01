using System.Globalization;
using System.Windows;
using System.Windows.Data;
using System.Windows.Media.Imaging;

namespace QuizApp.Views;

public sealed class RouteSceneConverter : IValueConverter
{
    private BitmapSource[] _scenes = [];

    public void SetArtwork(BitmapSource artwork)
    {
        // Keep all three islands in each scene so lesson markers stay over land.
        Rect[] regions =
        [
            new(0.00, 0.00, 1.00, 1.00),
            new(0.04, 0.02, 0.96, 0.96),
            new(0.07, 0.04, 0.93, 0.93),
            new(0.00, 0.05, 0.94, 0.94),
            new(0.05, 0.00, 0.92, 0.92),
            new(0.01, 0.07, 0.92, 0.92),
            new(0.08, 0.01, 0.92, 0.92),
            new(0.02, 0.01, 0.95, 0.95),
            new(0.05, 0.06, 0.94, 0.94),
            new(0.08, 0.08, 0.92, 0.92)
        ];

        _scenes = regions.Select(region =>
        {
            int x = (int)(region.X * artwork.PixelWidth);
            int y = (int)(region.Y * artwork.PixelHeight);
            int width = (int)(region.Width * artwork.PixelWidth);
            int height = (int)(region.Height * artwork.PixelHeight);
            var scene = new CroppedBitmap(artwork, new Int32Rect(x, y, width, height));
            scene.Freeze();
            return (BitmapSource)scene;
        }).ToArray();
    }

    public object Convert(object value, Type targetType, object parameter, CultureInfo culture) =>
        value is int index && index >= 0 && index < _scenes.Length ? _scenes[index] : DependencyProperty.UnsetValue;

    public object ConvertBack(object value, Type targetType, object parameter, CultureInfo culture) =>
        Binding.DoNothing;
}
