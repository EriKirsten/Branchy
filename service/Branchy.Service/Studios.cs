using System.Text.Json;
using System.Text.Json.Nodes;

namespace Branchy.Service;

/// <summary>One thing on a studio: a file of the conversation, and where it lies there.</summary>
public sealed class StudioThing
{
    /// <summary>The file, as the conversation's record names it: from its folder, or a whole Linux path.</summary>
    public string Path { get; set; } = "";
    public int X { get; set; }
    public int Y { get; set; }
    /// <summary>Whether its file was there when the studio was last looked at. One whose file is gone keeps its place and is not shown.</summary>
    public bool Lies { get; set; } = true;
    /// <summary>When it came onto the studio (milliseconds).</summary>
    public long At { get; set; }
    /// <summary>
    /// He removed it and it does not lie in the conversation's folder (a file a step wrote elsewhere):
    /// its file stays where it is, and it is kept here so that it does not come back by itself. A thing
    /// of the folder that he removes leaves the folder and is not kept here.
    /// </summary>
    public bool Off { get; set; }
    /// <summary>When he took it off (milliseconds).</summary>
    public long OffAt { get; set; }
    /// <summary>
    /// The folder it lies in, from the conversation's folder: "" is that folder itself. A file that lies
    /// elsewhere (one he gave with a message, one written outside the folder) lies at the top.
    /// </summary>
    public string In { get; set; } = "";
    /// <summary>It is a folder: he goes into it, and what lies in it is the next level.</summary>
    public bool Folder { get; set; }
    /// <summary>A file: when it was last written (milliseconds), as far as it is known. One that was changed is read anew by the screens.</summary>
    public long Changed { get; set; }
    /// <summary>A folder: how many things lie in it, as far as they are counted (<see cref="Studios.HoldsMost"/>).</summary>
    public int Holds { get; set; }
}

/// <summary>A note he wrote on a studio: its words, where it lies and how large it is. It is no file.</summary>
public sealed class StudioNote
{
    public string Id { get; set; } = "";
    public string Text { get; set; } = "";
    public int X { get; set; }
    public int Y { get; set; }
    public int W { get; set; }
    public int H { get; set; }
    /// <summary>When it was put there (milliseconds).</summary>
    public long At { get; set; }
    /// <summary>The folder he wrote it in, from the conversation's folder: "" is that folder itself.</summary>
    public string In { get; set; } = "";
}

/// <summary>The studio of a conversation: what lies in its folder, each thing at a place, and his notes.</summary>
public sealed class Studio
{
    /// <summary>The conversation it belongs to (its id). A conversation has one studio or none.</summary>
    public string Conversation { get; set; } = "";
    /// <summary>When it was made (milliseconds).</summary>
    public long At { get; set; }
    /// <summary>When a thing last came, went or was moved (milliseconds).</summary>
    public long ChangedAt { get; set; }
    public List<StudioThing> Things { get; set; } = [];
    public List<StudioNote> Notes { get; set; } = [];
}

/// <summary>A new place for one thing of a studio: a file by its path there, or a note by its id.</summary>
public sealed record PlaceThing(string? Path, int? X, int? Y, string? Note = null);

/// <summary>The things he dragged, each with its new place.</summary>
public sealed record PlaceThings(List<PlaceThing>? Places);

/// <summary>A note he wrote where he pressed: its words, the place and the size.</summary>
public sealed record NewNote(string? Text, int? X, int? Y, int? W, int? H, string? In = null);

/// <summary>What he wrote into a note that is there, and how large it is now.</summary>
public sealed record WriteNote(string? Text, int? W, int? H);

/// <summary>What he removes on a studio: files and folders by their paths there, notes by their ids.</summary>
public sealed record TakeOff(List<string>? Paths, List<string>? Notes);

/// <summary>What he drags into a folder of a studio: files and folders by their paths there, notes by their ids, and the level they go to ("" is the top).</summary>
public sealed record PutInto(List<string>? Paths, List<string>? Notes, string? To);

/// <summary>Another name for a file or a folder of a studio.</summary>
public sealed record NameThing(string? Path, string? Name);

