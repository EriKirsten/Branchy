using System.Collections.Concurrent;
using System.Runtime.Versioning;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Branchy.Service;

public sealed record NewConversation(string? Tool, string? Model, string? Account, string? Effort, string? Mode, string? Folder, string? Title, string? Group = null, string? GroupTask = null, string? GroupAs = null, string? Brief = null, bool? Leads = null, MayUse[]? May = null, bool? MayAsk = null, string? Owner = null);

/// <summary>The account that takes what was made before conversations knew their account.</summary>
public sealed record TakeOld(string? Owner);

public sealed record ChangeConversation(string? Title, bool? Pinned, string? Model, string? Account, string? Effort, string? Mode, string? Folder, string[]? Reads, bool? OffTask = null, bool? Resume = null, bool? Waits = null, string? Cut = null, string? Under = null);

/// <summary>His answer to a lead that asked to add an agent, or his answer to a question of a lead.</summary>
public sealed record LeadAnswer(string Item, bool Allow = false, string? Text = null);

/// <param name="Queue">Keep it for when the agent finishes, instead of giving it to the agent now.</param>
public sealed record NewMessage(string Text, string[]? Files, bool Queue = false);

/// <param name="Always">Allow the same thing in this conversation from now on without asking.</param>
public sealed record AskAnswer(string Ask, bool Allow, bool Always = false);

/// <summary>
/// Runs the conversations: his message starts a turn of the agent, the turn is read line by line into
/// steps and text, a wish for a go-ahead waits for him, and every change is kept and told to the screens.
/// </summary>
[SupportedOSPlatform("windows")]
public sealed partial class Engine(Store store, Events events, Catalogue catalogue, WslHost wsl, ServiceOptions options, Machine machine, Skills skills)
{
    private sealed class Running
    {
        public required IAgentRun Run;
        /// <summary>The turn it writes into now. A message of his that it reads in the middle ends that one and begins the next.</summary>
        public required Item Turn;
        /// <summary>Whether the turn is over and how it ended: every rule about that is in there.</summary>
        public readonly TurnLife Life = new();
        public readonly CancellationTokenSource Stop = new();
        public readonly Dictionary<string, (string Request, JsonElement Input)> Asks = [];
        public bool Stopped;
        /// <summary>Messages it was given while it worked and has not read yet: the id each was given with, and its row among the kept ones.</summary>
        public readonly Dictionary<string, string> Given = [];
        /// <summary>Messages he took back from it. Should it have read one all the same, the message is shown where it read it.</summary>
        public readonly Dictionary<string, Queued> Withdrawn = [];
    }

    private readonly ConcurrentDictionary<string, Running> _running = new();

    /// <summary>How many turns run this moment.</summary>
    public int Working => _running.Count;
    /// <summary>A conversation whose turn is being stopped to give its agent a queued message at once: the message it goes on with.</summary>
    private readonly ConcurrentDictionary<string, string> _next = new();
    private readonly object _lock = new();

    private static long Now => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
    private static string NewId() => Guid.NewGuid().ToString("n")[..12];

    public IReadOnlyList<Conversation> All() => store.Conversations();

    /// <summary>The agents he has on one task, in the order they came, each with the first message it got there (his, or its lead's): what a kit made from that task is built of (Kits.cs). Nothing when he has none there.</summary>
    public List<TaskAgent>? AgentsOn(string group, string task, string owner = "")
    {
        lock (_lock)
        {
            // With an account named: that account's agents there, and nobody else's.
            var on = store.Conversations().Where(c => c.Group == group && c.GroupTask == task && c.Tool != "shell" && (owner.Length == 0 || c.Owner == owner)).OrderBy(c => c.CreatedAt).Take(Kits.AgentsMost).ToList();
            if (on.Count == 0 || task.Length == 0) return null;
            return [.. on.Select(c => new TaskAgent(c.Model, c.Account, c.Effort, c.Leads, store.Items(c.Id).FirstOrDefault(i => i.Kind == "me" && i.Text.Trim().Length > 0)?.Text.Trim() ?? ""))];
        }
    }

    /// <summary>
    /// The conversations made before conversations knew their account become this account's. The screens ask
    /// for it and decide who may (src/real/owned.ts): the node does not know who the person of this computer is.
    /// </summary>
    public int TakeOld(string? owner)
    {
        if (HubId(owner) is not { Length: > 0 } account) return 0;
        lock (_lock)
        {
            var old = store.Conversations().Where(c => c.Owner.Length == 0).ToList();
            foreach (var conversation in old)
            {
                conversation.Owner = account;
                store.Save(conversation);
                Tell(conversation);
            }
            return old.Count;
        }
    }

