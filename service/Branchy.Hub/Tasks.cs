namespace Branchy.Hub;

/// <summary>
/// An agent somebody put on a task, seen from outside. It runs on its owner's computer with its
/// owner's subscription: the hub never sees its conversation, its folder, its files or a command.
/// </summary>
public sealed class TaskAgent
{
    /// <summary>The id its owner's computer gave it. Two people may use the same one.</summary>
    public string Id { get; set; } = "";
    public string Owner { get; set; } = "";
    /// <summary>The model's name as its owner's computer shows it.</summary>
    public string Model { get; set; } = "";
    /// <summary>One of the makers a group allows or not, or "local" for a model that runs on its owner's computer.</summary>
    public string Maker { get; set; } = "";
    /// <summary>idle (not started), working, asks (it waits for its owner), done, stopped, limit (used up) or failed.</summary>
    public string State { get; set; } = "idle";
    /// <summary>One word for what it is doing while it works ("Reading…"): letters only, never a file or a command.</summary>
    public string Word { get; set; } = "";
    /// <summary>Which of the drawn faces goes with that word.</summary>
    public string Face { get; set; } = "";
    public long Tokens { get; set; }
    public long Seconds { get; set; }
    /// <summary>When its owner's computer last said something about it.</summary>
    public long At { get; set; }
}

/// <summary>A task of a group: what is to be done, who made it, who else is on it, and where it stands.</summary>
public sealed class TaskDoc
{
    public string Id { get; set; } = "";
    public string Group { get; set; } = "";
    public string Title { get; set; } = "";
    public string About { get; set; } = "";
    public string Tag { get; set; } = "";
    /// <summary>
    /// todo (not started), work, pause, done or arch (archived). A person decides each of them: a task
    /// is at work from when somebody writes to their agent on it, and no agent's report moves a task.
    /// </summary>
    public string State { get; set; } = "todo";
    /// <summary>Where it stood before it was archived: bringing it back puts it there again.</summary>
    public string Back { get; set; } = "";
    /// <summary>When and by whom it was put where it stood before it was archived: brought back, it says that again.</summary>
    public long BackAt { get; set; }
    public string BackBy { get; set; } = "";
    public string Maker { get; set; } = "";
    /// <summary>Who else is on it, beside its maker.</summary>
    public List<string> People { get; set; } = [];
    public long MadeAt { get; set; }
    public long MovedAt { get; set; }
    public string MovedBy { get; set; } = "";
    /// <summary>The agents the people on it put there, each one's own.</summary>
    public List<TaskAgent> Agents { get; set; } = [];
}

/// <summary>
/// The tasks of a group. A task has a maker and people beside them; a person moves it to work,
/// paused, done or archived. Who is on a task puts agents of their own on it, and the hub keeps
/// only the outside of each: its model, where it stands, one word, tokens and time.
/// </summary>
public sealed partial class Hub
{
    /// <summary>Tasks one group keeps, the archived ones counted.</summary>
    public const int TasksMost = 500;
    private const int TaskTitleMost = 80;
    private const int TaskAboutMost = 2000;
    private const int TaskTagMost = 20;
    private static readonly string[] TaskMoves = ["work", "pause", "done", "arch", "back"];
    /// <summary>Agents one person has on one task: nine, the most the canvas draws side by side.</summary>
    public const int AgentsMost = 9;
    private const int AgentModelMost = 40;
    private const int AgentWordMost = 20;
    private const long AgentTokensMost = 1_000_000_000_000;
    private const long AgentSecondsMost = 1_000_000_000;
    private static readonly string[] AgentStates = ["idle", "working", "asks", "done", "stopped", "limit", "failed"];

    private readonly Dictionary<string, TaskDoc> tasks;

    private IEnumerable<TaskDoc> TasksOf(string group) => tasks.Values.Where(t => t.Group == group);

