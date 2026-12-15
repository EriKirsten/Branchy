using System.Diagnostics;
using System.Runtime.CompilerServices;
using System.Runtime.Versioning;
using System.Text;
using System.Text.Json;
using System.Threading.Channels;

namespace Branchy.Service;

/// <summary>What a turn is started with.</summary>
/// <param name="Mode">Manual, Accept edits, Plan, Auto or Bypass permissions.</param>
/// <param name="Told">What the agent is told with it, piece by piece (Told.cs).</param>
public sealed record TurnStart(string Tool, string Home, string Folder, string ModelId, string Effort, string Mode, string Session, Told Told)
{
    /// <summary>What it is told, as the one text a tool is given.</summary>
    public string Prompt => Told.Text();
}

/// <summary>One turn of an agent, running. It prints lines of JSON; a few things can be said to it meanwhile.</summary>
public interface IAgentRun : IAsyncDisposable
{
    IAsyncEnumerable<string> Lines(CancellationToken stop);
    /// <summary>True when this tool hears him while it works. Whether it still does at this point of its turn, the turn's life says.</summary>
    bool TakesMessages { get; }
    /// <summary>
    /// Gives it a message. With an id, the tool says the id again on the line that tells it has read
    /// the message: after the step it is at, or in a turn of its own when it had finished meanwhile.
    /// </summary>
    Task Say(string text, string id = "");
    /// <summary>Takes back a message it was given and has not read yet.</summary>
    Task Unsay(string id);
    Task Answer(string request, bool allow, JsonElement input);
    Task Interrupt();
    /// <summary>The turn is over, and nothing the agent started still runs: no more lines are wanted.</summary>
    void Done();
    /// <summary>Nothing more will be said to it: a tool that only waited for words ends by itself.</summary>
    void CloseInput();
    /// <summary>What the tool wrote as errors, once it has ended.</summary>
    string Errors { get; }
}

/// <summary>
/// A tool that runs inside WSL, started through the helper script (Wsl.cs): its process, what it wrote
/// as errors, and the end of it. What is said to it, and how, is the tool's own (ClaudeCode.cs,
/// Codex.cs). Nothing typed by anyone goes onto the command line.
/// </summary>
[SupportedOSPlatform("windows")]
public abstract class WslRun : IAgentRun
{
    private readonly Process _process;
    private readonly StringBuilder _errors = new();
    private readonly SemaphoreSlim _write = new(1, 1);

    /// <param name="mode">The tool's own word for what it may do without asking.</param>
    /// <param name="effort">The tool's own word for how hard it thinks, or "-".</param>
    protected WslRun(WslHost wsl, TurnStart start, string mode, string effort)
    {
        var words = new[] { "run", start.Tool, wsl.Word(start.Home), start.ModelId.Length > 0 ? start.ModelId : "-", WslHost.Session(start.Session), mode, effort };
        _process = wsl.Start(start.Folder, words);
        _process.ErrorDataReceived += (_, e) => { if (e.Data is { } line) lock (_errors) _errors.AppendLine(line); };
        _process.BeginErrorReadLine();
    }

    /// <summary>The conversation's folder as a tool inside WSL sees it, made when it is not there yet.</summary>
    public static string FolderOf(ToolSeat seat) => new ConversationFolder(seat.Wsl, seat.Folder).Ensure();

    public abstract bool TakesMessages { get; }

    public virtual void Done() { }

    /// <summary>True when no further line is wanted: the reading stops and the tool is let go.</summary>
    protected virtual bool Enough => false;

    public void CloseInput()
    {
        try { _process.StandardInput.Close(); }
        catch (Exception e) when (e is IOException or InvalidOperationException or ObjectDisposedException) { }
    }

    public string Errors
    {
        get
        {
            lock (_errors)
            {
                var lines = _errors.ToString().Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                    .Where(l => !l.Contains("cannot set terminal process group") && !l.Contains("no job control in this shell"));
                var text = string.Join("\n", lines);
                return text.Length > 1200 ? text[^1200..] : text;
            }
        }
    }