/// <summary>
/// The studios of his conversations. A conversation has none until he makes one. A studio is the
/// conversation's folder to look at and to take hold of (his words of 13 December 2026: "the
/// tangible version of the files in a folder"): on it lies what lies in that folder, level by level.
/// A folder of it is a thing like a file, and what lies in it is the next level. With them lie the
/// files the conversation's record names that lie elsewhere (what he gave with a message, what a
/// step wrote outside the folder), at the top. Before that date only the record's files lay there,
/// and a picture or a video a command made never did.
///
/// A level is looked at when he is there: what is new in it is laid at a free place, what is gone
/// lies there no longer but keeps its place. No file is made up and none is written in. What he does
/// to a thing here is done to the file (his words of 13 December 2026): a file he drops goes into the
/// folder he looks at, a thing he drags onto a folder goes into that folder, a thing gets another
/// name, and a thing he removes leaves the folder (it is put into .branchy/removed there; nothing is
/// deleted). Only a thing that lies in the conversation's folder is moved, named or removed so: a
/// file a step wrote elsewhere is only taken off the studio. And his notes, which are words he
/// wrote there and no files.
///
/// This keeps them and holds every rule about one: which things lie on it, where a new one is laid,
/// how far a thing can be dragged, how many there can be, how long a note is, what he took off. It
/// runs no agent and does not know the engine. The node ties the two when it starts
/// (BranchyService.cs): a studio goes with its conversation, and is looked at again when its
/// conversation may have a file more.
///
/// A path of a request reaches no file: it names a thing that already lies on the studio, or a
/// level, which is a path from the conversation's folder of names a studio shows, and anything else
/// is refused. Which file a path means is asked of the conversation's folder (Folder.cs), by its one
/// rule; a name that rule does not take (other signs than letters, digits, dot, underscore, space
/// and dash) is not on a studio.
/// </summary>
public sealed class Studios(Store store, Events events, ILinuxSide linux)
{
    public const int Most = 500;
    /// <summary>How many things one studio keeps a place for, over all its levels.</summary>
    public const int ThingsMost = 5000;
    /// <summary>How many things of one level lie on it: the first ones, folders before files, by name.</summary>
    public const int LevelMost = 1000;
    /// <summary>How far the things in a folder are counted.</summary>
    public const int HoldsMost = 999;
    public const int NotesMost = 200;
    /// <summary>How many characters a note takes.</summary>
    public const int NoteLongest = 2000;
    /// <summary>How far from where a studio begins a thing can be put, each way.</summary>
    public const int Far = 100_000;

    // Where a new thing is laid: the first free place of rows of three, each a step of the canvas's examples apart.
    private const int Left = 40;
    private const int Top = 96;
    private const int Step = 252;
    private const int Row = 224;
    private const int Across = 3;
    /// <summary>The room one thing takes at most, with the gap around it.</summary>
    private const int Wide = 216;
    private const int High = 206;

    // A note as the canvas puts one down, and how small and large one can be.
    private const int NoteWide = 170;
    private const int NoteHigh = 76;
    private const int NoteSmallest = 40;
    private const int NoteLargest = 1200;

    private const string NotThere = "That is not on this studio.";
    private const string NoLevel = "That folder is not on this studio.";

    private readonly object _studios = new();

    private static long Now => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    public List<Studio> All()
    {
        lock (_studios)
        {
            var saved = store.GetObject("studios")["list"];
            return saved is null ? [] : saved.Deserialize<List<Studio>>(Store.Json) ?? [];
        }
    }

    private void Keep(List<Studio> list)
    {
        store.SetObject("studios", new JsonObject { ["list"] = JsonSerializer.SerializeToNode(list, Store.Json) });
        events.Send(new { type = "studios", studios = list });
    }

    /// <summary>The studio of a conversation as it is kept, or nothing when it has none.</summary>
    public Studio? Of(string conversation) => All().FirstOrDefault(s => s.Conversation == conversation);

    /// <summary>
    /// The files a conversation's record names, in the order they came, each with the last time it
    /// was named: what he gave with a message, and what a step of the agent wrote or changed. The
    /// screens list the same under "Files" (src/real/conversation.ts, givenIn and writtenIn): change
    /// the rule in both.
    /// </summary>
    public static List<(string Path, long At)> NamedIn(IEnumerable<Item> items)
    {
        var named = new List<(string Path, long At)>();
        void Name(string path, long at)
        {
            if (path.Length == 0) return;
            var k = named.FindIndex(n => n.Path == path);
            if (k < 0) named.Add((path, at));
            else if (at > named[k].At) named[k] = (path, at);
        }
        foreach (var item in items)
        {
            if (item.Kind == "me") foreach (var file in item.Files) Name(file, item.At);
            else if (item.Kind == "turn") foreach (var step in item.Steps.Where(s => s.File.Length > 0 && (s.Face == "write" || s.Lines.Count > 0))) Name(step.File, step.Time > 0 ? step.Time : item.At);
        }
        return named;
    }

