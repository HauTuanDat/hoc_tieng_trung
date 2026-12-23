using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Media.Animation;
using System.Windows.Data;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using QuizApp.ViewModels;

namespace QuizApp.Views;

public partial class StudyRouteView : UserControl
{
    public static readonly DependencyProperty IsMapExpandedProperty = DependencyProperty.Register(
        nameof(IsMapExpanded), typeof(bool), typeof(StudyRouteView), new PropertyMetadata(false));

    public static readonly DependencyProperty IsRouteFittedProperty = DependencyProperty.Register(
        nameof(IsRouteFitted), typeof(bool), typeof(StudyRouteView), new PropertyMetadata(false));

    private static readonly DependencyProperty RouteStudyProperty = DependencyProperty.Register(
        nameof(RouteStudy), typeof(DashboardStudy), typeof(StudyRouteView),
        new PropertyMetadata(null, (view, change) => ((StudyRouteView)view).PositionRoute((DashboardStudy?)change.OldValue)));

    private static readonly DependencyProperty AnimatedRouteOffsetProperty = DependencyProperty.Register(
        "AnimatedRouteOffset", typeof(double), typeof(StudyRouteView),
        new PropertyMetadata(0d, (view, change) =>
            ((StudyRouteView)view).RouteScroll.ScrollToHorizontalOffset((double)change.NewValue)));

    private static readonly Color[] SceneLights =
    [
        Color.FromArgb(50, 255, 226, 163),
        Color.FromArgb(66, 247, 144, 181),
        Color.FromArgb(58, 141, 210, 251),
        Color.FromArgb(81, 251, 160, 102),
        Color.FromArgb(60, 124, 217, 194),
        Color.FromArgb(71, 246, 190, 116),
        Color.FromArgb(68, 141, 157, 235),
        Color.FromArgb(68, 138, 222, 170),
        Color.FromArgb(106, 81, 62, 152),
        Color.FromArgb(82, 255, 194, 120)
    ];

    private readonly double _mapAspectRatio;
    private double? _routeTarget;
    private int _wheelDelta;
    private Point? _dragOrigin;
    private double _dragStartOffset;

    public StudyRouteView()
    {
        InitializeComponent();
        var artwork = (BitmapSource)Resources["HskMapArtwork"];
        _mapAspectRatio = (double)artwork.PixelWidth / artwork.PixelHeight;
        ((RouteSceneConverter)Resources["RouteSceneConverter"]).SetArtwork(artwork);

        DashboardScroll.SizeChanged += UpdateMapSize;
        MapArea.SizeChanged += UpdateMapSize;
        MapToolbar.SizeChanged += UpdateMapSize;
        PageTitle.SizeChanged += UpdateMapSize;
        PageStatus.SizeChanged += UpdateMapSize;
        QuickPractice.SizeChanged += UpdateMapSize;
        RoutePages.ItemContainerGenerator.StatusChanged += (_, _) => QueueSceneryUpdate();
        SetBinding(RouteStudyProperty, new Binding(nameof(DashboardViewModel.Study)));
    }

    public bool IsMapExpanded
    {
        get => (bool)GetValue(IsMapExpandedProperty);
        private set => SetValue(IsMapExpandedProperty, value);
    }

    public bool IsRouteFitted
    {
        get => (bool)GetValue(IsRouteFittedProperty);
        private set => SetValue(IsRouteFittedProperty, value);
    }

    private DashboardStudy? RouteStudy => (DashboardStudy?)GetValue(RouteStudyProperty);

    private void ToggleMapView(object sender, RoutedEventArgs e)
    {
        IsMapExpanded = !IsMapExpanded;
        IsRouteFitted = false;
        DashboardScroll.ScrollToTop();
    }

    private void ToggleRouteFit(object sender, RoutedEventArgs e) => IsRouteFitted = !IsRouteFitted;

    private void PositionRoute(DashboardStudy? previousStudy)
    {
        var study = RouteStudy;
        if (study is null || study.Level == previousStudy?.Level) return;

        StopRouteAnimation();
        _wheelDelta = 0;
        Dispatcher.InvokeAsync(() =>
        {
            if (ReferenceEquals(RouteStudy, study))
                RouteScroll.ScrollToHorizontalOffset((study.CurrentLesson.Number - 1) * RouteScroll.ViewportWidth);
        }, DispatcherPriority.Loaded);
    }

