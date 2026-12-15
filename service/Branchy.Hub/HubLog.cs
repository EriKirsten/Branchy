namespace Branchy.Hub;

/// <summary>
/// What was done on a hub that matters afterwards: an account made or removed, who took the hub, an
/// invitation, a group made or deleted. One line each in hub.log beside the database: the moment, the
/// deed, and the ids of who did it and to whom or what. Never a name, an e-mail, the address of a
/// computer or a word anybody wrote. Lines are only added; a full file is kept once as hub.log.old.
/// </summary>
internal sealed class HubLog(string folder)
{
    private const long Most = 4L * 1024 * 1024;
    private readonly string path = Path.Combine(folder, "hub.log");
    private readonly Lock gate = new();

    public void Add(string deed, string by = "", string to = "", string more = "")
    {
        var line = DateTime.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'") + " " + deed
            + (by.Length > 0 ? " by=" + by : "") + (to.Length > 0 ? " to=" + to : "") + (more.Length > 0 ? " " + more : "");
        try
        {
            lock (gate)
            {
                if (File.Exists(path) && new FileInfo(path).Length > Most) File.Move(path, path + ".old", true);
                File.AppendAllText(path, line + Environment.NewLine);
            }
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            // The hub goes on without the line.
        }
    }
}
