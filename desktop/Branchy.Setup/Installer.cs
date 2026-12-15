using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Branchy.Setup;

/// <summary>
/// Puts Branchy on this computer, for the person signed in to Windows and nobody else:
///
///   root\Branchy.exe           what the icons start
///   root\versions\(version)    the window, its service program and the screens
///   root\current.txt           which version to start
///
/// What Branchy remembers (root\data) is never touched. A version that is there already is left as it
/// is, and nothing that runs is stopped: a Branchy that is open goes on, and uses the new version the
/// next time it starts.
///
/// The window takes a new version by itself with this same class (desktop\Branchy.Desktop\Updater.cs;
/// the file is compiled into both programs): there the package is a file, nothing is told to Windows,
/// and which of the two programs the copy is stays as it was.
/// </summary>
/// <param name="root">The folder Branchy lives in.</param>
/// <param name="register">Tells Windows about Branchy (the icons, "Open with"): the starter and the folder. Nothing for a copy that is only a folder.</param>
/// <param name="asSetup">A setup: the copy becomes Branchy, which does not build itself from a project folder. False when a copy takes a new version.</param>
/// <param name="carrier">What carries the package, for the words of a fault.</param>
internal sealed partial class Installer(string root, Action<string, string>? register = null, bool asSetup = true, string carrier = "The setup program")
{
    /// <summary>Where Branchy lives when no other folder is asked for.</summary>
    public static string OwnRoot => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BranchyNext");

    private int _percent;

    /// <summary>How far it is, 0 to 100. The window reads it while the work goes on beside it.</summary>
    public int Percent => Volatile.Read(ref _percent);

    public string Launcher => Path.Combine(root, "Branchy.exe");

    public void Run()
    {
        using var packed = typeof(Installer).Assembly.GetManifestResourceStream("payload.zip")
            ?? throw new InvalidOperationException("This setup program carries no Branchy: it was built without one.");
        Run(packed);
    }

    /// <summary>Installs the version a package carries, and says which version that was.</summary>
    public string Run(Stream packed)
    {
        using var turn = Turn(root);
        if (!Take(turn, 120_000)) throw new IOException("Another installation of Branchy is at work in this folder. Try again in a moment.");
        try
        {
            return Place(packed);
        }
        finally
        {
            turn.ReleaseMutex();
        }
    }

