using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Threading;
using QuizApp.Services;

namespace QuizApp.Views;

public partial class PetBattleArenaView : UserControl
{
    private UnitySlotHost? _host;

    public PetBattleArenaView()
    {
        InitializeComponent();
        Loaded += OnLoaded;
        Unloaded += OnUnloaded;
    }

    private void OnLoaded(object sender, RoutedEventArgs e)
    {
        if (_host != null) return;
        _host = new UnitySlotHost();
        HostContainer.Children.Add(_host);
    }

    private void OnUnloaded(object sender, RoutedEventArgs e)
    {
        if (_host != null)
        {
            HostContainer.Children.Remove(_host);
            _host.Dispose();
            _host = null;
        }
    }

    private sealed class UnitySlotHost : HwndHost
    {
        private const int WsChild = 0x40000000;
        private const int WsVisible = 0x10000000;
        private const int WsClipChildren = 0x02000000;

        private IntPtr _slotHwnd;
        private DispatcherTimer? _waitForGraphics;

        protected override HandleRef BuildWindowCore(HandleRef hwndParent)
        {
            int width = Math.Max(1, (int)ActualWidth);
            int height = Math.Max(1, (int)ActualHeight);

            _slotHwnd = CreateWindowEx(
                0,
                "Static",
                string.Empty,
                WsChild | WsVisible | WsClipChildren,
                0, 0, width, height,
                hwndParent.Handle,
                IntPtr.Zero,
                IntPtr.Zero,
                IntPtr.Zero);

            PetBattlePreloader.Instance.AttachToView(_slotHwnd);
            var timer = new DispatcherTimer(DispatcherPriority.Background)
            {
                Interval = TimeSpan.FromMilliseconds(100)
            };
            timer.Tick += (_, _) =>
            {
                if (PetBattlePreloader.Instance.Resize())
                    timer.Stop();
            };
            _waitForGraphics = timer;
            timer.Start();
            return new HandleRef(this, _slotHwnd);
        }

        protected override void OnWindowPositionChanged(Rect rcBoundingBox)
        {
            base.OnWindowPositionChanged(rcBoundingBox);
            PetBattlePreloader.Instance.Resize();
        }

        protected override void DestroyWindowCore(HandleRef hwnd)
        {
            _waitForGraphics?.Stop();
            _waitForGraphics = null;
            PetBattlePreloader.Instance.DetachToHiddenHost();
            if (hwnd.Handle != IntPtr.Zero)
                DestroyWindow(hwnd.Handle);
        }

        [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern IntPtr CreateWindowEx(
            int dwExStyle, string lpClassName, string lpWindowName, int dwStyle,
            int x, int y, int nWidth, int nHeight,
            IntPtr hWndParent, IntPtr hMenu, IntPtr hInstance, IntPtr lpParam);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool DestroyWindow(IntPtr hWnd);
    }
}
