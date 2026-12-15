using System.Text.Json;

namespace Branchy.Hub;

/// <summary>How long a call rings, and how long a screen that went away is waited for.</summary>
public sealed record CallTimes(TimeSpan Ring, TimeSpan Grace)
{
    public static readonly CallTimes Usual = new(TimeSpan.FromSeconds(45), TimeSpan.FromSeconds(10));

    /// <summary>
    /// The usual times, unless the hub was started with others (BRANCHY_CALL_RING_MS,
    /// BRANCHY_CALL_GRACE_MS): the hub check makes them short instead of waiting 45 seconds.
    /// </summary>
    public static CallTimes FromEnvironment()
    {
        static TimeSpan? Read(string name) =>
            int.TryParse(Environment.GetEnvironmentVariable(name), out var ms) && ms is >= 100 and <= 600_000 ? TimeSpan.FromMilliseconds(ms) : null;
        return new CallTimes(Read("BRANCHY_CALL_RING_MS") ?? Usual.Ring, Read("BRANCHY_CALL_GRACE_MS") ?? Usual.Grace);
    }
}

/// <summary>
/// The calls between two people. The hub only connects: it holds who calls whom, whether it rings
/// or is on and since when, in memory and nowhere else, and passes what the two screens say to
/// each other to find one another (their signals) on without keeping or writing down a word of
/// it. Sound and picture never come here: they go straight between the two computers.
///
/// A class of its own. It knows the screens that are connected and nothing else of the hub: who
/// may call whom is decided before it is asked (Hub.StartCall).
/// </summary>
public sealed class Calls : IDisposable
{
    /// <summary>What one signal may weigh.</summary>
    public const int SignalMost = 64 * 1024;
    /// <summary>The signals one person may send in ten seconds: finding each other takes a few dozen.</summary>
    private const int SignalsMost = 150;
    /// <summary>The calls one person may start in a minute.</summary>
    private const int StartsMost = 10;

    private sealed class Call
    {
        public string Id { get; } = Secrets.NewId();
        public required string Chat { get; init; }
        public required string From { get; init; }
        public required string To { get; init; }
        /// <summary>The screen that called, and the screen that answered ("" while it rings).</summary>
        public required string FromScreen { get; init; }
        public string ToScreen { get; set; } = "";
        public bool On { get; set; }
        public long At { get; init; }
        public long Since { get; set; }
        public Timer? Ring { get; set; }
        /// <summary>Since when a person's screen is away, and what waits for it.</summary>
        public Dictionary<string, long> Away { get; } = [];
        public Dictionary<string, Timer> Waits { get; } = [];
        public Dictionary<string, Queue<long>> Signals { get; } = [];
    }

    private readonly Lock gate = new();
    private readonly Dictionary<string, Call> calls = [];
    private readonly Dictionary<string, Queue<long>> starts = [];
    private readonly HubEvents events;
    private readonly Action<string> changed;
    private readonly CallTimes times;

    /// <param name="events">The screens that are connected.</param>
    /// <param name="changed">Told when a person is in a call that is on, or no longer: the people who see them learn it.</param>
    /// <param name="times">How long it rings, how long a screen is waited for.</param>
    public Calls(HubEvents events, Action<string> changed, CallTimes? times = null)
    {
        this.events = events;
        this.changed = changed;
        this.times = times ?? CallTimes.Usual;
    }

    public void Dispose()
    {
        lock (gate)
        {
            foreach (var call in calls.Values) Quiet(call);
            calls.Clear();
        }
    }

    private static long Now() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    /// <summary>The name a screen gave itself: letters, digits, dashes, 8 to 40 of them.</summary>
    public static bool IsScreen(string? screen) =>
        screen is { Length: >= 8 and <= 40 } && screen.All(c => char.IsAsciiLetterOrDigit(c) || c is '-' or '_');

    private static string CleanScreen(string? screen) => IsScreen(screen) ? screen! : throw new HubProblem(400, "This window cannot call");

    private Call? Of(string account) => calls.Values.FirstOrDefault(c => c.From == account || c.To == account);

    private static string ScreenOf(Call call, string account) => account == call.From ? call.FromScreen : call.ToScreen;