    /// <summary>One line of JSON onto the tool's input.</summary>
    protected async Task Write(object message)
    {
        await _write.WaitAsync();
        try
        {
            if (_process.HasExited) return;
            await _process.StandardInput.WriteLineAsync(JsonSerializer.Serialize(message));
            await _process.StandardInput.FlushAsync();
        }
        catch (Exception e) when (e is IOException or InvalidOperationException or ObjectDisposedException)
        {
            // The tool has ended.
        }
        finally
        {
            _write.Release();
        }
    }

    /// <summary>Everything a tool is to read, at once: it starts when its input ends.</summary>
    protected void WriteAll(string text)
    {
        _process.StandardInput.Write(text);
        _process.StandardInput.Close();
    }

    public virtual Task Say(string text, string id = "") => Task.CompletedTask;
    public virtual Task Unsay(string id) => Task.CompletedTask;
    public virtual Task Answer(string request, bool allow, JsonElement input) => Task.CompletedTask;
    public abstract Task Interrupt();

    /// <summary>Whatever the tool makes of a stop, it must not go on for long.</summary>
    protected void KillAfter(int seconds) => _ = Task.Run(async () =>
    {
        await Task.Delay(TimeSpan.FromSeconds(seconds));
        Kill();
    });

    public async IAsyncEnumerable<string> Lines([EnumeratorCancellation] CancellationToken stop)
    {
        while (await _process.StandardOutput.ReadLineAsync(stop) is { } line)
        {
            if (line.Length > 0) yield return line;
            if (Enough) break;
        }
        CloseInput();
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(stop);
        limit.CancelAfter(TimeSpan.FromSeconds(5));
        try { await _process.WaitForExitAsync(limit.Token); }
        catch (OperationCanceledException) { Kill(); }
    }

    private void Kill()
    {
        try { if (!_process.HasExited) _process.Kill(entireProcessTree: true); }
        catch (Exception e) when (e is InvalidOperationException or System.ComponentModel.Win32Exception) { }
    }

    public ValueTask DisposeAsync()
    {
        Kill();
        _process.Dispose();
        return ValueTask.CompletedTask;
    }
}

/// <summary>
/// The made-up agent of Branchy Dev as a tool: it runs nothing, it only names the files it plays under
/// the conversation's folder. It speaks the lines of Claude Code, and names a conversation after his
/// first words, so that can be tried at no cost too.
/// </summary>
public sealed class ExampleAgent : AgentTool
{
    public override string Id => Catalogue.Example.Tool;

    public override IAgentRun Start(TurnStart start, ToolSeat seat) => new ExampleRun(start with { Folder = seat.Folder });

    public override async Task<string> Name(WslHost wsl, string home, string modelId, string asked, string answered)
    {
        await Task.Delay(300);
        return string.Join(' ', asked.Split([' ', '\n', '\r', '\t'], StringSplitOptions.RemoveEmptyEntries).Take(4));
    }
}

/// <summary>
/// The made-up agent of Branchy Dev. It costs nothing and plays a short piece of work in the same
/// lines Claude Code prints: it thinks, reads a file, wants a go-ahead for a command, edits a file
/// and answers. So everything a real agent sets in motion can be tried without one.
/// </summary>
public sealed class ExampleRun(TurnStart start) : IAgentRun
{
    private readonly Channel<string> _lines = Channel.CreateUnbounded<string>();
    private readonly Channel<bool> _answers = Channel.CreateUnbounded<bool>();
    private readonly CancellationTokenSource _stop = new();
    /// <summary>What he wrote while it worked and it has not read yet.</summary>
    private readonly List<(string Id, string Text)> _said = [];

    /// <summary>The helper hears nothing while it works, as Codex: so what happens to a message then can be tried too.</summary>
    public bool TakesMessages => start.ModelId != "example-helper";
    public string Errors => "";
    private volatile bool _done;
    /// <summary>As with the real tool: once the turn is called over, no further line of it is read.</summary>
    public void Done() => _done = true;
    public void CloseInput() { }

    public Task Say(string text, string id = "")
    {
        lock (_said) _said.Add((id, text));
        return Task.CompletedTask;
    }

