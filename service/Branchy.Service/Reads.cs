using System.Text;

namespace Branchy.Service;

/// <summary>
/// One conversation reading another. He connects them; from then on the agent of the one may read what
/// was said in the other, and never writes there. An agent that works in a folder finds the other
/// conversation as a file in it (.branchy/reads), written anew before each of its turns; a model that
/// has no folder is given the text with his message. How either is told is written in Told.cs.
/// </summary>
public sealed partial class Engine
{
    /// <summary>How many of his other conversations one conversation may read.</summary>
    public const int ReadsMost = 10;

    /// <summary>As much of a conversation as is written into a file, and as is given to a model that has no folder.</summary>
    private const int ReadMost = 400_000;
    private const int ReadMostInline = 12_000;

    /// <summary>The ids he may connect: his other conversations with an agent that exist, each once, up to ten.</summary>
    private List<string> CleanReads(string id, IEnumerable<string> reads) =>
        [.. reads.Where(r => r != id && store.Conversation(r) is { Tool: not "shell" } other && other.Owner == (store.Conversation(id)?.Owner ?? "")).Distinct().Take(ReadsMost)];

    /// <summary>The conversations one reads, as far as they still exist.</summary>
    private List<Conversation> ReadBy(Conversation conversation) =>
        [.. CleanReads(conversation.Id, conversation.Reads).Select(store.Conversation).OfType<Conversation>()];

    /// <summary>What was said in a conversation, as text: his messages and the agent's answers, not the commands and files behind them. Of a long one, the end.</summary>
    private string Transcript(Conversation read, int most)
    {
        var parts = store.Items(read.Id).Where(i => i.Kind is "me" or "turn" && i.Text.Trim().Length > 0)
            .Select(i => "## " + (i.Kind == "me" ? "The owner" : i.Model.Length > 0 ? Told.Plain(i.Model) : "The agent") + "\n\n" + i.Text.Trim() + "\n\n").ToList();
        var kept = new List<string>();
        var size = 0;
        for (var i = parts.Count - 1; i >= 0 && size + parts[i].Length <= most; i -= 1)
        {
            kept.Insert(0, parts[i]);
            size += parts[i].Length;
        }
        var text = new StringBuilder("# ").Append(Told.Plain(read.Title)).Append("\n\n")
            .Append("A conversation of the owner with ").Append(read.Model.Length > 0 ? Told.Plain(read.Model) : "an agent")
            .Append(", as it stood on ").Append(DateTimeOffset.UtcNow.ToString("yyyy-MM-dd HH:mm")).Append(" UTC. ")
            .Append("Only what was said is here, not the commands and files behind it.\n\n");
        if (kept.Count < parts.Count) text.Append("(It is long: its beginning is left out.)\n\n");
        if (parts.Count == 0) text.Append("(Nothing was said in it yet.)\n");
        foreach (var part in kept) text.Append(part);
        return text.ToString();
    }

    /// <summary>
    /// Writes the conversations one reads into its folder and returns what its agent is told about them:
    /// the ones he connected, and the other agents of his on the task. Nothing when it reads none.
    /// </summary>
    private (List<ReadTold> Reads, List<MateTold> Mates) WriteReads(Conversation conversation)
    {
        var read = ReadBy(conversation);
        var mates = Mates(conversation).Where(m => read.All(r => r.Id != m.Id)).ToList();
        // The files are written anew, and one of a conversation it reads no longer goes (Folder.cs).
        new ConversationFolder(wsl, conversation.Folder).WriteReads([.. read.Concat(mates).Select(other => (other.Id, Transcript(other, ReadMost)))]);
        static string Named(Conversation other) => ConversationFolder.ReadFile(other.Id);
        return ([.. read.Select(o => new ReadTold(o.Title, Named(o)))], [.. mates.Select(o => new MateTold(o.Model, FirstTo(o), Named(o)))]);
    }

    /// <summary>The same for a model that has no folder: the texts themselves. Of the task's other agents it gets the ones his message names: it cannot open a file when he refers to one.</summary>
    private List<string> ReadsHere(Conversation conversation)
    {
        var his = store.Items(conversation.Id).LastOrDefault(i => i.Kind == "me" && i.Text.Trim().Length > 0) is { By.Length: 0 } mine ? mine.Text : "";
        var read = ReadBy(conversation);
        read.AddRange(Mates(conversation).Where(m => read.All(r => r.Id != m.Id) && m.Model.Length > 0 && his.Contains(m.Model, StringComparison.OrdinalIgnoreCase)));
        return [.. read.Select(other => Transcript(other, ReadMostInline))];
    }

    /// <summary>
    /// The other agents he has on the same task. On one task they may read each other when he refers to
    /// it, without his connecting them (his words of 9 December 2026); off the task an agent has what he
    /// connects and nothing else.
    /// </summary>
    private List<Conversation> Mates(Conversation conversation) => conversation.GroupTask.Length == 0 ? []
        : [.. store.Conversations().Where(c => c.Id != conversation.Id && c.Tool != "shell" && c.GroupTask == conversation.GroupTask && c.GroupAs == conversation.GroupAs)];

    /// <summary>His first words to an agent: how one of the task is told apart from another of the same model.</summary>
    private string FirstTo(Conversation other) => store.Items(other.Id).FirstOrDefault(i => i.Kind == "me" && i.Text.Trim().Length > 0)?.Text.Trim() ?? "";

    /// <summary>What was said in one of his conversations with an agent, and its title: for a model that writes a skill from it (SkillDrafts.cs). Nothing when it is gone.</summary>
    public (string Title, string Said)? SaidIn(string id, int most)
    {
        lock (_lock)
        {
            var read = store.Conversation(id);
            return read is null || read.Tool == "shell" ? null : (Told.Plain(read.Title), Transcript(read, most));
        }
    }

    /// <summary>A conversation it no longer reads: the file of it goes from the folder. Missing it is no harm.</summary>
    private void DropReads(Conversation conversation, IEnumerable<string> gone) => new ConversationFolder(wsl, conversation.Folder).DropReads(gone);
}
