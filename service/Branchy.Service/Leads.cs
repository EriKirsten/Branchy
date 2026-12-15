namespace Branchy.Service;

/// <summary>
/// A lead and its agents. On a task of a group one agent of his can lead: he talks to it alone, it gives
/// jobs to other agents of his and is given their reports. A lead asks for all of that inside its answer,
/// in a block the node reads when the turn has ended (Told.cs says how a lead is told to write one, and
/// finds it): so every tool that answers can lead, and nothing is typed onto a command line. An agent under a lead is a conversation like any other, started with
/// the job as its message; when its turn ends, what it last said goes to the lead, which then goes on
/// by itself. Agents of his on one task may read what the others said (Reads.cs); none writes into another's conversation.
/// </summary>
public sealed partial class Engine
{
    /// <summary>How many agents one person can have on a task: the hub's own limit (Tasks.cs there), kept here so a lead does not bring in one the hub refuses.</summary>
    public const int OnTaskMost = 9;

    /// <summary>How many turns a lead takes by itself (on a report, on what he changed) before it stops and waits for him.</summary>
    public const int RoundsMost = 20;

    /// <summary>The agents under a lead, in the order they came.</summary>
    private List<Conversation> Crew(string lead) => [.. store.Conversations().Where(c => c.Under == lead).OrderBy(c => c.CreatedAt)];

    private static string Short(string text, int most)
    {
        var clean = (text ?? "").Replace("\r\n", "\n").Trim();
        return clean.Length > most ? clean[..most].TrimEnd() + "…" : clean;
    }

    private static string FirstLine(string text, int most) => Short((text ?? "").Trim().Split('\n')[0], most);

    /// <summary>What a lead is told with every turn: whom it may still bring in, and whom it has. Nothing for an agent that leads no one.</summary>
    private LeadTold? Leading(Conversation lead)
    {
        if (!lead.Leads) return null;
        var crew = Crew(lead.Id);
        var free = lead.May.Select(m => m.Model).Distinct().Where(m => crew.All(c => c.Model != m)).ToList();
        return new LeadTold(free, [.. crew.Select(agent => new CrewTold(agent.Model, agent.State, agent.Job))]);
    }

    /// <summary>What happened since a lead's last turn, to be told before his words, and the steps that say whose result it got. It is taken: the lead is not told twice.</summary>
    private (List<LeadNote> Notes, List<Step> Steps) TakeNotes(Conversation lead)
    {
        if (!lead.Leads || lead.Notes.Count == 0) return ([], []);
        var notes = lead.Notes.ToList();
        var steps = notes.Where(note => note.Kind == "report")
            .Select(note => new Step { Id = NewId(), Face = "read", Word = "Got", Text = note.Who + "’s result", Done = true, Time = Now }).ToList();
        lead.Notes.Clear();
        return (notes, steps);
    }

    private void Note(Conversation lead, LeadNote note)
    {
        lead.Notes.Add(note);
        // A lead that is never told again does not gather them without end.
        if (lead.Notes.Count > 40) lead.Notes.RemoveAt(0);
        store.Save(lead);
    }

    private bool Asking(string id) => store.Items(id).Any(i => i.Kind is "offer" or "question" && i.Answer == "waiting");

    /// <summary>Takes a stretch out of a turn's text; what was marked behind it moves up.</summary>
    private static void CutText(Item turn, int from, int to)
    {
        int Moved(int mark) => mark >= to ? mark - (to - from) : mark > from ? from : mark;
        turn.Text = turn.Text[..from] + turn.Text[to..];
        turn.Cuts = [.. turn.Cuts.Select(Moved).Distinct()];
        turn.Says = [.. turn.Says.Select(s => s with { From = Moved(s.From) })];
        foreach (var step in turn.Steps) step.Said = Moved(step.Said);
    }

    /// <summary>
    /// A lead's turn has ended: the jobs and the question it wrote into its answer are taken out of the
    /// text and acted on. A job for an agent it has goes to that agent; one for a model it may bring in
    /// makes a new agent, after his yes where he wanted to be asked.
    /// </summary>
    private void HandOut(Conversation lead, Item turn)
    {
        var blocks = Told.Blocks(turn.Text);
        if (blocks.Count == 0) return;
        foreach (var block in blocks.Reverse()) CutText(turn, block.From, block.To);
        var kept = turn.Text.TrimEnd();
        CutText(turn, kept.Length, turn.Text.Length);

        var asked = false;
        foreach (var block in blocks)
        {
            if (block.Kind == "give") Give(lead, turn, block.Head["give"], block.Head.GetValueOrDefault("why", ""), block.Body);
            else if (!asked && block.Kind == "ask" && block.Head["ask"] is { Length: > 0 } question)
            {
                asked = true;
                var options = block.Head.GetValueOrDefault("options", "").Split('|').Select(o => Short(o, 80)).Where(o => o.Length > 0).Distinct().Take(8).ToArray();
                Add(lead, new Item
                {
                    Kind = "question", Text = Short(question, 600), For = Short(block.Head.GetValueOrDefault("for", ""), 60), Options = options,
                    Many = options.Length > 1 && block.Head.GetValueOrDefault("many", "").StartsWith("y", StringComparison.OrdinalIgnoreCase), Answer = "waiting",
                });
            }
        }
    }

