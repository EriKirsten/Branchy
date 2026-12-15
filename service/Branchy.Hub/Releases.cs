using System.Text.Json;
using System.Text.RegularExpressions;

namespace Branchy.Hub;

/// <summary>
/// A new version of Branchy, passed on. The computer a hub runs on may hold a packed version in a
/// folder (payload.zip and the note release.json beside it: on the maker's computer
/// scripts\release.ps1 puts them there, on every other computer Branchy itself when it took one).
/// The hub gives the note to whoever is signed in and asks, and the package to whoever carries a
/// ticket it gave a moment ago, so that a Branchy on another computer can take the version by itself.
///
/// The hub vouches for nothing here. It has no key and checks no signature: the Branchy that takes a
/// version checks the maker's signature and every byte of the package itself
/// (desktop\Branchy.Desktop\Release.cs), so a hub can hold a version back and can do nothing else.
/// It only makes sure that what it hands out is a note in its plain form and the file that lies
/// beside it.
///
/// A class of its own: it knows a folder and nothing of the hub. Tickets are held in memory, for
/// twenty minutes, and nothing is written down.
/// </summary>
public sealed partial class Releases(string? folder)
{
    private const string NoteFile = "release.json";
    private const string PackFile = "payload.zip";
    /// <summary>The tickets one person gets in an hour: a version is fetched once, and once more when the line broke.</summary>
    private const int TicketsMost = 6;
    private static readonly TimeSpan TicketLife = TimeSpan.FromMinutes(20);

    private readonly Lock gate = new();
    private readonly Dictionary<string, long> tickets = [];
    private readonly Dictionary<string, Queue<long>> given = [];

    private static long Now() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    private static HubProblem None() => new(404, "This hub has no version of Branchy to give");

    /// <summary>The note of the version this computer holds, as it lies there. Nothing when there is none, or when the package beside it is not the size the note says.</summary>
    public object Note()
    {
        if (folder is null) throw None();
        try
        {
            var file = Path.Combine(folder, NoteFile);
            if (!File.Exists(file) || new FileInfo(file).Length > 4000) throw None();
            using var document = JsonDocument.Parse(File.ReadAllText(file));
            var root = document.RootElement;
            if (root.ValueKind != JsonValueKind.Object) throw None();
            string Text(string name) => root.TryGetProperty(name, out var found) && found.ValueKind == JsonValueKind.String ? found.GetString() ?? "" : "";
            long Number(string name) => root.TryGetProperty(name, out var found) && found.ValueKind == JsonValueKind.Number && found.TryGetInt64(out var n) ? n : 0;
            var (version, made, size, sha256, signature) = (Text("version"), Number("made"), Number("size"), Text("sha256"), Text("signature"));
            if (!VersionName().IsMatch(version) || version.Length > 40 || made <= 0 || size <= 0 || !Fingerprint().IsMatch(sha256) || signature.Length is 0 or > 400) throw None();
            var pack = new FileInfo(Path.Combine(folder, PackFile));
            if (!pack.Exists || pack.Length != size) throw None();
            return new { version, made, size, sha256, signature };
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException)
        {
            throw None();
        }
    }

    /// <summary>A ticket for the package, for somebody who is signed in. It is good for twenty minutes and for nothing else.</summary>
    public string Ticket(string account)
    {
        Note();
        lock (gate)
        {
            var now = Now();
            foreach (var old in tickets.Where(t => t.Value < now).Select(t => t.Key).ToList()) tickets.Remove(old);
            if (!given.TryGetValue(account, out var seen)) given[account] = seen = new Queue<long>();
            while (seen.Count > 0 && now - seen.Peek() > 3_600_000) seen.Dequeue();
            if (seen.Count >= TicketsMost) throw new HubProblem(429, "Wait a while before you fetch the new version again");
            seen.Enqueue(now);
            if (given.Count > 2000)
                foreach (var gone in given.Where(g => g.Value.Count == 0 || now - g.Value.Last() > 3_600_000).Select(g => g.Key).ToList()) given.Remove(gone);
            var ticket = Secrets.NewId() + Secrets.NewId() + Secrets.NewId();
            tickets[ticket] = now + (long)TicketLife.TotalMilliseconds;
            return ticket;
        }
    }

    /// <summary>The file of the package, for a ticket that is still good.</summary>
    public string Package(string? ticket)
    {
        lock (gate)
            if (ticket is null || ticket.Length is 0 or > 100 || !tickets.TryGetValue(ticket, out var until) || until < Now()) throw new HubProblem(403, "That ticket is not good");
        Note();
        return Path.GetFullPath(Path.Combine(folder!, PackFile));
    }

    [GeneratedRegex(@"^[a-z0-9]+(-[a-z0-9]+)?$")]
    private static partial Regex VersionName();

    [GeneratedRegex(@"^[0-9a-f]{64}$")]
    private static partial Regex Fingerprint();
}

public sealed partial class Hub
{
    /// <summary>The note of the version of Branchy this hub's computer holds: for anybody who is signed in.</summary>
    public object Release(Account me) => releases.Note();

    /// <summary>A ticket to fetch that version with.</summary>
    public string ReleaseTicket(Account me) => releases.Ticket(me.Id);

    /// <summary>The package, for a ticket.</summary>
    public string ReleasePackage(string? ticket) => releases.Package(ticket);
}