    /// <summary>After a start nothing can still be running: what was working when the service stopped is marked stopped.</summary>
    public void Recover()
    {
        // An agent on a task from before conversations knew their account is the account's that put it there.
        foreach (var conversation in store.Conversations().Where(c => c.Owner.Length == 0 && c.GroupAs.Length > 0))
        {
            conversation.Owner = conversation.GroupAs;
            store.Save(conversation);
        }
        // What an agent was given and had not read waits as any kept message: no agent has it any more.
        foreach (var conversation in store.Conversations().Where(c => c.Queue.Any(q => q.Given)))
        {
            conversation.Queue = [.. conversation.Queue.Select(q => q with { Given = false })];
            store.Save(conversation);
        }
        foreach (var conversation in store.Conversations().Where(c => c.State is "working" or "approve"))
        {
            foreach (var item in store.Items(conversation.Id).Where(i => i.Kind == "turn" && i.State == "working"))
            {
                item.State = "stopped";
                item.EndedAt = Now;
                foreach (var step in item.Steps) step.Done = true;
                store.Save(conversation.Id, item);
            }
            foreach (var item in store.Items(conversation.Id).Where(i => i.Kind == "ask" && i.Answer == "waiting"))
            {
                item.Answer = "denied";
                store.Save(conversation.Id, item);
            }
            conversation.State = "stopped";
            conversation.Word = conversation.Step = conversation.Face = "";
            conversation.WorkingSince = 0;
            conversation.Cut = "work";
            store.Save(conversation);
        }
        // One that waits for a used-up subscription and goes on by itself: the wait goes on where its time is still
        // ahead. Where the time passed while Branchy was closed, it does not start by itself now: he is asked.
        foreach (var conversation in store.Conversations().Where(c => c is { State: "limit", LimitUntil: > 0 }))
        {
            if (!Resumes(conversation)) continue;
            if (conversation.LimitUntil > Now)
            {
                ResumeLater(conversation.Id, conversation.LimitUntil);
                continue;
            }
            conversation.State = "stopped";
            conversation.LimitUntil = 0;
            conversation.Waits = false;
            conversation.Cut = "wait";
            store.Save(conversation);
        }
    }

    public Conversation Create(NewConversation request)
    {
        // An agent on a task is the conversation of the account that put it there; any other is the account's that made it.
        var owner = HubId(request.Group).Length > 0 && HubId(request.GroupTask).Length > 0 && HubId(request.GroupAs) is { Length: > 0 } onTask ? onTask : HubId(request.Owner);
        // It works on a subscription of that account, never on another account's.
        var subscriptions = catalogue.For(owner);
        var subscription = subscriptions.FirstOrDefault(s => s.Id == request.Account)
            ?? subscriptions.FirstOrDefault(s => s.Tool == (request.Tool ?? "") && s.Models.Any(m => m.Name == request.Model))
            ?? subscriptions.FirstOrDefault(s => s.Models.Any(m => m.Name == request.Model));
        var tool = request.Tool is { Length: > 0 } asked ? asked : subscription?.Tool ?? "shell";
        var conversation = new Conversation
        {
            Id = NewId(),
            Title = request.Title is { Length: > 0 } title ? title : tool == "shell" ? "bash" : "New conversation",
            Tool = tool,
            Model = request.Model ?? "",
            Account = subscription?.Id ?? "",
            Effort = request.Effort is { Length: > 0 } effort ? effort : "High",
            Mode = request.Mode is { Length: > 0 } mode ? mode : "Manual",
            Owner = HubId(request.Owner),
            CreatedAt = Now,
            UpdatedAt = Now,
        };
        conversation.Folder = request.Folder is { Length: > 0 } folder ? wsl.Kept(folder) : "~/Branchy/" + conversation.Id;
        if (HubId(request.Group) is { Length: > 0 } group && HubId(request.GroupTask) is { Length: > 0 } task && HubId(request.GroupAs) is { Length: > 0 } by)
        {
            conversation.Group = group;
            conversation.GroupTask = task;
            conversation.GroupAs = by;
            // An agent on a task is the conversation of the account that put it there.
            conversation.Owner = by;
            conversation.Brief = CleanBrief(request.Brief);
            // A lead is an agent on a task, set up before its first message: which models it may bring in, and whether it asks first.
            if (request.Leads == true && tool != "shell")
            {
                conversation.Leads = true;
                conversation.MayAsk = request.MayAsk != false;
                conversation.May = [.. (request.May ?? []).Where(m => m is { Model.Length: > 0, Account.Length: > 0 } && subscriptions.Any(s => s.Id == m.Account && s.Models.Any(x => x.Name == m.Model)))
                    .DistinctBy(m => m.Model).Take(24)];
            }
        }
        store.Save(conversation);
        Tell(conversation);
        return conversation;
    }

    /// <summary>An id as a hub makes it: small letters and digits. Anything else is none.</summary>
    private static string HubId(string? id) => id is { Length: > 0 and <= 40 } && id.All(c => c is >= 'a' and <= 'z' or >= '0' and <= '9') ? id : "";

    private static string CleanBrief(string? brief)
    {
        var clean = new string([.. (brief ?? "").Replace("\r\n", "\n").Where(c => c == '\n' || !char.IsControl(c))]).Trim();
        return clean.Length > 2200 ? clean[..2200] : clean;
    }

