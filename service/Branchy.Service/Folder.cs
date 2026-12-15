using System.Text.RegularExpressions;

namespace Branchy.Service;

/// <summary>
/// The Linux side, as the folder of a conversation needs it. This is the seam behind which the way to
/// reach Linux lies: today WSL from Windows (<see cref="WslHost"/>); a node that runs on Linux itself
/// would be a second one (docs/plan.md).
/// </summary>
public interface ILinuxSide
{
    /// <summary>Turns "~/Projects/x" into "/home/name/Projects/x" and refuses anything that is not a plain path.</summary>
    string LinuxPath(string folder);

    /// <summary>Where this program finds the files of a Linux path.</summary>
    string Local(string linuxPath);
}

/// <summary>Which paths on the Linux side Branchy takes at all. Said once, for every way of reaching Linux.</summary>
public static partial class LinuxPaths
{
    /// <summary>A path that begins at the root or at his home, of letters, digits, slash, dot, underscore, space and dash.</summary>
    [GeneratedRegex(@"^(~|/)[A-Za-z0-9/._ \-]*$")]
    private static partial Regex PlainPath();

    /// <summary>The whole Linux path of a folder as he wrote it. Refuses what is not a plain path, and every path with ".." in it. His home is asked for only when the path begins there.</summary>
    public static string Whole(string folder, Func<string> home)
    {
        var clean = folder.Trim().TrimEnd('/');
        if (clean.Length == 0) clean = "~";
        if (!PlainPath().IsMatch(clean) || clean.Split('/').Contains(".."))
            throw new ArgumentException("That folder name cannot be used: " + folder);
        return clean.StartsWith('~') ? home() + clean[1..] : clean;
    }
}

/// <summary>A file that was put into a conversation's folder: where it lies from that folder, its name there, its size.</summary>
public sealed record KeptFile(string Path, string Name, long Size);

/// <summary>A file after it got another name: where it lies now, as the path it was asked by, and the name.</summary>
public sealed record RenamedFile(string Path, string Name);

/// <summary>One line of a folder's list.</summary>
public sealed record FolderEntry(string Name, bool Folder, long Size, long ChangedAt);

/// <summary>What lies in a folder: its whole Linux path, folders first, then files, by name.</summary>
public sealed record FolderList(string Folder, IReadOnlyList<FolderEntry> Entries);

/// <summary>
/// The folder a conversation works in. Everything Branchy itself does there is here: which file a
/// path means, keeping a file he gives, the list, what a studio shows of it, another name for a
/// file, and the files of the conversations it may read. The node's addresses (BranchyService.cs) hand over the path and answer
/// with what comes back; Reads.cs says what is written for reading. How Linux is reached is behind
/// <see cref="ILinuxSide"/>.
///
/// The rule for a path, once: a path that begins at the root or at his home is taken whole; any
/// other is taken from the conversation's folder; none is taken that is not a plain path or has ".."
/// in it (<see cref="LinuxPaths.Whole"/>). The guard has already made sure that it is his own window
/// that asks (docs/security.md).
/// </summary>
public sealed partial class ConversationFolder(ILinuxSide linux, string folder)
{
    /// <summary>Inside the folder: where a file he gives is kept.</summary>
    public const string Given = ".branchy/files";

    /// <summary>Inside the folder: where the conversations it may read are written.</summary>
    public const string Reads = ".branchy/reads";

    /// <summary>A file of it a conversation is read from, as its agent is told it: from its folder.</summary>
    public static string ReadFile(string id) => Reads + "/" + id + ".md";

    /// <summary>The whole Linux path a path of this conversation means. No path means the folder itself.</summary>
    public string LinuxOf(string? path) =>
        linux.LinuxPath(path is { Length: > 0 } ? (path.StartsWith('/') || path.StartsWith('~') ? path : Base.TrimEnd('/') + "/" + path) : Base);

    /// <summary>The folder as it was chosen; a conversation without one works in his home.</summary>
    private string Base => folder.Trim() is { Length: > 0 } chosen ? chosen : "~";

