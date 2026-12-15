using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using Microsoft.Data.Sqlite;

namespace Branchy.Service;

/// <summary>One conversation with one agent (or one plain shell), as the node keeps it.</summary>
public sealed class Conversation
{
    public string Id { get; set; } = "";
    public string Title { get; set; } = "New conversation";
    /// <summary>claude, codex, example or shell.</summary>
    public string Tool { get; set; } = "claude";
    /// <summary>The model as the screens name it ("Fable 5.2").</summary>
    public string Model { get; set; } = "";
    /// <summary>The subscription or key it runs on (an id from the list of subscriptions).</summary>
    public string Account { get; set; } = "";
    public string Effort { get; set; } = "High";
    /// <summary>Manual, Accept edits, Plan, Auto or Bypass permissions.</summary>
    public string Mode { get; set; } = "Manual";
    public string Folder { get; set; } = "";
    public bool Pinned { get; set; }
    /// <summary>
    /// The account on the hub whose conversation this is (its id there). One Branchy can hold several accounts,
    /// and each sees its own conversations. Nothing: it was made before conversations knew their account, and
    /// waits for the account that takes those (Engine.TakeOld).
    /// </summary>
    public string Owner { get; set; } = "";
    public long CreatedAt { get; set; }
    public long UpdatedAt { get; set; }
    /// <summary>rest, working, approve, asks, replied, stopped, limit or failed.</summary>
    public string State { get; set; } = "rest";
    /// <summary>What it does right now: the word ("Reading…"), what its face does, and the step beside the word.</summary>
    public string Word { get; set; } = "";
    public string Face { get; set; } = "";
    public string Step { get; set; } = "";
    /// <summary>One line for lists: what it last said or wants.</summary>
    public string Last { get; set; } = "";
    /// <summary>When the turn that is running began (milliseconds); 0 when nothing runs.</summary>
    public long WorkingSince { get; set; }
    /// <summary>Messages written while it worked that it has not read yet: kept for when it finishes, or given to it to read after the step it is at.</summary>
    public List<Queued> Queue { get; set; } = [];
    /// <summary>The tool's own id of this conversation, per subscription, to continue it.</summary>
    public Dictionary<string, string> Sessions { get; set; } = [];
    /// <summary>Other conversations it may read.</summary>
    public List<string> Reads { get; set; } = [];
    /// <summary>Of those, the ones a message of his already carries: a new one stands in the box until his next message.</summary>
    public List<string> ReadsTold { get; set; } = [];
    /// <summary>When a used-up subscription is back (milliseconds), while the state is "limit".</summary>
    public long LimitUntil { get; set; }
    /// <summary>Whether it goes on by itself when its used-up subscription is back, where he said so for this conversation alone. Nothing: as its model is set.</summary>
    public bool? Resume { get; set; }
    /// <summary>He chose to wait for the used-up subscription. Gone with its next turn.</summary>
    public bool Waits { get; set; }
    /// <summary>
    /// Branchy was closed under it, and he is asked whether it goes on: "work" when it was working, "wait" when
    /// it waited for a used-up subscription that came back meanwhile. Nothing starts by itself after a start.
    /// Gone with its next turn, or when he says it stays stopped.
    /// </summary>
    public string Cut { get; set; } = "";
    /// <summary>What he allowed for good in this conversation: the tool and what it wanted, as he saw them.</summary>
    public List<string> Allowed { get; set; } = [];
    /// <summary>The task of a group this conversation is the work on (the hub's ids of both), or nothing.</summary>
    public string Group { get; set; } = "";
    public string GroupTask { get; set; } = "";
    /// <summary>The account on the hub that put it on that task: the agent there is that account's own.</summary>
    public string GroupAs { get; set; } = "";
    /// <summary>What that task is: its title and what it is about, as they stood when the conversation began. The agent is told it before the first message.</summary>
    public string Brief { get; set; } = "";
    /// <summary>It leads other agents on its task: it gives them jobs and is given their reports (Leads.cs).</summary>
    public bool Leads { get; set; }
    /// <summary>The models a lead may bring in, each with the subscription it runs on, as he ticked them before the first message.</summary>
    public List<MayUse> May { get; set; } = [];
    /// <summary>A lead asks him before it adds an agent.</summary>
    public bool MayAsk { get; set; } = true;
    /// <summary>The lead this agent works under (that conversation's id), or nothing: then he talks to it himself.</summary>
    public string Under { get; set; } = "";
    /// <summary>What its lead last gave it to do.</summary>
    public string Job { get; set; } = "";
    /// <summary>What a lead is told with its next turn: the reports of its agents, and what he changed among them.</summary>
    public List<LeadNote> Notes { get; set; } = [];
    /// <summary>How many turns a lead took by itself since his last message to it.</summary>
    public int Rounds { get; set; }
    /// <summary>What its turns took so far: tokens, as far as the tool says them, and the time it was at work (milliseconds).</summary>
    public long Tokens { get; set; }
    public long WorkedMs { get; set; }
    public int NextSeq { get; set; }
}

