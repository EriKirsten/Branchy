using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Branchy.Service;

/// <summary>What one line of an agent's output meant beyond the turn itself.</summary>
public sealed class LineNote
{
    public bool Changed;
    public string? Session;
    /// <summary>The agent wants a go-ahead: the id to answer with, the tool, what it wants to do, and the tool's own input.</summary>
    public (string Id, string Tool, string What, JsonElement Input)? Ask;
    public string Error = "";
    /// <summary>A subscription told how full it is: when it resets (ms, 0 when unknown), and whether it is used up.</summary>
    public (long ResetsAt, bool UsedUp)? Limit;
    /// <summary>How full the subscription is in percent, when the tool says so.</summary>
    public int? Used;
    /// <summary>How full each of its windows is, when the tool says them one by one.</summary>
    public List<UsedWindow>? Windows;
    /// <summary>What the turn took in tokens, when the tool's closing line says so.</summary>
    public long? Tokens;
    /// <summary>The tool read a message it was given while it worked: the id the message was given with.</summary>
    public string? Took;
}

/// <summary>
/// Turns the lines an agent tool prints into the steps and the text of a turn. Claude Code's lines
/// (`--output-format stream-json`) and Codex's (`exec --json`) are read here; which of the two a tool
/// speaks, the tool says (Tools.cs): the example agent of Branchy Dev and a local model speak Claude Code's. Whether a turn is over it does not decide: it tells the turn's
/// life (TurnLife.cs) what a line said, and asks it only whether a closing line is an answer.
/// </summary>
public sealed partial class TurnReader(Item turn, TurnLife life, IReadOnlyList<PlanStep>? carried = null)
{
    private bool _sawPieces;
    /// <summary>Lines of its list whose number the tool has not said yet, by the call that made them.</summary>
    private readonly Dictionary<string, PlanStep> _planByUse = [];
    private IReadOnlyList<PlanStep>? _carried = carried;

    /// <summary>True while the next text that arrives begins a new message of the agent.</summary>
    private bool _fresh = true;
    private readonly Dictionary<string, Step> _byId = [];

    /// <summary>The step the agent is at, for the word beside its face.</summary>
    public Step? Current => turn.Steps.LastOrDefault(s => !s.Done);

    /// <summary>
    /// The same run goes on in a new turn: it read a message of his in the middle, and what it says
    /// and does from here stands after that message. A list it has not finished goes along.
    /// </summary>
    public void GoOn(Item next)
    {
        if (turn.Plan.Any(p => p.State != "done")) next.Plan = [.. turn.Plan.Select(p => new PlanStep { Id = p.Id, Text = p.Text, State = p.State })];
        turn = next;
        _fresh = true;
        _byId.Clear();
        _planByUse.Clear();
    }

    private static string Str(JsonElement e, string name) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() ?? "" : "";

    private static bool Flag(JsonElement e, string name) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.True;

    private static bool No(JsonElement e, string name) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.False;

    /// <summary>The first of these names that holds a word or a number, as a word.</summary>
    private static string First(JsonElement e, params string[] names)
    {
        if (e.ValueKind != JsonValueKind.Object) return "";
        foreach (var name in names)
        {
            if (!e.TryGetProperty(name, out var v)) continue;
            if (v.ValueKind == JsonValueKind.String) return v.GetString() ?? "";
            if (v.ValueKind == JsonValueKind.Number) return v.GetRawText();
        }
        return "";
    }

    private static JsonElement? Obj(JsonElement e, string name) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind is JsonValueKind.Object or JsonValueKind.Array ? v : null;

    private void CloseThinking()
    {
        foreach (var step in turn.Steps) if (step.Face == "think" && !step.Done) step.Done = true;
    }

    private void Break()
    {
        if (turn.Text.Length > 0 && !turn.Text.EndsWith("\n\n")) turn.Text = turn.Text.TrimEnd('\n') + "\n\n";
    }