    public Task Unsay(string id)
    {
        lock (_said) _said.RemoveAll(s => s.Id == id);
        return Task.CompletedTask;
    }

    /// <summary>
    /// It reads what he wrote meanwhile, the way Claude Code does after a step: one line per message
    /// that says the message again with its id. Answers what it read.
    /// </summary>
    private string[] Hear()
    {
        (string Id, string Text)[] now;
        lock (_said)
        {
            now = [.. _said];
            _said.Clear();
        }
        foreach (var (id, text) in now)
            Emit(id.Length > 0
                ? new { type = "user", message = new { role = "user", content = text }, uuid = id, isReplay = true }
                : (object)new { type = "user", message = new { role = "user", content = text }, isReplay = true });
        return [.. now.Select(n => n.Text)];
    }

    /// <summary>After a step: what he wrote while it worked is read, and it says so before it goes on.</summary>
    private async Task Heard(CancellationToken stop)
    {
        var heard = Hear();
        if (heard.Length > 0) await Text("You wrote while I worked: \"" + string.Join("\" and \"", heard) + "\". I take that into account.", stop);
    }

    public Task Answer(string request, bool allow, JsonElement input)
    {
        _answers.Writer.TryWrite(allow);
        return Task.CompletedTask;
    }

    public Task Interrupt()
    {
        _stop.Cancel();
        return Task.CompletedTask;
    }

    public async IAsyncEnumerable<string> Lines([EnumeratorCancellation] CancellationToken stop)
    {
        _ = Task.Run(Play, CancellationToken.None);
        await foreach (var line in _lines.Reader.ReadAllAsync(stop))
        {
            yield return line;
            if (_done) { _stop.Cancel(); break; }
        }
    }

    private void Emit(object line) => _lines.Writer.TryWrite(JsonSerializer.Serialize(line));

    private void Start(int index, object block) => Emit(new { type = "stream_event", @event = new { type = "content_block_start", index, content_block = block } });

    private async Task Text(string text, CancellationToken stop)
    {
        Emit(new { type = "stream_event", @event = new { type = "message_start" } });
        Start(0, new { type = "text" });
        foreach (var word in text.Split(' '))
        {
            Emit(new { type = "stream_event", @event = new { type = "content_block_delta", index = 0, delta = new { type = "text_delta", text = word + " " } } });
            await Task.Delay(35, stop);
        }
    }

    private async Task<string> Tool(string name, object input, string result, int ms, CancellationToken stop)
    {
        var id = "ex_" + Guid.NewGuid().ToString("n")[..10];
        Start(0, new { type = "tool_use", id, name });
        Emit(new { type = "assistant", message = new { role = "assistant", content = new object[] { new { type = "tool_use", id, name, input } } } });
        await Task.Delay(ms, stop);
        Emit(new { type = "user", message = new { role = "user", content = new object[] { new { type = "tool_result", tool_use_id = id, content = result } } } });
        return id;
    }

    /// <summary>Its list of what it is going to do, the way Claude Code writes one: the lines before "at" are done, that one is being done.</summary>
    private void Plan(int at)
    {
        var lines = new[] { "Read the notes", "Run the tests", "Make the edit" };
        var id = "ex_" + Guid.NewGuid().ToString("n")[..10];
        Emit(new { type = "assistant", message = new { role = "assistant", content = new object[] { new { type = "tool_use", id, name = "TodoWrite",
            input = new { todos = lines.Select((content, i) => new { content, status = i < at ? "completed" : i == at ? "in_progress" : "pending" }) } } } } });
    }

    /// <summary>A line of its list the way Claude Code's newer tools keep one: made with TaskCreate, which answers with the line's number.</summary>
    private void Line(string number, string subject)
    {
        var id = "ex_" + Guid.NewGuid().ToString("n")[..10];
        Emit(new { type = "assistant", message = new { role = "assistant", content = new object[] { new { type = "tool_use", id, name = "TaskCreate", input = new { subject } } } } });
        Emit(new { type = "user", message = new { role = "user", content = new object[] { new { type = "tool_result", tool_use_id = id, content = "Task #" + number + " created" } } }, tool_use_result = new { task = new { id = number, subject } } });
    }