/// <param name="Given">True while the agent has it and has not read it yet (a tool that hears him while it works reads it after a step).</param>
/// <param name="By">On a job its lead gave it while it worked: the lead's model.</param>
public sealed record Queued(string Id, string Text, string[] Files, bool Given = false, string By = "");

/// <summary>A model a lead may bring in, and the subscription it runs on.</summary>
public sealed record MayUse(string Model, string Account);

/// <summary>Something a lead is told with its next turn. A report ("report") also stands in that turn as a step: whose result it got.</summary>
public sealed record LeadNote(string Kind, string Who, string Text);

/// <summary>A conversation that was connected with a message of his: what it was called then, and its model.</summary>
public sealed record ReadMark(string Id, string Title, string Model);

/// <summary>Where in a turn's text a message of the agent begins, and when it began (ms).</summary>
public sealed record Said(int From, long At);

/// <summary>One line of the agent's own list of what it is going to do: todo, doing or done.</summary>
public sealed class PlanStep
{
    /// <summary>The tool's own number for the line, where it gives one (Claude Code's task tools); empty otherwise.</summary>
    public string Id { get; set; } = "";
    public string Text { get; set; } = "";
    public string State { get; set; } = "todo";
}

/// <summary>One thing in a conversation: his message, a turn of the agent, a question for his go-ahead, a note.</summary>
public sealed class Item
{
    public string Id { get; set; } = "";
    public int Seq { get; set; }
    /// <summary>me, turn, ask, note, offer (a lead wants to add an agent) or question (a lead asks him something).</summary>
    public string Kind { get; set; } = "";
    public long At { get; set; }
    public string Text { get; set; } = "";
    public string[] Files { get; set; } = [];
    /// <summary>On a message of his: the conversations he connected since the message before.</summary>
    public List<ReadMark> Reads { get; set; } = [];
    /// <summary>On a message that is not his: the model of the lead that gave this job.</summary>
    public string By { get; set; } = "";

    // a turn
    public string Model { get; set; } = "";
    /// <summary>working, done, stopped or failed.</summary>
    public string State { get; set; } = "";
    public long EndedAt { get; set; }
    public List<Step> Steps { get; set; } = [];
    /// <summary>Where in the text a new message of the agent begins: it says something, works, and says something again.</summary>
    public List<int> Cuts { get; set; } = [];
    /// <summary>When each message of the agent began.</summary>
    public List<Said> Says { get; set; } = [];
    /// <summary>The agent's own list of what it is going to do, as it last wrote it. Empty when it keeps none.</summary>
    public List<PlanStep> Plan { get; set; } = [];
    /// <summary>He asked this turn with /make-skill: only then the block it closes with is kept as a skill of his.</summary>
    public bool MakesSkill { get; set; }
    public string Error { get; set; } = "";

    // a question for his go-ahead
    public string Tool { get; set; } = "";
    public string Command { get; set; } = "";
    /// <summary>waiting, allowed or denied. On a question of a lead: waiting or answered.</summary>
    public string Answer { get; set; } = "";

    // a lead wants to add an agent (the model, the subscription, why; the text is the job), or asks him something (the text)
    public string Account { get; set; } = "";
    public string Why { get; set; } = "";
    /// <summary>The agent a question is asked for.</summary>
    public string For { get; set; } = "";
    /// <summary>The answers he can choose from; none when he writes his own.</summary>
    public string[] Options { get; set; } = [];
    /// <summary>Several of them can be ticked.</summary>
    public bool Many { get; set; }
}

/// <summary>One step of a turn: thinking, reading a file, an edit with its lines, a command with what it printed.</summary>
public sealed class Step
{
    public string Id { get; set; } = "";
    /// <summary>think, read, write or run: what the face does meanwhile.</summary>
    public string Face { get; set; } = "think";
    public string Word { get; set; } = "Thinking…";
    public string Text { get; set; } = "";
    public string File { get; set; } = "";
    public int Added { get; set; }
    public int Removed { get; set; }
    /// <summary>The changed lines of an edit: each begins with "+", "-" or a space.</summary>
    public List<string> Lines { get; set; } = [];
    public string Output { get; set; } = "";
    public bool Done { get; set; }
    /// <summary>How much of the turn's text stood when this step began: the screens show a step before the message that followed it.</summary>
    public int Said { get; set; }
    /// <summary>When it began (ms).</summary>
    public long Time { get; set; }
}

