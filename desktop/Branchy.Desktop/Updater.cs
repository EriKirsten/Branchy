using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Branchy.Setup;

namespace Branchy.Desktop;

/// <summary>
/// Keeps Branchy up to date without ever interrupting it. The running window is left alone; a new
/// version is put beside the one that runs and is used the next time Branchy starts, or when the
/// owner presses "Restart now".
///
/// Where a new version comes from depends on the copy:
///
///   Branchy Dev (it knows its project folder: source.json) brings that folder up to the latest
///   GitHub version when that is safe, and builds what is there.
///
///   Branchy (installed by "Branchy Setup.exe", on a computer that may have no project and no build
///   tools) takes a packed version: from its own folder (root\release), or from the hub it is signed
///   in to, when the page says the hub offers one (Offer). Either way it is taken only when the
///   maker signed it and it was made after the version that runs (Release.cs), and it is installed
///   by the class the setup program installs with (Installer.cs).
/// </summary>
internal sealed partial class Updater
{
    /// <param name="State">off, checking, current, building, fetching, installing, ready or failed.</param>
    /// <param name="Detail">What went wrong, or a note about the project folder; for "ready", the version that waits.</param>
    public sealed record Status(string State, string Detail, string Version);

    private sealed record Source(string Repo, string Distro);

    // A package is 130 MB: no answer within three seconds, as elsewhere, would cut it off.
    private static readonly HttpClient Http = new() { Timeout = Timeout.InfiniteTimeSpan };

    private readonly string? _root;
    private readonly string _version;
    private readonly long _made;
    private readonly string _key;
    private readonly Action<Status> _report;
    private int _busy;

    public Status Last { get; private set; }

    public Updater(Action<Status> report)
    {
        _report = report;
        // An installed copy lives in ...\BranchyNext\versions\<version>\.
        var folder = new DirectoryInfo(AppContext.BaseDirectory.TrimEnd('\\', '/'));
        _version = folder.Name;
        _root = folder.Parent?.Name == "versions" ? folder.Parent.Parent?.FullName : null;
        _made = Release.MadeOf(folder.FullName);
        _key = Release.OwnKey();
        Last = new Status("off", "", _version);
    }

    /// <summary>The program the Desktop icon starts, or null for a copy that was not installed.</summary>
    public string? Launcher => _root is null ? null : Path.Combine(_root, "Branchy.exe");

    public async Task Check()
    {
        if (_root is null)
        {
            Report("off", "This copy was not installed with the Desktop icon, so it does not update itself.");
            return;
        }
        if (Interlocked.Exchange(ref _busy, 1) == 1) return;
        try
        {
            var source = ReadSource();
            if (source is null)
            {
                // Installed by the setup program: a packed version, when one lies in its folder.
                await FromRelease();
                return;
            }

            Report("checking", "");
            var stamp = await Run("wsl.exe", ["-d", source.Distro, "--cd", source.Repo, "--", "bash", "scripts/source-stamp.sh", "--update"]);
            var parts = stamp.Output.Trim().Split(' ', 2);
            if (stamp.Code != 0 || !VersionName().IsMatch(parts[0]))
            {
                Report("failed", "The project folder could not be read: " + LastLine(stamp.Output));
                return;
            }
            var latest = parts[0];
            var note = Explain(parts.Length > 1 ? parts[1].Trim() : "");

            if (latest == _version)
            {
                Report("current", note);
                return;
            }
            var target = Path.Combine(_root, "versions", latest);
            if (!File.Exists(Path.Combine(target, "Branchy.exe")))
            {
                Report("building", note);
                var problem = await Build(source, target);
                if (problem is not null)
                {
                    Report("failed", problem);
                    return;
                }
            }
            await File.WriteAllTextAsync(Path.Combine(_root, "current.txt"), latest);
            RemoveOldVersions(latest);
            Report("ready", note);
        }
        catch (Exception e)
        {
            App.Log("Update failed: " + e);
            Report("failed", e.Message);
        }
        finally
        {
            Volatile.Write(ref _busy, 0);
        }
    }

    private string ReleaseFolder => Path.Combine(_root!, "release");

