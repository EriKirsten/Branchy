using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;

namespace Branchy.Launcher;

/// <summary>
/// What the Desktop icon starts. Branchy keeps each built version in its own folder under "versions",
/// and "current.txt" names the one to use. That is how Branchy can build a new version while it is
/// open: the next start simply picks the newer folder.
/// </summary>
internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        var root = AppContext.BaseDirectory;
        try
        {
            var name = File.ReadAllText(Path.Combine(root, "current.txt")).Trim();
            if (name.Length == 0 || name.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0)
                throw new InvalidOperationException("current.txt does not name a version.");
            var folder = Path.Combine(root, "versions", name);
            var program = Path.Combine(folder, "Branchy.exe");
            if (!File.Exists(program)) throw new FileNotFoundException("That version is missing: " + folder);

            var start = new ProcessStartInfo(program) { WorkingDirectory = folder, UseShellExecute = false };
            foreach (var arg in args) start.ArgumentList.Add(arg);
            // A program unpacked a moment ago may still be held by the antivirus, and Windows then
            // says "access is denied" (it did on a notebook with Norton). So the start is tried
            // for twenty seconds before anything is said.
            for (var tries = 0; ; tries++)
            {
                try
                {
                    Process.Start(start)?.Dispose();
                    return 0;
                }
                catch (Win32Exception e) when (tries < 40 && e.NativeErrorCode is 5 or 32)
                {
                    Thread.Sleep(500);
                }
            }
        }
        catch (Exception e)
        {
            MessageBoxW(IntPtr.Zero, "Branchy could not start.\n\n" + e.Message + "\n\nInstalling it again fixes this.", "Branchy", 0x10);
            return 1;
        }
    }

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int MessageBoxW(IntPtr owner, string text, string caption, uint type);
}