    private static object TaskView(TaskDoc t) => new
    {
        id = t.Id,
        group = t.Group,
        title = t.Title,
        about = t.About,
        tag = t.Tag,
        state = t.State,
        maker = t.Maker,
        people = t.People,
        madeAt = t.MadeAt,
        movedAt = t.MovedAt,
        movedBy = t.MovedBy,
        agents = t.Agents.Select(a => new { id = a.Id, owner = a.Owner, model = a.Model, maker = a.Maker, state = a.State, word = a.Word, face = a.Face, tokens = a.Tokens, seconds = a.Seconds, at = a.At }).ToList(),
    };

    private TaskDoc TaskOf(ChatDoc group, string id) =>
        tasks.TryGetValue(id, out var task) && task.Group == group.Id ? task : throw new HubProblem(404, "That task is gone");

    /// <summary>The owner, the admins and the managers make tasks and put people on them.</summary>
    private static void MakesTasks(ChatDoc group, Account me)
    {
        if (RoleOf(group, me.Id) is not ("Owner" or "Admin" or "Manager")) throw new HubProblem(403, "Only a manager, an admin or the owner makes a task here");
    }

    private static bool OnTask(TaskDoc task, string account) => task.Maker == account || task.People.Contains(account);

    private static string CleanTitle(string? title)
    {
        var clean = new string([.. (title ?? "").Where(c => !Unseen(c))]).Trim();
        if (clean.Length > TaskTitleMost) throw new HubProblem(400, "A task's title has up to " + TaskTitleMost + " characters");
        return clean.Length == 0 ? "Untitled task" : clean;
    }

    private static string CleanTaskAbout(string? about)
    {
        // What it is about may have several lines.
        var clean = new string([.. (about ?? "").Replace("\r\n", "\n").Where(c => c == '\n' || !Unseen(c))]).Trim();
        return clean.Length > TaskAboutMost ? throw new HubProblem(400, "What a task is about has up to " + TaskAboutMost + " characters") : clean;
    }

    private static string CleanTag(string? tag)
    {
        var clean = new string([.. (tag ?? "").Where(c => !Unseen(c))]).Trim();
        if (clean.Length > TaskTagMost) throw new HubProblem(400, "A tag has up to " + TaskTagMost + " characters");
        return clean.Length == 0 ? "Build" : clean;
    }

    /// <summary>The people of a group see that its tasks changed: each task by itself, and the number of them on the group.</summary>
    private void TellTask(ChatDoc group, object change)
    {
        foreach (var member in group.Members) events.Send(member, change);
        TellChat(group);
    }

    public object TaskList(Account me, string id)
    {
        lock (gate)
        {
            var group = Group(me, id);
            return TasksOf(group.Id).OrderBy(t => t.MadeAt).Select(TaskView).ToList();
        }
    }

    public object NewTask(Account me, string id, string? title, string? about, string? tag, List<string>? people)
    {
        lock (gate)
        {
            var group = Group(me, id);
            MakesTasks(group, me);
            Slow("task " + me.Id, 120, 60, "You made many tasks. Try again in an hour");
            // Everything is looked at before anything is kept.
            var cleanTitle = CleanTitle(title);
            var cleanAbout = CleanTaskAbout(about);
            var cleanTag = CleanTag(tag);
            var beside = (people ?? []).Where(p => p != me.Id).Distinct().ToList();
            if (beside.Any(p => !group.Members.Contains(p))) throw new HubProblem(400, "Only people of the group can be on its tasks");
            if (beside.Any(p => RoleOf(group, p) == "Viewer")) throw new HubProblem(400, "A viewer only looks");
            if (TasksOf(group.Id).Count() >= TasksMost) throw new HubProblem(400, "A group keeps at most " + TasksMost + " tasks. Delete one first");
            Tried("task " + me.Id);
            var now = Now();
            var task = new TaskDoc { Id = Secrets.NewId(), Group = group.Id, Title = cleanTitle, About = cleanAbout, Tag = cleanTag, Maker = me.Id, People = beside, MadeAt = now, MovedAt = now, MovedBy = me.Id };
            tasks[task.Id] = task;
            store.Put("task", task.Id, task);
            log.Add("task-made", by: me.Id, to: group.Id);
            var view = TaskView(task);
            TellTask(group, new { type = "task", task = view });
            return view;
        }
    }

