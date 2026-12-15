using System.Runtime.InteropServices;
using System.Windows.Interop;

namespace Branchy.Desktop;

/// <summary>
/// Branchy's icon beside the clock (Windows may put it under "hidden icons"). It is there for as
/// long as the program runs, with its window or without, so Branchy never runs unseen. A click
/// opens the window; the right button offers "Open" and "Quit". Plain Windows calls, nothing more.
/// </summary>
internal sealed class Tray : IDisposable
{
    /// <summary>The message Windows sends this window when something happens on the icon (WM_APP + 1).</summary>
    private const int Callback = 0x8001;
    private const int Add = 0, Delete = 2;
    private const int Message = 1, Icon = 2, Tip = 4;

    private readonly IntPtr _window;
    private readonly HwndSource? _source;
    private readonly string _name;
    private readonly Action _open;
    private readonly Action _quit;
    /// <summary>Windows says this when its taskbar was started again: every icon has to be put back.</summary>
    private readonly int _taskbarBack = RegisterWindowMessage("TaskbarCreated");
    private bool _gone;

    public Tray(IntPtr window, string name, Action open, Action quit)
    {
        _window = window;
        _name = name;
        _open = open;
        _quit = quit;
        _source = HwndSource.FromHwnd(window);
        _source?.AddHook(Hook);
        Put();
    }

    private NotifyIconData Data() => new()
    {
        Size = Marshal.SizeOf<NotifyIconData>(),
        Window = _window,
        Id = 1,
        Flags = Message | Icon | Tip,
        CallbackMessage = Callback,
        IconHandle = OwnIcon(),
        TipText = _name,
        Info = "",
        InfoTitle = "",
    };

    private void Put()
    {
        var data = Data();
        if (!Shell_NotifyIcon(Add, ref data)) App.Log("The icon beside the clock could not be shown.");
    }

    /// <summary>The program's own icon in the small size, or Windows' plain one when it has none.</summary>
    private static IntPtr OwnIcon()
    {
        var own = LoadImage(GetModuleHandle(null), new IntPtr(32512), 1, GetSystemMetrics(49), GetSystemMetrics(50), 0);
        return own != IntPtr.Zero ? own : LoadIcon(IntPtr.Zero, new IntPtr(32512));
    }

    private IntPtr Hook(IntPtr window, int message, IntPtr wParam, IntPtr lParam, ref bool handled)
    {
        if (message == Callback)
        {
            handled = true;
            switch ((int)(lParam.ToInt64() & 0xFFFF))
            {
                case 0x0202: // the left button, let go
                    _open();
                    break;
                case 0x0205: // the right button, let go
                    Menu();
                    break;
            }
        }
        else if (_taskbarBack != 0 && message == _taskbarBack && !_gone) Put();
        return IntPtr.Zero;
    }

    private void Menu()
    {
        var menu = CreatePopupMenu();
        if (menu == IntPtr.Zero) return;
        AppendMenu(menu, 0, new IntPtr(1), "Open " + _name);
        AppendMenu(menu, 0x800, IntPtr.Zero, null);
        AppendMenu(menu, 0, new IntPtr(2), "Quit " + _name);
        GetCursorPos(out var at);
        // Without this the menu stays open when he clicks somewhere else.
        SetForegroundWindow(_window);
        var picked = TrackPopupMenu(menu, 0x0100 | 0x0002, at.X, at.Y, 0, _window, IntPtr.Zero);
        DestroyMenu(menu);
        PostMessage(_window, 0, IntPtr.Zero, IntPtr.Zero);
        if (picked == 1) _open();
        else if (picked == 2) _quit();
    }

    public void Dispose()
    {
        if (_gone) return;
        _gone = true;
        var data = Data();
        Shell_NotifyIcon(Delete, ref data);
        _source?.RemoveHook(Hook);
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct NotifyIconData
    {
        public int Size;
        public IntPtr Window;
        public int Id;
        public int Flags;
        public int CallbackMessage;
        public IntPtr IconHandle;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string TipText;
        public int State;
        public int StateMask;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] public string Info;
        public int TimeoutOrVersion;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)] public string InfoTitle;
        public int InfoFlags;
        public Guid Item;
        public IntPtr BalloonIcon;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct Point { public int X, Y; }

    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    private static extern bool Shell_NotifyIcon(int message, ref NotifyIconData data);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int RegisterWindowMessage(string name);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr LoadImage(IntPtr module, IntPtr name, int type, int width, int height, int flags);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr LoadIcon(IntPtr module, IntPtr name);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr GetModuleHandle(string? name);

    [DllImport("user32.dll")]
    private static extern int GetSystemMetrics(int index);

    [DllImport("user32.dll")]
    private static extern IntPtr CreatePopupMenu();

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern bool AppendMenu(IntPtr menu, int flags, IntPtr id, string? text);

    [DllImport("user32.dll")]
    private static extern int TrackPopupMenu(IntPtr menu, int flags, int x, int y, int reserved, IntPtr window, IntPtr area);

    [DllImport("user32.dll")]
    private static extern bool DestroyMenu(IntPtr menu);

    [DllImport("user32.dll")]
    private static extern bool GetCursorPos(out Point point);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr window);

    [DllImport("user32.dll")]
    private static extern bool PostMessage(IntPtr window, int message, IntPtr wParam, IntPtr lParam);
}