    /// <summary>A new message of the agent begins here.</summary>
    private void Begin()
    {
        Break();
        if (turn.Text.Length > 0 && (turn.Cuts.Count == 0 || turn.Cuts[^1] != turn.Text.Length)) turn.Cuts.Add(turn.Text.Length);
        _fresh = true;
    }

    /// <summary>Text is about to be added: where a new message begins with it, the time is kept.</summary>
    private void Saying()
    {
        if (!_fresh) return;
        _fresh = false;
        turn.Says.Add(new Said(turn.Text.Length, DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()));
    }

    /// <summary>The agent's own list of what it is going to do, as it stands now (Claude Code's TodoWrite).</summary>
    private void Todos(JsonElement input)
    {
        if (Obj(input, "todos") is not { ValueKind: JsonValueKind.Array } todos) return;
        turn.Plan = [.. todos.EnumerateArray()
            .Select(t => new PlanStep { Text = Str(t, "content"), State = Str(t, "status") switch { "completed" => "done", "in_progress" => "doing", _ => "todo" } })
            .Where(p => p.Text.Length > 0).Take(40)];
    }

    /// <summary>The tools Claude Code keeps its list with. They are shown as that list, not as steps among the others.</summary>
    private static bool IsList(string name) => name is "TodoWrite" or "TaskCreate" or "TaskUpdate" or "TaskList" or "TaskGet";

    /// <summary>A list it began in an earlier turn and did not finish goes on in this one.</summary>
    private void Carry()
    {
        if (_carried is null) return;
        if (turn.Plan.Count == 0) turn.Plan = [.. _carried.Select(p => new PlanStep { Id = p.Id, Text = p.Text, State = p.State })];
        _carried = null;
    }

    /// <summary>One call of a list tool: the whole list anew (TodoWrite), a new line (TaskCreate), or a line that moved on (TaskUpdate).</summary>
    private void Listed(string use, string name, JsonElement input)
    {
        switch (name)
        {
            case "TodoWrite":
                Todos(input);
                break;
            case "TaskCreate":
                if (_planByUse.ContainsKey(use) || Str(input, "subject") is not { Length: > 0 } subject) break;
                Carry();
                if (turn.Plan.Count >= 40) break;
                var line = new PlanStep { Text = subject };
                turn.Plan.Add(line);
                _planByUse[use] = line;
                break;
            case "TaskUpdate":
                Carry();
                var id = First(input, "taskId", "task_id", "id");
                if (id.Length == 0 || turn.Plan.FirstOrDefault(p => p.Id == id) is not { } found) break;
                switch (Str(input, "status"))
                {
                    case "completed": found.State = "done"; break;
                    case "in_progress": found.State = "doing"; break;
                    case "pending": found.State = "todo"; break;
                    case "deleted": turn.Plan.Remove(found); break;
                }
                if (Str(input, "subject") is { Length: > 0 } renamed) found.Text = renamed;
                break;
        }
    }

    private Step Add(string id, string face, string word, string text = "")
    {
        CloseThinking();
        // What it said so far is closed, so the place this step is kept at does not move any more.
        Break();
        var step = new Step { Id = id.Length > 0 ? id : "s" + (turn.Steps.Count + 1), Face = face, Word = word, Text = text, Said = turn.Text.Length, Time = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() };
        _fresh = true;
        turn.Steps.Add(step);
        _byId[step.Id] = step;
        return step;
    }

    /// <summary>What the agent said last in a turn: its answer, without the words it said along the way.</summary>
    public static string LastSaid(Item turn)
    {
        var end = turn.Text.Length;
        foreach (var mark in turn.Steps.Select(s => s.Said).Concat(turn.Cuts).Append(0).Where(m => m >= 0 && m <= turn.Text.Length).Distinct().OrderByDescending(m => m))
        {
            var part = turn.Text[mark..end].Trim();
            if (part.Length > 0) return part;
            end = mark;
        }
        return "";
    }

