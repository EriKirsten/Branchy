using System.Text.Json;

namespace Branchy.Service;

/// <summary>
/// What a tool gets for a turn besides the turn's own words: the way into WSL and the conversation's
/// folder as it is kept.
/// </summary>
public sealed record ToolSeat(WslHost Wsl, string Folder);

/// <summary>
/// One agent tool, and everything Branchy knows about it in one place: how a turn of it is started and
/// with which words for a mode and an effort, how he is heard while it works, which lines it speaks,
/// whether it is asked for its list of steps with every message, how it is asked one question apart
/// from a conversation, and what it keeps about an account. The engine asks the tool of a
/// conversation and compares no names: a new tool is one more of these, a case in the helper script
/// (Wsl.cs, `run` and `name`), and a line in <see cref="AgentTools"/>.
/// </summary>
public abstract class AgentTool
{
    /// <summary>The name it is kept under with a conversation and a subscription ("claude", "codex").</summary>
    public abstract string Id { get; }

    /// <summary>Put before his message with every turn. Empty for a tool that is told elsewhere, or needs nothing.</summary>
    public virtual string Before => "";

    /// <summary>Whether it can open the files the node writes for it: what his other conversations said (Reads.cs).</summary>
    public virtual bool ReadsFiles => true;

    /// <summary>Starts one turn.</summary>
    public abstract IAgentRun Start(TurnStart start, ToolSeat seat);

    /// <summary>What one of its lines meant. Most speak the lines of Claude Code.</summary>
    public virtual LineNote Read(TurnReader reader, JsonElement line) => reader.Claude(line);

    /// <summary>The model that names a conversation held with this model.</summary>
    public virtual string NamesWith(Catalogue catalogue, string model) => catalogue.ModelId(Id, model);

    /// <summary>
    /// One question to a model, apart from every conversation: what it said comes back as plain text, and
    /// the tool keeps no record of it. Empty when it said nothing, took longer than it was given, or
    /// cannot be asked this way.
    /// </summary>
    public virtual Task<string> Once(WslHost wsl, string home, string modelId, string question, TimeSpan most) => Task.FromResult("");

    /// <summary>A few words that say what a conversation is about, as the tool said them (Naming.Tidy makes a name of them).</summary>
    public virtual Task<string> Name(WslHost wsl, string home, string modelId, string asked, string answered) =>
        Once(wsl, home, modelId, Naming.Question(asked, answered), TimeSpan.FromSeconds(90));

    /// <summary>The name of the plan, from what the tool said about the account when asked whether it is signed in.</summary>
    public virtual string PlanOf(string? said) => "";

    /// <summary>What the tool itself keeps about a subscription (how full it is, which models it offers), read into it. Most keep nothing.</summary>
    public virtual void ReadAccount(WslHost wsl, Subscription subscription) { }
}

/// <summary>The tools Branchy can ask, by the name they are kept under.</summary>
public static class AgentTools
{
    private static readonly Dictionary<string, AgentTool> Known =
        new AgentTool[] { new ClaudeCode(), new Codex(), new ExampleAgent(), new LocalModel() }.ToDictionary(t => t.Id);

    public static AgentTool Of(string id) => Known.TryGetValue(id, out var tool) ? tool : new OtherTool(id);
}

/// <summary>A tool Branchy lists and cannot ask yet (Gemini, Grok, opencode): a turn of it fails at once, and says so.</summary>
public sealed class OtherTool(string id) : AgentTool
{
    public override string Id => id;

    public override IAgentRun Start(TurnStart start, ToolSeat seat) => throw new InvalidOperationException("Branchy cannot ask " + id + " yet.");
}