    /// <summary>A version that was put in place and waits for the next start: the one current.txt names, when it is not the one that runs.</summary>
    private string? Waiting()
    {
        try
        {
            var name = File.ReadAllText(Path.Combine(_root!, "current.txt")).Trim();
            return name != _version && VersionName().IsMatch(name) && File.Exists(Path.Combine(_root!, "versions", name, "Branchy.exe")) ? name : null;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            return null;
        }
    }

    /// <summary>
    /// Looks into this copy's own folder for a packed version (root\release) and takes it when it is
    /// the maker's and newer than what runs. Called with _busy held.
    /// </summary>
    private async Task FromRelease()
    {
        var waiting = Waiting();
        var noteFile = Path.Combine(ReleaseFolder, Release.NoteFile);
        var note = File.Exists(noteFile) ? Release.Read(await File.ReadAllTextAsync(noteFile)) : null;
        var verdict = note is null ? ReleaseVerdict.Same : Release.Judge(note, _version, _made, _key);
        if (note is not null && verdict == ReleaseVerdict.Take && note.Version != waiting)
        {
            await Install(note);
            return;
        }
        if (waiting is not null) Report("ready", waiting);
        else if (verdict == ReleaseVerdict.Unsigned) Report("failed", "A version of Branchy lies in " + ReleaseFolder + " that its maker did not sign. It was not taken.");
        else
        {
            // This is the newest there is: the version before it, which made room a moment ago, goes from the disk.
            Installer.Tidy(_root!, _version);
            Report("current", "");
        }
    }

    /// <summary>Puts the packed version of a note in place, after reading every byte of it against the note.</summary>
    private async Task Install(ReleaseNote note)
    {
        Report("installing", note.Version);
        var pack = Path.Combine(ReleaseFolder, Release.PackFile);
        if (!File.Exists(pack) || new FileInfo(pack).Length != note.Size)
        {
            Report("failed", "The new version in " + ReleaseFolder + " is not whole. It was not taken.");
            return;
        }
        await using var stream = new FileStream(pack, FileMode.Open, FileAccess.Read, FileShare.Read);
        if (await Release.FingerprintOf(stream) != note.Sha256)
        {
            Report("failed", "The new version in " + ReleaseFolder + " is not the one its maker signed. It was not taken.");
            return;
        }
        stream.Position = 0;
        // Which of the two programs this copy is stays as it was, and Windows is told nothing: only the version is new.
        var installed = await Task.Run(() => new Installer(_root!, register: null, asSetup: false, carrier: "The new version").Run(stream));
        App.Log("Update: version " + installed + " is in place; this is " + _version);
        Report("ready", installed);
    }

    /// <summary>
    /// The page says that the hub this Branchy is signed in to offers a version: the hub's address, a
    /// ticket for the package, and the note. Nothing of it is believed: the note has to carry the
    /// maker's signature before a byte is fetched, and the package has to be the one the note names
    /// before it is kept. A copy that builds itself from a project folder takes none.
    /// </summary>
    public async Task Offer(string json)
    {
        if (_root is null || File.Exists(Path.Combine(_root, "source.json"))) return;
        string url, ticket;
        ReleaseNote? note;
        try
        {
            if (json.Length > 8000) return;
            using var document = JsonDocument.Parse(json);
            var root = document.RootElement;
            if (root.ValueKind != JsonValueKind.Object) return;
            url = root.TryGetProperty("url", out var u) && u.ValueKind == JsonValueKind.String ? u.GetString() ?? "" : "";
            ticket = root.TryGetProperty("ticket", out var t) && t.ValueKind == JsonValueKind.String ? t.GetString() ?? "" : "";
            note = root.TryGetProperty("note", out var n) ? Release.Read(n.GetRawText()) : null;
        }
        catch (JsonException)
        {
            return;
        }
        if (note is null || !Uri.TryCreate(url, UriKind.Absolute, out var hub) || hub.Scheme is not ("http" or "https") || !Ticket().IsMatch(ticket)) return;
        if (Interlocked.Exchange(ref _busy, 1) == 1) return;
        try
        {
            switch (Release.Judge(note, _version, _made, _key))
            {
                case ReleaseVerdict.Unsigned:
                    Report("failed", "The hub offers a version of Branchy that its maker did not sign. It was not taken.");
                    return;
                case ReleaseVerdict.Same or ReleaseVerdict.Older:
                    return;
            }
            if (note.Version == Waiting()) return;
            if (!await Fetched(note, hub, ticket)) return;
            await FromRelease();
        }
        catch (Exception e)
        {
            App.Log("Update failed: " + e);
            Report("failed", e.Message);
        }
        finally
        {
            Volatile.Write(ref _busy, 0);
        }
    }