    public Conversation? Change(string id, ChangeConversation change)
    {
        lock (_lock)
        {
            var conversation = store.Conversation(id);
            if (conversation is null) return null;
            var goOn = false;
            if (change.Title is { } title && title.Trim().Length > 0) conversation.Title = title.Trim()[..Math.Min(80, title.Trim().Length)];
            if (change.Pinned is { } pinned) conversation.Pinned = pinned;
            if (change.Effort is { Length: > 0 } effort) conversation.Effort = effort;
            if (change.Mode is { Length: > 0 } mode) conversation.Mode = mode;
            if (change.Reads is { } reads)
            {
                // Only his other conversations with an agent; what it no longer reads goes from its folder.
                var next = CleanReads(id, reads);
                DropReads(conversation, conversation.Reads.Except(next));
                conversation.Reads = next;
                conversation.ReadsTold.RemoveAll(r => !next.Contains(r));
            }
            // The task is gone, or he is no longer on it: the conversation stays, as one of his own.
            if (change.OffTask == true)
            {
                // A lead that leaves lets its agents go; an agent that leaves is no longer under its lead.
                if (conversation.Leads) Release(id);
                Move(conversation, "");
                // What it read of the task's other conversations it reads no longer: off the task it has what
                // he connects to it from then on, nothing else.
                var task = conversation.GroupTask;
                var by = conversation.GroupAs;
                var theirs = task.Length == 0 ? [] : conversation.Reads.Where(r => store.Conversation(r) is { } other && other.GroupTask == task && other.GroupAs == by).ToList();
                DropReads(conversation, Mates(conversation).Select(m => m.Id));
                if (theirs.Count > 0)
                {
                    DropReads(conversation, theirs);
                    conversation.Reads.RemoveAll(theirs.Contains);
                    conversation.ReadsTold.RemoveAll(theirs.Contains);
                }
                conversation.Leads = false;
                conversation.May = [];
                conversation.Notes = [];
                conversation.Group = conversation.GroupTask = conversation.GroupAs = conversation.Brief = "";
            }
            else if (change.Under is { } under) Move(conversation, under);
            // For this conversation alone: whether it goes on by itself when the tokens are back, and that he chose to wait.
            var resumeLater = false;
            if (change.Resume is { } resume)
            {
                conversation.Resume = resume;
                resumeLater = resume && conversation is { State: "limit", LimitUntil: > 0 };
            }
            if (change.Waits is { } waits) conversation.Waits = waits && conversation.State == "limit";
            // He was asked whether it goes on after Branchy was closed under it, and said it stays stopped.
            if (change.Cut is not null) conversation.Cut = "";
            if (change.Folder is { Length: > 0 } folder)
            {
                conversation.Folder = wsl.Kept(folder);
                // The tool's record of the conversation belongs to the folder it was made in.
                conversation.Sessions.Clear();
            }
            if (change.Model is { Length: > 0 } model)
            {
                var subscriptions = catalogue.For(conversation.Owner);
                var subscription = subscriptions.FirstOrDefault(s => s.Id == change.Account && s.Models.Any(m => m.Name == model))
                    ?? subscriptions.FirstOrDefault(s => s.Id == conversation.Account && s.Models.Any(m => m.Name == model))
                    ?? subscriptions.FirstOrDefault(s => s.Models.Any(m => m.Name == model));
                if (subscription is not null)
                {
                    conversation.Model = model;
                    conversation.Account = subscription.Id;
                    conversation.Tool = subscription.Tool;
                    if (conversation.State == "limit") { conversation.State = "stopped"; goOn = true; }
                }
            }
            conversation.UpdatedAt = Now;
            store.Save(conversation);
            Tell(conversation);
            if (goOn && !_running.ContainsKey(id)) StartTurn(conversation, new Told { Words = Told.GoOn });
            else if (resumeLater) ResumeLater(id, conversation.LimitUntil);
            return conversation;
        }
    }

    public bool Delete(string id)
    {
        if (_running.TryRemove(id, out var running)) { running.Stopped = true; running.Stop.Cancel(); _ = running.Run.DisposeAsync(); }
        if (store.Conversation(id) is not { } gone) return false;
        lock (_lock)
        {
            // Its lead is told that it is gone; the agents of a lead that goes stand on their own.
            Move(gone, "");
            if (gone.Leads) Release(id);
        }
        store.Delete(id);
        events.Send(new { type = "removed", id });
        Deleted?.Invoke(id);
        // Whatever read it reads it no longer.
        lock (_lock)
        {
            foreach (var reader in store.Conversations().Where(c => c.Reads.Contains(id)))
            {
                DropReads(reader, [id]);
                reader.Reads.Remove(id);
                reader.ReadsTold.Remove(id);
                store.Save(reader);
                Tell(reader);
            }
        }
        return true;
    }

    /// <summary>He opened it: an answer he had not seen is seen now.</summary>
    public void Seen(string id)
    {
        lock (_lock)
        {
            var conversation = store.Conversation(id);
            if (conversation is null || conversation.State != "replied") return;
            conversation.State = "rest";
            store.Save(conversation);
            Tell(conversation);
        }
    }

    private Item Add(Conversation conversation, Item item)
    {
        item.Id = NewId();
        item.Seq = conversation.NextSeq++;
        item.At = Now;
        store.Save(conversation.Id, item);
        store.Save(conversation);
        events.Send(new { type = "item", conversation = conversation.Id, item });
        return item;
    }

    private void Tell(Conversation conversation) => events.Send(new { type = "conversation", conversation });

    /// <summary>His message as it is kept. A conversation he connected since his last message stands on it, as something he added.</summary>
    private Item Mine(Conversation conversation, string text, string[] files, string by = "")
    {
        var fresh = ReadBy(conversation).Where(r => !conversation.ReadsTold.Contains(r.Id)).ToList();
        conversation.ReadsTold.AddRange(fresh.Select(r => r.Id));
        var item = Add(conversation, new Item { Kind = "me", Text = text, Files = files, By = by, Reads = [.. fresh.Select(r => new ReadMark(r.Id, r.Title, r.Model))] });
        if (fresh.Count > 0) Tell(conversation);
        if (files.Length > 0) Filed?.Invoke(conversation.Id);
        return item;
    }

    private void Tell(string conversation, Item item) => events.Send(new { type = "item", conversation, item });