    /// <summary>The files a conversation's record names, each once, in the order they came.</summary>
    public static List<string> FilesOf(IEnumerable<Item> items) => [.. NamedIn(items).Select(n => n.Path)];

    /// <summary>
    /// A thing as it is this moment: the path it is known by, the whole Linux path that means, whether
    /// it is there, when the record last named it (0 when it does not), the level it lies in, whether
    /// it is a folder, when it was last written, and how many things a folder holds.
    /// </summary>
    private sealed record Found(string Path, string Whole, bool Lies, long At, string In, bool Folder, long Changed, int Holds);

    /// <summary>The whole Linux path a path of this conversation means, or nothing when it is no path Branchy takes.</summary>
    private static string? WholeOf(ConversationFolder folder, string path)
    {
        try
        {
            return folder.LinuxOf(path);
        }
        catch (Exception e) when (e is ArgumentException or InvalidOperationException)
        {
            return null;
        }
    }

    /// <summary>When a file of the conversation was last written, or 0 when no file lies there.</summary>
    private static long WrittenAt(ConversationFolder folder, string path)
    {
        try
        {
            return folder.FileAt(path) is { } local ? new DateTimeOffset(File.GetLastWriteTimeUtc(local)).ToUnixTimeMilliseconds() : 0;
        }
        catch (Exception e) when (e is ArgumentException or InvalidOperationException or IOException or UnauthorizedAccessException)
        {
            return 0;
        }
    }

    /// <summary>
    /// A level as it is kept: "" is the conversation's folder itself, anything else a path from there
    /// of names a studio shows. Nothing when it is neither: a whole path, one that climbs, a hidden name.
    /// </summary>
    public static string? LevelOf(string? asked)
    {
        var level = (asked ?? "").Trim().Trim('/');
        if (level.Length == 0) return "";
        return level.StartsWith('~') || level.Split('/').Any(part => part == ".." || !ConversationFolder.OnStudio(part)) ? null : level;
    }

    /// <summary>
    /// The level a file lies in, by its whole path: the folder it is in, from the conversation's
    /// folder. A file that lies elsewhere, or in a folder a studio does not show, lies at the top.
    /// </summary>
    private static string InOf(string root, string whole)
    {
        if (!whole.StartsWith(root + "/", StringComparison.Ordinal)) return "";
        var from = whole[(root.Length + 1)..];
        var cut = from.LastIndexOf('/');
        return cut < 0 ? "" : LevelOf(from[..cut]) ?? "";
    }

    /// <summary>
    /// The things of a conversation as they are this moment, each once however it is named: the files
    /// its record names, and what lies in one level of its folder when one is asked for.
    /// </summary>
    private List<Found> FoundIn(Conversation conversation, ConversationFolder folder, string? level)
    {
        var root = WholeOf(folder, "") ?? "";
        var found = new List<Found>();
        var at = new Dictionary<string, int>();
        foreach (var (path, named) in NamedIn(store.Items(conversation.Id)))
        {
            if (WholeOf(folder, path) is not { } whole) continue;
            if (at.TryGetValue(whole, out var k))
            {
                if (named > found[k].At) found[k] = found[k] with { At = named };
                continue;
            }
            var written = WrittenAt(folder, path);
            at[whole] = found.Count;
            found.Add(new Found(path, whole, written > 0, named, InOf(root, whole), false, written, 0));
        }
        if (level is null) return found;
        foreach (var entry in folder.Shown(level, LevelMost))
        {
            var path = (level.Length > 0 ? level + "/" : "") + entry.Name;
            if (WholeOf(folder, path) is not { } whole) continue;
            var holds = entry.Folder ? folder.Holds(path, HoldsMost) : 0;
            // When a folder was last written says nothing a screen needs: only a file is read anew.
            var written = entry.Folder ? 0 : entry.ChangedAt;
            if (at.TryGetValue(whole, out var k)) found[k] = found[k] with { Lies = true, Folder = entry.Folder, Changed = written, Holds = holds };
            else
            {
                at[whole] = found.Count;
                found.Add(new Found(path, whole, true, 0, level, entry.Folder, written, holds));
            }
        }
        return found;
    }