    private void Refuse(Conversation lead, Item? turn, string who, string why)
    {
        turn?.Steps.Add(new Step { Id = NewId(), Face = "think", Word = "Not given", Text = who + ": " + why, Done = true, Said = turn.Text.Length, Time = Now });
        Note(lead, new LeadNote("refused", who, "No job was given to " + who + ": " + why + "."));
    }

    private int OnTask(Conversation lead) => store.Conversations().Count(c => c.GroupTask == lead.GroupTask && c.GroupAs == lead.GroupAs);

    private void Give(Conversation lead, Item turn, string named, string why, string job)
    {
        named = Short(named, 60);
        job = Short(job, 12_000);
        if (named.Length == 0) return;
        if (job.Length == 0) { Refuse(lead, turn, named, "the job had no text"); return; }
        var agent = Crew(lead.Id).FirstOrDefault(c => string.Equals(c.Model, named, StringComparison.OrdinalIgnoreCase));
        if (agent is not null) { Hand(lead, turn, agent, job); return; }
        var may = lead.May.FirstOrDefault(m => string.Equals(m.Model, named, StringComparison.OrdinalIgnoreCase));
        if (may is null) { Refuse(lead, turn, named, "it is not among the models you may bring in"); return; }
        if (catalogue.Subscription(may.Account) is not { } subscription || !Catalogue.Usable(subscription, lead.Owner) || subscription.Models.All(m => m.Name != may.Model)) { Refuse(lead, turn, named, "it is not connected any more"); return; }
        if (OnTask(lead) >= OnTaskMost) { Refuse(lead, turn, named, "a task takes " + OnTaskMost + " agents of one person"); return; }
        if (lead.MayAsk)
        {
            Add(lead, new Item { Kind = "offer", Model = may.Model, Account = may.Account, Text = job, Why = Short(why, 200), Answer = "waiting" });
            return;
        }
        Hand(lead, turn, Bring(lead, may), job);
    }

    /// <summary>A new agent under a lead: on the same task, in the lead's folder, with the lead's effort and mode.</summary>
    private Conversation Bring(Conversation lead, MayUse may)
    {
        var agent = Create(new NewConversation(null, may.Model, may.Account, lead.Effort, lead.Mode, lead.Folder, lead.Title, lead.Group, lead.GroupTask, lead.GroupAs, lead.Brief));
        agent.Under = lead.Id;
        store.Save(agent);
        Tell(agent);
        return agent;
    }

    /// <summary>The job goes to the agent, and the lead's turn says that it gave it.</summary>
    private void Hand(Conversation lead, Item? turn, Conversation agent, string job)
    {
        agent.Job = Short(job, 600);
        store.Save(agent);
        turn?.Steps.Add(new Step { Id = NewId(), Face = "write", Word = "Gave", Text = agent.Model + ": " + FirstLine(job, 90), Done = true, Said = turn.Text.Length, Time = Now });
        Send(agent.Id, new NewMessage(job, []), lead.Model.Length > 0 ? lead.Model : "The lead");
    }

    /// <summary>He answers a lead that asked to add an agent.</summary>
    public bool Offer(string id, string item, bool allow)
    {
        lock (_lock)
        {
            var lead = store.Conversation(id);
            var offer = store.Items(id).FirstOrDefault(i => i.Id == item && i.Kind == "offer" && i.Answer == "waiting");
            if (lead is null || offer is null) return false;
            offer.Answer = allow ? "allowed" : "denied";
            store.Save(id, offer);
            Tell(id, offer);
            var turn = store.Items(id).LastOrDefault(i => i.Kind == "turn");
            if (!allow) Note(lead, new LeadNote("denied", offer.Model, "The owner did not allow adding " + offer.Model + ". Its job was not given: " + FirstLine(offer.Text, 200)));
            else if (Crew(id).FirstOrDefault(c => c.Model == offer.Model) is { } has) Hand(lead, turn, has, offer.Text);
            else if (OnTask(lead) >= OnTaskMost) Refuse(lead, turn, offer.Model, "a task takes " + OnTaskMost + " agents of one person");
            else Hand(lead, turn, Bring(lead, new MayUse(offer.Model, offer.Account)), offer.Text);
            if (turn is not null)
            {
                store.Save(id, turn);
                Tell(id, turn);
            }
            Settle(lead);
        }
        Deliver(id);
        return true;
    }

