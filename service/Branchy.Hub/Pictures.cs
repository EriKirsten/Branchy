namespace Branchy.Hub;

/// <summary>
/// The picture a person chose for themselves: one small image per account, kept beside the files.
/// It is shown in place of the two letters of their name, to the people who share a conversation
/// with them and to nobody else. A group can have one too, in place of its sign: whoever runs the
/// group chooses it, and its people and whoever was asked into it see it.
/// </summary>
public sealed partial class Hub
{
    /// <summary>The screen makes a picture small before it sends it; nothing bigger is taken.</summary>
    public const int PictureMost = 512 * 1024;
    /// <summary>How much of something bigger is read before the line is simply closed.</summary>
    public const long PictureRead = 8L * 1024 * 1024;

    private string PictureFolder => Path.Combine(folder, "pictures");

    /// <summary>What the bytes are, by how they begin: PNG, JPEG or WebP. Nothing else is a picture (no SVG: it can carry a script).</summary>
    private static string? PictureType(ReadOnlySpan<byte> b)
    {
        if (b.Length >= 8 && b[..8].SequenceEqual(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A })) return "image/png";
        if (b.Length >= 3 && b[0] == 0xFF && b[1] == 0xD8 && b[2] == 0xFF) return "image/jpeg";
        if (b.Length >= 12 && b[..4].SequenceEqual("RIFF"u8) && b.Slice(8, 4).SequenceEqual("WEBP"u8)) return "image/webp";
        return null;
    }

    /// <summary>Keeps a person's picture in place of the one before, and tells the people who know them.</summary>
    public async Task SetPicture(Account me, Stream body, CancellationToken stop)
    {
        var picture = await ReadPicture(body, stop);
        lock (gate)
        {
            // The account may have gone while the picture arrived.
            if (!accounts.ContainsKey(me.Id)) throw new HubProblem(404, "That account is gone");
            KeepPicture(Path.Combine(PictureFolder, me.Id), picture);
            // When it was chosen: a screen that sees another number fetches the picture again.
            me.Picture = Math.Max(Now(), me.Picture + 1);
            store.Put("account", me.Id, me);
            TellPerson(me);
        }
    }

    /// <summary>Reads a picture that is on its way in: up to 512 KB, and only PNG, JPEG or WebP.</summary>
    private static async Task<byte[]> ReadPicture(Stream body, CancellationToken stop)
    {
        var bytes = new byte[PictureMost + 1];
        var size = 0;
        int read;
        while (size < bytes.Length && (read = await body.ReadAsync(bytes.AsMemory(size), stop)) > 0) size += read;
        if (size > PictureMost)
        {
            // What is left of it is read and thrown away, so the answer reaches a screen that is still sending.
            var rest = new byte[81920];
            long more = 0;
            while (more < PictureRead && (read = await body.ReadAsync(rest, stop)) > 0) more += read;
            throw new HubProblem(413, "A picture can have up to 512 KB");
        }
        if (PictureType(bytes.AsSpan(0, size)) is null) throw new HubProblem(400, "That is not a picture");
        return bytes.AsSpan(0, size).ToArray();
    }

    /// <summary>Puts a picture on the disk in place of the one before. Called with the gate held.</summary>
    private void KeepPicture(string path, byte[] picture)
    {
        if (Room() < DiskFloor) throw new HubProblem(507, "The hub has no room for more files");
        try
        {
            Directory.CreateDirectory(PictureFolder);
            // Written beside it and moved over it: nobody is ever given half a picture.
            File.WriteAllBytes(path + ".new", picture);
            File.Move(path + ".new", path, true);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            TryDelete(path + ".new");
            throw new HubProblem(507, "The hub could not keep the picture");
        }
    }

    /// <summary>What a picture on the disk is, read from how it begins.</summary>
    private static (string Path, string Type) Kept(string path)
    {
        if (!File.Exists(path)) throw new HubProblem(404, "There is no picture");
        try
        {
            var head = new byte[12];
            using var file = File.OpenRead(path);
            var got = file.Read(head, 0, head.Length);
            return (path, PictureType(head.AsSpan(0, got)) ?? throw new HubProblem(404, "There is no picture"));
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            throw new HubProblem(404, "There is no picture");
        }
    }

    /// <summary>A group's picture lies beside the people's, under a name no account can have.</summary>
    private string GroupPicturePath(ChatDoc group) => Path.Combine(PictureFolder, "group-" + group.Id);

    /// <summary>Whoever runs a group gives it a picture of its own, which then stands in place of its sign.</summary>
    public async Task SetGroupPicture(Account me, string id, Stream body, CancellationToken stop)
    {
        var picture = await ReadPicture(body, stop);
        lock (gate)
        {
            var group = Group(me, id);
            Runs(group, me);
            KeepPicture(GroupPicturePath(group), picture);
            group.Picture = Math.Max(Now(), group.Picture + 1);
            group.Sign = "pic";
            Save(group);
            log.Add("group-set-up", by: me.Id, to: group.Id);
            TellState(group.Members.Concat(group.Invited.Keys));
        }
    }

    /// <summary>Where a group's picture is on the disk, for its people and for whoever was asked into it.</summary>
    public (string Path, string Type) OpenGroupPicture(Account me, string id)
    {
        lock (gate)
        {
            var may = chats.TryGetValue(id, out var group) && group.Kind == "group" && group.Picture > 0
                && (group.Members.Contains(me.Id) || group.Invited.ContainsKey(me.Id));
            if (!may) throw new HubProblem(404, "There is no picture");
            // The path is made from the group the hub knows, never from what was asked for.
            return Kept(GroupPicturePath(group!));
        }
    }

    /// <summary>A group that goes takes its picture along.</summary>
    private void GroupPictureWent(ChatDoc group) => TryDelete(GroupPicturePath(group));

    /// <summary>Where a person's picture is on the disk, for themselves and for whoever shares or shared a conversation with them.</summary>
    public (string Path, string Type) OpenPicture(Account me, string id)
    {
        lock (gate)
        {
            var may = accounts.TryGetValue(id, out var whose) && whose.Picture > 0
                && (id == me.Id || ChatsOf(me.Id).Any(c => c.Members.Contains(id) || c.Past.Contains(id)));
            // The path is made from the account the hub knows, never from what was asked for.
            if (!may) throw new HubProblem(404, "There is no picture");
            return Kept(Path.Combine(PictureFolder, whose!.Id));
        }
    }

    /// <summary>An account that goes takes its picture along.</summary>
    private void PictureWent(string account) => TryDelete(Path.Combine(PictureFolder, account));
}