    private static string OtherOf(Call call, string account) => account == call.From ? call.To : call.From;

    /// <summary>A call as one of its two people is told it: with their own screen in it, never the other's.</summary>
    private static object View(Call call, string viewer) => new
    {
        id = call.Id,
        chat = call.Chat,
        from = call.From,
        to = call.To,
        state = call.On ? "on" : "ringing",
        at = call.At,
        since = call.Since,
        screen = ScreenOf(call, viewer),
    };

    private void Quiet(Call call)
    {
        call.Ring?.Dispose();
        call.Ring = null;
        foreach (var wait in call.Waits.Values) wait.Dispose();
        call.Waits.Clear();
    }

    /// <summary>What is told is told after the lock was left: nothing is waited for while it is held.</summary>
    private static void Run(List<Action> after)
    {
        foreach (var tell in after) tell();
    }

    /// <summary>A call is over: both are told why and by whom, and who sees them learns that they are free again.</summary>
    private void Close(Call call, string why, string by, List<Action> after)
    {
        if (!calls.Remove(call.Id)) return;
        Quiet(call);
        var ended = new { type = "callEnded", call = call.Id, chat = call.Chat, why, by };
        after.Add(() =>
        {
            events.Send(call.From, ended);
            events.Send(call.To, ended);
            if (!call.On) return;
            changed(call.From);
            changed(call.To);
        });
    }

    /// <summary>Whether somebody did something more often than they may in a stretch of time.</summary>
    private static bool TooMany(Queue<long> seen, int most, long within)
    {
        var now = Now();
        while (seen.Count > 0 && now - seen.Peek() > within) seen.Dequeue();
        if (seen.Count >= most) return true;
        seen.Enqueue(now);
        return false;
    }

    /// <summary>Whether a person is in a call that is on.</summary>
    public bool On(string account)
    {
        lock (gate) return Of(account) is { On: true };
    }

    /// <summary>The call a person is in or that rings for them, as they are told it; nothing when there is none.</summary>
    public object? Mine(string account)
    {
        lock (gate) return Of(account) is { } call ? View(call, account) : null;
    }

    /// <summary>One person calls the other of their conversation of two. Every screen of the other rings.</summary>
    public object Start(string chat, string from, string to, string toName, string? screen)
    {
        var mine = CleanScreen(screen);
        var after = new List<Action>();
        object view;
        lock (gate)
        {
            if (!events.Here(from, mine)) throw new HubProblem(409, "This window is not connected to the hub. Try again in a moment");
            if (Of(from) is not null) throw new HubProblem(409, "You are in a call.");
            if (!events.Online(to)) throw new HubProblem(409, toName + " is offline.");
            if (Of(to) is not null) throw new HubProblem(409, toName + " is in a call.");
            if (!starts.TryGetValue(from, out var seen)) starts[from] = seen = new Queue<long>();
            if (TooMany(seen, StartsMost, 60_000)) throw new HubProblem(429, "Wait a moment before you call again");
            if (starts.Count > 2000)
                foreach (var old in starts.Where(s => s.Value.Count == 0 || Now() - s.Value.Last() > 60_000).Select(s => s.Key).ToList()) starts.Remove(old);

            var call = new Call { Chat = chat, From = from, To = to, FromScreen = mine, At = Now() };
            calls[call.Id] = call;
            var id = call.Id;
            call.Ring = new Timer(_ => Unanswered(id), null, times.Ring, Timeout.InfiniteTimeSpan);
            view = View(call, from);
            var theirs = View(call, to);
            after.Add(() =>
            {
                events.Send(to, new { type = "call", call = theirs });
                events.Send(from, new { type = "call", call = view });
            });
        }
        Run(after);
        return view;
    }

    private void Unanswered(string id)
    {
        var after = new List<Action>();
        lock (gate)
            if (calls.TryGetValue(id, out var call) && !call.On) Close(call, "unanswered", "", after);
        Run(after);
    }