    private void ScrollRouteWheel(object sender, MouseWheelEventArgs e)
    {
        if (RouteScroll.ScrollableWidth <= 0) return;

        const int wheelNotch = 120;
        _wheelDelta += e.Delta;
        int steps = _wheelDelta / wheelNotch;
        _wheelDelta %= wheelNotch;

        e.Handled = true;
        if (steps != 0)
            MoveRoutePage(-steps);
    }

    private void MoveRoutePage(int direction)
    {
        double width = RouteScroll.ViewportWidth;
        if (width <= 0) return;

        double page = Math.Round((_routeTarget ?? RouteScroll.HorizontalOffset) / width);
        AnimateRouteTo((page + direction) * width);
    }

    private void AnimateRouteTo(double offset)
    {
        double from = RouteScroll.HorizontalOffset;
        StopRouteAnimation();
        double target = Math.Clamp(offset, 0, RouteScroll.ScrollableWidth);
        if (!SystemParameters.ClientAreaAnimation || Math.Abs(target - from) < 1)
        {
            RouteScroll.ScrollToHorizontalOffset(target);
            return;
        }

        _routeTarget = target;
        var animation = new DoubleAnimation(from, target, TimeSpan.FromMilliseconds(340))
        {
            EasingFunction = new CubicEase { EasingMode = EasingMode.EaseOut }
        };
        animation.Completed += (_, _) =>
        {
            if (_routeTarget != target) return;

            StopRouteAnimation();
            RouteScroll.ScrollToHorizontalOffset(target);
        };
        BeginAnimation(AnimatedRouteOffsetProperty, animation);
    }

    private void StopRouteAnimation()
    {
        if (_routeTarget is null) return;

        _routeTarget = null;
        SetValue(AnimatedRouteOffsetProperty, RouteScroll.HorizontalOffset);
        BeginAnimation(AnimatedRouteOffsetProperty, null);
    }

    private void UpdateRouteScenery(object sender, ScrollChangedEventArgs e)
    {
        if (ReferenceEquals(e.OriginalSource, RouteScroll)) QueueSceneryUpdate();
    }

    private bool _sceneryUpdateQueued;

    private void QueueSceneryUpdate()
    {
        if (_sceneryUpdateQueued) return;

        _sceneryUpdateQueued = true;
        Dispatcher.InvokeAsync(() =>
        {
            _sceneryUpdateQueued = false;
            if (IsLoaded && RoutePages.ItemContainerGenerator.Status != GeneratorStatus.GeneratingContainers)
                UpdateVisibleScenery();
        }, DispatcherPriority.Loaded);
    }

    private void UpdateVisibleScenery()
    {
        double width = RouteScroll.ViewportWidth;
        if (width <= 0) return;

        double position = RouteScroll.HorizontalOffset / width;
        int first = (int)Math.Floor(position);
        int last = Math.Min(first + 1, RoutePages.Items.Count - 1);
        for (int index = first; index <= last; index++)
        {
            if (RoutePages.ItemContainerGenerator.ContainerFromIndex(index) is not ContentPresenter container ||
                RoutePages.ItemTemplate.FindName("LandscapeLayer", container) is not Image landscape ||
                RoutePages.ItemTemplate.FindName("MistLayer", container) is not FrameworkElement mist ||
                RoutePages.ItemTemplate.FindName("SkyLightLayer", container) is not Border skyLight) continue;

            double progress = SystemParameters.ClientAreaAnimation ? position - index : 0;
            var transforms = (TransformGroup)landscape.RenderTransform;
            if (transforms.IsFrozen) landscape.RenderTransform = transforms = transforms.Clone();
            var landscapeOffset = (TranslateTransform)transforms.Children[1];
            landscapeOffset.X = progress * Math.Min(76, width * 0.06);
            landscapeOffset.Y = progress * (index % 2 == 0 ? -1 : 1) * Math.Min(30, RouteScroll.ViewportHeight * 0.06);

            var mistOffset = (TranslateTransform)mist.RenderTransform;
            if (mistOffset.IsFrozen) mist.RenderTransform = mistOffset = mistOffset.Clone();
            mistOffset.X = progress * Math.Min(120, width * 0.11);
            mistOffset.Y = -Math.Abs(progress) * 18;

            var light = (LinearGradientBrush)skyLight.Background;
            if (light.IsFrozen) skyLight.Background = light = light.Clone();
            light.GradientStops[0].Color = SceneLights[index % SceneLights.Length];
            light.Opacity = 1 - Math.Abs(progress) * 0.35;
        }
    }