    /// <summary>A message from him, or (by) a job from the lead an agent works under. Returns what went wrong in words for him, or null.</summary>
    public string? Send(string id, NewMessage message, string by = "")
    {
        var text = (message.Text ?? "").Trim();
        var files = message.Files ?? [];
        if (text.Length == 0 && files.Length == 0) return "The message is empty.";
        lock (_lock)
        {
            var conversation = store.Conversation(id);
            if (conversation is null) return "That conversation is gone.";
            if (conversation.Tool == "shell") return "A plain shell is written to in its terminal.";
            if (catalogue.MakerOf(conversation.Tool) is not { Answers: true })
                return (catalogue.MakerOf(conversation.Tool)?.Name ?? conversation.Tool) + " does not answer here yet. It works in the Terminal view.";
            // A subscription is one account's. A conversation from before that was kept can stand on another account's: it says so and starts nothing.
            if (catalogue.Subscription(conversation.Account) is { } runsOn && !Catalogue.Usable(runsOn, conversation.Owner))
                return "This conversation's subscription belongs to another account on this computer. Choose a model of your own.";

            // He wrote to a lead: it may take turns of its own again, and a question of it is answered by this.
            if (by.Length == 0 && conversation.Leads)
            {
                conversation.Rounds = 0;
                Answered(conversation);
            }

            if (_running.TryGetValue(id, out var running))
            {
                // A job from its lead always waits for the end of the turn that runs.
                if (message.Queue || by.Length > 0 || !running.Run.TakesMessages || !running.Life.TakesWords)
                {
                    conversation.Queue.Add(new Queued(NewId(), text, files, By: by));
                    store.Save(conversation);
                    Tell(conversation);
                    return null;
                }
                // The agent hears him while it works: it reads the message after the step it is at. Until it
                // says that it has, the message waits above the box; then it stands where it was read.
                var given = new Queued(NewId(), text, files, Given: true);
                conversation.Queue.Add(given);
                store.Save(conversation);
                Tell(conversation);
                var handle = Guid.NewGuid().ToString();
                running.Given[handle] = given.Id;
                _ = running.Run.Say(new Told { Words = text, Files = files, Skills = skills.Of(text, conversation.Owner) }.Text(), handle);
                return null;
            }

            if (conversation.Title == "New conversation") conversation.Title = TitleFrom(text);
            Mine(conversation, text, files, by);
            // A skill of his that the message begins with goes to the agent after his words.
            // Only a message of his own makes the turn one that keeps a skill: a job from a lead never does.
            StartTurn(conversation, by.Length > 0 ? new Told { By = by, Words = text } : new Told { Words = text, Files = files, Skills = skills.Of(text, conversation.Owner) }, makesSkill: by.Length == 0 && Skills.AsksToMake(text));
            return null;
        }
    }

    /// <summary>
    /// Takes a waiting message out; with sendNow it goes to the agent at once: the turn that runs is
    /// stopped, and the agent goes on with this message. That is the same for every tool. A message
    /// the agent was given already is taken back from it first.
    /// </summary>
    public void TakeQueued(string id, string queued, bool sendNow)
    {
        Queued? found;
        var stopFirst = false;
        lock (_lock)
        {
            var conversation = store.Conversation(id);
            found = conversation?.Queue.FirstOrDefault(q => q.Id == queued);
            if (conversation is null || found is null) return;
            _running.TryGetValue(id, out var running);
            if (running is not null && running.Given.FirstOrDefault(g => g.Value == found.Id) is { Key: { } handle })
            {
                running.Given.Remove(handle);
                running.Withdrawn[handle] = found;
                _ = running.Run.Unsay(handle);
            }
            stopFirst = sendNow && running is not null;
            if (stopFirst) _next[id] = found.Id;
            else
            {
                conversation.Queue.Remove(found);
                store.Save(conversation);
                Tell(conversation);
            }
        }
        if (stopFirst)
        {
            // The turn ended this moment by itself: the message goes the ordinary way.
            if (!StopOne(id) && _next.TryRemove(id, out _)) TakeQueued(id, queued, true);
            return;
        }
        if (sendNow) Send(id, new NewMessage(found.Text, found.Files), found.By);
    }

    private static string TitleFrom(string text)
    {
        var line = text.Split('\n')[0].Trim();
        if (line.StartsWith('/')) return "New conversation";
        return line.Length > 48 ? line[..48].TrimEnd() + "…" : line.Length > 0 ? line : "New conversation";
    }

    /// <summary>What was said before the message that is being sent, by both sides: for an agent that has no record of this conversation of its own.</summary>
    private List<Earlier> EarlierIn(Conversation conversation)
    {
        var items = store.Items(conversation.Id).Where(i => i.Kind is "me" or "turn" && i.Text.Trim().Length > 0).ToList();
        return [.. items.Take(Math.Max(0, items.Count - 1)).TakeLast(40).Select(i => new Earlier(i.Kind == "me", i.By, i.Text.Trim()))];
    }

    /// <summary>Told when a turn has ended, with the subscription it ran on: how full that one is may have changed.</summary>
    public event Action<string>? Ended;

    /// <summary>Told when a conversation may have a file more, with its id: he gave it one with a message, or a turn of it ended.</summary>
    public event Action<string>? Filed;

    /// <summary>Told when a conversation is gone, with its id: what is kept about it elsewhere goes with it (its studio).</summary>
    public event Action<string>? Deleted;