    /// <summary>The free places of one level, asked one after the other: the rows of three, passing over where a thing or a note lies.</summary>
    private sealed class Places
    {
        private readonly HashSet<(int, int)> _taken = [];
        private int _next;

        public Places(Studio studio, string level)
        {
            foreach (var t in studio.Things.Where(t => t.Lies && !t.Off && t.In == level)) Take(t.X - Wide + 1, t.X + Wide - 1, t.Y - High + 1, t.Y + High - 1);
            foreach (var n in studio.Notes.Where(n => n.In == level)) Take(n.X - Wide + 1, n.X + n.W - 1, n.Y - High + 1, n.Y + n.H - 1);
        }

        /// <summary>Every place of the rows whose corner lies between these bounds is taken.</summary>
        private void Take(int left, int right, int top, int bottom)
        {
            var (c0, c1) = (Math.Max(0, Up(left - Left, Step)), Math.Min(Across - 1, Down(right - Left, Step)));
            var (r0, r1) = (Math.Max(0, Up(top - Top, Row)), Math.Min(ThingsMost, Down(bottom - Top, Row)));
            for (var r = r0; r <= r1; r += 1)
                for (var c = c0; c <= c1; c += 1)
                    _taken.Add((c, r));
        }

        private static int Down(int value, int by) => (int)Math.Floor(value / (double)by);
        private static int Up(int value, int by) => (int)Math.Ceiling(value / (double)by);

        /// <summary>The first place where nothing lies yet; it is taken from now on.</summary>
        public (int X, int Y) Free()
        {
            for (; ; _next += 1)
            {
                var cell = (_next % Across, _next / Across);
                if (!_taken.Add(cell)) continue;
                return (Left + Step * cell.Item1, Top + Row * cell.Item2);
            }
        }
    }

    /// <summary>
    /// Brings a studio in step with what was found. A thing that is there and not on it yet is laid at
    /// a free place of its level; a thing that is gone lies there no longer but keeps its place,
    /// should it come back. Whether a thing is gone is known of the record's files and of the level
    /// that was looked at; of another level nothing is said. A thing he took off stays off: it is
    /// laid there again only when the conversation was given that file, or a step wrote it, after he
    /// took it off. Answers whether anything changed.
    /// </summary>
    private static bool Lay(Studio studio, ConversationFolder folder, List<Found> found, string? level)
    {
        var changed = false;
        var root = WholeOf(folder, "") ?? "";
        var by = new Dictionary<string, Found>();
        foreach (var file in found) by[file.Whole] = file;
        var known = new HashSet<string>();
        var free = new Dictionary<string, Places>();
        (int X, int Y) Free(string of) => (free.TryGetValue(of, out var places) ? places : free[of] = new Places(studio, of)).Free();
        foreach (var thing in studio.Things)
        {
            var whole = WholeOf(folder, thing.Path);
            if (whole is not null) known.Add(whole);
            var file = whole is null ? null : by.GetValueOrDefault(whole);
            var @in = file?.In ?? (whole is null ? "" : InOf(root, whole));
            var lies = whole is not null && (file is not null ? file.Lies : thing.Lies && (level is null || @in != level));
            if (lies != thing.Lies || @in != thing.In)
            {
                (thing.Lies, thing.In) = (lies, @in);
                changed = true;
            }
            if (file is { Lies: true } && (file.Folder != thing.Folder || file.Changed != thing.Changed || file.Holds != thing.Holds))
            {
                (thing.Folder, thing.Changed, thing.Holds) = (file.Folder, file.Changed, file.Holds);
                changed = true;
            }
            // Off is for a file that lies elsewhere. One of the folder that was taken off before a remove left
            // the folder (until 13 December 2026) lies here again: it is in the folder, so it is on the studio.
            var inFolder = whole is not null && whole.StartsWith(root + "/", StringComparison.Ordinal);
            if (!thing.Off || !lies || !(inFolder || (file is not null && file.At > thing.OffAt))) continue;
            // Made or given anew: it is laid like a new one, at a free place (asked while it is still off, so its old place counts as free).
            (thing.X, thing.Y) = Free(thing.In);
            (thing.Off, thing.OffAt, thing.At) = (false, 0, Now);
            changed = true;
        }
        foreach (var file in found.Where(f => f.Lies && !known.Contains(f.Whole)))
        {
            if (studio.Things.Count >= ThingsMost) break;
            var (x, y) = Free(file.In);
            studio.Things.Add(new StudioThing { Path = file.Path, X = x, Y = y, Lies = true, At = Now, In = file.In, Folder = file.Folder, Changed = file.Changed, Holds = file.Holds });
            changed = true;
        }
        if (changed) studio.ChangedAt = Now;
        return changed;
    }

