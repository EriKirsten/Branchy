using System.Diagnostics;
using System.Runtime.InteropServices;

namespace Branchy.Setup;

/// <summary>
/// "Branchy Setup": double-clicked, it asks once, installs, and opens Branchy.
///
///   --root (folder)   a copy in that folder only: no icons, nothing told to Windows
///   --quiet           no window; ends with 0 when it worked
/// </summary>
internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        var at = Array.IndexOf(args, "--root");
        var given = at >= 0 && at + 1 < args.Length ? args[at + 1] : null;
        // Never a folder on another machine or inside WSL: Branchy watches its own folder, and hung on such a one once.
        if (given is not null && (!Path.IsPathFullyQualified(given) || given.StartsWith(@"\\", StringComparison.Ordinal)))
        {
            Console.Error.WriteLine("--root wants a whole path on this computer.");
            return 1;
        }
        var installer = new Installer(given is null ? Installer.OwnRoot : Path.GetFullPath(given), given is null ? Windows.Register : null);

        if (args.Contains("--quiet"))
        {
            try
            {
                installer.Run();
                return 0;
            }
            catch (Exception e)
            {
                Console.Error.WriteLine(e.Message);
                return 1;
            }
        }
        return new Dialog(installer).Show();
    }
}

/// <summary>The one small window of the setup program, drawn by Windows itself: ask, a bar while it works, and what went wrong if anything did.</summary>
internal sealed class Dialog(Installer installer)
{
    private enum State { Ask, Working, Opening, Done, Failed }

    private const int Install = 100, Cancel = 2;
    private const uint Navigated = 1, ButtonClicked = 2, Timer = 4;
    private const uint NavigatePage = 0x400 + 101, ClickButton = 0x400 + 102, SetRange = 0x400 + 105, SetPosition = 0x400 + 106, SetText = 0x400 + 108, EnableButton = 0x400 + 111;
    private const int Heading = 3;
    private const int UseIcon = 0x2, AllowCancel = 0x8, ShowBar = 0x200, WithTimer = 0x800;
    private const int CancelButton = 0x8, CloseButton = 0x20;

    private State _state = State.Ask;
    private volatile bool _finished;
    private string? _problem;
    private bool _open;
    private int _waited;
    private Callback? _callback;

    private delegate int Callback(IntPtr window, uint what, IntPtr w, IntPtr l, IntPtr data);

    public int Show()
    {
        try
        {
            _callback = On;
            var first = Page("Install Branchy", "For you only, on this computer.", AllowCancel, CancelButton, "Install");
            Marshal.ThrowExceptionForHR(TaskDialogIndirect(first, out _, IntPtr.Zero, IntPtr.Zero));
        }
        catch (EntryPointNotFoundException)
        {
            Plainly();
        }
        GC.KeepAlive(_callback);
        return _state == State.Failed ? 1 : 0;
    }

    private int On(IntPtr window, uint what, IntPtr w, IntPtr l, IntPtr data)
    {
        switch (what)
        {
            case Navigated when _state == State.Working:
                SendMessageW(window, EnableButton, Cancel, 0);
                SendMessageW(window, SetRange, 0, 100 << 16);
                // The shortcut is made through Windows' shell objects, which want a thread of this kind.
                var worker = new Thread(Work) { IsBackground = true };
                worker.SetApartmentState(ApartmentState.STA);
                worker.Start();
                break;

            case Timer when _state == State.Working:
                SendMessageW(window, SetPosition, installer.Percent, 0);
                if (!_finished) break;
                if (_problem is not null)
                {
                    _state = State.Failed;
                    Navigate(window, Page("Branchy could not be installed", _problem, AllowCancel, CloseButton, null));
                }
                else if (_open)
                {
                    // Nothing that runs is stopped for an update, so it is only said.
                    _state = State.Done;
                    Navigate(window, Page("Branchy is installed", "The Branchy that is open goes on as it is. The new version is used the next time it starts.", AllowCancel, CloseButton, null));
                }
                else
                {
                    _state = State.Opening;
                    SendMessageW(window, SetText, Heading, Marshal.StringToHGlobalUni("Opening Branchy…"));
                    Open();
                }
                break;

            // This window stays until Branchy's own is there. An antivirus can hold a new program for
            // a while, and with nothing on the screen he would start it a second time.
            case Timer when _state == State.Opening:
                if (++_waited % 5 != 0) break;
                if (installer.Running() || _waited > 150)
                {
                    _state = State.Done;
                    SendMessageW(window, EnableButton, Cancel, 1);
                    SendMessageW(window, ClickButton, Cancel, 0);
                }
                break;

            case ButtonClicked:
                if (_state == State.Ask && (int)w == Install)
                {
                    _state = State.Working;
                    Navigate(window, Page("Installing Branchy…", null, ShowBar | WithTimer, CancelButton, null));
                    return 1;
                }
                // While it works the window stays, whatever is pressed.
                if (_state is State.Working or State.Opening) return 1;
                break;
        }
        return 0;
    }