    /// <summary>
    /// A turn begins. Who starts it hands over the words (his, a job, or Branchy's in his place); the rest
    /// of what the agent is told is gathered here, piece by piece, and written by <see cref="Told"/>.
    /// </summary>
    private void StartTurn(Conversation conversation, Told told, bool makesSkill = false)
    {
        var subscription = catalogue.Subscription(conversation.Account);
        var sessionKey = conversation.Account + "|" + conversation.Folder;
        var session = conversation.Sessions.GetValueOrDefault(sessionKey, "");
        // A lead is told what its agents reported before his words, and the turn says whose result it got.
        var notes = TakeNotes(conversation);
        var turn = Add(conversation, new Item { Kind = "turn", Model = conversation.Model, State = "working", Steps = notes.Steps, MakesSkill = makesSkill });
        conversation.State = "working";
        conversation.Word = "Thinking…";
        conversation.Face = "think";
        conversation.Step = "";
        conversation.WorkingSince = Now;
        conversation.LimitUntil = 0;
        conversation.Waits = false;
        conversation.Cut = "";
        conversation.UpdatedAt = Now;
        store.Save(conversation);
        Tell(conversation);

        IAgentRun run;
        try
        {
            var tool = AgentTools.Of(conversation.Tool);
            // What it may read of his other conversations is written into its folder; a model without a folder is given the text.
            var (reads, mates) = tool.ReadsFiles ? WriteReads(conversation) : ([], []);
            told = told with
            {
                // What a tool must be told with every message (Codex: to keep its list of steps).
                Before = tool.Before,
                Fresh = session.Length == 0,
                Task = conversation.Brief,
                Earlier = EarlierIn(conversation),
                Notes = notes.Notes,
                Reads = reads,
                Mates = mates,
                ReadHere = tool.ReadsFiles ? [] : ReadsHere(conversation),
                // A lead is told how it leads with every turn: whom it has, whom it may bring in.
                Lead = Leading(conversation),
            };
            var start = new TurnStart(conversation.Tool, subscription?.Home ?? "", "", catalogue.ModelId(conversation.Tool, conversation.Model), conversation.Effort, conversation.Mode, session, told);
            run = tool.Start(start, new ToolSeat(wsl, conversation.Folder));
        }
        catch (Exception e) when (e is ArgumentException or InvalidOperationException or IOException or UnauthorizedAccessException or System.ComponentModel.Win32Exception)
        {
            Finish(conversation.Id, turn, "failed", e.Message, null);
            return;
        }
        var running = new Running { Run = run, Turn = turn };
        _running[conversation.Id] = running;
        Awake();
        _ = Task.Run(() => Follow(conversation.Id, sessionKey, running));
    }

    private async Task Follow(string id, string sessionKey, Running running)
    {
        // A list of steps the agent began in its turn before this one and did not finish goes on in this one.
        var before = store.Items(id).LastOrDefault(i => i.Kind == "turn" && i.Id != running.Turn.Id);
        var life = running.Life;
        var reader = new TurnReader(running.Turn, life, before is { Plan.Count: > 0 } && before.Plan.Any(p => p.State != "done") ? before.Plan : null);
        var tool = AgentTools.Of(store.Conversation(id)?.Tool ?? ClaudeCode.Maker.Tool);
        var broke = "";
        var lines = 0;
        long toldAt = 0;
        long tokens = 0;
        (long ResetsAt, bool UsedUp)? limit = null;
        try
        {
            await foreach (var text in running.Run.Lines(running.Stop.Token))
            {
                JsonDocument document;
                try { document = JsonDocument.Parse(text); }
                catch (JsonException) { continue; }
                using (document)
                {
                    var note = tool.Read(reader, document.RootElement);
                    var mark = Interlocked.Increment(ref lines);
                    if (note.Session is { } session) lock (_lock) { if (store.Conversation(id) is { } c) { c.Sessions[sessionKey] = session; store.Save(c); } }
                    if (note.Limit is { } l) { limit = l; TellLimit(id, l, note.Used, note.Windows); }
                    if (note.Ask is { } ask) Ask(id, running, ask.Id, ask.Tool, ask.What, ask.Input.Clone());
                    // It read a message he gave it while it worked: what follows is a turn after that message.
                    if (note.Took is { } read && Taken(id, running, reader, read))
                    {
                        life.Took();
                        Progress(id, running, reader);
                    }
                    // Whether the turn is over with this line, the turn's life says (TurnLife.cs). It is asked
                    // under the lock a message of his is taken under: one he sends in this moment either still
                    // counts as waiting to be read, or waits for the next turn.
                    Next next;
                    lock (_lock)
                    {
                        next = life.After(note.Error, running.Stopped, running.Given.Count);
                        if (next.Over) running.Run.Done();
                    }
                    // The tool may wait for words that will not come: after this silence it is told so, and ends
                    // by itself when it has nothing left to do.
                    if (next.Quiet > 0)
                        _ = Task.Delay(TimeSpan.FromSeconds(next.Quiet)).ContinueWith(_ =>
                        {
                            if (Volatile.Read(ref lines) != mark) return;
                            life.Told();
                            running.Run.CloseInput();
                        }, TaskScheduler.Default);
                    if (note.Tokens is { } took) tokens += took;
                    if (note.Changed)
                    {
                        // Text arrives in small pieces; the screens hear of it a few times a second, of a new step at once.
                        var now = Now;
                        if (now - toldAt > 120 || next.Closing) { toldAt = now; Progress(id, running, reader); }
                    }
                }
            }
        }
        catch (OperationCanceledException)
        {
            // He pressed Stop, or the conversation was deleted.
        }
        catch (Exception e)
        {
            // Whatever broke while the tool was read (its line, the disk, the store) ends the turn with its words.
            // Caught by kind before, another kind ended this task unseen and the conversation stayed "working".
            broke = e.Message;
        }

        life.Told();
        _running.TryRemove(new KeyValuePair<string, Running>(id, running));
        Awake();
        var (state, error) = life.Ended(running.Stopped, broke, running.Run.Errors,
            running.Turn.Text.Trim().Length == 0 && running.Turn.Steps.Count == 0 && running.Turn.Plan.Count == 0);
        await running.Run.DisposeAsync();
        Finish(id, running.Turn, state, error, limit, tokens);
    }