    /// <summary>The same, as this program finds it.</summary>
    public string LocalOf(string? path) => linux.Local(LinuxOf(path));

    /// <summary>The folder as a tool on the Linux side sees it, made when it is not there yet.</summary>
    public string Ensure()
    {
        var whole = LinuxOf(null);
        Directory.CreateDirectory(linux.Local(whole));
        return whole;
    }

    /// <summary>A file of it, as this program finds it. Nothing when no file lies there.</summary>
    public string? FileAt(string? path) => LocalOf(path) is var local && File.Exists(local) ? local : null;

    /// <summary>A file or a folder of it, as this program finds it. Nothing when neither lies there.</summary>
    public string? At(string? path) => LocalOf(path) is var local && (File.Exists(local) || Directory.Exists(local)) ? local : null;

    /// <summary>Where a file he gives will lie: under a safe name that is not taken yet.</summary>
    private (string Target, string Name) Place(string? name)
    {
        var given = LocalOf(Given);
        Directory.CreateDirectory(given);
        var kept = FileNames.Free(given, FileNames.Safe(name));
        return (Path.Combine(given, kept), kept);
    }

    /// <summary>Keeps a file he gives to the conversation, where its agent can read it.</summary>
    public async Task<KeptFile> Keep(string? name, Stream body, CancellationToken stop)
    {
        var (target, kept) = Place(name);
        await using (var file = File.Create(target)) await body.CopyToAsync(file, stop);
        return new KeptFile(Given + "/" + kept, kept, new FileInfo(target).Length);
    }

    /// <summary>Keeps a copy of a file that lies on this computer already (a file of a kit), beside the ones he gives.</summary>
    public KeptFile KeepCopy(string? name, string from)
    {
        var (target, kept) = Place(name);
        File.Copy(from, target);
        return new KeptFile(Given + "/" + kept, kept, new FileInfo(target).Length);
    }

    /// <summary>What lies in the folder, or in a folder of it: folders first, then by name; not Git's own folder and not node_modules; 500 at most.</summary>
    public FolderList List(string? path)
    {
        var whole = LinuxOf(path);
        var local = new DirectoryInfo(linux.Local(whole));
        if (!local.Exists) return new FolderList(whole, []);
        return new FolderList(whole, [.. local.EnumerateFileSystemInfos().Where(e => e.Name is not (".git" or "node_modules")).OrderBy(e => e is FileInfo).ThenBy(e => e.Name, StringComparer.OrdinalIgnoreCase).Take(500)
            .Select(e => new FolderEntry(e.Name, e is DirectoryInfo, e is FileInfo f ? f.Length : 0, new DateTimeOffset(e.LastWriteTimeUtc).ToUnixTimeMilliseconds()))]);
    }

    /// <summary>A name a studio shows: not one that begins with a dot, and not the folders tools fill for themselves.</summary>
    public static bool OnStudio(string name) => name.Length > 0 && !name.StartsWith('.') && name is not ("node_modules" or "__pycache__");

    /// <summary>What lies in the folder, or in a folder of it, as a studio shows it: folders first, then files, by name; so many at most.</summary>
    public IReadOnlyList<FolderEntry> Shown(string? path, int most)
    {
        var local = new DirectoryInfo(LocalOf(path));
        if (!local.Exists) return [];
        return [.. local.EnumerateFileSystemInfos().Where(e => OnStudio(e.Name)).OrderBy(e => e is FileInfo).ThenBy(e => e.Name, StringComparer.OrdinalIgnoreCase).Take(most)
            .Select(e => new FolderEntry(e.Name, e is DirectoryInfo, e is FileInfo f ? f.Length : 0, new DateTimeOffset(e.LastWriteTimeUtc).ToUnixTimeMilliseconds()))];
    }

    /// <summary>How many things a studio shows in a folder of it, counted so far and no further.</summary>
    public int Holds(string? path, int most)
    {
        try
        {
            var local = LocalOf(path);
            return Directory.Exists(local) ? Directory.EnumerateFileSystemEntries(local).Where(e => OnStudio(Path.GetFileName(e))).Take(most).Count() : 0;
        }
        catch (Exception e) when (e is ArgumentException or InvalidOperationException or IOException or UnauthorizedAccessException)
        {
            return 0;
        }
    }