    /// <summary>
    /// One at a time in one folder: the setup program and an open Branchy that takes a version by
    /// itself never write a version together, and nothing is tidied away while one is put in place
    /// (a version has its name a moment before current.txt names it).
    /// </summary>
    internal static Mutex Turn(string root) =>
        new(false, "Branchy.install." + Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(Path.GetFullPath(root).TrimEnd('\\', '/').ToLowerInvariant())))[..16]);

    internal static bool Take(Mutex turn, int milliseconds)
    {
        try
        {
            return turn.WaitOne(milliseconds);
        }
        catch (AbandonedMutexException)
        {
            // Who held it ended without letting go: it is this one's now.
            return true;
        }
    }

    private string Place(Stream packed)
    {
        using var zip = new ZipArchive(packed, ZipArchiveMode.Read, leaveOpen: true);
        var version = VersionOf(zip);

        var versions = Path.Combine(root, "versions");
        Directory.CreateDirectory(versions);
        var target = Path.Combine(versions, version);
        // A version that is there is taken only when every file of it is what this program carries.
        // A computer that stopped while a version was written left files of the right size and blank
        // inside once (a notebook, 12 December 2026), and installing again changed nothing.
        if (!Whole(zip, "version/", target))
        {
            if (Directory.Exists(target) && !(Free(Path.Combine(target, "Branchy.exe")) && Free(Path.Combine(target, "server", "Branchy.Server.exe"))))
                throw new IOException("This version of Branchy is damaged on this computer, and it is open. Quit Branchy with the icon beside the clock, then run this again.");
            // Only a complete version gets its real name, so a half-unpacked folder is never started.
            var staging = target + ".installing";
            if (Directory.Exists(staging)) Directory.Delete(staging, true);
            Unpack(zip, "version/", staging);
            if (Directory.Exists(target)) Directory.Delete(target, true);
            Directory.Move(staging, target);
        }
        Volatile.Write(ref _percent, 96);

        var starter = zip.Entries.FirstOrDefault(e => Name(e) == "launcher/Branchy.exe") ?? throw new InvalidDataException(carrier + " is damaged: the starter is missing.");
        var fresh = Launcher + ".new";
        starter.ExtractToFile(fresh, true);
        Patiently(() => File.Move(fresh, Launcher, true));
        // An install from the project folder leaves a starter of several files; this one is a single file.
        foreach (var old in new[] { "Branchy.dll", "Branchy.deps.json", "Branchy.runtimeconfig.json", "Branchy.pdb" })
        {
            try
            {
                File.Delete(Path.Combine(root, old));
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
                // It does no harm beside the new starter.
            }
        }

        File.WriteAllText(Path.Combine(root, "current.txt"), version);
        if (asSetup)
        {
            File.WriteAllText(Path.Combine(root, "flavor.json"), "{ \"name\": \"Branchy\", \"dev\": false }");
            // Branchy does not rebuild itself from a project folder: that is what Branchy Dev is for.
            File.Delete(Path.Combine(root, "source.json"));
        }
        Volatile.Write(ref _percent, 98);

        RemoveOldVersions(versions, version);
        register?.Invoke(Launcher, root);
        Volatile.Write(ref _percent, 100);
        return version;
    }

    /// <summary>Whether a Branchy of this folder is open, or its service is still working with the window closed.</summary>
    public bool Running()
    {
        var versions = Path.Combine(root, "versions") + Path.DirectorySeparatorChar;
        foreach (var name in new[] { "Branchy", "Branchy.Server" })
        {
            foreach (var process in Process.GetProcessesByName(name))
            {
                using (process)
                {
                    try
                    {
                        if (process.MainModule?.FileName is { } file && file.StartsWith(versions, StringComparison.OrdinalIgnoreCase)) return true;
                    }
                    catch (Exception e) when (e is Win32Exception or InvalidOperationException)
                    {
                        // Somebody else's program, or one that just ended.
                    }
                }
            }
        }
        return false;
    }

    private string VersionOf(ZipArchive zip)
    {
        var note = zip.Entries.FirstOrDefault(e => Name(e) == "payload.json") ?? throw new InvalidDataException(carrier + " is damaged: it does not say which version it carries.");
        using var stream = note.Open();
        using var document = JsonDocument.Parse(stream);
        var version = document.RootElement.TryGetProperty("version", out var found) ? found.GetString() ?? "" : "";
        // The version becomes a folder's name, so only plain names are taken.
        return VersionName().IsMatch(version) ? version : throw new InvalidDataException(carrier + " is damaged: its version has no proper name.");
    }

    /// <summary>The files this program carries under a prefix.</summary>
    private List<ZipArchiveEntry> Carried(ZipArchive zip, string prefix)
    {
        var entries = zip.Entries.Where(e => Name(e).StartsWith(prefix, StringComparison.Ordinal) && !Name(e).EndsWith('/')).ToList();
        return entries.Count == 0 ? throw new InvalidDataException(carrier + " is damaged: it carries no files.") : entries;
    }

    /// <summary>The place of one carried file inside a folder. No name inside the package may lead out of that folder.</summary>
    private string PlaceOf(ZipArchiveEntry entry, string prefix, string folder)
    {
        var home = Path.GetFullPath(folder) + Path.DirectorySeparatorChar;
        var file = Path.GetFullPath(Path.Combine(folder, Name(entry)[prefix.Length..]));
        return file.StartsWith(home, StringComparison.OrdinalIgnoreCase) ? file : throw new InvalidDataException(carrier + " is damaged: a file of it points outside Branchy's folder.");
    }

    /// <summary>Whether a folder holds every carried file, byte for byte. The bar moves while it reads.</summary>
    private bool Whole(ZipArchive zip, string prefix, string folder)
    {
        if (!Directory.Exists(folder)) return false;
        var entries = Carried(zip, prefix);
        var all = Math.Max(1, entries.Sum(e => e.Length));
        long done = 0;
        var packed = new byte[256 * 1024];
        var kept = new byte[256 * 1024];
        try
        {
            foreach (var entry in entries)
            {
                var file = PlaceOf(entry, prefix, folder);
                if (!File.Exists(file) || new FileInfo(file).Length != entry.Length) return false;
                using var from = entry.Open();
                using var there = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.Read);
                int read;
                while ((read = from.Read(packed, 0, packed.Length)) > 0)
                {
                    if (there.ReadAtLeast(kept.AsSpan(0, read), read, throwOnEndOfStream: false) != read) return false;
                    if (!packed.AsSpan(0, read).SequenceEqual(kept.AsSpan(0, read))) return false;
                    done += read;
                    Volatile.Write(ref _percent, (int)(done * 95 / all));
                }
            }
            return true;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            // A file that cannot be read is not a file that is there.
            return false;
        }
    }

    private void Unpack(ZipArchive zip, string prefix, string folder)
    {
        var entries = Carried(zip, prefix);
        var all = Math.Max(1, entries.Sum(e => e.Length));
        long done = 0;
        Volatile.Write(ref _percent, 0);
        var buffer = new byte[256 * 1024];
        foreach (var entry in entries)
        {
            var file = PlaceOf(entry, prefix, folder);
            Directory.CreateDirectory(Path.GetDirectoryName(file)!);
            using var from = entry.Open();
            using var to = new FileStream(file, FileMode.Create, FileAccess.Write, FileShare.None);
            int read;
            while ((read = from.Read(buffer, 0, buffer.Length)) > 0)
            {
                to.Write(buffer, 0, read);
                done += read;
                Volatile.Write(ref _percent, (int)(done * 95 / all));
            }
            // Onto the disk itself before the next file: what Windows only holds in memory is blank
            // after a computer that stops without warning.
            to.Flush(true);
        }
    }

    /// <summary>
    /// Takes away the versions that lie beside the one that runs and that nobody uses: the window does
    /// it once it runs the version current.txt names, so no old version stays on the disk until the
    /// next one comes. Nothing goes while current.txt names another version (that one waits to be
    /// started) or while a version is being put in place.
    /// </summary>
    public static void Tidy(string root, string running)
    {
        var versions = Path.Combine(root, "versions");
        if (!Directory.Exists(versions) || !VersionName().IsMatch(running)) return;
        using var turn = Turn(root);
        if (!Take(turn, 0)) return;
        try
        {
            if (File.ReadAllText(Path.Combine(root, "current.txt")).Trim() == running) RemoveOldVersions(versions, running);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            // Without knowing which version is the one to start, nothing is taken away.
        }
        finally
        {
            turn.ReleaseMutex();
        }
    }

    /// <summary>Removes the versions nobody uses any more. One that is open, or whose service still works, stays.</summary>
    private static void RemoveOldVersions(string versions, string newest)
    {
        foreach (var folder in Directory.GetDirectories(versions))
        {
            var name = Path.GetFileName(folder);
            if (name == newest || !VersionName().IsMatch(name)) continue;
            if (!Free(Path.Combine(folder, "Branchy.exe")) || !Free(Path.Combine(folder, "server", "Branchy.Server.exe"))) continue;
            try
            {
                Directory.Delete(folder, true);
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
                // It goes with the next install.
            }
        }
    }

    /// <summary>A program that runs cannot be opened for writing; one that does not, can.</summary>
    private static bool Free(string program)
    {
        if (!File.Exists(program)) return true;
        try
        {
            using var held = new FileStream(program, FileMode.Open, FileAccess.ReadWrite, FileShare.None);
            return true;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            return false;
        }
    }

    /// <summary>The starter runs for a moment each time an icon is pressed; a moment later it can be replaced.</summary>
    private static void Patiently(Action act)
    {
        for (var tries = 0; ; tries++)
        {
            try
            {
                act();
                return;
            }
            catch (Exception e) when (tries < 20 && e is IOException or UnauthorizedAccessException)
            {
                Thread.Sleep(150);
            }
        }
    }

    private static string Name(ZipArchiveEntry entry) => entry.FullName.Replace('\\', '/');

    [GeneratedRegex(@"^[a-z0-9]+(-[a-z0-9]+)?$")]
    private static partial Regex VersionName();
}