    /// <summary>
    /// Brings the package of a note from a hub into this copy's own folder, unless it lies there
    /// already. It is written beside the place first and gets its name only when it is whole and its
    /// fingerprint is the note's; the note is written last, so a folder that was left half-way names nothing.
    /// </summary>
    private async Task<bool> Fetched(ReleaseNote note, Uri hub, string ticket)
    {
        var folder = ReleaseFolder;
        var noteFile = Path.Combine(folder, Release.NoteFile);
        var pack = Path.Combine(folder, Release.PackFile);
        if (File.Exists(noteFile) && Release.Read(await File.ReadAllTextAsync(noteFile)) is { } there && there == note && File.Exists(pack) && new FileInfo(pack).Length == note.Size) return true;

        Report("fetching", note.Version);
        Directory.CreateDirectory(folder);
        var part = pack + ".part";
        using var limit = new CancellationTokenSource(TimeSpan.FromMinutes(30));
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, new Uri(hub, "/hub/release/payload"));
            request.Headers.Add("x-branchy-ticket", ticket);
            using var response = await Http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, limit.Token);
            if (!response.IsSuccessStatusCode)
            {
                Report("failed", "The hub did not give the new version (it answered " + (int)response.StatusCode + ").");
                return false;
            }
            using var sha = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
            long size = 0;
            await using (var from = await response.Content.ReadAsStreamAsync(limit.Token))
            await using (var to = new FileStream(part, FileMode.Create, FileAccess.Write, FileShare.None))
            {
                var buffer = new byte[256 * 1024];
                int read;
                while ((read = await from.ReadAsync(buffer, limit.Token)) > 0)
                {
                    size += read;
                    // Never more than the note says: a hub cannot fill the disk.
                    if (size > note.Size) break;
                    sha.AppendData(buffer, 0, read);
                    await to.WriteAsync(buffer.AsMemory(0, read), limit.Token);
                }
                to.Flush(true);
            }
            if (size != note.Size || Convert.ToHexString(sha.GetHashAndReset()).ToLowerInvariant() != note.Sha256)
            {
                File.Delete(part);
                Report("failed", "What the hub gave is not the version its maker signed. It was not taken.");
                return false;
            }
        }
        catch (Exception e) when (e is HttpRequestException or IOException or OperationCanceledException)
        {
            try { File.Delete(part); } catch (Exception gone) when (gone is IOException or UnauthorizedAccessException) { }
            Report("failed", "The new version could not be fetched from the hub: " + (e is OperationCanceledException ? "it took longer than half an hour." : e.Message));
            return false;
        }
        // The old note goes first and the new one comes last: in between the folder names no version.
        File.Delete(noteFile);
        File.Move(part, pack, true);
        var fresh = noteFile + ".new";
        await File.WriteAllTextAsync(fresh, Release.Write(note));
        File.Move(fresh, noteFile, true);
        return true;
    }

    /// <summary>Builds the screens inside WSL, the window on Windows, and puts them together. Returns what went wrong, or null.</summary>
    private static async Task<string?> Build(Source source, string target)
    {
        var repo = @"\\wsl.localhost\" + source.Distro + source.Repo.Replace('/', '\\');
        var staging = target + ".building";
        if (Directory.Exists(staging)) Directory.Delete(staging, true);

        var screens = await Run("wsl.exe", ["-d", source.Distro, "--cd", source.Repo, "--", "bash", "-lc", "npm install --no-audit --no-fund --silent && npm run build"]);
        if (screens.Code != 0) return "The screens did not build: " + LastLine(screens.Output);

        var window = await Run("dotnet", ["publish", Path.Combine(repo, "desktop", "Branchy.Desktop", "Branchy.Desktop.csproj"), "-c", "Release", "-o", staging, "--nologo", "-v", "q"]);
        if (window.Code != 0) return "The window did not build: " + LastLine(window.Output);

        var service = await Run("dotnet", ["publish", Path.Combine(repo, "service", "Branchy.Server", "Branchy.Server.csproj"), "-c", "Release", "-o", Path.Combine(staging, "server"), "--nologo", "-v", "q"]);
        if (service.Code != 0) return "The service did not build: " + LastLine(service.Output);

        CopyFolder(Path.Combine(repo, "dist"), Path.Combine(staging, "ui"));
        if (!File.Exists(Path.Combine(staging, "ui", "index.html"))) return "The built screens were not found.";

        // Only a complete build gets its real name, so a half-built folder is never started.
        if (Directory.Exists(target)) Directory.Delete(target, true);
        Directory.Move(staging, target);
        return null;
    }

    /// <summary>Keeps the running version and the newest one; removes the rest. A version still in use is skipped.</summary>
    private void RemoveOldVersions(string newest)
    {
        foreach (var folder in Directory.GetDirectories(Path.Combine(_root!, "versions")))
        {
            var name = Path.GetFileName(folder);
            if (name == newest || name == _version) continue;
            try
            {
                Directory.Delete(folder, true);
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
                // Another Branchy window is still using it. It goes next time.
            }
        }
    }

    private Source? ReadSource()
    {
        var file = Path.Combine(_root!, "source.json");
        if (!File.Exists(file)) return null;
        var source = JsonSerializer.Deserialize<Source>(File.ReadAllText(file), new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
        // These two end up on a command line, so only plain values are accepted.
        return source is not null && PlainPath().IsMatch(source.Repo) && PlainName().IsMatch(source.Distro) ? source : null;
    }

    private static string Explain(string note) => note switch
    {
        "no-remote" => "Not connected to GitHub yet. Branchy still picks up changes made in its project folder.",
        "local-changes" => "The project folder has changes that are not saved to Git yet, so nothing was fetched from GitHub.",
        "offline" => "GitHub could not be reached.",
        "cannot-fast-forward" => "The project folder and GitHub have gone different ways. Someone has to bring them together.",
        "in-step" => "In step with GitHub.",
        _ => "",
    };

    private void Report(string state, string detail)
    {
        Last = new Status(state, detail, _version);
        App.Log($"Update: {state} {detail}");
        _report(Last);
    }

    private static string LastLine(string text) =>
        text.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).LastOrDefault() ?? "no details";

    private static void CopyFolder(string from, string to)
    {
        Directory.CreateDirectory(to);
        foreach (var file in Directory.GetFiles(from)) File.Copy(file, Path.Combine(to, Path.GetFileName(file)), true);
        foreach (var folder in Directory.GetDirectories(from)) CopyFolder(folder, Path.Combine(to, Path.GetFileName(folder)));
    }

    private static async Task<(int Code, string Output)> Run(string program, string[] arguments)
    {
        var start = new ProcessStartInfo(program)
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
            CreateNoWindow = true,
            StandardOutputEncoding = Encoding.UTF8,
            StandardErrorEncoding = Encoding.UTF8,
            WorkingDirectory = AppContext.BaseDirectory,
        };
        foreach (var argument in arguments) start.ArgumentList.Add(argument);
        using var process = Process.Start(start) ?? throw new InvalidOperationException(program + " did not start.");
        var output = process.StandardOutput.ReadToEndAsync();
        var errors = process.StandardError.ReadToEndAsync();
        using var limit = new CancellationTokenSource(TimeSpan.FromMinutes(10));
        try
        {
            await process.WaitForExitAsync(limit.Token);
        }
        catch (OperationCanceledException)
        {
            process.Kill(true);
            return (-1, program + " took longer than ten minutes.");
        }
        return (process.ExitCode, await output + "\n" + await errors);
    }

    [GeneratedRegex(@"^[a-z0-9]+(-[a-z0-9]+)?$")]
    private static partial Regex VersionName();

    [GeneratedRegex(@"^/[A-Za-z0-9/._\-]+$")]
    private static partial Regex PlainPath();

    [GeneratedRegex(@"^[A-Za-z0-9._\-]+$")]
    private static partial Regex PlainName();

    [GeneratedRegex(@"^[A-Za-z0-9]{20,100}$")]
    private static partial Regex Ticket();
}