    /// <summary>
    /// Moves a task to paused, done or archived, or brings an archived one back to where it stood.
    /// Whoever is on it does that, and whoever runs the group; a viewer does not. To work it goes
    /// only by somebody who has an agent on it, which is what writing to that agent does.
    /// </summary>
    public void MoveTask(Account me, string id, string taskId, string? to)
    {
        lock (gate)
        {
            var group = Group(me, id);
            var task = TaskOf(group, taskId);
            var role = RoleOf(group, me.Id);
            if (role == "Viewer") throw new HubProblem(403, "A viewer only looks");
            if (!OnTask(task, me.Id) && role is not ("Owner" or "Admin")) throw new HubProblem(403, "Only who is on the task, an admin or the owner moves it");
            if (to is null || !TaskMoves.Contains(to)) throw new HubProblem(400, "A task is moved to paused, done or archived");
            if (to == "work")
            {
                if (!task.Agents.Any(a => a.Owner == me.Id)) throw new HubProblem(403, "Only who has an agent on the task starts it");
                if (task.State == "arch") throw new HubProblem(400, "Bring the task back first");
            }
            var back = to == "back";
            if (back)
            {
                if (task.State != "arch") throw new HubProblem(400, "Only an archived task is brought back");
                to = task.Back is "todo" or "work" or "pause" or "done" ? task.Back : "done";
            }
            if (to == task.State) return;
            if (back && task.BackAt > 0)
            {
                // Brought back, it says again when it was done or paused and by whom, not when it came back.
                task.MovedAt = task.BackAt;
                task.MovedBy = task.BackBy;
            }
            else
            {
                if (to == "arch") { task.BackAt = task.MovedAt; task.BackBy = task.MovedBy; }
                task.MovedAt = Now();
                task.MovedBy = me.Id;
            }
            if (to != "arch") { task.BackAt = 0; task.BackBy = ""; }
            task.Back = to == "arch" ? task.State : "";
            task.State = to;
            store.Put("task", task.Id, task);
            log.Add("task-moved", by: me.Id, to: group.Id, more: "state=" + to);
            TellTask(group, new { type = "task", task = TaskView(task) });
        }
    }

    /// <summary>Its maker deletes a task, or whoever runs the group; its name is typed.</summary>
    public void DeleteTask(Account me, string id, string taskId, string? name)
    {
        lock (gate)
        {
            var group = Group(me, id);
            var task = TaskOf(group, taskId);
            var role = RoleOf(group, me.Id);
            if (role == "Viewer" || (task.Maker != me.Id && role is not ("Owner" or "Admin"))) throw new HubProblem(403, "Only who made the task, an admin or the owner deletes it");
            if ((name ?? "").Trim() != task.Title) throw new HubProblem(400, "Type the name of the task to delete it");
            tasks.Remove(task.Id);
            store.Drop("task", task.Id);
            TaskChatWent(task.Id);
            log.Add("task-deleted", by: me.Id, to: group.Id);
            TellTask(group, new { type = "taskGone", group = group.Id, task = task.Id });
        }
    }

    /// <summary>The model's name: text its owner's computer sent, shown to the group as text.</summary>
    private static string CleanModel(string? model)
    {
        var clean = new string([.. (model ?? "").Where(c => !Unseen(c))]).Trim();
        return clean.Length is 0 or > AgentModelMost ? throw new HubProblem(400, "That is not the name of a model") : clean;
    }

    /// <summary>The one word of an agent at work: letters, and three dots at its end. Anything else is no word, so nothing of the work can stand in it.</summary>
    private static string CleanWord(string? word)
    {
        var clean = (word ?? "").Trim();
        var letters = clean.EndsWith('…') ? clean[..^1] : clean;
        return clean.Length <= AgentWordMost && letters.Length > 0 && letters.All(char.IsLetter) ? clean : "";
    }

