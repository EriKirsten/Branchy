using System.IO;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Interop;

namespace Branchy.Desktop;

public partial class App : Application
{
    /// <summary>The folder this copy was installed into (the one that holds "versions"), or null for a copy that was not installed.</summary>
    public static string? Root { get; } = FindRoot();

    /// <summary>Which of the two programs this is: Branchy, or Branchy Dev with its example screens and made-up agents.</summary>
    public static Flavor Flavor { get; } = Flavor.Read(Root);

    /// <summary>
    /// Started with "--second": the same installed program once more on this computer, as if it were
    /// another computer. It has a data folder of its own beside the first one's (its own service, its
    /// own sign-ins, its own window) and says "Test" behind its name, so the two are told apart. His
    /// words of 13 December 2026: one button for his own Branchy, one for the test Branchy.
    /// </summary>
    public static bool Second { get; } = Environment.GetCommandLineArgs().Skip(1).Contains("--second");

    /// <summary>What this window is called: on its edge, beside the clock and in its screens.</summary>
    public static string Name { get; } = Flavor.Name + (Second ? " Test" : "");

    /// <summary>
    /// The hub the second Branchy starts at while it is signed in nowhere: the one of the Branchy
    /// beside it, where that one lets other computers use it (the service's own address for that,
    /// Branchy.Server's --share). So the two are connected without an address to type, and the
    /// second one reaches the hub the way another computer does (his words of 13 December 2026:
    /// the test account "was meant to be connected to mine"). Nothing for his own Branchy.
    /// </summary>
    public static string HubBeside { get; } = Second ? "http://127.0.0.1:5330" : "";

    /// <summary>Where this program keeps everything: the service's data, the browser data, the log. Each of the two programs has its own, and so has a second one.</summary>
    public static string DataFolder { get; } =
        // The checks point a test copy at a folder of its own, so it never touches the owner's.
        Environment.GetEnvironmentVariable("BRANCHY_DATA_FOLDER") is { Length: > 0 } elsewhere
            ? elsewhere
            : Second && Root is not null
                ? Path.Combine(Root.TrimEnd('\\', '/') + "-second", "data")
                : Path.Combine(Root ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BranchyNextDev"), "data");

    /// <summary>The version this copy is: the name of the folder it runs from.</summary>
    public static string Build { get; } = new DirectoryInfo(AppContext.BaseDirectory.TrimEnd('\\', '/')).Name;

    private static string? FindRoot()
    {
        var folder = new DirectoryInfo(AppContext.BaseDirectory.TrimEnd('\\', '/'));
        return folder.Parent?.Name == "versions" ? folder.Parent.Parent?.FullName : null;
    }

    protected override void OnStartup(StartupEventArgs e)
    {
        Directory.CreateDirectory(DataFolder);
        // Work from the program's own folder, whatever folder it was started from.
        Directory.SetCurrentDirectory(AppContext.BaseDirectory);
        // A window that fails silently is the worst case, so anything unexpected is written down.
        DispatcherUnhandledException += (_, args) =>
        {
            Log("Unhandled: " + args.Exception);
            MessageBox.Show(args.Exception.Message, "Branchy stopped", MessageBoxButton.OK, MessageBoxImage.Error);
            args.Handled = true;
            (MainWindow as MainWindow)?.Ends();
            Shutdown(1);
        };
        // One Branchy at a time: one that already runs (beside the clock too) comes to the front, shows the
        // file when this start was "Open with" in Windows, and this start ends.
        var file = Opened.From(e.Args);
        // Two starts in the same moment both found nobody to hand over to, and both stayed: two windows and two
        // services on one data folder, and the hub's way in for other computers was the one's that he closed
        // (14 December 2026). So one start holds this for as long as it lives. Another asks the one that holds
        // it to show itself, until it did, or until it is gone (another version that made room) and this is the one.
        _one = new Mutex(false, Opened.OneName);
        var mine = Take(_one, 0);
        for (var tries = 0; ; tries++)
        {
            if (Opened.HandOver(file, Build))
            {
                Shutdown(0);
                return;
            }
            if (mine) break;
            mine = Take(_one, 500);
            if (!mine && tries >= 40)
            {
                Shutdown(0);
                return;
            }
        }
        base.OnStartup(e);

        var window = new MainWindow(file) { Title = Name };
        MainWindow = window;
        // Windows is closing: the window goes without asking what the X does.
        SessionEnding += (_, _) => window.Ends();
        window.Show();
        // Windows lets whatever started a program decide how its first window appears, and some
        // launchers ask for "hidden". Asking a second time makes the window show regardless.
        ShowWindow(new WindowInteropHelper(window).Handle, 1);
        window.Activate();
    }

    private static Mutex? _one;

    /// <summary>Takes what one start holds. One that ended without letting go of it has let go.</summary>
    private static bool Take(Mutex one, int ms)
    {
        try
        {
            return one.WaitOne(ms);
        }
        catch (AbandonedMutexException)
        {
            return true;
        }
    }

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr window, int command);

    public static void Log(string line)
    {
        try
        {
            File.AppendAllText(Path.Combine(DataFolder, "branchy.log"), $"{DateTime.Now:yyyy-MM-dd HH:mm:ss} {line}{Environment.NewLine}");
        }
        catch (IOException)
        {
            // Logging must never be the thing that breaks the app.
        }
    }
}
