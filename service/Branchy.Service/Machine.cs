using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Runtime.Versioning;
using System.Text.Json;
using Microsoft.Win32;

namespace Branchy.Service;

/// <summary>
/// The few things the node asks of the computer itself: staying awake while an agent works, starting
/// Branchy with the computer, opening a file in its program, and his folder of downloads.
/// </summary>
[SupportedOSPlatform("windows")]
public sealed class Machine
{
    private const uint Continuous = 0x80000000;
    private const uint SystemRequired = 0x00000001;

    [DllImport("kernel32.dll")]
    private static extern uint SetThreadExecutionState(uint flags);

    private readonly AutoResetEvent _changed = new(false);
    private volatile bool _awake;
    private Thread? _thread;

    /// <summary>Windows ties "stay awake" to the thread that asked, so one thread of its own asks and lives as long as the node.</summary>
    public void KeepAwake(bool on)
    {
        if (_awake == on && _thread is not null) return;
        _awake = on;
        if (_thread is null)
        {
            if (!on) return;
            _thread = new Thread(() =>
            {
                while (true)
                {
                    SetThreadExecutionState(_awake ? Continuous | SystemRequired : Continuous);
                    _changed.WaitOne();
                }
            }) { IsBackground = true, Name = "Branchy keeps the computer awake" };
            _thread.Start();
            return;
        }
        _changed.Set();
    }

    /// <summary>The folder an installed Branchy lives in (…\versions\&lt;version&gt;\server is where this program is), or null when it runs from somewhere else.</summary>
    private static string? InstalledRoot()
    {
        var server = new DirectoryInfo(AppContext.BaseDirectory.TrimEnd('\\', '/'));
        var root = server.Parent?.Parent?.Parent;
        return root is not null && server.Parent?.Parent?.Name == "versions" && File.Exists(Path.Combine(root.FullName, "Branchy.exe")) ? root.FullName : null;
    }

    /// <summary>Puts Branchy among the programs Windows starts for him, or takes it out. Only an installed Branchy can.</summary>
    public void StartWithWindows(bool on)
    {
        var root = InstalledRoot() ?? throw new InvalidOperationException("Only the installed program can start with the computer.");
        var name = "Branchy";
        try
        {
            using var flavor = JsonDocument.Parse(File.ReadAllText(Path.Combine(root, "flavor.json")));
            if (flavor.RootElement.TryGetProperty("name", out var given) && given.GetString() is { Length: > 0 } found) name = found;
        }
        catch (Exception e) when (e is IOException or JsonException)
        {
            // Without the file it is plain Branchy.
        }
        using var key = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run");
        if (on) key.SetValue(name, "\"" + Path.Combine(root, "Branchy.exe") + "\"");
        else key.DeleteValue(name, false);
    }

    private static readonly HashSet<string> Runs = new(StringComparer.OrdinalIgnoreCase)
    {
        ".exe", ".com", ".scr", ".pif", ".bat", ".cmd", ".ps1", ".psm1", ".js", ".jse", ".vbs", ".vbe", ".wsf", ".wsh", ".hta", ".msi", ".msp",
        ".lnk", ".url", ".jar", ".reg", ".cpl", ".msc", ".appref-ms", ".application", ".gadget", ".scf", ".inf", ".dll", ".sh", ".py", ".pyw",
    };

    [DllImport("shell32.dll")]
    private static extern int SHGetKnownFolderPath([MarshalAs(UnmanagedType.LPStruct)] Guid folder, uint flags, IntPtr token, out IntPtr path);

    /// <summary>
    /// His folder of downloads, wherever Windows keeps it for him. A check names another folder in
    /// BRANCHY_DOWNLOADS, so nothing of a check lands among his own downloads.
    /// </summary>
    public static string Downloads()
    {
        if (Environment.GetEnvironmentVariable("BRANCHY_DOWNLOADS") is { Length: > 0 } elsewhere && Path.IsPathFullyQualified(elsewhere)) return elsewhere;
        if (SHGetKnownFolderPath(new Guid("374DE290-123F-4565-9164-39C4925E467B"), 0, IntPtr.Zero, out var found) == 0)
        {
            try
            {
                if (Marshal.PtrToStringUni(found) is { Length: > 0 } folder) return folder;
            }
            finally
            {
                Marshal.FreeCoTaskMem(found);
            }
        }
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads");
    }

    /// <summary>
    /// Marks a file as one that came from outside, the way a browser marks what it downloads: Windows
    /// then asks before it runs such a file. An agent or another person made it, not he.
    /// </summary>
    public static void FromOutside(string windowsPath)
    {
        try
        {
            File.WriteAllText(windowsPath + ":Zone.Identifier", "[ZoneTransfer]\r\nZoneId=3\r\n");
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or NotSupportedException or ArgumentException)
        {
            // A disk that keeps no such mark.
        }
    }

    /// <summary>Opens a file as he would from the file explorer. The path was checked before it came here.</summary>
    public void Open(string windowsPath, string how)
    {
        // "Open" is for looking at a file. One that Windows would run instead (an agent may have written
        // it) is not started from here; "Show in folder" and "Open with" stay.
        if (how is not ("reveal" or "with") && Runs.Contains(Path.GetExtension(windowsPath)))
            throw new InvalidOperationException("Windows would run this file, not show it. Use Show in folder.");
        var start = how switch
        {
            "reveal" => new ProcessStartInfo("explorer.exe") { ArgumentList = { "/select," + windowsPath } },
            "with" => new ProcessStartInfo("rundll32.exe") { ArgumentList = { "shell32.dll,OpenAs_RunDLL", windowsPath } },
            _ => new ProcessStartInfo(windowsPath) { UseShellExecute = true },
        };
        // Never a WSL folder as the working folder of a Windows program.
        start.WorkingDirectory = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        using var process = Process.Start(start);
    }
}
