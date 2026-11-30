using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace QuizApp.Views;

public partial class StatisticsView : UserControl
{
    public static readonly DependencyProperty OverviewColumnsProperty =
        DependencyProperty.Register(
            nameof(OverviewColumns),
            typeof(int),
            typeof(StatisticsView),
            new PropertyMetadata(5));

    public static readonly DependencyProperty AchievementColumnsProperty =
        DependencyProperty.Register(
            nameof(AchievementColumns),
            typeof(int),
            typeof(StatisticsView),
            new PropertyMetadata(5));

    public static readonly DependencyProperty PagePaddingProperty =
        DependencyProperty.Register(
            nameof(PagePadding),
            typeof(Thickness),
            typeof(StatisticsView),
            new PropertyMetadata(new Thickness(24, 0, 24, 28)));

    public static readonly DependencyProperty RoundedClipRadiusProperty =
        DependencyProperty.RegisterAttached(
            "RoundedClipRadius",
            typeof(double),
            typeof(StatisticsView),
            new PropertyMetadata(0d, OnRoundedClipRadiusChanged));

    public int OverviewColumns
    {
        get => (int)GetValue(OverviewColumnsProperty);
        set => SetValue(OverviewColumnsProperty, value);
    }

    public int AchievementColumns
    {
        get => (int)GetValue(AchievementColumnsProperty);
        set => SetValue(AchievementColumnsProperty, value);
    }

    public Thickness PagePadding
    {
        get => (Thickness)GetValue(PagePaddingProperty);
        set => SetValue(PagePaddingProperty, value);
    }

    public StatisticsView()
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

        if (width < 520)
        {
            OverviewColumns = 1;
            AchievementColumns = 2;
            PagePadding = new Thickness(12, 0, 12, 18);
        }
        else if (width < 760)
        {
            OverviewColumns = 2;
            AchievementColumns = 3;
            PagePadding = new Thickness(16, 0, 16, 20);
        }
        else if (width < 1020)
        {
            OverviewColumns = 3;
            AchievementColumns = 3;
            PagePadding = new Thickness(20, 0, 20, 24);
        }
        else
        {
            OverviewColumns = 5;
            AchievementColumns = 5;
            PagePadding = new Thickness(24, 0, 24, 28);
        }

        // Stack Banner header controls below title on narrow screens
        if (BannerRightPanel != null)
        {
            if (width < 780)
            {
                Grid.SetColumn(BannerRightPanel, 0);
                Grid.SetRow(BannerRightPanel, 1);
                BannerRightPanel.HorizontalAlignment = HorizontalAlignment.Left;
                BannerRightPanel.Margin = new Thickness(0, 14, 0, 0);
            }
            else
            {
                Grid.SetColumn(BannerRightPanel, 1);
                Grid.SetRow(BannerRightPanel, 0);
                BannerRightPanel.HorizontalAlignment = HorizontalAlignment.Right;
                BannerRightPanel.Margin = new Thickness(16, 0, 0, 0);
            }
        }

        // Stack 2-column main grids on narrow screens
        bool stackMain = width < 960;
        UpdateSplitGrid(TopMainGrid, TopGridGap, TopRightColumn, TopRightPanel, stackMain);
        UpdateSplitGrid(BottomMainGrid, BottomGridGap, BottomRightColumn, BottomRightPanel, stackMain);
    }

    private static void UpdateSplitGrid(
        Grid? container,
        ColumnDefinition? gapCol,
        ColumnDefinition? rightCol,
        FrameworkElement? rightPanel,
        bool stacked)
    {
        if (container == null || gapCol == null || rightCol == null || rightPanel == null)
        {
            return;
        }

        if (stacked)
        {
            gapCol.Width = new GridLength(0);
            rightCol.Width = new GridLength(0);
            rightCol.MinWidth = 0;
            Grid.SetColumn(rightPanel, 0);
            Grid.SetRow(rightPanel, 1);
            rightPanel.Margin = new Thickness(0, 16, 0, 0);
        }
        else
        {
            gapCol.Width = new GridLength(16);
            rightCol.Width = new GridLength(1.0, GridUnitType.Star);
            rightCol.MinWidth = 340;
            Grid.SetColumn(rightPanel, 2);
            Grid.SetRow(rightPanel, 0);
            rightPanel.Margin = new Thickness(0);
        }
    }
}