    /// <summary>
    /// Makes the studio of a conversation, with what lies at the top of its folder on it.
    /// A conversation that has one keeps it. Returns it, or what is wrong in words for him.
    /// </summary>
    public (Studio? Made, string? Problem) Make(string conversation)
    {
        if (store.Conversation(conversation) is not { } of) return (null, "That conversation is gone.");
        if (of.Group.Length > 0) return (null, "The studio of a task is not built yet.");
        var folder = new ConversationFolder(linux, of.Folder);
        var found = FoundIn(of, folder, "");
        lock (_studios)
        {
            var list = All();
            var studio = list.FirstOrDefault(s => s.Conversation == conversation);
            if (studio is null)
            {
                if (list.Count >= Most) return (null, "That is the most studios Branchy keeps: " + Most + ".");
                studio = new Studio { Conversation = conversation, At = Now, ChangedAt = Now };
                list.Add(studio);
                Lay(studio, folder, found, "");
                Keep(list);
            }
            else if (Lay(studio, folder, found, "")) Keep(list);
            return (studio, null);
        }
    }

    /// <summary>
    /// Looks at one level of a studio again (without one: the top): what lies in that folder now lies
    /// on it, and what is gone from there does not. Returns it, or nothing when the conversation has
    /// no studio. A level that is none is refused.
    /// </summary>
    public Studio? Look(string conversation, string? level = null)
    {
        var asked = LevelOf(level) ?? throw new ArgumentException(NoLevel);
        if (Of(conversation) is null) return null;
        if (store.Conversation(conversation) is not { } of) return null;
        var folder = new ConversationFolder(linux, of.Folder);
        var found = FoundIn(of, folder, asked);
        lock (_studios)
        {
            var list = All();
            var studio = list.FirstOrDefault(s => s.Conversation == conversation);
            if (studio is null) return null;
            if (Lay(studio, folder, found, asked)) Keep(list);
            return studio;
        }
    }

    /// <summary>
    /// A file he dropped onto a studio: it is put into the folder he looks at, under a safe name that
    /// is not taken there, and lies where he dropped it. Returns the studio and the path it lies
    /// under, or what is wrong in words for him.
    /// </summary>
    public async Task<(Studio? Studio, string? Path, string? Problem)> Drop(string conversation, string? level, string? name, int? x, int? y, Stream body, CancellationToken stop)
    {
        if (LevelOf(level) is not { } asked) return (null, null, NoLevel);
        if (Of(conversation) is null) return (null, null, "This conversation has no studio.");
        if (store.Conversation(conversation) is not { } of) return (null, null, "That conversation is gone.");
        KeptFile kept;
        try
        {
            kept = await new ConversationFolder(linux, of.Folder).KeepIn(asked, name, body, stop);
        }
        catch (ArgumentException e)
        {
            return (null, null, e.Message);
        }
        if (Look(conversation, asked) is not { } studio) return (null, null, "This conversation has no studio.");
        if (x is null || y is null) return (studio, kept.Path, null);
        var (placed, problem) = Place(conversation, new PlaceThings([new PlaceThing(kept.Path, x, y)]));
        return (placed ?? studio, kept.Path, placed is null ? problem : null);
    }

