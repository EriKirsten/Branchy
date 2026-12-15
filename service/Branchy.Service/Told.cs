using System.Text;
using System.Text.RegularExpressions;

namespace Branchy.Service;

/// <summary>Something said earlier in a conversation: by him (or, with By, by the lead that gave a job), or by the agent.</summary>
public sealed record Earlier(bool His, string By, string Text);

/// <summary>A skill of his that goes with a message: its name without the slash, and its text.</summary>
public sealed record SkillTold(string Name, string Text);

/// <summary>A conversation he connected, as a file in the agent's folder.</summary>
public sealed record ReadTold(string Title, string File);

/// <summary>Another agent of his on the same task, as a file in the agent's folder. First: his first words to it.</summary>
public sealed record MateTold(string Model, string First, string File);

/// <summary>An agent a lead has: how it stands (the state of its conversation) and the job it was given.</summary>
public sealed record CrewTold(string Model, string State, string Job)
{
    /// <summary>It is at work or waits for his go-ahead: its report is still to come.</summary>
    public bool Busy => State is "working" or "approve";
}

/// <summary>What a lead is told about leading: the models it may still bring in, and the agents it has.</summary>
public sealed record LeadTold(IReadOnlyList<string> MayBring, IReadOnlyList<CrewTold> Crew);

/// <summary>A block an agent closed its answer with for the node: where it stands in the answer, what it is (give, ask, skill, or nothing known), its head lines and its text.</summary>
public sealed record AnswerBlock(int From, int To, string Kind, IReadOnlyDictionary<string, string> Head, string Body);

/// <summary>
/// What is said between Branchy and an agent, in one place.
///
/// Towards the agent: the features hand over their pieces (the task, what was said so far, what a
/// lead's agents reported, his words or a job, files, skills, what may be read, how a lead leads) and
/// this writes the text. The order of the pieces, their wording and the sentences between them are
/// here and nowhere else. Which pieces a message has stays the business of each feature (Engine.cs,
/// Leads.cs, Reads.cs, Skills.cs). An agent that plays its work (the made-up agent) is given the
/// pieces themselves and never takes a text apart.
///
/// Back from the agent: the blocks an answer closes with for the node (a job to give, a question for
/// him, a skill) are found here. What is done with one is decided by the node (Leads.cs; Engine.cs, MadeSkill).
/// The screens leave a block out while the answer still arrives (src/real/conversation.ts,
/// withoutBlocks): they look for the same opening mark.
/// </summary>
public sealed partial record Told
{
    /// <summary>What Branchy says in his place when he presses Continue, or when an agent goes on by itself.</summary>
    public const string GoOn = "Go on from where you stopped.";

    /// <summary>What a lead is told in his place when it goes on by itself after a report.</summary>
    public const string LeadGoOn = "Go on with the task: give further jobs, ask the owner, or answer the owner when the work is done.";

    /// <summary>What a tool must be told with every message, before everything else (Codex: to keep its list of steps).</summary>
    public string Before { get; init; } = "";

    /// <summary>The agent has no record of this conversation of its own (a new session): it is told the task and what was said so far.</summary>
    public bool Fresh { get; init; }

    /// <summary>The task of a group this conversation is the work on: its title, and what it is about. Empty off a task.</summary>
    public string Task { get; init; } = "";

    /// <summary>What was said before this message, the oldest first.</summary>
    public IReadOnlyList<Earlier> Earlier { get; init; } = [];

    /// <summary>What happened since a lead's last turn.</summary>
    public IReadOnlyList<LeadNote> Notes { get; init; } = [];

    /// <summary>The lead that gives these words as a job. Empty when the words are his.</summary>
    public string By { get; init; } = "";

    /// <summary>His words, or the job.</summary>
    public string Words { get; init; } = "";

    /// <summary>The files he gave with his words, as they lie in the agent's folder.</summary>
    public IReadOnlyList<string> Files { get; init; } = [];

    /// <summary>The skills of his that his words begin with.</summary>
    public IReadOnlyList<SkillTold> Skills { get; init; } = [];

    /// <summary>The conversations he connected, for an agent that opens files.</summary>
    public IReadOnlyList<ReadTold> Reads { get; init; } = [];

    /// <summary>The other agents of his on the task, for an agent that opens files.</summary>
    public IReadOnlyList<MateTold> Mates { get; init; } = [];

    /// <summary>What it may read as text itself, for a model that opens no files.</summary>
    public IReadOnlyList<string> ReadHere { get; init; } = [];

    /// <summary>How it leads. Nothing when it leads no one.</summary>
    public LeadTold? Lead { get; init; }

    /// <summary>The task is told with this message: only an agent without a record of its own hears it again.</summary>
    public string TaskNow => Fresh ? Task : "";

    /// <summary>His words with the files he gave, as the agent reads them; of a job, the job.</summary>
    public string Asked => By.Length > 0 || Files.Count == 0 ? Words : Words + "\n\nFiles for this message:\n" + string.Join("\n", Files.Select(f => "- " + f));