    // ---- Claude Code ----

    internal LineNote Claude(JsonElement line)
    {
        var note = new LineNote();
        var type = Str(line, "type");
        // It speaks or works again: the wait after its closing line is over.
        if (type is "assistant" or "stream_event") life.Spoke();
        else if (type == "user") life.Echoed();
        switch (type)
        {
            case "system":
                switch (Str(line, "subtype"))
                {
                    case "init":
                        if (Str(line, "session_id") is { Length: > 0 } session) note.Session = session;
                        break;
                    // Everything that runs in the background, as it stands now.
                    case "background_tasks_changed":
                        if (Obj(line, "tasks") is { ValueKind: JsonValueKind.Array } tasks)
                        {
                            life.WaitsAre(tasks.EnumerateArray()
                                .Where(task => !Flag(task, "ambient") && Str(task, "task_id").Length > 0)
                                .Select(task => (Str(task, "task_id"), Str(task, "description"))));
                            note.Changed = true;
                        }
                        break;
                    // A version of the tool that does not name the whole set says each beginning and each end.
                    case "task_started":
                        if (!Flag(line, "ambient") && !No(line, "is_backgrounded") && Str(line, "task_id") is { Length: > 0 } begun
                            && life.WaitBegan(begun, Str(line, "description")))
                            note.Changed = true;
                        break;
                    case "task_updated":
                        if (Obj(line, "patch") is { } patch && Str(line, "task_id") is { Length: > 0 } moved
                            && life.WaitMoved(moved, Str(patch, "status") is "completed" or "failed" or "killed", Flag(patch, "is_backgrounded"), Str(patch, "description")))
                            note.Changed = true;
                        break;
                    case "task_notification":
                        if (life.WaitOver(Str(line, "task_id"))) note.Changed = true;
                        break;
                }
                break;

            case "stream_event":
                if (Obj(line, "event") is not { } ev) break;
                var kind = Str(ev, "type");
                if (kind == "message_start") Break();
                else if (kind == "content_block_start" && Obj(ev, "content_block") is { } block)
                {
                    var blockType = Str(block, "type");
                    if (blockType == "thinking") { Add("", "think", "Thinking…"); note.Changed = true; }
                    // Its list of what it is going to do is shown as that list, not as a step among the others.
                    else if (blockType == "tool_use" && IsList(Str(block, "name"))) { }
                    else if (blockType == "tool_use") { StartTool(Str(block, "id"), Str(block, "name")); note.Changed = true; }
                    else if (blockType == "text") { CloseThinking(); Begin(); }
                }
                else if (kind == "content_block_delta" && Obj(ev, "delta") is { } delta && Str(delta, "type") == "text_delta")
                {
                    _sawPieces = true;
                    Saying();
                    turn.Text += Str(delta, "text");
                    note.Changed = true;
                }
                break;

            case "assistant":
                if (Obj(line, "message") is { } message && Obj(message, "content") is { ValueKind: JsonValueKind.Array } content)
                {
                    foreach (var part in content.EnumerateArray())
                    {
                        var partType = Str(part, "type");
                        if (partType == "tool_use" && IsList(Str(part, "name")))
                        {
                            if (Obj(part, "input") is { } list) Listed(Str(part, "id"), Str(part, "name"), list);
                            note.Changed = true;
                        }
                        else if (partType == "tool_use")
                        {
                            var step = _byId.GetValueOrDefault(Str(part, "id")) ?? StartTool(Str(part, "id"), Str(part, "name"));
                            if (Obj(part, "input") is { } input) FillTool(step, Str(part, "name"), input);
                            note.Changed = true;
                        }
                        else if (partType == "text" && !_sawPieces)
                        {
                            Begin();
                            Saying();
                            turn.Text += Str(part, "text");
                            note.Changed = true;
                        }
                    }
                }
                break;

            case "user":
                // The tool says a message of his again when it reads it: one it was given while it worked, after
                // the step it was at, or in a turn of its own when it had finished meanwhile.
                if (Flag(line, "isReplay"))
                {
                    if (Str(line, "uuid") is { Length: > 0 } read) note.Took = read;
                    break;
                }
                if (Obj(line, "message") is { } said && Obj(said, "content") is { ValueKind: JsonValueKind.Array } results)
                {
                    var answers = results.EnumerateArray().Count(p => Str(p, "type") == "tool_result");
                    foreach (var part in results.EnumerateArray())
                    {
                        if (Str(part, "type") != "tool_result") continue;
                        if (_planByUse.Remove(Str(part, "tool_use_id"), out var made))
                        {
                            // The list's own number for the new line stands beside the tool's answer; without it the lines are numbered as they come.
                            var given = answers == 1 && Obj(line, "tool_use_result") is { } told && Obj(told, "task") is { } newTask ? First(newTask, "id") : "";
                            made.Id = given.Length > 0 ? given : (turn.Plan.Select(p => int.TryParse(p.Id, out var n) ? n : 0).DefaultIfEmpty(0).Max() + 1).ToString(System.Globalization.CultureInfo.InvariantCulture);
                            continue;
                        }
                        if (!_byId.TryGetValue(Str(part, "tool_use_id"), out var step)) continue;
                        step.Output = Short(TextOf(part), 4000);
                        step.Done = true;
                        note.Changed = true;
                    }
                }
                break;

            case "control_request":
                if (Obj(line, "request") is { } request && Str(request, "subtype") == "can_use_tool")
                {
                    var input = Obj(request, "input") ?? default;
                    var tool = Str(request, "tool_name");
                    note.Ask = (Str(line, "request_id"), tool, What(tool, input, Str(request, "description")), input);
                }
                break;

            case "rate_limit_event":
                if (Obj(line, "rate_limit_info") is { } info)
                {
                    long resets = info.TryGetProperty("resetsAt", out var r) && r.ValueKind == JsonValueKind.Number ? r.GetInt64() : 0;
                    if (resets is > 0 and < 100_000_000_000) resets *= 1000;
                    note.Limit = (resets, Str(info, "status") is "rejected" or "blocked");
                    // Written as a part of one (0.82) or as percent (82), depending on the version of the tool.
                    if (info.TryGetProperty("utilization", out var u) && u.ValueKind == JsonValueKind.Number)
                        note.Used = (int)Math.Clamp(Math.Round(u.GetDouble() <= 1 ? u.GetDouble() * 100 : u.GetDouble()), 0, 100);
                    // Since Claude Code 2.1 every turn says how full each window is (five hours, seven days): the
                    // fuller one is what he sees, with when that one is back. Seen with his Claude Max on 9 December 2026.
                    else if (info.TryGetProperty("unifiedWindows", out var windows) && windows.ValueKind == JsonValueKind.Object)
                    {
                        var most = -1.0;
                        long back = 0;
                        foreach (var window in windows.EnumerateObject())
                        {
                            if (window.Value.ValueKind != JsonValueKind.Object || !window.Value.TryGetProperty("utilization", out var part) || part.ValueKind != JsonValueKind.Number) continue;
                            var full = part.GetDouble() <= 1 ? part.GetDouble() * 100 : part.GetDouble();
                            if (Meter.MinutesOf(window.Name) is > 0 and var minutes)
                            {
                                var ends = window.Value.TryGetProperty("resetsAt", out var end) && end.ValueKind == JsonValueKind.Number ? end.GetInt64() : 0;
                                if (ends is > 0 and < 100_000_000_000) ends *= 1000;
                                (note.Windows ??= []).Add(new UsedWindow { Minutes = minutes, Used = (int)Math.Clamp(Math.Round(full), 0, 100), ResetsAt = ends });
                            }
                            if (full <= most) continue;
                            most = full;
                            back = window.Value.TryGetProperty("resetsAt", out var until) && until.ValueKind == JsonValueKind.Number ? until.GetInt64() : 0;
                        }
                        if (most >= 0)
                        {
                            note.Used = (int)Math.Clamp(Math.Round(most), 0, 100);
                            if (back is > 0 and < 100_000_000_000) back *= 1000;
                            // Used up, the time that counts is the one the tool names for the window that refused.
                            if (back > 0 && note.Limit is { UsedUp: false } now) note.Limit = (back, now.UsedUp);
                        }
                    }
                }
                break;

            case "result":
                if (Str(line, "session_id") is { Length: > 0 } last) note.Session = last;
                var isError = line.TryGetProperty("is_error", out var flag) && flag.ValueKind == JsonValueKind.True;
                var text = Str(line, "result");
                // A closing line before the model was heard, without a word and without an error, does not close
                // his message. Claude Code closes a notice of its own that way: when its session was cut off while
                // commands ran, it tells the model so first, and answers his message after that line. Ending the
                // tool there ended it in the middle of its answer. Whether this line is such a one, and whether
                // the turn is over with it, the turn's life decides.
                if (!life.Closes(isError, text.Trim().Length == 0)) break;
                note.Tokens = Took(line);
                if (isError) note.Error = text.Length > 0 ? text : "The agent stopped: " + Str(line, "subtype").Replace('_', ' ');
                else if (turn.Text.Trim().Length == 0) { Saying(); turn.Text = text; }
                foreach (var step in turn.Steps) step.Done = true;
                note.Changed = true;
                break;
        }
        return note;
    }