    /// <summary>Keeps a file he drops onto the studio, in the folder he looks at: under a safe name that is not taken there.</summary>
    public async Task<KeptFile> KeepIn(string level, string? name, Stream body, CancellationToken stop)
    {
        var inside = LocalOf(level);
        if (!Directory.Exists(inside)) throw new ArgumentException("That folder is not there.");
        var kept = FileNames.Free(inside, FileNames.Safe(name));
        var target = Path.Combine(inside, kept);
        await using (var file = File.Create(target)) await body.CopyToAsync(file, stop);
        return new KeptFile((level.Length > 0 ? level + "/" : "") + kept, kept, new FileInfo(target).Length);
    }

    /// <summary>
    /// Gives a file another name, made safe, in the folder it lies in. Nothing when no file lies there;
    /// refused when a file of that name is there already.
    /// </summary>
    public RenamedFile? Rename(string? path, string? name)
    {
        path ??= "";
        if (FileAt(path) is not { } local) return null;
        var inside = Path.GetDirectoryName(local)!;
        var safe = FileNames.Safe(name);
        if (File.Exists(Path.Combine(inside, safe))) throw new ArgumentException("A file with that name is there already.");
        File.Move(local, Path.Combine(inside, safe));
        var at = path.LastIndexOf('/');
        return new RenamedFile((at >= 0 ? path[..(at + 1)] : "") + safe, safe);
    }

    /// <summary>Inside the folder: where a thing he removed on a studio is put. Nothing is deleted.</summary>
    public const string Removed = ".branchy/removed";

    /// <summary>A name he gives a thing on a studio takes these and no more: the rule for a plain path, without the slash.</summary>
    [GeneratedRegex(@"^[A-Za-z0-9._ \-]{1,120}$")]
    private static partial Regex PlainName();

    public const string NameRule = "A name takes letters, digits, dots, underscores, spaces and dashes, and does not begin with a dot.";

    /// <summary>
    /// A name he gives a file or a folder, as it is kept: one a studio shows and the rule for a path
    /// takes. Anything else is refused, so that a thing never leaves the studio by its new name.
    /// </summary>
    public static string Named(string? name)
    {
        var clean = (name ?? "").Trim();
        if (!PlainName().IsMatch(clean) || !OnStudio(clean) || clean.EndsWith('.') || clean.Trim('.').Length == 0) throw new ArgumentException(NameRule);
        return clean;
    }

    /// <summary>A path from the folder to a thing that lies in it, or nothing when the thing lies elsewhere or is the folder itself.</summary>
    public string? Inside(string? path)
    {
        var (root, whole) = (LinuxOf(null).TrimEnd('/'), LinuxOf(path).TrimEnd('/'));
        return whole.StartsWith(root + "/", StringComparison.Ordinal) ? whole[(root.Length + 1)..] : null;
    }

    private static void Move(string from, string to)
    {
        if (Directory.Exists(from)) Directory.Move(from, to);
        else File.Move(from, to);
    }

    /// <summary>
    /// Gives a file or a folder of it another name, in the folder it lies in. Returns the path it has
    /// now, from the conversation's folder. Nothing when it does not lie in the conversation's folder;
    /// refused when the name is none (<see cref="Named"/>) or a thing of that name is there already.
    /// </summary>
    public string? Call(string? path, string? name)
    {
        if (Inside(path) is not { } from || At(path) is not { } local) return null;
        var named = Named(name);
        var cut = from.LastIndexOf('/');
        var now = (cut >= 0 ? from[..(cut + 1)] : "") + named;
        if (now == from) return from;
        var target = Path.Combine(Path.GetDirectoryName(local)!, named);
        if (File.Exists(target) || Directory.Exists(target)) throw new ArgumentException("A thing with that name is there already.");
        Move(local, target);
        return now;
    }