    /// <summary>
    /// The text an agent is given. In this order: what its tool must hear every time; for an agent
    /// without a record of its own, the task and what was said so far; what happened since a lead's last
    /// turn; his words with files and skills, or a job in the lead's name; what it may read; how it leads.
    /// </summary>
    public string Text() => Before + (Fresh ? WithTask(WithEarlier(Message())) : Message());

    /// <summary>
    /// The same for a model that keeps no record and is given a conversation as the messages of both
    /// sides: the earlier ones, then this one with what it may read before it. The task stands before
    /// the first message of his.
    /// </summary>
    public IReadOnlyList<(string Role, string Text)> Messages()
    {
        var said = Earlier.Select(e => (Role: e.His ? "user" : "assistant", e.Text)).ToList();
        var here = new StringBuilder();
        if (ReadHere.Count > 0)
        {
            here.Append("Other conversations of the owner, for you to read. You cannot write there.\n\n");
            foreach (var read in ReadHere) here.Append(read).Append("\n---\n\n");
            here.Append("The owner now writes:\n\n");
        }
        said.Add(("user", here.Append(Message()).ToString()));
        if (Task.Length > 0)
        {
            var first = said.FindIndex(s => s.Role == "user");
            said[first] = ("user", WithTask(said[first].Text));
        }
        return said;
    }

    /// <summary>What an agent on a task of a group is told before the first message: what the task is, and to close with a short report.</summary>
    private string WithTask(string text) => Task.Length == 0 ? text
        : "This conversation is the work on a task of a group. The task:\n\n" + Task
            + "\n\nBegin the work when the owner asks for it: a greeting or a question is answered and nothing more."
            + "\n\nWhen a piece of the work is finished, end your answer with a short report: what changed, what was checked, and what is still open.\n\n" + text;

    /// <summary>How much of what was said so far an agent is told as one text.</summary>
    private const int EarlierMost = 30;

    /// <summary>The earlier messages as text, for an agent that has no record of this conversation of its own.</summary>
    private string WithEarlier(string text)
    {
        if (Earlier.Count == 0) return text;
        var so = new StringBuilder("This conversation so far:\n\n");
        foreach (var said in Earlier.TakeLast(EarlierMost))
            so.Append(!said.His ? "You: " : said.By.Length > 0 ? said.By + ": " : "The owner: ").Append(said.Text).Append("\n\n");
        return so.Append("The owner now writes:\n\n").Append(text).ToString();
    }

    /// <summary>What one message says, without what stands before the first: the notes, the words, what may be read, how it leads.</summary>
    private string Message()
    {
        var text = new StringBuilder();
        // What its agents reported stands before his words.
        if (Notes.Count > 0)
        {
            text.Append("What happened since your last turn:\n\n");
            foreach (var note in Notes)
            {
                if (note.Kind == "report") text.Append("- ").Append(note.Who).Append(" finished its job. Its report:\n\n").Append(note.Text).Append("\n\n");
                else if (note.Kind == "failed") text.Append("- ").Append(note.Who).Append(" did not finish its job: ").Append(note.Text).Append("\n\n");
                else text.Append("- ").Append(note.Text).Append("\n\n");
            }
            text.Append("(That is all that happened.)\n\n");
        }
        if (By.Length > 0)
        {
            // An agent under a lead is given its job in the lead's name: he does not write to it.
            text.Append(By).Append(", the lead on this task, gives you this job:\n\n").Append(Words)
                .Append("\n\nEnd your answer with a short report for the lead: what changed, what was checked, and what is still open. The owner does not write to you. If you cannot go on without an answer, say what you need and end your answer: the lead reads it.");
        }
        else
        {
            text.Append(Asked);
            // A skill of his that the message begins with goes to the agent after his words.
            if (Skills.Count > 0)
            {
                text.Append("\n\nThe owner uses a skill of his for this message: ").Append(string.Join(", ", Skills.Select(s => "/" + s.Name)))
                    .Append(". A skill says how he wants a kind of work done. Follow it.\n");
                foreach (var skill in Skills) text.Append("\n--- /").Append(skill.Name).Append(" ---\n").Append(skill.Text).Append("\n--- end of /").Append(skill.Name).Append(" ---\n");
            }
        }
        // What it may read of his other conversations lies in its folder and is named after his message.
        if (Reads.Count > 0)
            text.Append("\n\nOther conversations of the owner that you may read:\n").Append(string.Join("\n", Reads.Select(r => "- \"" + Plain(r.Title) + "\": " + r.File))).Append('\n');
        if (Mates.Count > 0)
            text.Append("\n\nThe other agents of the owner on this task, whose conversations with him you may read:\n").Append(string.Join("\n", Mates.Select(m => "- " + Plain(m.Model) + ", " + Began(m.First) + ": " + m.File))).Append('\n');
        if (Reads.Count + Mates.Count > 0)
            text.Append("Each is a file in this folder, written anew before every turn of yours. Read one when the owner refers to it. What you change in such a file is thrown away.");
        // A lead is told how it leads with every turn: whom it has, whom it may bring in.
        if (Lead is not null)
        {
            text.Append("\n\nYou lead other agents on this task.").Append(" The owner talks to you alone; your agents are not told what is said here.\n");
            text.Append(Lead.MayBring.Count > 0 ? "You may bring in: " + string.Join(", ", Lead.MayBring) + ".\n" : "You may bring in no further model.\n");
            if (Lead.Crew.Count > 0)
            {
                text.Append("Your agents now:\n");
                foreach (var agent in Lead.Crew) text.Append("- ").Append(agent.Model).Append(": ").Append(Stand(agent)).Append('\n');
            }
            text.Append(LeadHow);
        }
        return text.ToString();
    }