    private Step StartTool(string id, string name)
    {
        var (face, word) = name switch
        {
            "Read" or "NotebookRead" => ("read", "Reading…"),
            "Glob" or "Grep" or "LS" or "WebSearch" or "ToolSearch" => ("read", "Searching…"),
            "WebFetch" => ("read", "Fetching…"),
            "Edit" or "MultiEdit" or "NotebookEdit" => ("write", "Editing…"),
            "Write" => ("write", "Writing…"),
            "Bash" or "BashOutput" or "PowerShell" => ("run", "Running…"),
            "TodoWrite" or "Task" or "Agent" or "ExitPlanMode" => ("think", "Planning…"),
            _ => ("run", "Running…"),
        };
        var step = Add(id, face, word, face == "run" && name is not ("Bash" or "PowerShell" or "BashOutput") ? name : "");
        return step;
    }

    private static void FillTool(Step step, string name, JsonElement input)
    {
        switch (name)
        {
            case "Read" or "NotebookRead":
                step.File = Str(input, "file_path");
                step.Text = step.File;
                break;
            case "Glob" or "Grep":
                step.Text = "\"" + Str(input, "pattern") + "\"" + (Str(input, "path") is { Length: > 0 } where ? " in " + where : "");
                break;
            case "WebSearch":
                step.Text = Str(input, "query");
                break;
            case "WebFetch":
                step.Text = Str(input, "url");
                break;
            case "Bash" or "PowerShell":
                step.Text = Str(input, "command");
                step.Word = WordFor(step.Text);
                break;
            case "Edit":
                step.File = Str(input, "file_path");
                Diff(step, Str(input, "old_string"), Str(input, "new_string"));
                break;
            case "MultiEdit":
                step.File = Str(input, "file_path");
                if (Obj(input, "edits") is { ValueKind: JsonValueKind.Array } edits)
                    foreach (var edit in edits.EnumerateArray()) Diff(step, Str(edit, "old_string"), Str(edit, "new_string"));
                break;
            case "Write":
                step.File = Str(input, "file_path");
                Diff(step, "", Str(input, "content"));
                break;
            case "Task" or "Agent":
                step.Text = Str(input, "description");
                break;
        }
        if (step.File.Length > 0) step.Text = step.File;
    }