    /// <summary>
    /// The agent read a message he gave it while it worked. What it said and did until then is a turn
    /// of its own, his message stands after it, and what follows is written into a new turn: the
    /// conversation reads in the order things happened. False when the message is not one of his
    /// that waits (the tool also says other things again).
    /// </summary>
    private bool Taken(string id, Running running, TurnReader reader, string handle)
    {
        lock (_lock)
        {
            var conversation = store.Conversation(id);
            if (conversation is null) return false;
            Queued? message;
            if (running.Given.Remove(handle, out var row)) message = conversation.Queue.FirstOrDefault(q => q.Id == row);
            else running.Withdrawn.Remove(handle, out message);
            if (message is null) return false;
            conversation.Queue.RemoveAll(q => q.Id == message.Id);
            // It was to be handed over after a stop: it has been read now.
            if (_next.TryGetValue(id, out var wanted) && wanted == message.Id) _next.TryRemove(id, out _);

            var before = running.Turn;
            if (before.Text.Trim().Length == 0 && before.Steps.Count == 0)
            {
                // Nothing was said or done since the message before this one: the turn that runs stands after both.
                store.Drop(id, before.Seq);
                Mine(conversation, message.Text, message.Files);
                before.MakesSkill |= Skills.AsksToMake(message.Text);
                before.Seq = conversation.NextSeq++;
                before.At = Now;
                store.Save(id, before);
                store.Save(conversation);
                Tell(id, before);
                Tell(conversation);
                return true;
            }

            before.State = "done";
            before.EndedAt = Now;
            foreach (var step in before.Steps) step.Done = true;
            store.Save(id, before);
            Tell(id, before);
            conversation.WorkedMs += Math.Max(0, before.EndedAt - before.At);
            Mine(conversation, message.Text, message.Files);
            var next = Add(conversation, new Item { Kind = "turn", Model = before.Model, State = "working", MakesSkill = before.MakesSkill || Skills.AsksToMake(message.Text) });
            reader.GoOn(next);
            running.Turn = next;
            store.Save(id, next);
            Tell(conversation);
            return true;
        }
    }

    private void Progress(string id, Running running, TurnReader reader)
    {
        store.Save(id, running.Turn);
        Tell(id, running.Turn);
        lock (_lock)
        {
            var conversation = store.Conversation(id);
            if (conversation is null || conversation.State != "working" || running.Stopped) return;
            var step = reader.Current;
            var (word, face, text) = running.Life.Waiting is { } waited ? ("Waiting…", "run", waited)
                : step is not null ? (step.Word, step.Face, step.Text) : running.Turn.Text.Length > 0 ? ("Writing…", "write", "") : ("Thinking…", "think", "");
            if (conversation.Word == word && conversation.Step == text) return;
            conversation.Word = word;
            conversation.Face = face;
            conversation.Step = text;
            store.Save(conversation);
            Tell(conversation);
        }
    }

    private void Ask(string id, Running running, string request, string tool, string what, JsonElement input)
    {
        lock (_lock)
        {
            var conversation = store.Conversation(id);
            if (conversation is null) return;
            if (conversation.Allowed.Contains(tool + "\n" + what))
            {
                _ = running.Run.Answer(request, true, input);
                return;
            }
            var item = Add(conversation, new Item { Kind = "ask", Tool = tool, Command = what, Answer = "waiting" });
            running.Asks[item.Id] = (request, input);
            conversation.State = "approve";
            conversation.Face = "ask";
            conversation.Word = "";
            conversation.Step = "";
            conversation.Last = tool is "Bash" or "PowerShell" ? "wants to run " + what : "wants to change " + what;
            store.Save(conversation);
            Tell(conversation);
        }
    }

    public bool Answer(string id, AskAnswer answer)
    {
        if (!_running.TryGetValue(id, out var running)) return false;
        (string Request, JsonElement Input) pending;
        lock (_lock)
        {
            // Under the lock: the reader adds to the same list under it.
            if (!running.Asks.Remove(answer.Ask, out pending)) return false;
            var conversation = store.Conversation(id);
            var item = store.Items(id).FirstOrDefault(i => i.Id == answer.Ask);
            if (conversation is null || item is null) return false;
            item.Answer = answer.Allow ? "allowed" : "denied";
            store.Save(id, item);
            Tell(id, item);
            if (answer.Allow && answer.Always && !conversation.Allowed.Contains(item.Tool + "\n" + item.Command))
            {
                conversation.Allowed.Add(item.Tool + "\n" + item.Command);
                store.Save(conversation);
            }
            if (running.Asks.Count == 0)
            {
                conversation.State = "working";
                conversation.Word = "Thinking…";
                conversation.Face = "think";
                store.Save(conversation);
                Tell(conversation);
            }
        }
        _ = running.Run.Answer(pending.Request, answer.Allow, pending.Input);
        return true;
    }

    /// <summary>Stops a conversation. Stop on a lead stops its agents too.</summary>
    public bool Stop(string id)
    {
        var any = StopOne(id);
        foreach (var agent in Crew(id)) any |= StopOne(agent.Id);
        return any;
    }

    private bool StopOne(string id)
    {
        if (!_running.TryGetValue(id, out var running)) return false;
        running.Stopped = true;
        lock (_lock)
        {
            // He sees at once that his Stop was heard, before the tool has let go.
            if (store.Conversation(id) is { State: "working" } conversation)
            {
                conversation.Word = "Stopping…";
                conversation.Step = "";
                store.Save(conversation);
                Tell(conversation);
            }
        }
        _ = Task.Run(async () =>
        {
            await running.Run.Interrupt();
            await Task.Delay(TimeSpan.FromSeconds(4));
            running.Stop.Cancel();
        });
        return true;
    }