    /// <summary>A title or a name as one line of a list: no line breaks, and no quotation mark that would end it early.</summary>
    public static string Plain(string title) => new string([.. title.Select(c => char.IsControl(c) ? ' ' : c == '"' ? '\'' : c)]).Trim();

    /// <summary>How an agent of the task is told apart from another of the same model: by how he began with it.</summary>
    private static string Began(string first)
    {
        first = first.Trim();
        if (first.Length == 0) return "nothing said yet";
        first = Plain(first);
        return "began with '" + (first.Length > 60 ? first[..60] + "…" : first).Replace(": ", " ") + "'";
    }

    /// <summary>Where an agent stands, in the words its lead is told.</summary>
    private static string Stand(CrewTold agent) => agent.State switch
    {
        "working" => "working on \"" + FirstLine(agent.Job, 90) + "\"",
        "approve" => "waits for the owner's go-ahead",
        "limit" => "paused, its subscription is used up",
        "stopped" => "stopped",
        "failed" => "did not finish",
        _ => agent.Job.Length > 0 ? "finished" : "has no job yet",
    };

    private static string FirstLine(string text, int most)
    {
        var line = (text ?? "").Trim().Split('\n')[0].Trim();
        return line.Length > most ? line[..most].TrimEnd() + "…" : line;
    }

    /// <summary>How a lead says what it wants of the node: the blocks <see cref="Blocks"/> reads.</summary>
    private const string LeadHow = """
        To give work to an agent, put a block like this at the end of your answer, one block per job:
        ```branchy
        give: the model's name
        why: one line the owner reads
        The whole job in your own words: what to do, where, and what to check.
        ```
        An agent starts when your answer has ended and works in this folder. When it finishes you are given its report and go on from there, so do not wait for it inside your answer. Give one agent one job at a time, and do small things yourself.
        To ask the owner what only they can decide, put one block like this at the end of your answer instead of guessing:
        ```branchy
        ask: the question in one sentence
        for: the agent that needs the answer
        options: first answer | second answer
        ```
        Leave "options" out when the owner should write the answer, and add "many: yes" when several answers may be ticked. Leave "for" out when the question is your own. Ask one question at a time.
        """;

    /// <summary>A block for the node: three backticks and the word branchy, to the next three backticks or the end of the answer.</summary>
    [GeneratedRegex(@"```branchy[^\n]*\n(.*?)(?:\n[ \t]*```[ \t]*|\z)", RegexOptions.Singleline)]
    private static partial Regex BlockPattern();

    [GeneratedRegex(@"^\s*(give|why|ask|for|options|many)\s*:\s*(.*)$", RegexOptions.IgnoreCase)]
    private static partial Regex HeadLine();

    /// <summary>
    /// The blocks in an answer, in the order they stand. A block whose first line is "skill:" and a name
    /// is a skill: the name is its head, the rest its text. Any other is read as head lines (give, why,
    /// ask, for, options, many) and the text after them: with "give" it is a job, with "ask" a question.
    /// This only reads. Whether a block is acted on is the node's decision: a skill is kept only when he
    /// asked for one, a job is given only to a model he ticked.
    /// </summary>
    public static IReadOnlyList<AnswerBlock> Blocks(string answer)
    {
        var blocks = new List<AnswerBlock>();
        foreach (Match match in BlockPattern().Matches(answer ?? ""))
        {
            var raw = match.Groups[1].Value.Replace("\r\n", "\n", StringComparison.Ordinal);
            var to = match.Index + match.Length;
            var inside = raw.Trim();
            var line = inside.IndexOf('\n');
            var first = line < 0 ? inside : inside[..line];
            if (first.StartsWith("skill:", StringComparison.OrdinalIgnoreCase))
            {
                blocks.Add(new AnswerBlock(match.Index, to, "skill", new Dictionary<string, string> { ["skill"] = first[(first.IndexOf(':') + 1)..] }, line < 0 ? "" : inside[(line + 1)..]));
                continue;
            }
            var head = new Dictionary<string, string>();
            var lines = raw.Split('\n');
            var at = 0;
            for (; at < lines.Length; at += 1)
            {
                var named = HeadLine().Match(lines[at]);
                if (!named.Success) break;
                head[named.Groups[1].Value.ToLowerInvariant()] = named.Groups[2].Value.Trim();
            }
            blocks.Add(new AnswerBlock(match.Index, to, head.ContainsKey("give") ? "give" : head.ContainsKey("ask") ? "ask" : "", head, string.Join("\n", lines.Skip(at)).Trim()));
        }
        return blocks;
    }
}
