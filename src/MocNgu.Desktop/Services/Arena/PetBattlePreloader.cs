using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;

namespace QuizApp.Services;

/// <summary>
/// Owns the embedded Unity player and its loopback bridge for a single arena match.
/// </summary>
public sealed class PetBattlePreloader : IDisposable
{
    private const int WsChild = 0x40000000;
    private const int WsClipChildren = 0x02000000;
    private const int SwHide = 0;
    private const int SwShow = 5;
    private const int WindowUserData = -21;
    private const int GraphicsInitialized = 1;
    private const int InitialWidth = 960;
    private const int InitialHeight = 540;

    public static PetBattlePreloader Instance { get; } = new();

    private PetBattleBridge? _bridge;
    private Process? _process;
    private IntPtr _ownerHwnd;
    private IntPtr _unityContainerHwnd;
    private IntPtr _viewHostHwnd;

    private PetBattlePreloader() { }

    public void Initialize(IntPtr ownerHwnd) => _ownerHwnd = ownerHwnd;

    public bool TryStartMatch(ArenaMatchPayload payload, out PetBattleBridge? bridge, out Task<ArenaMatchResult>? resultTask,
        IReadOnlyList<string?>? audioPaths = null)
    {
        bridge = null;
        resultTask = null;

        string? executablePath = PetBattleBridge.FindPetBattleExecutable();
        if (executablePath == null || _ownerHwnd == IntPtr.Zero || _bridge != null)
            return false;

        try
        {
            var matchBridge = new PetBattleBridge(payload, audioPaths);
            _bridge = matchBridge;
            _unityContainerHwnd = CreateWindowEx(
                0, "Static", string.Empty, WsChild | WsClipChildren, 0, 0,
                InitialWidth, InitialHeight, _ownerHwnd, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);
            if (_unityContainerHwnd == IntPtr.Zero)
                throw new Win32Exception(Marshal.GetLastWin32Error());

            var startInfo = new ProcessStartInfo
            {
                FileName = executablePath,
                WorkingDirectory = Path.GetDirectoryName(executablePath)!,
                UseShellExecute = false
            };
            foreach (string argument in new[]
            {
                "-parentHWND", _unityContainerHwnd.ToInt64().ToString(System.Globalization.CultureInfo.InvariantCulture),
                "-screen-fullscreen", "0",
                "-screen-width", InitialWidth.ToString(System.Globalization.CultureInfo.InvariantCulture),
                "-screen-height", InitialHeight.ToString(System.Globalization.CultureInfo.InvariantCulture),
                "-mocnguPort", matchBridge.Port.ToString(System.Globalization.CultureInfo.InvariantCulture)
            })
            {
                startInfo.ArgumentList.Add(argument);
            }

            var process = new Process { StartInfo = startInfo, EnableRaisingEvents = true };
            _process = process;
            process.Exited += (_, _) => matchBridge.CancelIfPending(runtimeFailed: true);
            if (!process.Start())
                throw new InvalidOperationException("Could not start the Pet Battle player.");

            bridge = matchBridge;
            resultTask = matchBridge.ResultTask;
            return true;
        }
        catch (Exception ex) when (ex is Win32Exception or InvalidOperationException or IOException)
        {
            Debug.WriteLine(ex);
            Dispose();
            return false;
        }
    }

    public void AttachToView(IntPtr viewHostHwnd)
    {
        if (_unityContainerHwnd == IntPtr.Zero)
            return;

        _viewHostHwnd = viewHostHwnd;
        SetParent(_unityContainerHwnd, viewHostHwnd);
        ShowWindow(_unityContainerHwnd, SwShow);
    }

    public bool Resize()
    {
        if (_unityContainerHwnd == IntPtr.Zero || _viewHostHwnd == IntPtr.Zero
            || !GetClientRect(_viewHostHwnd, out var bounds) || bounds.Right <= 0 || bounds.Bottom <= 0)
            return false;

        IntPtr unityWindow = FindWindowEx(_unityContainerHwnd, IntPtr.Zero, "UnityWndClass", null);
        if (unityWindow == IntPtr.Zero || (GetUserData(unityWindow) & GraphicsInitialized) == 0)
            return false;

        MoveWindow(_unityContainerHwnd, 0, 0, bounds.Right, bounds.Bottom, true);
        return MoveWindow(unityWindow, 0, 0, bounds.Right, bounds.Bottom, true);
    }

    public void DetachToHiddenHost()
    {
        _viewHostHwnd = IntPtr.Zero;
        if (_unityContainerHwnd == IntPtr.Zero) return;
        ShowWindow(_unityContainerHwnd, SwHide);
        if (_ownerHwnd != IntPtr.Zero)
            SetParent(_unityContainerHwnd, _ownerHwnd);
    }

    public void EndMatch(PetBattleBridge bridge)
    {
        if (ReferenceEquals(_bridge, bridge))
            Dispose();
    }

    public void Dispose()
    {
        _viewHostHwnd = IntPtr.Zero;
        _bridge?.CancelIfPending();

        try
        {
            if (_process is { HasExited: false })
                _process.Kill(entireProcessTree: true);
        }
        catch
        {
            // Ignore if already exited.
        }
        finally
        {
            _process?.Dispose();
            _process = null;
        }

        _bridge?.Dispose();
        _bridge = null;

        if (_unityContainerHwnd != IntPtr.Zero)
        {
            DestroyWindow(_unityContainerHwnd);
            _unityContainerHwnd = IntPtr.Zero;
        }
    }

    private static long GetUserData(IntPtr window) => IntPtr.Size == 8
        ? GetWindowLongPtr(window, WindowUserData).ToInt64()
        : GetWindowLong(window, WindowUserData);

    [StructLayout(LayoutKind.Sequential)]
    private struct NativeRect
    {
        public int Left, Top, Right, Bottom;
    }

    [DllImport("user32.dll")]
    private static extern bool GetClientRect(IntPtr window, out NativeRect rect);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string className, string? title);

    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")]
    private static extern IntPtr GetWindowLongPtr(IntPtr window, int index);

    [DllImport("user32.dll", EntryPoint = "GetWindowLongW")]
    private static extern int GetWindowLong(IntPtr window, int index);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr CreateWindowEx(
        int dwExStyle, string lpClassName, string lpWindowName, int dwStyle,
        int x, int y, int nWidth, int nHeight,
        IntPtr hWndParent, IntPtr hMenu, IntPtr hInstance, IntPtr lpParam);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr SetParent(IntPtr hWndChild, IntPtr hWndNewParent);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool MoveWindow(IntPtr hWnd, int x, int y, int nWidth, int nHeight, bool bRepaint);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool DestroyWindow(IntPtr hWnd);
}