    /// <summary>Goes on after a stop, a failure or a used-up subscription.</summary>
    public string? Continue(string id)
    {
        lock (_lock)
        {
            var conversation = store.Conversation(id);
            if (conversation is null) return "That conversation is gone.";
            // The agents of a lead that he stopped with it go on with it.
            foreach (var agent in Crew(id).Where(a => a.State == "stopped" && !_running.ContainsKey(a.Id))) StartTurn(agent, new Told { Words = Told.GoOn });
            if (_running.ContainsKey(id)) return null;
            if (conversation.Leads) conversation.Rounds = 0;
            // A lead that only waited for its agents has nothing to go on with until one of them reports.
            if (conversation.Leads && conversation.State is "rest" or "replied" or "asks" && conversation.Notes.Count == 0) return null;
            StartTurn(conversation, new Told { Words = Told.GoOn });
            return null;
        }
    }

    /// <summary>
    /// The same account signed in twice is one subscription: the conversations of the one that goes are
    /// carried over to the one that stays. False while one of them works; then nothing was changed.
    /// </summary>
    public bool MoveAccount(string from, string to)
    {
        lock (_lock)
        {
            var mine = store.Conversations().Where(c => c.Account == from).ToList();
            if (mine.Any(c => _running.ContainsKey(c.Id))) return false;
            foreach (var conversation in mine)
            {
                conversation.Account = to;
                // The tool's record of the conversation stays in the sign-in that goes: it goes on from what Branchy kept.
                foreach (var key in conversation.Sessions.Keys.Where(k => k.StartsWith(from + "|", StringComparison.Ordinal)).ToList()) conversation.Sessions.Remove(key);
                store.Save(conversation);
                Tell(conversation);
            }
            return true;
        }
    }

    /// <summary>The agent names the conversation, unless he has named it himself meanwhile.</summary>
    private async Task Name(string id, string was, string tool, string home, string modelId, string asked, string answered)
    {
        string name;
        try { name = Naming.Tidy(await AgentTools.Of(tool).Name(wsl, home, modelId, asked, answered)); }
        catch (Exception e) when (e is ArgumentException or InvalidOperationException or IOException or HttpRequestException or JsonException or OperationCanceledException or System.ComponentModel.Win32Exception)
        {
            return;
        }
        if (name.Length == 0) return;
        lock (_lock)
        {
            var conversation = store.Conversation(id);
            if (conversation is null || conversation.Title != was) return;
            conversation.Title = name;
            store.Save(conversation);
            Tell(conversation);
        }
    }

    /// <summary>
    /// A turn he asked with /make-skill has ended (the turn knows it from when it began, <see cref="Item.MakesSkill"/>):
    /// the block the agent closed its answer with is taken out of the text and kept as a skill of his
    /// (Skills.cs keeps it, under the name the agent gave it). An answer he did not ask that way keeps no
    /// skill, whatever it says: that rule is here, where the asking is known, and nowhere else.
    /// </summary>
    private void MadeSkill(Item turn, string owner)
    {
        if (!turn.MakesSkill) return;
        foreach (var block in Told.Blocks(turn.Text).Reverse())
        {
            if (block.Kind != "skill") continue;
            var (saved, problem) = skills.KeepMade(block.Head["skill"], block.Body, owner);
            var said = saved is null ? "Branchy did not keep the skill: " + problem : "Branchy kept this as your skill /" + saved.Name + ". It is in Market, Skills.";
            CutText(turn, block.From, block.To);
            // Branchy's line stands where the block stood; what was marked behind it moves down.
            var at = block.From;
            int Moved(int mark) => mark >= at ? mark + said.Length : mark;
            turn.Text = turn.Text[..at] + said + turn.Text[at..];
            turn.Cuts = [.. turn.Cuts.Select(Moved).Distinct()];
            turn.Says = [.. turn.Says.Select(s => s with { From = Moved(s.From) })];
            foreach (var step in turn.Steps) step.Said = Moved(step.Said);
        }
    }

