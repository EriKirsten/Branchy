using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Windows;
using System.Windows.Interop;
using Microsoft.Web.WebView2.Core;

namespace Branchy.Desktop;

/// <summary>
/// Branchy's window: a frameless Windows window showing the screens. The service is its own program,
/// which this window starts or finds (see ServiceProcess).
/// Start it with --dev to show the screens from the development server instead of the built copy.
/// </summary>
public partial class MainWindow : Window
{
    private const string PageHost = "app.branchy.example";
    private const string DevPage = "http://localhost:5310";

    private ServiceProcess? _service;
    private string _origin = "";
    private readonly Updater _updater;
    /// <summary>A file he opened with Branchy that the page has not been told of yet.</summary>
    private string? _waitingFile;
    private bool _pageTakesFiles;
    private Tray? _tray;
    /// <summary>The program ends: the window now closes instead of going beside the clock.</summary>
    private bool _ending;
    private bool _closed;
    /// <summary>How many of the page's errors this run wrote down.</summary>
    private int _pageErrors;

    public MainWindow(string? file = null)
    {
        InitializeComponent();
        _waitingFile = file;
        // The edge of the window has the colour of the page inside it, as it was the last time.
        try
        {
            if (File.Exists(GroundFile)) SetGround(File.ReadAllText(GroundFile).Trim(), keep: false);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
        Opened.Listen((build, path) =>
        {
            // Another version starts (a new one that came by itself, mostly). It takes this one's place,
            // which ends this one's service and every agent with it: so not while an agent works.
            // Asked off the window's thread, before the window is.
            var working = build is not null && build != App.Build && _service is { } service && Task.Run(service.Working).GetAwaiter().GetResult() is > 0;
            return Dispatcher.Invoke(() => Asked(build, path, working));
        });
        // The updater works off the window's thread; what it reports is passed on to the page.
        _updater = new Updater(status => Dispatcher.Invoke(() => TellPage("branchy-update", status)));
        Loaded += async (_, _) => await Start();
        StateChanged += (_, _) => OnStateChanged();
        // He is back in Branchy: the page takes its notices off the screen.
        Activated += (_, _) => TellPage("branchy-front", new { });
        // The icon beside the clock, for as long as the program runs.
        SourceInitialized += (_, _) => _tray = new Tray(new WindowInteropHelper(this).Handle, App.Name, Open, () => _ = Quit());
        // Alt+F4 and the X ask the same thing.
        Closing += (_, e) =>
        {
            if (_ending) return;
            e.Cancel = true;
            _ = CloseAsked();
        };
        Closed += (_, _) =>
        {
            _closed = true;
            _tray?.Dispose();
        };
    }

    private async Task Start()
    {
        var dev = Environment.GetCommandLineArgs().Contains("--dev");
        _origin = dev ? DevPage : "https://" + PageHost;

        // The service listens on this computer only, on a free port, and answers only this
        // window's page and only requests carrying its secret.
        App.Log("Starting " + App.Name);
        _service = await ServiceProcess.Connect(App.DataFolder, _origin, App.Flavor.Dev, App.Build);
        var serviceUrl = _service.Url;
        var token = _service.Token;
        App.Log($"Service on {serviceUrl}; page {_origin}");

        var environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(App.DataFolder, "WebView2"));
        await Web.EnsureCoreWebView2Async(environment);
        var core = Web.CoreWebView2;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.AreDefaultContextMenusEnabled = dev;
        core.Settings.AreDevToolsEnabled = dev;
        core.Settings.IsZoomControlEnabled = false;

        // What the page may ask the window to do, and where the service is.
        // Only Branchy's own page is given the service's secret: this script runs in every document, a frame of another site included.
        await core.AddScriptToExecuteOnDocumentCreatedAsync($$"""
            if (location.origin === {{JsonSerializer.Serialize(_origin)}}) {
            window.branchyService = { url: {{JsonSerializer.Serialize(serviceUrl)}}, token: {{JsonSerializer.Serialize(token)}} };
            window.branchyApp = { name: {{JsonSerializer.Serialize(App.Name)}}, dev: {{(App.Flavor.Dev ? "true" : "false")}}, hub: {{JsonSerializer.Serialize(App.HubBeside)}} };
            window.branchyWindow = {
              minimize: () => chrome.webview.postMessage('minimize'),
              fullscreen: () => chrome.webview.postMessage('fullscreen'),
              close: () => chrome.webview.postMessage('close'),
              drag: () => chrome.webview.postMessage('drag'),
              pull: () => chrome.webview.postMessage('pull'),
              updateState: () => chrome.webview.postMessage('update-state'),
              checkUpdate: () => chrome.webview.postMessage('update-check'),
              offerUpdate: (offer) => chrome.webview.postMessage('update-offer:' + JSON.stringify(offer)),
              restart: () => chrome.webview.postMessage('restart'),
              ground: (colour) => chrome.webview.postMessage('ground:' + colour),
              takesFiles: () => chrome.webview.postMessage('takes-files'),
            };
            window.addEventListener('error', (e) => chrome.webview.postMessage('page-error:' + String(e.message).slice(0, 300) + ' at ' + String(e.filename).slice(0, 200) + ':' + e.lineno));
            }
            """);
        core.WebMessageReceived += OnMessage;

        // Branchy's own page may show notices; he switches them on and off in Settings. The browser part does not ask as well.
        core.PermissionRequested += (_, e) =>
        {
            // Branchy's own page may show notices and, for a call, use the microphone and the camera: the page asks
            // for them only after "Call", "Answer" or a row of Settings, Calls was pressed. No other page may.
            if (e.PermissionKind is not (CoreWebView2PermissionKind.Notifications or CoreWebView2PermissionKind.Microphone or CoreWebView2PermissionKind.Camera) || !Own(e.Uri)) return;
            e.State = CoreWebView2PermissionState.Allow;
            e.Handled = true;
        };
        // Sharing the screen in a call: the window's own chooser asks what to share, and only Branchy's own page gets to ask.
        core.ScreenCaptureStarting += (_, e) =>
        {
            if (!Own(e.OriginalSourceFrameInfo.Source)) e.Cancel = true;
        };

        // The window shows Branchy and nothing else: other addresses open in the normal browser. An
        // address of the service itself goes nowhere: it may carry the service's secret.
        core.NavigationStarting += (_, e) =>
        {
            if (Own(e.Uri)) return;
            e.Cancel = true;
            if (!At(e.Uri, serviceUrl)) OpenOutside(e.Uri);
        };
        core.NewWindowRequested += (_, e) =>
        {
            e.Handled = true;
            if (!At(e.Uri, serviceUrl)) OpenOutside(e.Uri);
        };
        core.ProcessFailed += (_, e) => App.Log("Page process failed: " + e.ProcessFailedKind);
        // A page that does not start left a dark, empty window and a log without a word once (a
        // notebook, 12 December 2026: the screens' program lay blank on the disk).
        core.NavigationCompleted += async (_, e) =>
        {
            if (!e.IsSuccess)
            {
                if (e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled) App.Log("The page did not load: " + e.WebErrorStatus);
                return;
            }
            await Task.Delay(TimeSpan.FromSeconds(10));
            if (_ending || _closed) return;
            try
            {
                // The screens put themselves into "root" the moment their program runs. Still empty: it never ran.
                var filled = await core.ExecuteScriptAsync("(() => { const root = document.getElementById('root'); return root ? root.childElementCount : -1 })()");
                if (filled == "0") ScreensFailed();
            }
            catch (Exception x) when (x is InvalidOperationException or COMException)
            {
                // The page went meanwhile.
            }
        };

        if (dev)
        {
            core.Navigate(DevPage + "/");
            return;
        }
        var pages = Path.Combine(AppContext.BaseDirectory, "ui");
        if (!File.Exists(Path.Combine(pages, "index.html")))
            throw new FileNotFoundException("Branchy's screens are missing. Expected them in " + pages);
        core.SetVirtualHostNameToFolderMapping(PageHost, pages, CoreWebView2HostResourceAccessKind.Allow);
        core.Navigate(_origin + "/index.html");

        // Look for a newer version once the window is up, and again every ten minutes for as long as
        // it is: Branchy stays open for days beside the clock. It never interrupts: see Updater.
        _ = Task.Run(async () =>
        {
            await Task.Delay(TimeSpan.FromSeconds(4));
            while (!_closed)
            {
                await _updater.Check();
                await Task.Delay(TimeSpan.FromMinutes(10));
            }
        });
    }

