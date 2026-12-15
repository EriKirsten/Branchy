using System.Text.Json;

namespace Branchy.Hub;

/// <summary>How long somebody who asks to read waits for a screen of the agents' owner to answer.</summary>
public sealed record ReadTimes(TimeSpan Wait)
{
    public static readonly ReadTimes Usual = new(TimeSpan.FromSeconds(10));

    /// <summary>The usual time, unless the hub was started with another (BRANCHY_READ_WAIT_MS): the hub check makes it short.</summary>
    public static ReadTimes FromEnvironment() =>
        int.TryParse(Environment.GetEnvironmentVariable("BRANCHY_READ_WAIT_MS"), out var ms) && ms is >= 100 and <= 600_000 ? new ReadTimes(TimeSpan.FromMilliseconds(ms)) : Usual;
}

/// <summary>
/// Somebody on a task reads the agents another person has on it. The agents run on their owner's
/// computer and only that computer has what they said, so the hub asks: it tells the owner's
/// screens that somebody wants to read, one of them answers with the conversation as it may be
/// read, and the hub hands that to the one screen that asked. This is the one thing of an agent's
/// work that ever passes through the hub (the owner's words of 12 December 2026: "Yes, pass it
/// on"), and the hub only passes it: it does not look into it, keeps none of it, writes none of
/// it down, and forgets an ask after a moment. What is in it is decided on the owner's computer
/// (src/real/passed.ts).
///
/// A class of its own. It knows the screens that are connected and nothing else of the hub: who
/// may read whom is decided before it is asked (Hub.ReadAgents), and asked again when the answer
/// is there (`still`).
/// </summary>
public sealed class TaskReads : IDisposable
{
    /// <summary>What one answer may weigh. A larger one is refused, never cut.</summary>
    public const int Most = 512 * 1024;
    /// <summary>How much of an answer the hub reads at all, to refuse one that is too large in words.</summary>
    public const long Room = 2L * 1024 * 1024;
    /// <summary>The asks one person may make in a minute: following four people who work takes about that.</summary>
    private const int AsksMost = 60;
    /// <summary>The asks of one person that may wait at once.</summary>
    private const int WaitingMost = 12;
    /// <summary>The asks that may wait for one person's screens at once.</summary>
    private const int WaitingForMost = 40;

    private sealed class Ask
    {
        public string Id { get; } = Secrets.NewId();
        public required string Group { get; init; }
        public required string Task { get; init; }
        public required string Reader { get; init; }
        /// <summary>The screen that asked: the answer is for that one.</summary>
        public required string Screen { get; init; }
        public required string Owner { get; init; }
        public Timer? Wait { get; set; }
    }

    private readonly Lock gate = new();
    private readonly Dictionary<string, Ask> asks = [];
    private readonly Dictionary<string, Queue<long>> asked = [];
    private readonly HubEvents events;
    private readonly Func<string, string, string, string, bool> still;
    private readonly ReadTimes times;

    /// <param name="events">The screens that are connected.</param>
    /// <param name="still">Whether a reader may still read an owner's agents on a task of a group (group, task, reader, owner): asked when the answer is there.</param>
    /// <param name="times">How long an ask waits.</param>
    public TaskReads(HubEvents events, Func<string, string, string, string, bool> still, ReadTimes? times = null)
    {
        this.events = events;
        this.still = still;
        this.times = times ?? ReadTimes.Usual;
    }

    public void Dispose()
    {
        lock (gate)
        {
            foreach (var ask in asks.Values) ask.Wait?.Dispose();
            asks.Clear();
        }
    }

    private static long Now() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    /// <summary>Whether somebody asked more often than they may in a minute. Counted here, in memory: the hub's log has no line for a read.</summary>
    private bool TooMany(string reader)
    {
        var now = Now();
        if (!asked.TryGetValue(reader, out var seen)) asked[reader] = seen = new Queue<long>();
        while (seen.Count > 0 && now - seen.Peek() > 60_000) seen.Dequeue();
        if (seen.Count >= AsksMost) return true;
        seen.Enqueue(now);
        if (asked.Count > 2000)
            foreach (var old in asked.Where(s => s.Value.Count == 0 || now - s.Value.Last() > 60_000).Select(s => s.Key).ToList()) asked.Remove(old);
        return false;
    }