    private void Work()
    {
        try
        {
            installer.Run();
            _open = installer.Running();
        }
        catch (Exception e)
        {
            _problem = e.Message;
        }
        _finished = true;
    }

    private void Open()
    {
        try
        {
            Process.Start(new ProcessStartInfo(installer.Launcher) { WorkingDirectory = Path.GetDirectoryName(installer.Launcher)!, UseShellExecute = false })?.Dispose();
        }
        catch (Exception e) when (e is System.ComponentModel.Win32Exception or IOException)
        {
            // It is installed; the icon on the Desktop starts it.
        }
    }

    /// <summary>For a Windows without the present-day dialogs: two plain boxes instead.</summary>
    private void Plainly()
    {
        if (MessageBoxW(IntPtr.Zero, "Install Branchy for you on this computer?", "Branchy", 0x21) != 1) return;
        _state = State.Working;
        Work();
        if (_problem is not null)
        {
            _state = State.Failed;
            MessageBoxW(IntPtr.Zero, "Branchy could not be installed.\n\n" + _problem, "Branchy", 0x10);
            return;
        }
        _state = State.Done;
        if (_open) MessageBoxW(IntPtr.Zero, "Branchy is installed. The Branchy that is open goes on as it is; the new version is used the next time it starts.", "Branchy", 0x40);
        else Open();
    }

    private void Navigate(IntPtr window, Config page)
    {
        // Windows reads the page while it handles the message, so it only has to live that long.
        var memory = Marshal.AllocHGlobal(Marshal.SizeOf<Config>());
        try
        {
            Marshal.StructureToPtr(page, memory, false);
            SendMessageW(window, NavigatePage, 0, memory);
        }
        finally
        {
            Marshal.FreeHGlobal(memory);
        }
    }

    /// <summary>One face of the window. Its words are kept until the program ends, which is soon.</summary>
    private Config Page(string heading, string? words, int flags, int commonButtons, string? own)
    {
        var page = new Config
        {
            Size = (uint)Marshal.SizeOf<Config>(),
            Instance = GetModuleHandleW(IntPtr.Zero),
            Flags = flags,
            CommonButtons = commonButtons,
            Title = Marshal.StringToHGlobalUni("Branchy"),
            Heading = Marshal.StringToHGlobalUni(heading),
            Content = words is null ? IntPtr.Zero : Marshal.StringToHGlobalUni(words),
            Callback = Marshal.GetFunctionPointerForDelegate(_callback!),
        };
        // The program's own icon, when Windows finds it in the file.
        var icon = LoadImageW(page.Instance, 32512, 1, 32, 32, 0);
        if (icon != IntPtr.Zero)
        {
            page.Icon = icon;
            page.Flags |= UseIcon;
        }
        if (own is not null)
        {
            var button = new Button { Id = Install, Text = Marshal.StringToHGlobalUni(own) };
            page.Buttons = Marshal.AllocHGlobal(Marshal.SizeOf<Button>());
            Marshal.StructureToPtr(button, page.Buttons, false);
            page.ButtonCount = 1;
            page.DefaultButton = Install;
        }
        return page;
    }

    // TASKDIALOGCONFIG, as Windows lays it out: packed, whatever the machine.
    [StructLayout(LayoutKind.Sequential, Pack = 1)]
    private struct Config
    {
        public uint Size;
        public IntPtr Parent;
        public IntPtr Instance;
        public int Flags;
        public int CommonButtons;
        public IntPtr Title;
        public IntPtr Icon;
        public IntPtr Heading;
        public IntPtr Content;
        public uint ButtonCount;
        public IntPtr Buttons;
        public int DefaultButton;
        public uint RadioCount;
        public IntPtr Radios;
        public int DefaultRadio;
        public IntPtr Verification;
        public IntPtr Expanded;
        public IntPtr ExpandedControl;
        public IntPtr CollapsedControl;
        public IntPtr FooterIcon;
        public IntPtr Footer;
        public IntPtr Callback;
        public IntPtr CallbackData;
        public uint Width;
    }

    [StructLayout(LayoutKind.Sequential, Pack = 1)]
    private struct Button
    {
        public int Id;
        public IntPtr Text;
    }

    [DllImport("comctl32.dll")]
    private static extern int TaskDialogIndirect(in Config config, out int button, IntPtr radio, IntPtr verified);

    [DllImport("user32.dll")]
    private static extern IntPtr SendMessageW(IntPtr window, uint message, nint w, nint l);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int MessageBoxW(IntPtr owner, string text, string caption, uint type);

    [DllImport("kernel32.dll")]
    private static extern IntPtr GetModuleHandleW(IntPtr name);

    [DllImport("user32.dll")]
    private static extern IntPtr LoadImageW(IntPtr instance, nint name, uint type, int width, int height, uint load);
}
