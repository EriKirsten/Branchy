using System.Runtime.Versioning;
using System.Text.Json;

namespace Branchy.Service;

/// <summary>
/// Claude Code. It is started once for a turn and stays: his messages go to it as lines of JSON while
/// it works, a go-ahead is answered on its input, and it says a message again where it reads it. It
/// is asked for its list of steps in the helper script (Wsl.cs, `run`), where those words can be told
/// apart from his. Its lines are the ones the reader calls Claude's (Reader.cs).
/// </summary>
public sealed class ClaudeCode : AgentTool
{
    public static readonly Maker Maker = new("Anthropic", "claude", "Claude",
        [new("Fable 5.2", "claude-fable-5-2"), new("Opus 5.5", "claude-opus-5-5"), new("Sonnet 5.5", "claude-sonnet-5-5"), new("Haiku 5.5", "claude-haiku-5-5")], true);

    public override string Id => Maker.Tool;

    [SupportedOSPlatform("windows")]
    public override IAgentRun Start(TurnStart start, ToolSeat seat) => new ClaudeRun(seat.Wsl, start with { Folder = WslRun.FolderOf(seat) });

    /// <summary>It names a conversation with its small model, whichever model the conversation is held with.</summary>
    public override string NamesWith(Catalogue catalogue, string model) => catalogue.ModelId(Id, "Haiku 5.5");

    [SupportedOSPlatform("windows")]
    public override Task<string> Once(WslHost wsl, string home, string modelId, string question, TimeSpan most) =>
        Naming.FromHelper(wsl, Id, home, modelId, question, most);

    public override string PlanOf(string? said) => (said ?? "").Trim().ToLowerInvariant() switch
    {
        "max" => "Claude Max",
        "pro" => "Claude Pro",
        "team" => "Claude Team",
        "enterprise" => "Claude Enterprise",
        _ => "Claude",
    };
}

/// <summary>One turn of Claude Code, running.</summary>
[SupportedOSPlatform("windows")]
public sealed class ClaudeRun : WslRun
{
    private volatile bool _done;

    public ClaudeRun(WslHost wsl, TurnStart start) : base(wsl, start,
        start.Mode switch { "Accept edits" => "acceptEdits", "Plan" => "plan", "Auto" => "auto", "Bypass permissions" => "bypassPermissions", _ => "manual" },
        start.Effort switch { "Low" => "low", "Medium" => "medium", "High" => "high", "Max" => "max", _ => "-" })
    {
        _ = Say(start.Prompt);
    }

    /// <summary>It hears him while it works.</summary>
    public override bool TakesMessages => true;

    public override void Done() => _done = true;

    /// <summary>
    /// Claude Code waits for more messages after a turn. Whoever reads the lines says when the turn is
    /// over: not at its first closing line when a command still runs in the background, for Claude Code
    /// goes on by itself when that is finished, and ending it here would end the command with it.
    /// </summary>
    protected override bool Enough => _done;

    // It says a message with an id again when it reads it (it is started with --replay-user-messages).
    public override Task Say(string text, string id = "") => id.Length > 0
        ? Write(new { type = "user", uuid = id, message = new { role = "user", content = text } })
        : Write(new { type = "user", message = new { role = "user", content = text } });

    public override Task Unsay(string id) =>
        Write(new { type = "control_request", request_id = "branchy-" + Guid.NewGuid().ToString("n")[..8], request = new { subtype = "cancel_async_message", message_uuid = id } });

    public override Task Answer(string request, bool allow, JsonElement input) => Write(new
    {
        type = "control_response",
        response = new
        {
            subtype = "success",
            request_id = request,
            response = allow
                ? (object)new { behavior = "allow", updatedInput = input.ValueKind == JsonValueKind.Undefined ? (object)new { } : input }
                : new { behavior = "deny", message = "The owner said no." },
        },
    });

    public override async Task Interrupt()
    {
        await Write(new { type = "control_request", request_id = "branchy-" + Guid.NewGuid().ToString("n")[..8], request = new { subtype = "interrupt" } });
        KillAfter(3);
    }
}