    /// <summary>The word for a command: tests and builds get their own.</summary>
    /// <summary>
    /// What a closing line says the turn took: what went in anew and what came out. What the tool
    /// read again from its own store is left out, or the same text would count at every step.
    /// Claude Code names that apart; Codex counts it inside what went in.
    /// </summary>
    public static long? Took(JsonElement line)
    {
        if (!line.TryGetProperty("usage", out var usage) || usage.ValueKind != JsonValueKind.Object) return null;
        long Of(string name) => usage.TryGetProperty(name, out var n) && n.ValueKind == JsonValueKind.Number && n.TryGetInt64(out var value) && value > 0 ? value : 0;
        return Math.Max(0, Of("input_tokens") - Of("cached_input_tokens")) + Of("cache_creation_input_tokens") + Of("output_tokens");
    }

    public static string WordFor(string command) =>
        Tests().IsMatch(command) ? "Testing…" : Builds().IsMatch(command) ? "Building…" : "Running…";

    /// <summary>The changed lines of an edit: what both have in common at the start and the end is shown as up to two lines around.</summary>
    public static void Diff(Step step, string before, string after)
    {
        var a = before.Length == 0 ? [] : before.Replace("\r", "").Split('\n');
        var b = after.Length == 0 ? [] : after.Replace("\r", "").Split('\n');
        var head = 0;
        while (head < a.Length && head < b.Length && a[head] == b[head]) head++;
        var tail = 0;
        while (tail < a.Length - head && tail < b.Length - head && a[^(tail + 1)] == b[^(tail + 1)]) tail++;
        if (step.Lines.Count > 0) step.Lines.Add(" …");
        for (var i = Math.Max(0, head - 2); i < head; i++) step.Lines.Add(" " + a[i]);
        for (var i = head; i < a.Length - tail; i++) { step.Lines.Add("-" + a[i]); step.Removed++; }
        for (var i = head; i < b.Length - tail; i++) { step.Lines.Add("+" + b[i]); step.Added++; }
        for (var i = a.Length - tail; i < Math.Min(a.Length, a.Length - tail + 2); i++) step.Lines.Add(" " + a[i]);
        if (step.Lines.Count > 400) step.Lines = [.. step.Lines.Take(400), " …"];
    }