    /// <summary>One screen of the one who is called takes the call; the others stop ringing.</summary>
    public object Answer(string id, string account, string? screen)
    {
        var mine = CleanScreen(screen);
        var after = new List<Action>();
        object view;
        lock (gate)
        {
            if (!calls.TryGetValue(id, out var call) || call.To != account) throw new HubProblem(404, "That call is over");
            if (call.On) throw new HubProblem(409, "The call was answered on another screen");
            if (!events.Here(account, mine)) throw new HubProblem(409, "This window is not connected to the hub. Try again in a moment");
            call.On = true;
            call.ToScreen = mine;
            call.Since = Now();
            // The ring ends, and whoever of the two was waited for while it rang is not waited for by that clock any more.
            Quiet(call);
            call.Away.Clear();
            view = View(call, account);
            var theirs = View(call, call.From);
            after.Add(() =>
            {
                events.Send(call.From, new { type = "call", call = theirs });
                events.Send(call.To, new { type = "call", call = view });
                changed(call.From);
                changed(call.To);
            });
            // The screen that called may have gone while it rang.
            if (!events.Here(call.From, call.FromScreen)) Wait(call, call.From);
        }
        Run(after);
        return view;
    }

    /// <summary>The one who is called says no: it stops ringing on every screen of theirs.</summary>
    public void Decline(string id, string account)
    {
        var after = new List<Action>();
        lock (gate)
        {
            if (!calls.TryGetValue(id, out var call) || call.To != account) throw new HubProblem(404, "That call is over");
            if (call.On) throw new HubProblem(409, "The call was answered on another screen");
            Close(call, "declined", account, after);
        }
        Run(after);
    }

    /// <summary>
    /// Either of the two ends it. `why` may say that the two computers did not find each other
    /// ("failed") or lost each other ("lost"); anything else is an ordinary end.
    /// </summary>
    public void End(string id, string account, string? why)
    {
        var after = new List<Action>();
        lock (gate)
        {
            if (!calls.TryGetValue(id, out var call) || (call.From != account && call.To != account)) throw new HubProblem(404, "That call is over");
            // Ending a call that rings for him is saying no to it.
            var word = !call.On && account == call.To ? "declined" : why is "failed" or "lost" && call.On ? why : "ended";
            Close(call, word, account, after);
        }
        Run(after);
    }

    /// <summary>
    /// What one screen says to the other to find it (an offer, an answer, a way to reach it). It
    /// goes to the screen of the other person that is in the call and to nobody else; nothing of it
    /// is kept, and nothing of it is written down.
    /// </summary>
    public void Signal(string id, string account, string? screen, JsonElement data)
    {
        var after = new List<Action>();
        lock (gate)
        {
            if (!calls.TryGetValue(id, out var call) || (call.From != account && call.To != account)) throw new HubProblem(404, "That call is over");
            if (!call.On) throw new HubProblem(409, "The call was not answered yet");
            if (ScreenOf(call, account) != screen) throw new HubProblem(403, "This window is not in the call");
            if (data.ValueKind != JsonValueKind.Object) throw new HubProblem(400, "That is not a signal");
            if (System.Text.Encoding.UTF8.GetByteCount(data.GetRawText()) > SignalMost) throw new HubProblem(413, "A signal can have up to 64 KB");
            if (!call.Signals.TryGetValue(account, out var seen)) call.Signals[account] = seen = new Queue<long>();
            if (TooMany(seen, SignalsMost, 10_000)) throw new HubProblem(429, "Too many signals. Wait a moment");
            var other = OtherOf(call, account);
            var theirs = ScreenOf(call, other);
            var passed = new { type = "callSignal", call = call.Id, screen = theirs, data = data.Clone() };
            after.Add(() => events.SendTo(other, theirs, passed));
        }
        Run(after);
    }

    /// <summary>
    /// A screen went away. When it is the one a person is in the call with (or, while it rings, the
    /// last one that could ring), it is waited for a moment: a screen that lost the hub for a few
    /// seconds comes back and the call goes on.
    /// </summary>
    public void ScreenWent(string account, string screen)
    {
        lock (gate)
        {
            if (Of(account) is not { } call) return;
            if (Back(call, account) || (Rings(call, account) ? false : ScreenOf(call, account) != screen)) return;
            Wait(call, account);
        }
    }

    private static bool Rings(Call call, string account) => !call.On && account == call.To;

