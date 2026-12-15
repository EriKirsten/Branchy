using System.Globalization;
using System.Runtime.Versioning;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Branchy.Service;

/// <summary>
/// Codex. It reads one message from its input and starts when the input ends, so it hears nothing
/// while it works and no go-ahead can be answered: what it may touch is given with its start. It is
/// asked for its plan of steps before every message. Its lines are the ones the reader calls Codex's
/// (Reader.cs). How full a subscription is and which models it offers it keeps in its own files.
/// </summary>
public sealed partial class Codex : AgentTool
{
    public static readonly Maker Maker = new("OpenAI", "codex", "ChatGPT", [new("Sol 6.1", "gpt-6.1-sol"), new("Terra 6.1", "gpt-6.1-terra")], true);

    private static long Now => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    public override string Id => Maker.Tool;

    /// <summary>
    /// He follows an agent's work on its own list of steps, so Codex is asked for one before each message,
    /// a conversation begun before this was asked included.
    /// </summary>
    public override string Before => "When the work has three or more steps and you have a tool for a plan of your steps (update_plan), keep that plan from the start and mark each step as soon as it is done. The person follows your work on it.\n\n";

    [SupportedOSPlatform("windows")]
    public override IAgentRun Start(TurnStart start, ToolSeat seat) => new CodexRun(seat.Wsl, start with { Folder = WslRun.FolderOf(seat) });

    public override LineNote Read(TurnReader reader, JsonElement line) => reader.Codex(line);

    [SupportedOSPlatform("windows")]
    public override Task<string> Once(WslHost wsl, string home, string modelId, string question, TimeSpan most) =>
        Naming.FromHelper(wsl, Id, home, modelId, question, most);

    public override string PlanOf(string? said) => (said ?? "").Trim().ToLowerInvariant().Contains("api key") ? "API key" : "ChatGPT";

    [SupportedOSPlatform("windows")]
    public override void ReadAccount(WslHost wsl, Subscription subscription)
    {
        ReadUse(wsl, subscription);
        ReadModels(wsl, subscription);
    }

