using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;

namespace QuizApp.Services;

/// <summary>
/// Preloads and reuses the Unity PetBattle runtime on app startup so entering the 3D arena is instant.
/// </summary>
public sealed class PetBattlePreloader : IDisposable
{
    private const int WsChild = 0x40000000;
    private const int WsClipChildren = 0x02000000;
    private const int SwHide = 0;
    private const int SwShow = 5;

    public static PetBattlePreloader Instance { get; } = new();

    private PetBattleBridge? _bridge;
    private Process? _process;
    private IntPtr _ownerHwnd;
    private IntPtr _unityContainerHwnd;
    private string? _executablePath;

    private PetBattlePreloader() { }

    public PetBattleBridge? Bridge => _bridge;

    public void WarmUp(IntPtr ownerHwnd)
    {
        if (ownerHwnd == IntPtr.Zero) return;
        _ownerHwnd = ownerHwnd;

        string? exe = PetBattleBridge.FindPetBattleExecutable();
        if (exe == null) return;
        _executablePath = exe;

        EnsureBridgeAndProcess();
    }

    public bool TryStartMatch(ArenaMatchPayload payload, out PetBattleBridge? bridge, out Task<ArenaMatchResult>? resultTask)
    {
        bridge = null;
        resultTask = null;

        _executablePath ??= PetBattleBridge.FindPetBattleExecutable();
        if (_executablePath == null || _ownerHwnd == IntPtr.Zero)
            return false;

        EnsureBridgeAndProcess();
        if (_bridge == null) return false;

        bridge = _bridge;
        resultTask = _bridge.StartMatch(payload);
        return true;
    }

    public IntPtr AttachToView(IntPtr viewHostHwnd, int width, int height)
    {
        if (_unityContainerHwnd == IntPtr.Zero)
            return IntPtr.Zero;

        SetParent(_unityContainerHwnd, viewHostHwnd);
        ShowWindow(_unityContainerHwnd, SwShow);
        Resize(width, height);
        return _unityContainerHwnd;
    }

    public void Resize(int width, int height)
    {
        if (_unityContainerHwnd != IntPtr.Zero)
            MoveWindow(_unityContainerHwnd, 0, 0, Math.Max(1, width), Math.Max(1, height), true);
    }

    public void DetachToHiddenHost()
    {
        if (_unityContainerHwnd == IntPtr.Zero) return;
        ShowWindow(_unityContainerHwnd, SwHide);
        if (_ownerHwnd != IntPtr.Zero)
            SetParent(_unityContainerHwnd, _ownerHwnd);
    }

    private void EnsureBridgeAndProcess()
    {
        if (_executablePath == null || _ownerHwnd == IntPtr.Zero) return;

        _bridge ??= new PetBattleBridge();

        if (_unityContainerHwnd == IntPtr.Zero)
        {
            _unityContainerHwnd = CreateWindowEx(
                0,
                "Static",
                string.Empty,
                WsChild | WsClipChildren,
                0, 0, 1280, 720,
                _ownerHwnd,
                IntPtr.Zero,
                IntPtr.Zero,
                IntPtr.Zero);
            ShowWindow(_unityContainerHwnd, SwHide);
        }

        if (_process is { HasExited: false })
            return;

        _process?.Dispose();
        var startInfo = new ProcessStartInfo
        {
            FileName = _executablePath,
            Arguments = $"-parentHWND {_unityContainerHwnd.ToInt64()} -popupwindow -mocnguPort {_bridge.Port} -standby",
            WorkingDirectory = Path.GetDirectoryName(_executablePath) ?? Environment.CurrentDirectory,
            UseShellExecute = false
        };
        _process = Process.Start(startInfo);
    }

    public void Dispose()
    {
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