    private static string CleanFace(string? face) =>
        face is { Length: > 0 and <= 10 } && face.All(c => c is >= 'a' and <= 'z') ? face : "";

    /// <summary>An id as a computer makes it: letters, digits, a dash, up to 40.</summary>
    private static bool AgentId(string? id) =>
        id is { Length: > 0 and <= 40 } && id.All(c => c is >= 'a' and <= 'z' or >= 'A' and <= 'Z' or >= '0' and <= '9' or '-' or '_');

    /// <summary>
    /// Somebody on a task puts an agent of their own on it, or says where that agent stands now.
    /// Only its outside comes here. Its maker has to be one the group allows; a model that runs on
    /// their own computer needs no allowing, since nothing of the group goes to a maker through it.
    /// </summary>
    public void PutAgent(Account me, string id, string taskId, string? agentId, string? model, string? maker, string? state, string? word, string? face, long? tokens, long? seconds)
    {
        lock (gate)
        {
            var group = Group(me, id);
            var task = TaskOf(group, taskId);
            if (RoleOf(group, me.Id) == "Viewer") throw new HubProblem(403, "A viewer only looks");
            if (!OnTask(task, me.Id)) throw new HubProblem(403, "Only who is on the task has an agent on it");
            Slow("agent " + me.Id, 240, 1, "That is a lot at once. Wait a moment");
            // Everything is looked at before anything is kept.
            if (!AgentId(agentId)) throw new HubProblem(400, "That is not an agent");
            var cleanModel = CleanModel(model);
            if (maker is null || (maker != "local" && !Makers.Contains(maker))) throw new HubProblem(400, "That is not a maker of models");
            if (maker != "local" && !group.Allow.GetValueOrDefault(maker)) throw new HubProblem(403, "This group does not allow models of that maker");
            if (state is null || !AgentStates.Contains(state)) throw new HubProblem(400, "That is not where an agent stands");
            var cleanWord = state == "working" ? CleanWord(word) : "";
            var cleanFace = state == "working" ? CleanFace(face) : "";
            var cleanTokens = Math.Clamp(tokens ?? 0, 0, AgentTokensMost);
            var cleanSeconds = Math.Clamp(seconds ?? 0, 0, AgentSecondsMost);
            var agent = task.Agents.FirstOrDefault(a => a.Owner == me.Id && a.Id == agentId);
            if (agent is null)
            {
                if (task.State == "arch") throw new HubProblem(400, "Bring the task back first");
                if (task.Agents.Count(a => a.Owner == me.Id) >= AgentsMost) throw new HubProblem(400, "You have " + AgentsMost + " agents on this task. Take one off first");
            }
            else if (agent.Model == cleanModel && agent.Maker == maker && agent.State == state && agent.Word == cleanWord && agent.Face == cleanFace && agent.Tokens == cleanTokens && agent.Seconds == cleanSeconds) return;
            Tried("agent " + me.Id);
            if (agent is null)
            {
                agent = new TaskAgent { Id = agentId!, Owner = me.Id };
                task.Agents.Add(agent);
                log.Add("agent-put", by: me.Id, to: group.Id);
            }
            agent.Model = cleanModel;
            agent.Maker = maker;
            agent.State = state;
            agent.Word = cleanWord;
            agent.Face = cleanFace;
            agent.Tokens = cleanTokens;
            agent.Seconds = cleanSeconds;
            agent.At = Now();
            store.Put("task", task.Id, task);
            TellAgents(group, task);
        }
    }

    /// <summary>Takes an agent of one's own off a task. Nobody takes off somebody else's.</summary>
    public void DropAgent(Account me, string id, string taskId, string agentId)
    {
        lock (gate)
        {
            var group = Group(me, id);
            var task = TaskOf(group, taskId);
            if (task.Agents.RemoveAll(a => a.Owner == me.Id && a.Id == agentId) == 0) throw new HubProblem(404, "That agent is not on the task");
            store.Put("task", task.Id, task);
            log.Add("agent-off", by: me.Id, to: group.Id);
            TellAgents(group, task);
        }
    }