    /// <summary>
    /// Keeps where he dragged things to. Each names a file that lies on this studio (its path there)
    /// or a note of it (its id); when one does not, nothing is moved. Returns the studio, or what is
    /// wrong in words for him.
    /// </summary>
    public (Studio? Placed, string? Problem) Place(string conversation, PlaceThings request)
    {
        var asked = request.Places ?? [];
        lock (_studios)
        {
            var list = All();
            var studio = list.FirstOrDefault(s => s.Conversation == conversation);
            if (studio is null) return (null, "This conversation has no studio.");
            StudioThing? ThingOf(PlaceThing p) => p.Note is null ? studio.Things.FirstOrDefault(t => t.Lies && !t.Off && t.Path == p.Path) : null;
            StudioNote? NoteOf(PlaceThing p) => p.Path is null ? studio.Notes.FirstOrDefault(n => n.Id == p.Note) : null;
            if (asked.Any(p => p.X is null || p.Y is null || (ThingOf(p) is null && NoteOf(p) is null))) return (null, NotThere);
            var moved = false;
            foreach (var place in asked)
            {
                var (x, y) = (Math.Clamp(place.X!.Value, -Far, Far), Math.Clamp(place.Y!.Value, -Far, Far));
                if (ThingOf(place) is { } thing)
                {
                    if (thing.X == x && thing.Y == y) continue;
                    (thing.X, thing.Y) = (x, y);
                }
                else
                {
                    var note = NoteOf(place)!;
                    if (note.X == x && note.Y == y) continue;
                    (note.X, note.Y) = (x, y);
                }
                moved = true;
            }
            if (moved)
            {
                studio.ChangedAt = Now;
                Keep(list);
            }
            return (studio, null);
        }
    }

    /// <summary>The words of a note as they are kept, or what is wrong with them.</summary>
    private static (string Text, string? Problem) Words(string? text)
    {
        var words = (text ?? "").Replace("\r\n", "\n").Replace('\r', '\n').Trim();
        return words.Length > NoteLongest ? ("", "A note takes up to " + NoteLongest.ToString("N0", System.Globalization.CultureInfo.InvariantCulture) + " characters.") : (words, null);
    }

    private static int Side(int? asked, int usual) => Math.Clamp(asked ?? usual, NoteSmallest, NoteLargest);

    /// <summary>
    /// Puts a note he wrote onto a studio. One without words is not kept: a note he never wrote in does
    /// not stay. Returns the studio and the note, or what is wrong in words for him.
    /// </summary>
    public (Studio? Studio, StudioNote? Note, string? Problem) Note(string conversation, NewNote request)
    {
        var (text, problem) = Words(request.Text);
        if (problem is not null) return (null, null, problem);
        if (text.Length == 0) return (null, null, "A note without words is not kept.");
        lock (_studios)
        {
            var list = All();
            var studio = list.FirstOrDefault(s => s.Conversation == conversation);
            if (studio is null) return (null, null, "This conversation has no studio.");
            if (studio.Notes.Count >= NotesMost) return (null, null, "That is the most notes a studio takes: " + NotesMost + ".");
            var note = new StudioNote
            {
                Id = Guid.NewGuid().ToString("n")[..12], Text = text, At = Now,
                X = Math.Clamp(request.X ?? Left, -Far, Far), Y = Math.Clamp(request.Y ?? Top, -Far, Far),
                W = Side(request.W, NoteWide), H = Side(request.H, NoteHigh), In = LevelOf(request.In) ?? "",
            };
            studio.Notes.Add(note);
            studio.ChangedAt = Now;
            Keep(list);
            return (studio, note, null);
        }
    }

    /// <summary>
    /// Keeps what he wrote into a note that is there, and its size when he gives one. A note he wrote
    /// in before may be left empty. Returns the studio, or what is wrong in words for him.
    /// </summary>
    public (Studio? Studio, string? Problem) Write(string conversation, string note, WriteNote request)
    {
        var (text, problem) = Words(request.Text);
        if (problem is not null) return (null, problem);
        lock (_studios)
        {
            var list = All();
            var studio = list.FirstOrDefault(s => s.Conversation == conversation);
            if (studio is null) return (null, "This conversation has no studio.");
            if (studio.Notes.FirstOrDefault(n => n.Id == note) is not { } found) return (null, NotThere);
            var (w, h) = (Side(request.W, found.W), Side(request.H, found.H));
            if (found.Text == text && found.W == w && found.H == h) return (studio, null);
            (found.Text, found.W, found.H) = (text, w, h);
            studio.ChangedAt = Now;
            Keep(list);
            return (studio, null);
        }
    }

    /// <summary>The level a path from the conversation's folder lies in.</summary>
    private static string LevelIn(string from) => from.LastIndexOf('/') is var cut && cut < 0 ? "" : LevelOf(from[..cut]) ?? "";