    private static string What(string tool, JsonElement input, string description)
    {
        if (tool is "Bash" or "PowerShell") return Str(input, "command");
        if (Str(input, "file_path") is { Length: > 0 } file) return file;
        if (Str(input, "url") is { Length: > 0 } url) return url;
        return description;
    }

    private static string TextOf(JsonElement result)
    {
        if (!result.TryGetProperty("content", out var content)) return "";
        if (content.ValueKind == JsonValueKind.String) return content.GetString() ?? "";
        if (content.ValueKind != JsonValueKind.Array) return "";
        var text = new StringBuilder();
        foreach (var part in content.EnumerateArray()) if (Str(part, "type") == "text") text.Append(Str(part, "text"));
        return text.ToString();
    }

    private static string Short(string text, int most) => text.Length > most ? text[..most] + "\n…" : text;

    /// <summary>Codex wraps every command in a shell of its own (/bin/bash -lc "…"); the command inside is what he reads.</summary>
    private static string Bare(string command)
    {
        foreach (var shell in new[] { "/bin/bash -lc ", "bash -lc ", "/bin/sh -c ", "/bin/zsh -lc " })
        {
            if (!command.StartsWith(shell, StringComparison.Ordinal)) continue;
            var inner = command[shell.Length..].Trim();
            if (inner.Length >= 2 && inner[0] == '"' && inner[^1] == '"') return inner[1..^1].Replace("\\\"", "\"").Replace("\\\\", "\\").Replace("\\$", "$").Replace("\\`", "`");
            if (inner.Length >= 2 && inner[0] == '\'' && inner[^1] == '\'') return inner[1..^1];
            return inner;
        }
        return command;
    }

    // ---- Codex ----