    /// <summary>A line of that list moves on (TaskUpdate).</summary>
    private void Moved(string number, string status)
    {
        var id = "ex_" + Guid.NewGuid().ToString("n")[..10];
        Emit(new { type = "assistant", message = new { role = "assistant", content = new object[] { new { type = "tool_use", id, name = "TaskUpdate", input = new { taskId = number, status } } } } });
        Emit(new { type = "user", message = new { role = "user", content = new object[] { new { type = "tool_result", tool_use_id = id, content = "Updated task #" + number } } } });
    }

    private async Task Play()
    {
        var stop = _stop.Token;
        var session = start.Session.Length > 0 ? start.Session : Guid.NewGuid().ToString();
        // It plays its work from the pieces it is told (Told.cs) and takes no text apart: it quotes only his words.
        var told = start.Told;
        var asked = told.Asked.Trim();
        // On a task of a group it is told what the task is before his words: it says so.
        var onTask = told.TaskNow.Length > 0 ? " It is the work on the task \"" + told.TaskNow.Split('\n')[0].Trim() + "\"." : "";
        // A lead is told how it leads: whom it may bring in and whom it has. It plays a lead with them.
        var leading = told.Lead is not null;
        var mayBring = told.Lead?.MayBring ?? [];
        var crew = told.Lead?.Crew.Select(agent => (Name: agent.Model, Working: agent.Busy)).ToList() ?? [];
        // What its agents reported stands before his words: it names whose report it read.
        var noted = told.Notes.Count > 0;
        var reports = told.Notes.Where(note => note.Kind == "report").Select(note => note.Who).ToList();
        // Under a lead it is given a job in the lead's name: it quotes the job, and says who gave it.
        var gave = told.By;
        // It names what it may read: the task's other agents by their models, what he connected by its title.
        var mayMates = told.Mates.Count > 0 ? " On this task I may read " + string.Join(" and ", told.Mates.Select(mate => Told.Plain(mate.Model))) + "." : "";
        var mayRead = told.Reads.Count > 0 ? " I may read " + string.Join(" and ", told.Reads.Select(read => "\"" + Told.Plain(read.Title) + "\"")) + "." : "";
        // A skill of his comes with his words: it names it.
        var withSkill = told.Skills.Count > 0 ? " I was given your skill " + string.Join(" and ", told.Skills.Select(skill => "/" + skill.Name)) + " with it." : "";
        // Asked to make a skill, it closes with one in a block, as the skill says: four made-up lines.
        if (told.Skills.Any(skill => skill.Name == Skills.MakeSkill))
            withSkill += "\n\n```branchy\nskill: example-skill\nDoes the work the way the example agent of Branchy Dev played it.\n\n1. Read two files.\n2. Run the tests.\n3. Make one edit.\n```";
        var quoted = asked.Length > 60 ? asked[..60] + "…" : asked;
        try
        {
            Emit(new { type = "system", subtype = "init", session_id = session });

            if (asked.Contains("silent", StringComparison.OrdinalIgnoreCase))
            {
                // A way to try a tool that ends without a word: write "silent" in the message.
                Emit(new { type = "result", subtype = "success", is_error = false, result = "", session_id = session });
                return;
            }

            if (asked.Contains("restarted", StringComparison.OrdinalIgnoreCase))
            {
                // A way to try a session that was cut off while commands ran: write "restarted" in the message.
                // Claude Code then closes a notice of its own about those commands first, without a word, and
                // answers his message after that closing line.
                Emit(new { type = "system", subtype = "task_notification", task_id = "ex_gone", status = "stopped", output_file = "", summary = "A command did not finish before the session ended" });
                Emit(new { type = "result", subtype = "success", is_error = false, result = "", session_id = session });
                await Task.Delay(1500, stop);
                Start(0, new { type = "thinking" });
                await Task.Delay(1200, stop);
                await Text("The session was restarted while a command ran, so I look at what was finished and go on from there. This is the example agent of Branchy Dev: nothing ran, it only plays that case.", stop);
                Emit(new { type = "result", subtype = "success", is_error = false, result = "", session_id = session, usage = new { input_tokens = 600, cache_creation_input_tokens = 0, cache_read_input_tokens = 1900, output_tokens = 70 } });
                return;
            }

            Start(0, new { type = "thinking" });
            await Task.Delay(1400, stop);

            // A way to try the meter of a subscription: write "meter" in the message, and it says how full it is the
            // way Claude Code does with every turn (five hours at 24%, seven days at 31%).
            if (asked.Contains("meter", StringComparison.OrdinalIgnoreCase))
            {
                var soon = DateTimeOffset.UtcNow.AddHours(3).ToUnixTimeSeconds();
                var later = DateTimeOffset.UtcNow.AddDays(4).ToUnixTimeSeconds();
                Emit(new
                {
                    type = "rate_limit_event",
                    rate_limit_info = new
                    {
                        status = "allowed", resetsAt = soon, rateLimitType = "five_hour",
                        unifiedWindows = new { five_hour = new { utilization = 0.24, resetsAt = soon, status = "allowed" }, seven_day = new { utilization = 0.31, resetsAt = later, status = "allowed" } },
                    },
                });
            }
            if (asked.Contains("limit", StringComparison.OrdinalIgnoreCase))
            {
                // A way to try what happens when a subscription is used up: write "limit" in the message.
                Emit(new { type = "rate_limit_event", rate_limit_info = new { status = "rejected", resetsAt = DateTimeOffset.UtcNow.AddMinutes(2).ToUnixTimeSeconds() } });
                Emit(new { type = "result", subtype = "error_during_execution", is_error = true, result = "Usage limit reached. It resets in two minutes.", session_id = session });
                return;
            }

            if (leading && (mayBring.Count > 0 || crew.Count > 0))
            {
                // A way to try a lead: it leads. It gives a job to each of the first two models it may bring in, or
                // passes his words on to the agent it has; with "question" in the message it asks him instead
                // ("question list" to tick, "question text" to write); and it says whose report it read.
                static string Names(IEnumerable<string> names) => string.Join(" and ", names);
                if (reports.Count > 0)
                {
                    var still = crew.Where(c => c.Working).Select(c => c.Name).ToList();
                    await Text("I read the report of " + Names(reports) + ". " + (still.Count > 0 ? Names(still) + (still.Count > 1 ? " are" : " is") + " still at work."
                        : "All parts are in. This is the example agent of Branchy Dev: it led no real work, it only plays a lead."), stop);
                }
                else if (noted)
                {
                    // It was told something else (he said no to an agent, he moved one): it only says that it knows.
                    await Text("I take note of that and go on with the agents I have. This is the example agent of Branchy Dev: it only plays a lead.", stop);
                }
                else if (asked.Contains("question", StringComparison.OrdinalIgnoreCase))
                {
                    var list = asked.Contains("list", StringComparison.OrdinalIgnoreCase);
                    var own = asked.Contains("text", StringComparison.OrdinalIgnoreCase);
                    var block = "ask: " + (list ? "Which pages get the new summary?" : own ? "What should the summary say when the delivery is free?" : "May the delivery prices be kept for a day, or must they be read on every order?")
                        + (crew.Count > 0 ? "\nfor: " + crew[0].Name : "")
                        + (list ? "\noptions: Cart | Checkout, step two | Order confirmation | Order email\nmany: yes" : own ? "" : "\noptions: Every order | Keep for a day");
                    await Text("I need one thing from you before I go on.\n\n```branchy\n" + block + "\n```", stop);
                }
                else
                {
                    await Tool("Read", new { file_path = "notes/example.md" }, "# Example\n\nThis file exists only in the example agent's head.", 1100, stop);
                    var jobs = crew.Count > 0
                        ? new[] { (To: crew[0].Name, Why: "", Job: "Take this into account: " + quoted) }
                        : [.. mayBring.Take(2).Select((name, i) => (To: name, Why: i == 0 ? "to build the first part" : "to check the first part", Job: (i == 0 ? "Build the first part of: " : "Write the checks for: ") + quoted))];
                    await Text((crew.Count > 0 ? "I pass that on to " + crew[0].Name + "." : "I split the work between " + Names(jobs.Select(j => j.To)) + ".")
                        + string.Concat(jobs.Select(j => "\n\n```branchy\ngive: " + j.To + (j.Why.Length > 0 ? "\nwhy: " + j.Why : "") + "\n" + j.Job + "\n```")), stop);
                }
                Emit(new { type = "result", subtype = "success", is_error = false, result = "", session_id = session, usage = new { input_tokens = 800, cache_creation_input_tokens = 0, cache_read_input_tokens = 1700, output_tokens = 110 } });
                return;
            }

            if (asked.Contains("background", StringComparison.OrdinalIgnoreCase))
            {
                // A way to try work left running in the background: write "background" in the message. It ends
                // its turn while a command still runs, and goes on by itself when that is finished, as Claude Code does.
                await Text("I start the render in the background and go on when it is finished.", stop);
                Line("1", "Render all shots");
                Line("2", "Put the video together");
                Moved("1", "in_progress");
                var task = "ex_bg_" + Guid.NewGuid().ToString("n")[..8];
                var use = await Tool("Bash", new { command = "render --all", run_in_background = true }, "Command running in background with ID: " + task, 700, stop);
                Emit(new { type = "system", subtype = "task_started", task_id = task, tool_use_id = use, description = "Render all shots", task_type = "local_bash", is_backgrounded = true });
                Emit(new { type = "system", subtype = "background_tasks_changed", tasks = new[] { new { task_id = task, task_type = "local_bash", description = "Render all shots" } } });
                await Text("The render is running. I put the pieces together as soon as it is finished.", stop);
                Emit(new { type = "result", subtype = "success", is_error = false, result = "", session_id = session, usage = new { input_tokens = 700, cache_creation_input_tokens = 0, cache_read_input_tokens = 1500, output_tokens = 90 } });
                await Task.Delay(5000, stop);
                Emit(new { type = "system", subtype = "background_tasks_changed", tasks = Array.Empty<object>() });
                Emit(new { type = "system", subtype = "task_notification", task_id = task, tool_use_id = use, status = "completed", output_file = "", summary = "Render all shots" });
                Moved("1", "completed");
                Moved("2", "in_progress");
                var heard = Hear();
                await Text("The render is finished. This is the example agent of Branchy Dev: it rendered nothing, it only waited." + (heard.Length > 0 ? " You wrote while I waited: \"" + string.Join("\" and \"", heard) + "\"." : ""), stop);
                Moved("2", "completed");
                Emit(new { type = "result", subtype = "success", is_error = false, result = "", session_id = session, usage = new { input_tokens = 400, cache_creation_input_tokens = 0, cache_read_input_tokens = 2600, output_tokens = 60 } });
                return;
            }

            if (asked.Contains("large", StringComparison.OrdinalIgnoreCase))
            {
                // A way to try a change too large to read inside a conversation: write "large" in the message. It writes
                // two long files and corrects a line in the first, naming them the way a real agent does: by their whole path.
                var root = (start.Folder.StartsWith('~') ? "/home/example" + start.Folder[1..] : start.Folder).TrimEnd('/');
                static string Body(string name, int lines) => string.Join("\n", Enumerable.Range(1, lines)
                    .Select(i => i == 1 ? "# " + name : i % 9 == 0 ? "" : "step_" + i + " = prepare(" + i + ")  # made up by the example agent"));
                await Text("I write the two scripts.", stop);
                await Tool("Write", new { file_path = root + "/scripts/make_video.py", content = Body("make_video.py", 358) }, "The file was written.", 900, stop);
                await Tool("Write", new { file_path = root + "/scripts/finalize_blend.py", content = Body("finalize_blend.py", 80) }, "The file was written.", 700, stop);
                await Text("Both are written. I correct one line in the first.", stop);
                await Tool("Edit", new
                {
                    file_path = root + "/scripts/make_video.py",
                    old_string = "step_2 = prepare(2)  # made up by the example agent",
                    new_string = "step_2 = prepare(2, loud=True)  # made up by the example agent",
                }, "The file was changed.", 700, stop);
                await Text("This is the example agent of Branchy Dev: it wrote no file, it only plays a large change in two files.", stop);
                Emit(new { type = "result", subtype = "success", is_error = false, result = "", session_id = session, usage = new { input_tokens = 900, cache_creation_input_tokens = 0, cache_read_input_tokens = 1800, output_tokens = 4200 } });
                return;
            }

            // Like a real agent it says something, works, and says something again: every message stands with the steps before it.
            await Text("I read the notes first and look where the delivery step is handled.", stop);
            Plan(0);
            await Tool("Read", new { file_path = "notes/example.md" }, "# Example\n\nThis file exists only in the example agent's head.", 1300, stop);
            await Heard(stop);
            await Tool("Grep", new { pattern = "delivery", path = "src/" }, "src/checkout/Delivery.tsx\nsrc/checkout/delivery.ts", 1100, stop);
            await Heard(stop);

            // It says what it is about to do, then asks: a real agent's sentence stands before its request too.
            await Text("Both are read. I run the tests before I change anything.", stop);
            Plan(1);
            if (start.Mode is "Manual" or "Plan")
            {
                var request = "ex_" + Guid.NewGuid().ToString("n")[..8];
                Emit(new { type = "control_request", request_id = request, request = new { subtype = "can_use_tool", tool_name = "Bash", input = new { command = "npm test -- delivery" }, description = "Run the tests" } });
                var allowed = await _answers.Reader.ReadAsync(stop);
                if (!allowed)
                {
                    await Text("I did not run the tests, as you said no. Nothing was changed. Say what I should do instead.", stop);
                    Emit(new { type = "result", subtype = "success", is_error = false, result = "", session_id = session, usage = new { input_tokens = 900, cache_creation_input_tokens = 0, cache_read_input_tokens = 2100, output_tokens = 140 } });
                    return;
                }
            }
            await Tool("Bash", new { command = "npm test -- delivery" }, "PASS  src/checkout/delivery.test.ts\n  9 passed, 0 failed", 1800, stop);
            await Heard(stop);
            Plan(2);
            await Tool("Edit", new
            {
                file_path = "src/checkout/Delivery.tsx",
                old_string = "  return <Summary total={total} />\n}",
                new_string = "  // The summary stays in sight on a narrow screen.\n  return <Summary total={total} sticky={narrow} />\n}",
            }, "The file was changed.", 1500, stop);
            await Heard(stop);
            Plan(3);

            await Text("This is the example agent of Branchy Dev: it plays its work and changes no file. " + (gave.Length > 0 ? gave + " gave me: \"" : "You asked: \"") + quoted + "\". I read two files, ran the tests (9 pass) and made one edit in src/checkout/Delivery.tsx." + onTask + mayRead + mayMates + withSkill, stop);
            // The made-up agent's numbers: what a closing line of Claude Code looks like, 2,670 tokens counted.
            Emit(new { type = "result", subtype = "success", is_error = false, result = "", session_id = session, usage = new { input_tokens = 1840, cache_creation_input_tokens = 310, cache_read_input_tokens = 9200, output_tokens = 520 } });

            // What he wrote while it gave its answer is read after the closing line, in a turn of its own, as Claude Code does.
            while (true)
            {
                await Task.Delay(400, stop);
                var late = Hear();
                if (late.Length == 0) break;
                Start(0, new { type = "thinking" });
                await Task.Delay(900, stop);
                await Text("You wrote as I finished: \"" + string.Join("\" and \"", late) + "\". This is the example agent of Branchy Dev: it only says that it read it.", stop);
                Emit(new { type = "result", subtype = "success", is_error = false, result = "", session_id = session, usage = new { input_tokens = 300, cache_creation_input_tokens = 0, cache_read_input_tokens = 2400, output_tokens = 40 } });
            }
        }
        catch (OperationCanceledException)
        {
            // He pressed Stop.
        }
        finally
        {
            _lines.Writer.TryComplete();
        }
    }

    public ValueTask DisposeAsync()
    {
        _stop.Cancel();
        _lines.Writer.TryComplete();
        return ValueTask.CompletedTask;
    }
}
