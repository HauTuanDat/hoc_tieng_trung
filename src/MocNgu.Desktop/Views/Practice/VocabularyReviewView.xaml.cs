using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace QuizApp.Views;

public partial class VocabularyReviewView : UserControl
{
    public static readonly DependencyProperty PagePaddingProperty =
        DependencyProperty.Register(
            nameof(PagePadding),
            typeof(Thickness),
            typeof(VocabularyReviewView),
            new PropertyMetadata(new Thickness(24, 14, 24, 26)));

    public static readonly DependencyProperty HeroHeightProperty =
        DependencyProperty.Register(
            nameof(HeroHeight),
            typeof(double),
            typeof(VocabularyReviewView),
            new PropertyMetadata(172d));

    public static readonly DependencyProperty RoundedClipRadiusProperty =
        DependencyProperty.RegisterAttached(
            "RoundedClipRadius",
            typeof(double),
            typeof(VocabularyReviewView),
            new PropertyMetadata(0d, OnRoundedClipRadiusChanged));

    public Thickness PagePadding
    {
        get => (Thickness)GetValue(PagePaddingProperty);
        set => SetValue(PagePaddingProperty, value);
    }

    public double HeroHeight
    {
        get => (double)GetValue(HeroHeightProperty);
        set => SetValue(HeroHeightProperty, value);
    }

    public VocabularyReviewView()
    {
        InitializeComponent();
        SizeChanged += OnViewSizeChanged;
    }

    public static double GetRoundedClipRadius(DependencyObject obj) =>
        (double)obj.GetValue(RoundedClipRadiusProperty);

    public static void SetRoundedClipRadius(DependencyObject obj, double value) =>
        obj.SetValue(RoundedClipRadiusProperty, value);

    private static void OnRoundedClipRadiusChanged(DependencyObject d, DependencyPropertyChangedEventArgs e)
    {
        if (d is FrameworkElement fe)
        {
            fe.SizeChanged -= OnClippedElementSizeChanged;
            fe.Loaded -= OnClippedElementLoaded;

            if ((double)e.NewValue > 0)
            {
                fe.SizeChanged += OnClippedElementSizeChanged;
                fe.Loaded += OnClippedElementLoaded;
                UpdateElementClip(fe);
            }
            else
            {
                fe.Clip = null;
            }
        }
    }

    private static void OnClippedElementLoaded(object sender, RoutedEventArgs e)
    {
        if (sender is FrameworkElement fe) UpdateElementClip(fe);
    }

    private static void OnClippedElementSizeChanged(object sender, SizeChangedEventArgs e)
    {
        if (sender is FrameworkElement fe) UpdateElementClip(fe);
    }

    private static void UpdateElementClip(FrameworkElement fe)
    {
        if (fe.ActualWidth <= 0 || fe.ActualHeight <= 0) return;

        double radius = GetRoundedClipRadius(fe);
        var geometry = new RectangleGeometry(new Rect(0, 0, fe.ActualWidth, fe.ActualHeight), radius, radius);
        geometry.Freeze();
        fe.Clip = geometry;
    }

    private void OnViewSizeChanged(object sender, SizeChangedEventArgs e)
    {
        double width = e.NewSize.Width;
        if (width <= 0) return;

        if (width < 680)
        {
            HeroHeight = 148d;
            PagePadding = new Thickness(12, 10, 12, 20);
        }
        else if (width < 1060)
        {
            HeroHeight = 162d;
            PagePadding = new Thickness(18, 12, 18, 22);
        }
        else
        {
            HeroHeight = 172d;
            PagePadding = new Thickness(24, 14, 24, 26);
        }

        if (WorkspaceGrid == null || LeftCol == null || Gap1 == null || CenterCol == null || Gap2 == null || RightCol == null ||
            LeftPanel == null || CenterPanel == null || RightPanel == null)
        {
            return;
        }

        if (width < 760)
        {
            // Single column stacked layout
            LeftCol.Width = new GridLength(1, GridUnitType.Star);
            LeftCol.MinWidth = 0;
            Gap1.Width = new GridLength(0);
            CenterCol.Width = new GridLength(0);
            Gap2.Width = new GridLength(0);
            RightCol.Width = new GridLength(0);

            Grid.SetColumn(LeftPanel, 0);
            Grid.SetRow(LeftPanel, 0);
            LeftPanel.Margin = new Thickness(0, 0, 0, 14);

            Grid.SetColumn(CenterPanel, 0);
            Grid.SetRow(CenterPanel, 1);
            CenterPanel.Margin = new Thickness(0, 0, 0, 14);

            Grid.SetColumn(RightPanel, 0);
            Grid.SetRow(RightPanel, 2);
            RightPanel.Margin = new Thickness(0);
        }
        else if (width < 1080)
        {
            // Two columns (Left + Center) and Right Panel stacked below across full width
            LeftCol.Width = new GridLength(225);
            LeftCol.MinWidth = 210;
            Gap1.Width = new GridLength(14);
            CenterCol.Width = new GridLength(1, GridUnitType.Star);
            Gap2.Width = new GridLength(0);
            RightCol.Width = new GridLength(0);

            Grid.SetColumn(LeftPanel, 0);
            Grid.SetRow(LeftPanel, 0);
            LeftPanel.Margin = new Thickness(0);

            Grid.SetColumn(CenterPanel, 2);
            Grid.SetRow(CenterPanel, 0);
            CenterPanel.Margin = new Thickness(0);

            Grid.SetColumn(RightPanel, 0);
            Grid.SetColumnSpan(RightPanel, 3);
            Grid.SetRow(RightPanel, 1);
            RightPanel.Margin = new Thickness(0, 14, 0, 0);
        }
        else
        {
            // Full 3-column desktop layout
            LeftCol.Width = new GridLength(245);
            LeftCol.MinWidth = 225;
            Gap1.Width = new GridLength(14);
            CenterCol.Width = new GridLength(1, GridUnitType.Star);
            Gap2.Width = new GridLength(14);
            RightCol.Width = new GridLength(274);

            Grid.SetColumn(LeftPanel, 0);
            Grid.SetRow(LeftPanel, 0);
            LeftPanel.Margin = new Thickness(0);

            Grid.SetColumn(CenterPanel, 2);
            Grid.SetRow(CenterPanel, 0);
            CenterPanel.Margin = new Thickness(0);

            Grid.SetColumn(RightPanel, 4);
            Grid.SetColumnSpan(RightPanel, 1);
            Grid.SetRow(RightPanel, 0);
            RightPanel.Margin = new Thickness(0);
        }
    }
}