    /// <summary>The agents of a task changed: the people of the group see the task anew. The group's own line stays as it is.</summary>
    private void TellAgents(ChatDoc group, TaskDoc task)
    {
        var change = new { type = "task", task = TaskView(task) };
        foreach (var member in group.Members) events.Send(member, change);
    }

    /// <summary>Agents that may no longer be on the tasks of a group go from them: those of somebody who became a viewer, or of a maker the group stopped allowing.</summary>
    private void AgentsOff(ChatDoc group, Predicate<TaskAgent> which)
    {
        foreach (var task in TasksOf(group.Id).ToList())
        {
            if (task.Agents.RemoveAll(which) == 0) continue;
            store.Put("task", task.Id, task);
            TellAgents(group, task);
        }
    }

    /// <summary>Somebody left a group or was taken out: they are on none of its tasks any more, and neither are their agents. What they made stays.</summary>
    private void TasksLeft(ChatDoc group, string account)
    {
        foreach (var task in TasksOf(group.Id).Where(t => t.People.Contains(account) || t.Agents.Any(a => a.Owner == account)).ToList())
        {
            task.People.Remove(account);
            task.Agents.RemoveAll(a => a.Owner == account);
            store.Put("task", task.Id, task);
        }
        // The chat of a task is for who is on it: who left the group reads none of them any more.
        foreach (var task in TasksOf(group.Id).ToList())
        {
            if (!chats.TryGetValue(task.Id, out var chat) || chat.Kind != "task" || !chat.Members.Remove(account)) continue;
            if (!chat.Past.Contains(account)) chat.Past.Add(account);
            chat.ReadAt.Remove(account);
            events.Send(account, new { type = "gone", chat = chat.Id });
            if (chat.Members.Count == 0) TaskChatWent(task.Id);
            else Save(chat);
        }
    }

    // ---- the chat of a task ----

    /// <summary>
    /// The chat of a task: a conversation of its own that carries the task's id, for the people on the task
    /// (who made it and who was put on it) and nobody else in the group. It is made when one of them first
    /// opens it; from then on it is read and written like any conversation.
    /// </summary>
    public object TaskChat(Account me, string id, string taskId)
    {
        lock (gate)
        {
            var group = Group(me, id);
            var task = TaskOf(group, taskId);
            if (!OnTask(task, me.Id)) throw new HubProblem(403, "Only who is on a task reads its chat");
            if (!chats.TryGetValue(task.Id, out var chat))
            {
                var on = new[] { task.Maker }.Concat(task.People).Distinct().Where(group.Members.Contains).ToList();
                chat = new ChatDoc { Id = task.Id, Kind = "task", Name = task.Title, Members = on, LastAt = Now() };
                chats[chat.Id] = chat;
                Save(chat);
            }
            return new { id = chat.Id };
        }
    }

    /// <summary>The group a task's chat belongs to.</summary>
    private ChatDoc GroupOfTask(ChatDoc chat) =>
        tasks.TryGetValue(chat.Id, out var task) && chats.TryGetValue(task.Group, out var group) ? group : throw new HubProblem(404, "That task is gone");

    /// <summary>A task went: what was said about it and the files sent there go with it.</summary>
    private void TaskChatWent(string taskId)
    {
        if (!chats.TryGetValue(taskId, out var chat) || chat.Kind != "task") return;
        foreach (var member in chat.Members) events.Send(member, new { type = "gone", chat = chat.Id });
        chats.Remove(chat.Id);
        typing.Remove(chat.Id);
        store.Drop("chat", chat.Id);
        store.DropMessages(chat.Id);
        foreach (var file in store.All<FileDoc>("file").Where(f => f.Chats.Contains(chat.Id))) Release(file, chat.Id);
    }

    /// <summary>A group went: its tasks go with it.</summary>
    private void TasksWent(ChatDoc group)
    {
        foreach (var task in TasksOf(group.Id).ToList())
        {
            tasks.Remove(task.Id);
            store.Drop("task", task.Id);
            TaskChatWent(task.Id);
        }
    }
}