    /// <summary>Raises an event in the page with the given details.</summary>
    private void TellPage(string name, object detail)
    {
        if (Web.CoreWebView2 is not { } core) return;
        var json = JsonSerializer.Serialize(detail, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        _ = core.ExecuteScriptAsync($"window.dispatchEvent(new CustomEvent({JsonSerializer.Serialize(name)}, {{ detail: {json} }}))");
    }

    private void OnMessage(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (!Own(e.Source)) return;
        var message = e.TryGetWebMessageAsString() ?? "";
        if (message.StartsWith("ground:", StringComparison.Ordinal))
        {
            SetGround(message["ground:".Length..], keep: true);
            return;
        }
        if (message.StartsWith("update-offer:", StringComparison.Ordinal))
        {
            // The hub he is signed in to offers a version. The updater believes none of it unchecked.
            var offer = message["update-offer:".Length..];
            _ = Task.Run(() => _updater.Offer(offer));
            return;
        }
        if (message.StartsWith("page-error:", StringComparison.Ordinal))
        {
            // What the page could not do, for whoever looks for the reason later: the error's own words,
            // its file and its line, twenty a run at most.
            if (_pageErrors++ < 20) App.Log("Page: " + new string(message["page-error:".Length..].Where(c => !char.IsControl(c)).Take(600).ToArray()));
            return;
        }
        switch (message)
        {
            case "takes-files":
                _pageTakesFiles = true;
                if (_waitingFile is { } waiting)
                {
                    _waitingFile = null;
                    ShowFile(waiting);
                }
                break;
            case "minimize":
                WindowState = WindowState.Minimized;
                break;
            case "fullscreen":
                // With no Windows title bar, a maximized window covers the whole screen, taskbar included.
                WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized;
                break;
            case "close":
                _ = CloseAsked();
                break;
            case "update-state":
                TellPage("branchy-update", _updater.Last);
                break;
            case "update-check":
                _ = Task.Run(_updater.Check);
                break;
            case "restart":
                // Only ever on the owner's click: start the Desktop icon's program again, then close this window.
                if (_updater.Launcher is { } launcher && File.Exists(launcher))
                {
                    var again = new ProcessStartInfo(launcher) { WorkingDirectory = Path.GetDirectoryName(launcher)!, UseShellExecute = false };
                    // The second Branchy comes back as the second one.
                    if (App.Second) again.ArgumentList.Add("--second");
                    Process.Start(again);
                    Leave();
                }
                break;
            case "drag":
                // A window that covers the screen stays where it is on a press; see "pull".
                if (WindowState == WindowState.Maximized) break;
                Move();
                break;
            case "pull":
                if (WindowState == WindowState.Maximized) PullDown();
                break;
        }
    }

    /// <summary>
    /// The X: Branchy goes on beside the clock, or ends altogether, as he chose in Settings
    /// ("Closing the window").
    /// </summary>
    private async Task CloseAsked()
    {
        if (_ending || _closed) return;
        if (_service is null)
        {
            Leave();
            return;
        }
        var keeps = await _service.KeepsRunning();
        if (_ending || _closed) return;
        if (keeps == true) Hide();
        else if (keeps == false) await Quit();
        // The service does not answer: the window goes, and nothing is asked of the service.
        else Leave();
    }

    /// <summary>Ends Branchy: the window, and the service behind it with its agents and schedules. Nothing of it runs on.</summary>
    private async Task Quit()
    {
        if (_ending || _closed) return;
        _ending = true;
        Hide();
        if (_service is not null) await _service.Stop();
        Close();
    }

    /// <summary>Only this window goes; the service stays as it is (a newer version takes it over, or it does not answer).</summary>
    private void Leave()
    {
        if (_ending || _closed) return;
        _ending = true;
        Close();
    }

    /// <summary>Windows is closing, or the program stops: no question is asked any more.</summary>
    internal void Ends() => _ending = true;

    /// <summary>The window comes to the front, from beside the clock too.</summary>
    private void Open()
    {
        if (_ending || _closed) return;
        Show();
        var handle = new WindowInteropHelper(this).Handle;
        if (WindowState == WindowState.Minimized) ShowWindow(handle, 9);
        Activate();
        SetForegroundWindow(handle);
    }

    /// <summary>
    /// A later start of Branchy asks. The same version: this window comes to the front and shows the
    /// file, if there is one. Another version: this one makes room for it, unless an agent works
    /// this moment; then this window comes to the front as it is, and the other version is used
    /// once the agents are done ("Restart now" in Settings does it at once). False when this window leaves.
    /// </summary>
    private bool Asked(string? build, string? path, bool working)
    {
        if (_ending || _closed) return false;
        if (build is not null && build != App.Build && !working)
        {
            // After the answer is given, not before it.
            Dispatcher.BeginInvoke(new Action(Leave));
            return false;
        }
        Open();
        if (path is not null) ShowFile(path);
        return true;
    }

    /// <summary>Tells Windows the title bar was pressed, so it moves the window with the mouse.</summary>
    private void Move()
    {
        var handle = new WindowInteropHelper(this).Handle;
        ReleaseCapture();
        SendMessage(handle, 0x00A1, 2, IntPtr.Zero);
    }

    /// <summary>
    /// He drags a window that covers the screen by its top: it becomes a window again under the
    /// mouse, the mouse as far across it as it was, and goes along with the mouse from there, to
    /// another screen too.
    /// </summary>
    private void PullDown()
    {
        var handle = new WindowInteropHelper(this).Handle;
        if (!GetCursorPos(out var mouse) || !GetWindowRect(handle, out var full)) return;
        var across = Math.Clamp((mouse.X - full.Left) / (double)Math.Max(1, full.Right - full.Left), 0, 1);
        var down = Math.Clamp(mouse.Y - full.Top, 0, 40);
        WindowState = WindowState.Normal;
        if (!GetWindowRect(handle, out var small)) return;
        // Position only: no size, no order, no focus.
        SetWindowPos(handle, IntPtr.Zero, mouse.X - (int)(across * (small.Right - small.Left)), mouse.Y - down, 0, 0, 0x0001 | 0x0004 | 0x0010);
        // Windows moves a window only while the button is held; without it the window would hang on the mouse.
        var button = GetSystemMetrics(23) != 0 ? 0x02 : 0x01;
        if ((GetAsyncKeyState(button) & 0x8000) != 0) Move();
    }

    private static string GroundFile => Path.Combine(App.DataFolder, "ground.txt");

    /// <summary>
    /// The page says which colour lies behind everything in the appearance he chose. The few pixels of
    /// window around the page (where the window is grabbed to resize it) take that colour, so the
    /// page does not sit in a darker frame.
    /// </summary>
    /// <summary>The screens did not start: the window says so in the page's place, and can be closed.</summary>
    private void ScreensFailed()
    {
        if (Failed.Visibility == Visibility.Visible) return;
        App.Log("The screens did not start.");
        // Words that can be read on the window's ground, whichever appearance left it.
        var ground = (Background as System.Windows.Media.SolidColorBrush)?.Color ?? System.Windows.Media.Colors.Black;
        var ink = (ground.R * 299 + ground.G * 587 + ground.B * 114) / 1000 < 128 ? System.Windows.Media.Brushes.White : System.Windows.Media.Brushes.Black;
        FailedWords.Foreground = ink;
        FailedClose.Foreground = ink;
        FailedClose.BorderBrush = ink;
        FailedWords.Text = App.Name + "'s screens did not start."
            + (App.Flavor.Dev ? "" : " Running Branchy Setup again repairs files that are damaged.")
            + " What happened is written in " + Path.Combine(App.DataFolder, "branchy.log") + ".";
        Web.Visibility = Visibility.Collapsed;
        Failed.Visibility = Visibility.Visible;
    }

    /// <summary>Close, where the page's own X is not there: it does what the X does.</summary>
    private void OnFailedClose(object sender, RoutedEventArgs e) => _ = CloseAsked();

    private void SetGround(string colour, bool keep)
    {
        if (colour.Length != 7 || colour[0] != '#' || !colour.Skip(1).All(Uri.IsHexDigit)) return;
        var (r, g, b) = (Convert.ToByte(colour[1..3], 16), Convert.ToByte(colour[3..5], 16), Convert.ToByte(colour[5..7], 16));
        var brush = new System.Windows.Media.SolidColorBrush(System.Windows.Media.Color.FromRgb(r, g, b));
        brush.Freeze();
        Background = brush;
        Frame.Background = brush;
        Web.DefaultBackgroundColor = System.Drawing.Color.FromArgb(255, r, g, b);
        if (!keep) return;
        try { File.WriteAllText(GroundFile, colour); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }

    /// <summary>A file he opened with Branchy: the window comes to the front and the page shows it.</summary>
    private void ShowFile(string path)
    {
        if (!_pageTakesFiles)
        {
            _waitingFile = path;
            return;
        }
        long size;
        try { size = new FileInfo(path).Length; }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return; }
        Open();
        TellPage("branchy-open", new { path, name = Path.GetFileName(path), folder = Path.GetDirectoryName(path) ?? "", size });
    }

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr window, int command);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr window);

    private void OnStateChanged()
    {
        var full = WindowState == WindowState.Maximized;
        // A maximized frameless window hangs a few pixels over the screen edge; the padding pulls the page back in.
        Frame.Padding = new Thickness(full ? 7 : 4);
        TellPage("branchy-window", new { full });
    }

    /// <summary>
    /// Whether an address is on a site: scheme, name and port the same, not merely beginning alike
    /// (https://app.branchy.example.other.tld begins like Branchy's page and is not it).
    /// </summary>
    private static bool At(string address, string site) =>
        Uri.TryCreate(address, UriKind.Absolute, out var a) && Uri.TryCreate(site, UriKind.Absolute, out var s)
        && string.Equals(a.GetLeftPart(UriPartial.Authority), s.GetLeftPart(UriPartial.Authority), StringComparison.OrdinalIgnoreCase) && a.UserInfo.Length == 0;

    /// <summary>Branchy's own page.</summary>
    private bool Own(string address) => At(address, _origin);

    private static void OpenOutside(string address)
    {
        if (!address.StartsWith("https://", StringComparison.OrdinalIgnoreCase) && !address.StartsWith("http://", StringComparison.OrdinalIgnoreCase)) return;
        try
        {
            Process.Start(new ProcessStartInfo(address) { UseShellExecute = true });
        }
        catch (Exception e) when (e is System.ComponentModel.Win32Exception or InvalidOperationException)
        {
            App.Log("Could not open " + address + ": " + e.Message);
        }
    }

    [DllImport("user32.dll")]
    private static extern bool ReleaseCapture();

    [StructLayout(LayoutKind.Sequential)]
    private struct Point { public int X, Y; }

    [StructLayout(LayoutKind.Sequential)]
    private struct Rect { public int Left, Top, Right, Bottom; }

    [DllImport("user32.dll")]
    private static extern bool GetCursorPos(out Point point);

    [DllImport("user32.dll")]
    private static extern bool GetWindowRect(IntPtr window, out Rect rect);

    [DllImport("user32.dll")]
    private static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int width, int height, uint flags);

    [DllImport("user32.dll")]
    private static extern short GetAsyncKeyState(int key);

    [DllImport("user32.dll")]
    private static extern int GetSystemMetrics(int index);

    [DllImport("user32.dll")]
    private static extern IntPtr SendMessage(IntPtr window, int message, int wParam, IntPtr lParam);
}