    /// <summary>
    /// A thing of the folder got another path (a name, a folder): the studio follows. The thing keeps
    /// its place unless one is given; what lay in a folder that moved, and his notes there, move with it.
    /// </summary>
    private static void Follow(Studio studio, ConversationFolder folder, StudioThing thing, string was, string now, (int X, int Y)? place)
    {
        // A thing that was kept under the path it has now (one that was gone) gives way.
        studio.Things.RemoveAll(t => t != thing && folder.Inside(t.Path) is { } other && (other == now || other.StartsWith(now + "/", StringComparison.Ordinal)));
        foreach (var under in studio.Things.Where(t => t != thing))
        {
            if (folder.Inside(under.Path) is not { } at || !at.StartsWith(was + "/", StringComparison.Ordinal)) continue;
            under.Path = now + at[was.Length..];
            under.In = LevelIn(under.Path);
        }
        foreach (var note in studio.Notes.Where(n => n.In == was || n.In.StartsWith(was + "/", StringComparison.Ordinal))) note.In = now + note.In[was.Length..];
        (thing.Path, thing.In) = (now, LevelIn(now));
        if (place is { } free) (thing.X, thing.Y) = free;
    }

    private const string Elsewhere = "Only a thing of this conversation's folder can be moved or named.";

    /// <summary>
    /// He dragged things onto a folder of the studio, or back up: each file and folder is put into
    /// that folder of the conversation's folder, under the name it has, and lies at a free place
    /// there; a note is written there from now on. Every path must be a thing that lies on this studio
    /// and in the conversation's folder, every id a note of it, and no name may be taken there; when
    /// one does not fit, nothing is moved. Returns the studio, or what is wrong in words for him.
    /// </summary>
    public (Studio? Studio, string? Problem) Into(string conversation, PutInto request)
    {
        if (LevelOf(request.To) is not { } to) return (null, NoLevel);
        var paths = (request.Paths ?? []).Distinct().ToList();
        var notes = (request.Notes ?? []).Distinct().ToList();
        if (store.Conversation(conversation) is not { } of) return (null, "That conversation is gone.");
        var folder = new ConversationFolder(linux, of.Folder);
        lock (_studios)
        {
            var list = All();
            var studio = list.FirstOrDefault(s => s.Conversation == conversation);
            if (studio is null) return (null, "This conversation has no studio.");
            var things = paths.Select(p => studio.Things.FirstOrDefault(t => t.Lies && !t.Off && t.Path == p)).ToList();
            var written = notes.Select(id => studio.Notes.FirstOrDefault(n => n.Id == id)).ToList();
            if (things.Any(t => t is null) || written.Any(n => n is null)) return (null, NotThere);
            if (!Directory.Exists(folder.LocalOf(to))) return (null, NoLevel);
            var moving = new List<(StudioThing Thing, string From)>();
            foreach (var thing in things)
            {
                if (folder.Inside(thing!.Path) is not { } from) return (null, Elsewhere);
                if (LevelIn(from) == to) continue;
                if (to == from || to.StartsWith(from + "/", StringComparison.Ordinal)) return (null, "A folder cannot be put into itself.");
                var name = from[(from.LastIndexOf('/') + 1)..];
                if (folder.At((to.Length > 0 ? to + "/" : "") + name) is not null || moving.Any(m => m.From[(m.From.LastIndexOf('/') + 1)..] == name)) return (null, name + " is in that folder already.");
                moving.Add((thing, from));
            }
            var free = new Places(studio, to);
            string? problem = null;
            foreach (var (thing, from) in moving)
            {
                try
                {
                    if (folder.Put(thing.Path, to) is { } now) Follow(studio, folder, thing, from, now, free.Free());
                }
                catch (Exception e) when (e is ArgumentException or IOException or UnauthorizedAccessException)
                {
                    // What was put there so far stays there; the rest lies where it lay.
                    problem = e is ArgumentException ? e.Message : thing.Path + " could not be moved.";
                    break;
                }
            }
            if (problem is null)
                foreach (var note in written.Where(n => n!.In != to))
                {
                    note!.In = to;
                    (note.X, note.Y) = free.Free();
                }
            Lay(studio, folder, FoundIn(of, folder, to), to);
            studio.ChangedAt = Now;
            Keep(list);
            return problem is null ? (studio, null) : (null, problem);
        }
    }