    internal LineNote Codex(JsonElement line)
    {
        var note = new LineNote();
        var type = Str(line, "type");
        if (type == "thread.started" && Str(line, "thread_id") is { Length: > 0 } thread) note.Session = thread;
        else if (type is "item.started" or "item.completed" or "item.updated" && Obj(line, "item") is { } item)
        {
            var done = type == "item.completed";
            var id = Str(item, "id");
            var kind = Str(item, "type");
            switch (kind)
            {
                case "agent_message":
                    if (done && Str(item, "text") is { Length: > 0 } text)
                    {
                        CloseThinking();
                        Begin();
                        Saying();
                        turn.Text += text;
                        note.Changed = true;
                    }
                    break;
                case "reasoning":
                    if (!_byId.ContainsKey(id)) Add(id, "think", "Thinking…");
                    if (done) _byId[id].Done = true;
                    note.Changed = true;
                    break;
                case "command_execution":
                    {
                        var step = _byId.GetValueOrDefault(id) ?? Add(id, "run", "Running…");
                        step.Text = Bare(Str(item, "command"));
                        step.Word = WordFor(step.Text);
                        if (done) { step.Output = Short(Str(item, "aggregated_output"), 4000); step.Done = true; }
                        note.Changed = true;
                        break;
                    }
                case "file_change":
                    {
                        var step = _byId.GetValueOrDefault(id) ?? Add(id, "write", "Editing…");
                        if (Obj(item, "changes") is { ValueKind: JsonValueKind.Array } changes)
                        {
                            var paths = changes.EnumerateArray().Select(c => Str(c, "path")).Where(p => p.Length > 0).ToArray();
                            step.File = paths.FirstOrDefault() ?? "";
                            step.Text = string.Join(", ", paths);
                        }
                        if (done) step.Done = true;
                        note.Changed = true;
                        break;
                    }
                case "web_search":
                    {
                        var step = _byId.GetValueOrDefault(id) ?? Add(id, "read", "Searching…");
                        step.Text = Str(item, "query");
                        if (done) step.Done = true;
                        note.Changed = true;
                        break;
                    }
                case "mcp_tool_call":
                    {
                        var step = _byId.GetValueOrDefault(id) ?? Add(id, "run", "Running…");
                        step.Text = Str(item, "tool");
                        if (done) step.Done = true;
                        note.Changed = true;
                        break;
                    }
                case "todo_list":
                    if (Obj(item, "items") is { ValueKind: JsonValueKind.Array } todo)
                    {
                        var plan = todo.EnumerateArray()
                            .Select(t => new PlanStep { Text = Str(t, "text"), State = t.TryGetProperty("completed", out var c) && c.ValueKind == JsonValueKind.True ? "done" : "todo" })
                            .Where(p => p.Text.Length > 0).Take(40).ToList();
                        // Codex says only what is done: the first line that is not is the one it is at.
                        if (plan.FirstOrDefault(p => p.State == "todo") is { } at) at.State = "doing";
                        turn.Plan = plan;
                        note.Changed = true;
                    }
                    break;
                case "error":
                    note.Error = Str(item, "message");
                    break;
            }
        }
        else if (type == "turn.completed")
        {
            life.Ends();
            note.Tokens = Took(line);
            foreach (var step in turn.Steps) step.Done = true;
            note.Changed = true;
        }
        else if (type == "turn.failed")
        {
            life.Ends();
            note.Error = Obj(line, "error") is { } error ? Str(error, "message") : "Codex could not finish.";
        }
        else if (type == "error")
        {
            note.Error = Str(line, "message") is { Length: > 0 } m ? m : "Codex reported an error.";
        }
        return note;
    }

    [GeneratedRegex(@"\b(test|tests|pytest|vitest|jest|cargo test|go test|dotnet test)\b", RegexOptions.IgnoreCase)]
    private static partial Regex Tests();

    [GeneratedRegex(@"\b(build|compile|tsc|make|msbuild|publish)\b", RegexOptions.IgnoreCase)]
    private static partial Regex Builds();
}