    /// <summary>Whether a person is there for the call: the screen they are in it with, or, while it rings for them, any screen.</summary>
    private bool Back(Call call, string account) => Rings(call, account) ? events.Online(account) : events.Here(account, ScreenOf(call, account));

    private void Wait(Call call, string account)
    {
        call.Away[account] = Now();
        Again(call, account, times.Grace);
    }

    private void Again(Call call, string account, TimeSpan after)
    {
        if (call.Waits.Remove(account, out var old)) old.Dispose();
        var id = call.Id;
        call.Waits[account] = new Timer(_ => Waited(id, account), null, after, Timeout.InfiniteTimeSpan);
    }

    private void Waited(string id, string account)
    {
        var after = new List<Action>();
        lock (gate)
        {
            if (!calls.TryGetValue(id, out var call) || !call.Away.TryGetValue(account, out var since)) return;
            if (Back(call, account))
            {
                call.Away.Remove(account);
                return;
            }
            var left = times.Grace.TotalMilliseconds - (Now() - since);
            if (left > 20)
            {
                Again(call, account, TimeSpan.FromMilliseconds(left));
                return;
            }
            // Nobody was there to hear it ring: for the one who called, it was not answered.
            Close(call, Rings(call, account) ? "unanswered" : "left", account, after);
        }
        Run(after);
    }

    /// <summary>A sign-in ended. The call of a screen that was signed in with it ends at once.</summary>
    public void SignedOut(string account, IReadOnlyCollection<string> screens)
    {
        var after = new List<Action>();
        lock (gate)
        {
            // While it rings for him, another sign-in of his may still answer; when none is left, the wait above sees to it.
            if (Of(account) is not { } call || Rings(call, account) || !screens.Contains(ScreenOf(call, account))) return;
            Close(call, "ended", account, after);
        }
        Run(after);
    }

    /// <summary>The conversation a call belongs to is gone (an account was deleted, the person was taken off the list).</summary>
    public void ChatGone(string chat)
    {
        var after = new List<Action>();
        lock (gate)
            foreach (var call in calls.Values.Where(c => c.Chat == chat).ToList()) Close(call, "ended", "", after);
        Run(after);
    }
}

public sealed record CallGiven(string? Chat, string? Screen);

public sealed record ScreenGiven(string? Screen);

public sealed record SignalGiven(string? Screen, JsonElement Data);

public sealed record WhyGiven(string? Why);

public sealed partial class Hub
{
    /// <summary>
    /// He calls the other person of a conversation of two. Not a circle, not a group; and only
    /// somebody who shows as online, so calling tells nothing about a person who chose "Offline".
    /// </summary>
    public object StartCall(Account me, string? chatId, string? screen)
    {
        Account other;
        lock (gate)
        {
            var chat = Mine(me, chatId ?? "");
            if (chat.Kind != "direct") throw new HubProblem(400, "A call is between two people");
            if (chat.Members.FirstOrDefault(m => m != me.Id) is not { } id || !accounts.TryGetValue(id, out other!)) throw new HubProblem(404, "That conversation is gone");
            if (other.Status == "Offline") throw new HubProblem(409, other.Name + " is offline.");
        }
        var call = calls.Start(chatId!, me.Id, other.Id, other.Name, screen);
        lock (gate)
        {
            // As a message does: a call brings the conversation back on the list of whoever took it off.
            if (chats.TryGetValue(chatId!, out var chat) && chat.Hidden.Remove(other.Id))
            {
                Save(chat);
                TellState([other.Id]);
            }
        }
        return call;
    }

    public object AnswerCall(Account me, string id, string? screen) => calls.Answer(id, me.Id, screen);

    public void DeclineCall(Account me, string id) => calls.Decline(id, me.Id);

    public void EndCall(Account me, string id, string? why) => calls.End(id, me.Id, why);

    public void SignalCall(Account me, string id, string? screen, JsonElement data) => calls.Signal(id, me.Id, screen, data);

    /// <summary>A screen of a person left. With their last one, the people they know see them offline.</summary>
    public void ScreenLeft(string account, string screen, bool last)
    {
        if (last) Presence(account);
        calls.ScreenWent(account, screen);
        reads.ScreenWent(account, screen);
    }
}