    /// <summary>He answers a question of a lead: the answer is his next message to it.</summary>
    public string? Reply(string id, string item, string text)
    {
        lock (_lock)
        {
            if (store.Conversation(id) is null || store.Items(id).All(i => !(i.Id == item && i.Kind == "question" && i.Answer == "waiting"))) return "That question is gone.";
        }
        return Send(id, new NewMessage(text, null));
    }

    /// <summary>He wrote to a lead: a question of it that still waited is answered by that.</summary>
    private void Answered(Conversation lead)
    {
        foreach (var question in store.Items(lead.Id).Where(i => i.Kind == "question" && i.Answer == "waiting"))
        {
            question.Answer = "answered";
            store.Save(lead.Id, question);
            Tell(lead.Id, question);
        }
    }

    /// <summary>Nothing of a lead waits for him any more: it no longer says that it asks.</summary>
    private void Settle(Conversation lead)
    {
        if (lead.State != "asks" || Asking(lead.Id)) return;
        lead.State = "rest";
        store.Save(lead);
        Tell(lead);
    }

    /// <summary>An agent under a lead ended a turn: the lead is told what it last said, or that it did not finish.</summary>
    private string Reported(Conversation agent, Item turn, string state, string error, bool usedUp)
    {
        if (agent.Under.Length == 0 || store.Conversation(agent.Under) is not { Leads: true } lead) return "";
        var who = agent.Model.Length > 0 ? agent.Model : "An agent";
        if (state == "done") Note(lead, new LeadNote("report", who, Short(TurnReader.LastSaid(turn), 6000)));
        else if (state == "failed" && !usedUp) Note(lead, new LeadNote("failed", who, Short(error, 600)));
        else return "";
        return lead.Id;
    }

    /// <summary>
    /// A lead that rests is given what happened: it goes on by itself. Not while it works (it is told
    /// when that turn ends), not while he stopped it or it waits for him, and not without end.
    /// </summary>
    private void Deliver(string id)
    {
        lock (_lock)
        {
            var lead = store.Conversation(id);
            if (lead is not { Leads: true } || lead.Notes.Count == 0 || _running.ContainsKey(id)) return;
            if (lead.State is not ("rest" or "replied")) return;
            if (lead.Rounds >= RoundsMost)
            {
                lead.State = "stopped";
                lead.Last = "Stopped after " + RoundsMost + " turns of its own";
                lead.UpdatedAt = Now;
                store.Save(lead);
                Tell(lead);
                return;
            }
            lead.Rounds += 1;
            StartTurn(lead, new Told { Words = Told.LeadGoOn });
        }
    }

    /// <summary>He hangs an agent of his under a lead of the same task, or takes it back. The lead is told with its next turn.</summary>
    private void Move(Conversation agent, string under)
    {
        if (under == agent.Under) return;
        var who = agent.Model.Length > 0 ? agent.Model : "An agent";
        if (under.Length == 0)
        {
            if (store.Conversation(agent.Under) is { Leads: true } was) Note(was, new LeadNote("moved", who, "The owner took " + who + " from you: it works on its own now and reports to the owner."));
            agent.Under = "";
            agent.Job = "";
            return;
        }
        if (agent.Leads || agent.Under.Length > 0 || store.Conversation(under) is not { Leads: true } lead || lead.Id == agent.Id) return;
        if (lead.GroupTask.Length == 0 || lead.GroupTask != agent.GroupTask || lead.GroupAs != agent.GroupAs) return;
        // A lead names its agents by their model: it has one of each.
        if (Crew(lead.Id).Any(c => c.Model == agent.Model)) return;
        agent.Under = lead.Id;
        var last = store.Items(agent.Id).LastOrDefault(i => i.Kind == "me" && i.Text.Trim().Length > 0);
        agent.Job = last is null ? "" : Short(last.Text, 600);
        Note(lead, new LeadNote("moved", who, "The owner put " + who + " under you: you can give it jobs." + (last is null ? "" : " It last worked on: " + FirstLine(last.Text, 200))));
    }

    /// <summary>A lead leaves its task or is deleted: its agents stand on their own from then on.</summary>
    private void Release(string lead)
    {
        foreach (var agent in Crew(lead))
        {
            agent.Under = "";
            agent.Job = "";
            store.Save(agent);
            Tell(agent);
        }
    }
}