    /// <summary>
    /// Gives a file or a folder of a studio another name; it stays where it lies. Returns the studio
    /// and the path the thing has now, or what is wrong in words for him.
    /// </summary>
    public (Studio? Studio, string? Path, string? Problem) Name(string conversation, NameThing request)
    {
        if (store.Conversation(conversation) is not { } of) return (null, null, "That conversation is gone.");
        var folder = new ConversationFolder(linux, of.Folder);
        lock (_studios)
        {
            var list = All();
            var studio = list.FirstOrDefault(s => s.Conversation == conversation);
            if (studio is null) return (null, null, "This conversation has no studio.");
            if (studio.Things.FirstOrDefault(t => t.Lies && !t.Off && t.Path == request.Path) is not { } thing) return (null, null, NotThere);
            if (folder.Inside(thing.Path) is not { } from) return (null, null, Elsewhere);
            try
            {
                if (folder.Call(thing.Path, request.Name) is not { } now) return (null, null, NotThere);
                if (now == from) return (studio, thing.Path, null);
                Follow(studio, folder, thing, from, now, null);
            }
            catch (Exception e) when (e is ArgumentException or IOException or UnauthorizedAccessException)
            {
                return (null, null, e is ArgumentException ? e.Message : "It could not be named so.");
            }
            studio.ChangedAt = Now;
            Keep(list);
            return (studio, thing.Path, null);
        }
    }

    /// <summary>
    /// Removes things on a studio. A file or a folder of the conversation's folder leaves that folder:
    /// it is put into .branchy/removed there (Folder.cs, Remove), with what lies in it, and nothing is
    /// deleted. A file that lies elsewhere stays where it is and lies on the studio no longer, also
    /// when the studio is looked at again. A note is gone. Every path must be a thing that lies on
    /// this studio and every id a note of it; when one is not, nothing is removed. Returns the studio,
    /// or what is wrong in words for him.
    /// </summary>
    public (Studio? Studio, string? Problem) Remove(string conversation, TakeOff request)
    {
        var paths = (request.Paths ?? []).Distinct().ToList();
        var notes = (request.Notes ?? []).Distinct().ToList();
        if (store.Conversation(conversation) is not { } of) return (null, "That conversation is gone.");
        var folder = new ConversationFolder(linux, of.Folder);
        lock (_studios)
        {
            var list = All();
            var studio = list.FirstOrDefault(s => s.Conversation == conversation);
            if (studio is null) return (null, "This conversation has no studio.");
            if (paths.Any(p => !studio.Things.Any(t => t.Lies && !t.Off && t.Path == p)) || notes.Any(id => !studio.Notes.Any(n => n.Id == id))) return (null, NotThere);
            if (paths.Count == 0 && notes.Count == 0) return (studio, null);
            string? problem = null;
            foreach (var thing in studio.Things.Where(t => paths.Contains(t.Path)).ToList())
            {
                if (folder.Inside(thing.Path) is not { } from)
                {
                    (thing.Off, thing.OffAt) = (true, Now);
                    continue;
                }
                try
                {
                    if (!folder.Remove(thing.Path, DateTimeOffset.Now)) continue;
                }
                catch (Exception e) when (e is ArgumentException or IOException or UnauthorizedAccessException)
                {
                    problem = from + " could not be removed.";
                    break;
                }
                // It is gone from the folder, with what lay in it; his notes in a folder that went go with it.
                studio.Things.RemoveAll(t => t == thing || (folder.Inside(t.Path) is { } at && at.StartsWith(from + "/", StringComparison.Ordinal)));
                if (thing.Folder) studio.Notes.RemoveAll(n => n.In == from || n.In.StartsWith(from + "/", StringComparison.Ordinal));
            }
            if (problem is null) studio.Notes.RemoveAll(n => notes.Contains(n.Id));
            studio.ChangedAt = Now;
            Keep(list);
            return problem is null ? (studio, null) : (null, problem);
        }
    }

    /// <summary>Takes the studio of a conversation away, with his notes on it. The files that lay on it stay in the conversation's folder.</summary>
    public bool Delete(string conversation)
    {
        lock (_studios)
        {
            var list = All();
            if (list.RemoveAll(s => s.Conversation == conversation) == 0) return false;
            Keep(list);
            return true;
        }
    }

    /// <summary>A conversation is gone: its studio goes with it.</summary>
    public void Gone(string conversation) => Delete(conversation);
}