    private void OnRouteKeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key is not (Key.Left or Key.Right) || RouteScroll.ScrollableWidth <= 0) return;

        MoveRoutePage(e.Key == Key.Right ? 1 : -1);
        e.Handled = true;
    }

    private void BeginRouteDrag(object sender, MouseButtonEventArgs e)
    {
        if (e.StylusDevice is not null || RouteScroll.ScrollableWidth <= 0) return;
        StopRouteAnimation();
        if (RouteScroll.Template.FindName("PART_HorizontalScrollBar", RouteScroll) is ScrollBar { IsMouseOver: true }) return;

        _dragOrigin = e.GetPosition(RouteScroll);
        _dragStartOffset = RouteScroll.HorizontalOffset;
    }

    private void MoveRouteDrag(object sender, MouseEventArgs e)
    {
        if (_dragOrigin is not { } origin || e.LeftButton != MouseButtonState.Pressed) return;

        double distance = e.GetPosition(RouteScroll).X - origin.X;
        if (!RouteScroll.IsMouseCaptured)
        {
            if (Math.Abs(distance) < SystemParameters.MinimumHorizontalDragDistance) return;
            if (!RouteScroll.CaptureMouse()) return;
            RouteScroll.Cursor = Cursors.ScrollWE;
        }

        e.Handled = true;
        RouteScroll.ScrollToHorizontalOffset(Math.Clamp(_dragStartOffset - distance, 0, RouteScroll.ScrollableWidth));
    }

    private void EndRouteDrag(object sender, MouseButtonEventArgs e)
    {
        var origin = _dragOrigin;
        _dragOrigin = null;
        if (!RouteScroll.IsMouseCaptured) return;

        e.Handled = true;
        double width = RouteScroll.ViewportWidth;
        if (width > 0 && origin is { } start)
        {
            double distance = start.X - e.GetPosition(RouteScroll).X;
            double startPage = Math.Round(_dragStartOffset / width);
            double page = Math.Abs(distance) >= Math.Min(90, width * 0.2)
                ? startPage + Math.Sign(distance) * Math.Max(1, Math.Round(Math.Abs(distance) / width))
                : startPage;
            AnimateRouteTo(page * width);
        }
        RouteScroll.ReleaseMouseCapture();
    }

    private void OnRouteLostCapture(object sender, MouseEventArgs e)
    {
        if (!ReferenceEquals(e.OriginalSource, RouteScroll)) return;

        _dragOrigin = null;
        RouteScroll.ClearValue(CursorProperty);
    }

    private void OnRouteMouseLeave(object sender, MouseEventArgs e)
    {
        if (!RouteScroll.IsMouseCaptured) _dragOrigin = null;
    }

    private void ClipMap(object sender, SizeChangedEventArgs e)
    {
        double radius = MapFrame.CornerRadius.TopLeft - MapFrame.BorderThickness.Left;
        MapLayers.Clip = new RectangleGeometry(new Rect(e.NewSize), radius, radius);
    }

    private void UpdateMapSize(object sender, SizeChangedEventArgs e)
    {
        double availableWidth = MapArea.ActualWidth;
        if (availableWidth <= 0 || DashboardScroll.ActualHeight <= 0) return;

        // The scroll viewer measures its content with unbounded height. Use the
        // visible viewport to keep the artwork in frame on wide, short windows.
        double otherHeight = DashboardContent.Margin.Top + DashboardContent.Margin.Bottom
            + OccupiedHeight(PageTitle) + OccupiedHeight(PageStatus) + OccupiedHeight(MapToolbar) + OccupiedHeight(QuickPractice);
        double availableHeight = Math.Max(220, DashboardScroll.ActualHeight - otherHeight);
        var border = MapFrame.BorderThickness;
        double horizontalBorder = border.Left + border.Right;
        double verticalBorder = border.Top + border.Bottom;
        double imageWidth = Math.Min(Math.Max(0, availableWidth - horizontalBorder),
            (availableHeight - verticalBorder) * _mapAspectRatio);

        MapFrame.Width = imageWidth + horizontalBorder;
        MapFrame.Height = imageWidth / _mapAspectRatio + verticalBorder;
    }

    private static double OccupiedHeight(FrameworkElement element) => element.Visibility == Visibility.Collapsed
        ? 0
        : element.ActualHeight + element.Margin.Top + element.Margin.Bottom;
}