/// <summary>What the node keeps, in one SQLite file. Everything is stored as JSON under an id, so the shapes can grow.</summary>
public sealed class Store : IDisposable
{
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { DefaultIgnoreCondition = JsonIgnoreCondition.Never };

    private readonly SqliteConnection _db;
    private readonly object _lock = new();
    private readonly Timer _copies;

    public Store(string folder)
    {
        Directory.CreateDirectory(folder);
        _db = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = Path.Combine(folder, "node.db") }.ToString());
        _db.Open();
        Run("PRAGMA journal_mode=WAL");
        Run("CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, json TEXT NOT NULL)");
        Run("CREATE TABLE IF NOT EXISTS conversations (id TEXT PRIMARY KEY, json TEXT NOT NULL)");
        Run("CREATE TABLE IF NOT EXISTS items (conversation TEXT NOT NULL, seq INTEGER NOT NULL, json TEXT NOT NULL, PRIMARY KEY (conversation, seq))");
        // A copy of node.db once a day in "backups" beside it, the newest seven kept. Looked at now and every hour.
        _copies = new Timer(_ => Copy(folder), null, TimeSpan.Zero, TimeSpan.FromHours(1));
    }

    private static void Copy(string folder)
    {
        try
        {
            Branchy.Shared.Backups.Daily(folder, "node");
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or InvalidDataException or SqliteException)
        {
            Console.Error.WriteLine("No copy of node.db was made: " + e.Message);
        }
    }

    private void Run(string sql, params (string Name, object Value)[] values)
    {
        using var command = _db.CreateCommand();
        command.CommandText = sql;
        foreach (var (name, value) in values) command.Parameters.AddWithValue(name, value);
        command.ExecuteNonQuery();
    }

    private List<string> Read(string sql, params (string Name, object Value)[] values)
    {
        using var command = _db.CreateCommand();
        command.CommandText = sql;
        foreach (var (name, value) in values) command.Parameters.AddWithValue(name, value);
        using var reader = command.ExecuteReader();
        var rows = new List<string>();
        while (reader.Read()) rows.Add(reader.GetString(0));
        return rows;
    }

    public JsonObject GetObject(string key)
    {
        lock (_lock)
        {
            var rows = Read("SELECT json FROM kv WHERE key = $k", ("$k", key));
            return rows.Count > 0 && JsonNode.Parse(rows[0]) is JsonObject found ? found : [];
        }
    }

    public void SetObject(string key, JsonNode value)
    {
        lock (_lock) Run("INSERT INTO kv (key, json) VALUES ($k, $j) ON CONFLICT(key) DO UPDATE SET json = $j", ("$k", key), ("$j", value.ToJsonString()));
    }

    public List<Conversation> Conversations()
    {
        lock (_lock)
            return [.. Read("SELECT json FROM conversations").Select(j => JsonSerializer.Deserialize<Conversation>(j, Json)!).OrderByDescending(c => c.UpdatedAt)];
    }

    public Conversation? Conversation(string id)
    {
        lock (_lock)
        {
            var rows = Read("SELECT json FROM conversations WHERE id = $i", ("$i", id));
            return rows.Count > 0 ? JsonSerializer.Deserialize<Conversation>(rows[0], Json) : null;
        }
    }

    public void Save(Conversation conversation)
    {
        lock (_lock)
            Run("INSERT INTO conversations (id, json) VALUES ($i, $j) ON CONFLICT(id) DO UPDATE SET json = $j", ("$i", conversation.Id), ("$j", JsonSerializer.Serialize(conversation, Json)));
    }

    public void Delete(string conversation)
    {
        lock (_lock)
        {
            Run("DELETE FROM items WHERE conversation = $i", ("$i", conversation));
            Run("DELETE FROM conversations WHERE id = $i", ("$i", conversation));
        }
    }

    public List<Item> Items(string conversation)
    {
        lock (_lock)
            return [.. Read("SELECT json FROM items WHERE conversation = $i ORDER BY seq", ("$i", conversation)).Select(j => JsonSerializer.Deserialize<Item>(j, Json)!)];
    }

    public void Save(string conversation, Item item)
    {
        lock (_lock)
            Run("INSERT INTO items (conversation, seq, json) VALUES ($c, $s, $j) ON CONFLICT(conversation, seq) DO UPDATE SET json = $j",
                ("$c", conversation), ("$s", item.Seq), ("$j", JsonSerializer.Serialize(item, Json)));
    }

    /// <summary>Takes one thing out of a conversation by its place: it is kept again at another place.</summary>
    public void Drop(string conversation, int seq)
    {
        lock (_lock)
            Run("DELETE FROM items WHERE conversation = $c AND seq = $s", ("$c", conversation), ("$s", seq));
    }

    public void Dispose()
    {
        _copies.Dispose();
        _db.Dispose();
    }
}