    private void Finish(string id, Item turn, string state, string error, (long ResetsAt, bool UsedUp)? limit, long tokens = 0)
    {
        Queued? next = null;
        var account = "";
        var tell = "";
        Func<Task>? name = null;
        lock (_lock)
        {
            // The conversation was deleted while its agent worked: nothing of the turn is kept.
            if (store.Conversation(id) is null) return;
            // Asked with /make-skill, the answer closes with the skill: it is taken out and kept (before a lead's blocks are read).
            if (state == "done") MadeSkill(turn, store.Conversation(id)?.Owner ?? "");
            // A lead's answer carries its jobs and its question: they are taken out of the text and acted on.
            if (state == "done" && store.Conversation(id) is { Leads: true } leads) HandOut(leads, turn);
            turn.State = state;
            turn.EndedAt = Now;
            turn.Error = error;
            foreach (var step in turn.Steps) step.Done = true;
            store.Save(id, turn);
            Tell(id, turn);
            foreach (var ask in store.Items(id).Where(i => i.Kind == "ask" && i.Answer == "waiting"))
            {
                ask.Answer = "denied";
                store.Save(id, ask);
                Tell(id, ask);
            }

            var conversation = store.Conversation(id);
            if (conversation is null) return;
            var usedUp = state == "failed" && (limit is { UsedUp: true } || Limits().IsMatch(error));
            conversation.State = usedUp ? "limit" : state switch { "done" => "replied", "stopped" => "stopped", _ => "failed" };
            // A lead that wants his yes for an agent, or asked him something, waits for him.
            if (state == "done" && conversation.Leads && Asking(id)) conversation.State = "asks";
            // What an agent under a lead answered is for its lead to read, so it does not stand as unread for him.
            if (state == "done" && conversation.Under.Length > 0) conversation.State = "rest";
            // An agent under a lead: the lead is told what it reported.
            tell = Reported(conversation, turn, state, error, usedUp);
            conversation.LimitUntil = usedUp ? (limit?.ResetsAt is > 0 ? limit.Value.ResetsAt : 0) : 0;
            conversation.Word = conversation.Step = conversation.Face = "";
            conversation.WorkingSince = 0;
            conversation.UpdatedAt = Now;
            conversation.Tokens += Math.Max(0, tokens);
            conversation.WorkedMs += Math.Max(0, turn.EndedAt - turn.At);
            // The line under a conversation is the beginning of its answer, not of what it said along the way.
            var said = TurnReader.LastSaid(turn).Split('\n')[0];
            conversation.Last = state == "done" ? (said.Length > 160 ? said[..160] + "…" : said) : state == "stopped" ? "Stopped" : usedUp ? "Its subscription is used up" : error.Split('\n')[0];
            // What it was given and did not read waits as any kept message from here on.
            if (conversation.Queue.Any(q => q.Given)) conversation.Queue = [.. conversation.Queue.Select(q => q with { Given = false })];
            // Stopped to give it a message of his at once: it goes on with that message.
            var wanted = _next.TryRemove(id, out var now) && state == "stopped" ? conversation.Queue.FirstOrDefault(q => q.Id == now) : null;
            if (wanted is not null)
            {
                next = wanted;
                conversation.Queue.Remove(wanted);
            }
            else if (state == "done" && conversation.Queue.Count > 0)
            {
                next = conversation.Queue[0];
                conversation.Queue.RemoveAt(0);
            }
            store.Save(conversation);
            Tell(conversation);

            // It has answered, and the conversation still carries his first words as its name: the agent names it.
            if (state == "done" && turn.Text.Trim().Length > 0 && store.Items(id).FirstOrDefault(i => i.Kind == "me" && i.Text.Trim().Length > 0) is { } first
                && (conversation.Title == "New conversation" || conversation.Title == TitleFrom(first.Text.Trim())))
            {
                var (was, tool, home) = (conversation.Title, conversation.Tool, catalogue.Subscription(conversation.Account)?.Home ?? "");
                // Which model names it is the tool's to say: Claude its small one, the others the model of the conversation.
                var modelId = AgentTools.Of(tool).NamesWith(catalogue, conversation.Model);
                var (asked, answered) = (first.Text, turn.Text);
                name = () => Name(id, was, tool, home, modelId, asked, answered);
            }

            if (usedUp) catalogue.Change(conversation.Account, s => { s.Used = 100; s.ResetsAt = conversation.LimitUntil; });
            if (usedUp) events.Send(new { type = "subscriptions", subscriptions = catalogue.Subscriptions() });
            if (usedUp && conversation.LimitUntil > 0 && Resumes(conversation)) ResumeLater(id, conversation.LimitUntil);
            account = conversation.Account;
        }
        if (account.Length > 0) Ended?.Invoke(account);
        Filed?.Invoke(id);
        if (name is not null) _ = Task.Run(name);
        if (next is not null) Send(id, new NewMessage(next.Text, next.Files), next.By);
        // A lead goes on by itself with what its agents reported: the one this agent works under, or this one itself.
        if (tell.Length > 0) Deliver(tell);
        if (next is null && state == "done") Deliver(id);
    }

    /// <summary>While an agent works the computer stays awake, unless he switched that off.</summary>
    private void Awake() => machine.KeepAwake(!_running.IsEmpty && store.GetObject("settings")["awake"]?.GetValue<bool>() != false);

    private bool Resumes(Conversation conversation)
    {
        // What he said for this conversation alone comes before what he set for all of them.
        if (conversation.Resume is { } own) return own;
        if (store.GetObject("settings")["resume"]?.GetValue<bool>() == false) return false;
        var subscription = catalogue.Subscription(conversation.Account);
        var model = subscription?.Models.FirstOrDefault(m => m.Name == conversation.Model);
        return model?.Resume ?? subscription?.Resume ?? true;
    }

    private void ResumeLater(string id, long at)
    {
        _ = Task.Run(async () =>
        {
            var wait = TimeSpan.FromMilliseconds(Math.Clamp(at - Now + 5000, 5000, TimeSpan.FromHours(12).TotalMilliseconds));
            await Task.Delay(wait);
            var conversation = store.Conversation(id);
            // He may have switched it off for this conversation while it waited.
            if (conversation is { State: "limit" } && conversation.LimitUntil == at && Resumes(conversation)) Continue(id);
        });
    }

    private void TellLimit(string id, (long ResetsAt, bool UsedUp) limit, int? used, List<UsedWindow>? windows)
    {
        var conversation = store.Conversation(id);
        if (conversation is null) return;
        catalogue.Change(conversation.Account, s =>
        {
            if (limit.ResetsAt > 0) s.ResetsAt = limit.ResetsAt;
            if (used is { } percent) s.Used = percent;
            // Window by window when the tool says them so: one that ends later then stands when the fuller one is over.
            if (windows is { Count: > 0 }) Meter.Take(s, windows, Now);
            if (limit.UsedUp) s.Used = 100;
        });
        events.Send(new { type = "subscriptions", subscriptions = catalogue.Subscriptions() });
    }

    public bool IsDev => options.Dev;

    [GeneratedRegex(@"usage limit|rate limit|limit reached|out of (usage|credits)|quota", RegexOptions.IgnoreCase)]
    private static partial Regex Limits();
}