    /// <summary>
    /// Puts a file or a folder of it into another folder of it ("" is the conversation's folder
    /// itself), under the name it has. Returns the path it has now. Nothing when it does not lie in
    /// the conversation's folder; refused when the folder is not there, is the thing itself or lies
    /// in it, or holds a thing of that name already.
    /// </summary>
    public string? Put(string? path, string level)
    {
        if (Inside(path) is not { } from || At(path) is not { } local) return null;
        var into = LocalOf(level);
        if (!Directory.Exists(into)) throw new ArgumentException("That folder is not there.");
        if (level == from || level.StartsWith(from + "/", StringComparison.Ordinal)) throw new ArgumentException("A folder cannot be put into itself.");
        var name = from[(from.LastIndexOf('/') + 1)..];
        var now = (level.Length > 0 ? level + "/" : "") + name;
        if (now == from) return from;
        var target = Path.Combine(into, name);
        if (File.Exists(target) || Directory.Exists(target)) throw new ArgumentException(name + " is in that folder already.");
        Move(local, target);
        return now;
    }

    /// <summary>
    /// Takes a file or a folder out of the conversation's folder: it is put into <see cref="Removed"/>
    /// there, under its name and the time, and nothing is deleted. In a project folder what lies there
    /// never goes into Git by accident. Answers whether it was taken; not when it does not lie in the
    /// conversation's folder.
    /// </summary>
    public bool Remove(string? path, DateTimeOffset when)
    {
        if (Inside(path) is not { } from || At(path) is not { } local) return false;
        if (from == ".branchy" || from.StartsWith(".branchy/", StringComparison.Ordinal) && !from.StartsWith(Given + "/", StringComparison.Ordinal)) return false;
        var bin = LocalOf(Removed);
        Directory.CreateDirectory(bin);
        var ignore = Path.Combine(bin, ".gitignore");
        if (!File.Exists(ignore)) File.WriteAllText(ignore, "*\n");
        var name = when.ToString("yyyyMMdd-HHmmss", System.Globalization.CultureInfo.InvariantCulture) + " " + from[(from.LastIndexOf('/') + 1)..];
        var target = Path.Combine(bin, name);
        for (var n = 2; File.Exists(target) || Directory.Exists(target); n += 1) target = Path.Combine(bin, name + " " + n);
        Move(local, target);
        return true;
    }

    /// <summary>
    /// Writes what the conversation may read, one file a conversation, anew. A file of one it reads no
    /// longer goes first (an agent that left the task, a conversation that was deleted). In a project
    /// folder these files never go into Git by accident.
    /// </summary>
    public void WriteReads(IReadOnlyList<(string Id, string Text)> reads)
    {
        var local = LocalOf(Reads);
        Sweep(local, reads);
        if (reads.Count == 0) return;
        Directory.CreateDirectory(local);
        File.WriteAllText(Path.Combine(local, ".gitignore"), "*\n");
        foreach (var (id, text) in reads) File.WriteAllText(Path.Combine(local, id + ".md"), text);
    }

    private static void Sweep(string local, IReadOnlyList<(string Id, string Text)> kept)
    {
        try
        {
            if (!Directory.Exists(local)) return;
            foreach (var file in Directory.EnumerateFiles(local, "*.md"))
                if (kept.All(k => !string.Equals(k.Id + ".md", Path.GetFileName(file), StringComparison.OrdinalIgnoreCase))) File.Delete(file);
        }
        catch (Exception e) when (e is ArgumentException or InvalidOperationException or IOException or UnauthorizedAccessException)
        {
            // What could not be removed is not named to the agent any more.
        }
    }

    /// <summary>Conversations it no longer reads: their files go from the folder. Missing one is no harm.</summary>
    public void DropReads(IEnumerable<string> gone)
    {
        foreach (var id in gone.Where(g => g.Length is > 0 and <= 40 && g.All(char.IsAsciiLetterOrDigit)))
        {
            try
            {
                File.Delete(Path.Combine(LocalOf(Reads), id + ".md"));
            }
            catch (Exception e) when (e is ArgumentException or InvalidOperationException or IOException or UnauthorizedAccessException)
            {
                // It stays in the folder until the next turn overwrites it or he removes it.
            }
        }
    }
}