    /// <summary>
    /// Codex writes how full the subscription is into its own record of every conversation. The newest
    /// record is read: of the two windows it counts (five hours, a week) the fuller one is shown.
    /// </summary>
    [SupportedOSPlatform("windows")]
    private static void ReadUse(WslHost wsl, Subscription subscription)
    {
        try
        {
            var home = wsl.LinuxPath(subscription.Home.Length > 0 ? subscription.Home : "~/.codex");
            var sessions = new DirectoryInfo(wsl.WindowsPath(home + "/sessions"));
            if (!sessions.Exists) return;
            FileInfo? newest = null;
            foreach (var year in sessions.GetDirectories().OrderByDescending(d => d.Name).Take(1))
                foreach (var month in year.GetDirectories().OrderByDescending(d => d.Name).Take(2))
                    foreach (var day in month.GetDirectories().OrderByDescending(d => d.Name).Take(4))
                        foreach (var file in day.GetFiles("rollout-*.jsonl"))
                            if (newest is null || file.LastWriteTimeUtc > newest.LastWriteTimeUtc) newest = file;
            if (newest is null) return;

            using var stream = new FileStream(newest.FullName, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            var take = (int)Math.Min(stream.Length, 512 * 1024);
            stream.Seek(-take, SeekOrigin.End);
            var bytes = new byte[take];
            stream.ReadExactly(bytes);
            var text = Encoding.UTF8.GetString(bytes);
            var at = text.LastIndexOf("\"rate_limits\":{", StringComparison.Ordinal);
            if (at < 0) return;
            var open = at + "\"rate_limits\":".Length;
            var depth = 0;
            var end = -1;
            for (var i = open; i < text.Length; i++)
            {
                if (text[i] == '{') depth++;
                else if (text[i] == '}' && --depth == 0) { end = i; break; }
            }
            if (end < 0) return;
            using var limits = JsonDocument.Parse(text[open..(end + 1)]);
            // Its two windows (five hours and seven days with his ChatGPT Plus, seen on 14 December 2026), each with
            // its length. One that has ended since is empty again, and which one counts is Meter's to say.
            var said = new List<UsedWindow>();
            foreach (var name in new[] { "primary", "secondary" })
            {
                if (!limits.RootElement.TryGetProperty(name, out var window) || window.ValueKind != JsonValueKind.Object) continue;
                var until = window.TryGetProperty("resets_at", out var r) && r.ValueKind == JsonValueKind.Number ? r.GetInt64() * 1000 : 0;
                var percent = window.TryGetProperty("used_percent", out var u) && u.ValueKind == JsonValueKind.Number ? (int)Math.Round(u.GetDouble()) : 0;
                var minutes = window.TryGetProperty("window_minutes", out var m) && m.ValueKind == JsonValueKind.Number ? m.GetInt32() : 0;
                if (minutes > 0 && until > 0) said.Add(new UsedWindow { Minutes = minutes, Used = percent, ResetsAt = until });
            }
            if (said.Count > 0) Meter.Take(subscription, said, Now);
            else { subscription.Used = 0; subscription.ResetsAt = 0; }
            if (limits.RootElement.TryGetProperty("plan_type", out var plan) && plan.GetString() is { Length: > 0 } word)
                subscription.Plan = "ChatGPT " + CultureInfo.InvariantCulture.TextInfo.ToTitleCase(word);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException or ArgumentException or InvalidOperationException)
        {
            // Without the record the meter keeps what it showed.
        }
    }

    /// <summary>
    /// Codex keeps the list of models his plan offers. The ones Branchy did not know are added to the
    /// subscription unticked: he brings a model in by ticking it on the subscription's card.
    /// </summary>
    [SupportedOSPlatform("windows")]
    private static void ReadModels(WslHost wsl, Subscription subscription)
    {
        try
        {
            var home = wsl.LinuxPath(subscription.Home.Length > 0 ? subscription.Home : "~/.codex");
            var file = wsl.WindowsPath(home + "/models_cache.json");
            if (!File.Exists(file)) return;
            using var cache = JsonDocument.Parse(File.ReadAllText(file));
            if (!cache.RootElement.TryGetProperty("models", out var models) || models.ValueKind != JsonValueKind.Array) return;
            var known = Maker.Models;
            foreach (var model in models.EnumerateArray())
            {
                var slug = model.TryGetProperty("slug", out var s) ? s.GetString() ?? "" : "";
                if (slug.Length == 0 || (model.TryGetProperty("visibility", out var v) && v.GetString() != "list")) continue;
                if (known.Any(k => k.Id == slug) || subscription.Models.Any(m => m.Id == slug)) continue;
                // "gpt-6.2-sol" is shown the way the others are: "Sol 6.2".
                var parts = CodexName().Match(slug);
                var name = parts.Success ? char.ToUpperInvariant(parts.Groups[2].Value[0]) + parts.Groups[2].Value[1..] + " " + parts.Groups[1].Value
                    : model.TryGetProperty("display_name", out var d) && d.GetString() is { Length: > 0 } shown ? shown : slug;
                if (subscription.Models.Any(m => m.Name == name)) continue;
                subscription.Models.Add(new OwnedModel { Name = name, Id = slug, On = false });
            }
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException or ArgumentException or InvalidOperationException)
        {
            // Without the list the subscription keeps the models it had.
        }
    }

    [GeneratedRegex(@"^gpt-([0-9.]+)-([a-z]+)$")]
    private static partial Regex CodexName();
}

/// <summary>One turn of Codex, running.</summary>
[SupportedOSPlatform("windows")]
public sealed class CodexRun : WslRun
{
    public CodexRun(WslHost wsl, TurnStart start) : base(wsl, start,
        start.Mode switch { "Accept edits" => "write", "Auto" => "auto", "Bypass permissions" => "bypass", _ => "read" },
        start.Effort switch { "Low" => "low", "Medium" => "medium", "High" => "high", "Max" => "high", _ => "-" })
    {
        // It reads its one message from the input and starts when the input ends.
        WriteAll(start.Prompt);
    }

    public override bool TakesMessages => false;

    /// <summary>It cannot be asked to stop: it is ended.</summary>
    public override Task Interrupt()
    {
        KillAfter(0);
        return Task.CompletedTask;
    }
}