    /// <summary>
    /// One screen of a reader asks for the agents an owner has on a task. Every screen of the owner
    /// is told that somebody asks (not who), and the ask waits for the first of them that answers.
    /// When no screen of the owner is connected nothing waits: the answer is "away" at once.
    /// </summary>
    public object Start(string group, string task, string reader, string? screen, string owner)
    {
        if (!Calls.IsScreen(screen)) throw new HubProblem(400, "This window cannot read");
        Ask ask;
        lock (gate)
        {
            if (!events.Here(reader, screen!)) throw new HubProblem(409, "This window is not connected to the hub. Try again in a moment");
            if (TooMany(reader)) throw new HubProblem(429, "Wait a moment before you read again");
            if (!events.Online(owner)) return new { id = "", state = "away" };
            if (asks.Values.Count(a => a.Reader == reader) >= WaitingMost || asks.Values.Count(a => a.Owner == owner) >= WaitingForMost)
                throw new HubProblem(429, "Wait a moment before you read again");
            ask = new Ask { Group = group, Task = task, Reader = reader, Screen = screen!, Owner = owner };
            asks[ask.Id] = ask;
            var id = ask.Id;
            ask.Wait = new Timer(_ => Waited(id), null, times.Wait, Timeout.InfiniteTimeSpan);
        }
        // Told after the lock was left: nothing is waited for while it is held.
        events.Send(owner, new { type = "agentsAsked", ask = ask.Id, group, task });
        return new { id = ask.Id, state = "asked" };
    }

    /// <summary>Nobody answered in time: the ask is forgotten, and the screen that asked is told so.</summary>
    private void Waited(string id)
    {
        Ask? ask;
        lock (gate)
        {
            if (!asks.Remove(id, out ask)) return;
            ask.Wait?.Dispose();
        }
        events.SendTo(ask.Reader, ask.Screen, new { type = "agentsRead", ask = id, state = "away" });
    }

    /// <summary>
    /// A screen of the owner answers an ask with the conversation as it may be read. It goes to the
    /// one screen that asked and to nobody else; the first answer is the answer. Nothing of it is
    /// kept, and nothing of it is written down.
    /// </summary>
    public void Answer(string id, string owner, JsonElement data)
    {
        const string over = "Nobody waits for that any more";
        lock (gate)
            if (!asks.TryGetValue(id, out var waiting) || waiting.Owner != owner) throw new HubProblem(404, over);
        if (data.ValueKind != JsonValueKind.Object) throw new HubProblem(400, "That is not a conversation");
        if (System.Text.Encoding.UTF8.GetByteCount(data.GetRawText()) > Most) throw new HubProblem(413, "What is passed on can have up to 512 KB");
        Ask? ask;
        lock (gate)
        {
            if (!asks.Remove(id, out ask)) throw new HubProblem(404, over);
            ask.Wait?.Dispose();
        }
        // Whoever asked may have left the task, or the group, since: then it is for nobody.
        if (!still(ask.Group, ask.Task, ask.Reader, ask.Owner)) throw new HubProblem(404, over);
        events.SendTo(ask.Reader, ask.Screen, new { type = "agentsRead", ask = id, state = "here", data = data.Clone() });
    }

    /// <summary>A screen went away: what it asked for is for nobody any more.</summary>
    public void ScreenWent(string account, string screen)
    {
        if (screen.Length == 0) return;
        lock (gate)
            foreach (var ask in asks.Values.Where(a => a.Reader == account && a.Screen == screen).ToList())
            {
                asks.Remove(ask.Id);
                ask.Wait?.Dispose();
            }
    }
}

public sealed record ReadGiven(string? Person, string? Screen);

public sealed record PassedGiven(JsonElement Data);

public sealed partial class Hub
{
    /// <summary>
    /// He asks to read the agents another person has on a task. Only somebody who is on that task
    /// (who made it, or was put on it: the people its chat is for) asks, and only for a person who
    /// has agents on it. The hub's own answer says only whether a screen of that person was asked.
    /// </summary>
    public object ReadAgents(Account me, string id, string taskId, string? person, string? screen)
    {
        lock (gate)
        {
            var group = Group(me, id);
            var task = TaskOf(group, taskId);
            if (!OnTask(task, me.Id)) throw new HubProblem(403, "Only who is on a task reads its agents");
            if (person == me.Id) throw new HubProblem(400, "Your own agents are on your own computer");
            if (person is null || !task.Agents.Any(a => a.Owner == person)) throw new HubProblem(404, "They have no agent on this task");
        }
        return reads.Start(id, taskId, me.Id, screen, person);
    }

    /// <summary>A screen of his answers an ask for his agents: what it passes goes to the screen that asked.</summary>
    public void AnswerRead(Account me, string ask, JsonElement data) => reads.Answer(ask, me.Id, data);

    /// <summary>Whether a reader is still on a task of a group, and the owner still has agents on it.</summary>
    private bool StillReads(string groupId, string taskId, string reader, string owner)
    {
        lock (gate)
        {
            return chats.TryGetValue(groupId, out var group) && group.Kind == "group" && group.Members.Contains(reader)
                && tasks.TryGetValue(taskId, out var task) && task.Group == groupId && OnTask(task, reader) && task.Agents.Any(a => a.Owner == owner);
        }
    }
}
