using System.IO.Compression;
using System.Security.Cryptography;
using Branchy.Desktop;
using Branchy.Service;
using Branchy.Setup;

// The life of a turn, case by case: each fault that ever cut a turn short or never ended one is
// played here as the calls the reader and the engine make, and the answers are compared. Nothing
// is started and no time passes, so all of it runs in a moment.
// After it, the tools: what each module says about itself, and lines as each tool prints them, read
// through its module. No tool is started and no subscription is used.
// And what is said between Branchy and an agent (Told.cs): the pieces in and the text out, sentence by
// sentence, and the blocks an answer closes with for the node.
// And the folder of a conversation (Folder.cs), in a folder made for the check and removed after it.
// And his skills and his kits (Skills.cs, Kits.cs), with a data folder made the same way: names, locks, limits.
// And the studio of a conversation (Studios.cs), with both: which files lie on it, where, and what is refused.
// And a new version as an installed Branchy takes it by itself: the rules for its note (Release.cs) and the
// class that puts it in place (Installer.cs), with made-up packages in a folder made for the check.

var passed = 0;
var failed = 0;

void Check(string what, bool ok, string seen = "")
{
    if (ok) { passed++; return; }
    failed++;
    Console.WriteLine("FAILED  " + what + (seen.Length > 0 ? "  (" + seen + ")" : ""));
}

void Same<T>(string what, T seen, T wanted) => Check(what, EqualityComparer<T>.Default.Equals(seen, wanted), "seen " + seen + ", wanted " + wanted);

// ---- an ordinary answer ----
{
    var life = new TurnLife();
    life.Spoke();
    Check("a closing line after the model spoke is an answer", life.Closes(failed: false, wordless: false));
    Same("an answer with nothing left running ends the turn", life.After("", false, 0), new Next(Over: true, Closing: true, Quiet: 0));
    Check("a turn that is over takes no more words", !life.TakesWords);
    Same("it ends as done", life.Ended(false, "", "", false), ("done", ""));
}

// ---- a closing line before the model was heard (Claude Code closes a notice of its own) ----
{
    var life = new TurnLife();
    Check("a wordless closing line before the model was heard is no answer", !life.Closes(false, true));
    Same("the turn goes on, and the tool is told after two minutes of silence", life.After("", false, 0), new Next(false, false, TurnLife.AfterNotice));
    Check("it still takes his words", life.TakesWords);
    life.Spoke();
    Check("the answer after it is one", life.Closes(false, false));
    Same("and ends the turn", life.After("", false, 0), new Next(true, true, 0));
    Same("as done", life.Ended(false, "", "", false), ("done", ""));
}
{
    var life = new TurnLife();
    life.Closes(false, true);
    life.After("", false, 0);
    life.Told();
    Check("told that no more words come, it takes none", !life.TakesWords);
    Same("a tool that then ends without a word gave no answer", life.Ended(false, "", "", true), ("failed", "The agent gave no answer. Send your message again."));
}
{
    var life = new TurnLife();
    Check("a closing line with words is an answer even before the model was heard", life.Closes(false, false));
    Check("a closing line that names an error is one too", new TurnLife().Closes(true, true));
}

// ---- a command left running in the background ----
{
    var life = new TurnLife();
    life.Spoke();
    Check("what begins in the background is waited for", life.WaitBegan("t1", "Render all shots"));
    life.After("", false, 0);
    life.Closes(false, false);
    Same("a closing line while it runs does not end the turn", life.After("", false, 0), new Next(false, true, 0));
    Same("the screens are told what it waits for", life.Waiting, "Render all shots");
    Check("it still takes his words meanwhile", life.TakesWords);
    Check("the end of what ran is noted", life.WaitOver("t1"));
    Same("then it should go on by itself: told after 45 seconds of silence", life.After("", false, 0), new Next(false, false, TurnLife.AfterWait));
    Same("nothing is waited for any more", life.Waiting, null);
    life.Spoke();
    Same("it goes on: no silence is counted", life.After("", false, 0), new Next(false, false, 0));
    life.Closes(false, false);
    Same("its second closing line ends the turn", life.After("", false, 0), new Next(true, true, 0));
}
{
    var life = new TurnLife();
    life.Spoke();
    life.WaitBegan("t1", "Render all shots");
    life.Closes(false, false);
    life.After("", false, 0);
    Same("a tool that ends while Branchy waited for the background ended well", life.Ended(false, "", "", false), ("done", ""));
}
{
    var life = new TurnLife();
    life.Spoke();
    life.WaitBegan("t1", "Render all shots");
    life.Closes(true, false);
    Same("a turn that failed is over at once, whatever still runs", life.After("It broke", false, 0), new Next(true, true, 0));
    Same("and says why", life.Ended(false, "", "", false), ("failed", "It broke"));
}
{
    var life = new TurnLife();
    life.Spoke();
    life.WaitsAre([("a", "Watch the tests")]);
    Check("once the tool names the whole set, single beginnings do not count", !life.WaitBegan("b", "Other"));
    Check("nor single changes", !life.WaitMoved("a", true, false, ""));
    life.Closes(false, false);
    Same("the set holds the turn open", life.After("", false, 0), new Next(false, true, 0));
    life.WaitsAre([]);
    Same("an empty set lets it go on", life.After("", false, 0), new Next(false, false, TurnLife.AfterWait));
}
{
    var life = new TurnLife();
    life.Spoke();
    Check("a command moved into the background is waited for", life.WaitMoved("t2", over: false, behind: true, "Serve the site"));
    Check("a command that only changed is not", life.WaitMoved("t3", over: false, behind: false, "x"));
    life.Closes(false, false);
    life.After("", false, 0);
    Same("it waits for the one behind", life.Waiting, "Serve the site");
    life.WaitMoved("t2", over: true, behind: false, "");
    Same("until that is over", life.After("", false, 0), new Next(false, false, TurnLife.AfterWait));
    Check("the end of something not waited for changes nothing", !life.WaitOver("nothing"));
}

// ---- a message of his given while it wrote its answer ----
{
    var life = new TurnLife();
    life.Spoke();
    life.Closes(false, false);
    Same("a closing line while a message of his waits is not the end: told after half a minute of silence", life.After("", false, 1), new Next(false, true, TurnLife.AfterAnswer));
    Check("it takes his words", life.TakesWords);
    life.Echoed();
    life.Took();
    Same("it read the message: the turn goes on", life.After("", false, 0), new Next(false, false, 0));
    life.Spoke();
    life.Closes(false, false);
    Same("the answer to it ends the turn", life.After("", false, 0), new Next(true, true, 0));
}
{
    var life = new TurnLife();
    life.Spoke();
    life.Closes(false, false);
    Same("after Stop a waiting message does not hold the turn open", life.After("", true, 1), new Next(true, true, 0));
    Same("it ends as stopped, without an error", life.Ended(true, "", "something on its error output", false), ("stopped", ""));
}
{
    var life = new TurnLife();
    life.Spoke();
    life.Closes(true, false);
    Same("nor does it after an error", life.After("Out of credit", false, 1), new Next(true, true, 0));
    Same("which is told", life.Ended(false, "", "", false), ("failed", "Out of credit"));
}
{
    var life = new TurnLife();
    life.Spoke();
    life.Closes(false, false);
    life.After("", false, 1);
    life.Took();
    Same("it read his message and then ended without a closing line: that is not an end", life.Ended(false, "", "", false), ("failed", "The agent stopped before it was finished."));
}

// ---- a tool that ends by itself ----
{
    Same("a tool that ends without a line says what it wrote as errors", new TurnLife().Ended(false, "", "claude: not signed in", true), ("failed", "claude: not signed in"));
    Same("or that it stopped", new TurnLife().Ended(false, "", "", true), ("failed", "The agent stopped before it was finished."));
    Same("what broke while reading comes first", new TurnLife().Ended(false, "The pipe is broken.", "noise", false), ("failed", "The pipe is broken."));
    var life = new TurnLife();
    life.Spoke();
    Same("a tool that spoke and ended without a closing line did not finish", life.Ended(false, "", "", false), ("failed", "The agent stopped before it was finished."));
}

// ---- Codex: it says itself that its turn is over ----
{
    var life = new TurnLife();
    life.Ends();
    Same("its closing line ends the turn", life.After("", false, 0), new Next(true, true, 0));
    Same("as done", life.Ended(false, "", "", false), ("done", ""));
    Same("an answer without a word or a step is none", life.Ended(false, "", "", true), ("failed", "The agent gave no answer. Send your message again."));
}
{
    var life = new TurnLife();
    life.Ends();
    Same("a turn Codex could not finish is over", life.After("Codex could not finish.", false, 0), new Next(true, true, 0));
    Same("and failed", life.Ended(false, "", "", false), ("failed", "Codex could not finish."));
}
{
    var life = new TurnLife();
    life.Ends();
    life.After("", false, 0);
    Same("an error Codex names after its closing line does not end the turn again", life.After("It could not save.", false, 0), new Next(false, false, 0));
    Same("but the turn failed", life.Ended(false, "", "", false), ("failed", "It could not save."));
}

// ---- two silences at once: the shorter one counts ----
{
    var life = new TurnLife();
    life.Closes(false, false);
    life.After("", false, 1);
    Check("a second, wordless closing line before the model was heard is no answer", !life.Closes(false, true));
    Same("it closed a notice while nothing runs: the shorter silence counts", life.After("", false, 0), new Next(false, false, TurnLife.AfterWait));
}

// ---- one module per tool: what each says about itself, and its lines read through it ----
{
    var claude = AgentTools.Of("claude");
    var codex = AgentTools.Of("codex");
    var example = AgentTools.Of("example");
    var local = AgentTools.Of("ollama");
    var other = AgentTools.Of("gemini");
    Check("Claude Code is found by its name", claude is ClaudeCode);
    Check("Codex is found by its name", codex is Codex);
    Check("the made-up agent is found by its name", example is ExampleAgent);
    Check("a model on this computer is found by its name", local is LocalModel);
    Check("a tool that cannot answer yet is still a tool", other is OtherTool && other.Id == "gemini");

    Check("only Codex is asked for its list of steps before each message", codex.Before.Contains("update_plan") && claude.Before.Length == 0 && example.Before.Length == 0 && local.Before.Length == 0);
    Check("a model on this computer opens no files, the others do", !local.ReadsFiles && claude.ReadsFiles && codex.ReadsFiles && example.ReadsFiles);

    Same("Claude's plan from the word it says", claude.PlanOf("max"), "Claude Max");
    Same("Claude's plan from a word it never said", claude.PlanOf("something"), "Claude");
    Same("Codex's plan with a key", codex.PlanOf("an API key"), "API key");
    Same("Codex's plan otherwise", codex.PlanOf("ChatGPT"), "ChatGPT");

    try
    {
        other.Start(new TurnStart("gemini", "", "", "", "High", "Manual", "", new Told { Words = "hello" }), new ToolSeat(null!, ""));
        Check("a turn of a tool that cannot answer yet does not start", false);
    }
    catch (InvalidOperationException e) { Same("a turn of a tool that cannot answer yet says why", e.Message, "Branchy cannot ask gemini yet."); }

    Same("the made-up agent names a conversation after his first words", example.Name(null!, "", "", "fix the delivery step in checkout please", "done").GetAwaiter().GetResult(), "fix the delivery step");
    Same("a tool that cannot be asked a question says nothing", other.Once(null!, "", "", "a question", TimeSpan.FromSeconds(1)).GetAwaiter().GetResult(), "");

    // A closing line of Claude Code, read through its module: it is an answer once the model was heard.
    {
        var life = new TurnLife();
        var turn = new Item { Kind = "turn" };
        var reader = new TurnReader(turn, life);
        claude.Read(reader, System.Text.Json.JsonDocument.Parse("""{"type":"assistant","message":{"content":[{"type":"text","text":"Done."}]}}""").RootElement);
        var note = claude.Read(reader, System.Text.Json.JsonDocument.Parse("""{"type":"result","subtype":"success","is_error":false,"result":"Done.","session_id":"s-1"}""").RootElement);
        Same("Claude Code's closing line gives the turn its text", turn.Text.Trim(), "Done.");
        Same("and its session", note.Session, "s-1");
        Same("and the turn is over", life.After(note.Error, false, 0), new Next(Over: true, Closing: true, Quiet: 0));
    }

    // The same closing line with its fields in another order (Claude Code 2.1.314 did that once).
    {
        var life = new TurnLife();
        var turn = new Item { Kind = "turn" };
        var reader = new TurnReader(turn, life);
        claude.Read(reader, System.Text.Json.JsonDocument.Parse("""{"message":{"content":[{"text":"Done.","type":"text"}]},"type":"assistant"}""").RootElement);
        var note = claude.Read(reader, System.Text.Json.JsonDocument.Parse("""{"result":"Done.","is_error":false,"subtype":"success","type":"result"}""").RootElement);
        Same("a closing line is read whatever the order of its fields", life.After(note.Error, false, 0), new Next(Over: true, Closing: true, Quiet: 0));
    }

    // Codex's lines, read through its module.
    {
        var life = new TurnLife();
        var turn = new Item { Kind = "turn" };
        var reader = new TurnReader(turn, life);
        var began = codex.Read(reader, System.Text.Json.JsonDocument.Parse("""{"type":"thread.started","thread_id":"t-9"}""").RootElement);
        Same("Codex says its session when it begins", began.Session, "t-9");
        codex.Read(reader, System.Text.Json.JsonDocument.Parse("""{"type":"item.completed","item":{"id":"i1","type":"agent_message","text":"All done."}}""").RootElement);
        var note = codex.Read(reader, System.Text.Json.JsonDocument.Parse("""{"type":"turn.completed","usage":{"input_tokens":10,"output_tokens":5}}""").RootElement);
        Same("Codex's answer is the turn's text", turn.Text.Trim(), "All done.");
        Same("and its closing line ends the turn", life.After(note.Error, false, 0), new Next(Over: true, Closing: true, Quiet: 0));
    }

    // Codex's lines are not Claude Code's: read as the other's, the turn stays open.
    {
        var life = new TurnLife();
        var reader = new TurnReader(new Item { Kind = "turn" }, life);
        var note = claude.Read(reader, System.Text.Json.JsonDocument.Parse("""{"type":"turn.completed"}""").RootElement);
        Check("a line of Codex read as Claude Code's ends nothing", !life.After(note.Error, false, 0).Over);
    }
}

// ---- what an agent is told (Told.cs): the pieces in, the text out. The texts are spelled out here,
// so a sentence that changes by accident is seen. ----
{
    const string task = "This conversation is the work on a task of a group. The task:\n\nStoryboard\nSix frames for the film.\n\n"
        + "Begin the work when the owner asks for it: a greeting or a question is answered and nothing more.\n\n"
        + "When a piece of the work is finished, end your answer with a short report: what changed, what was checked, and what is still open.\n\n";
    const string brief = "Storyboard\nSix frames for the film.";
    Earlier[] earlier = [new(true, "", "One"), new(false, "", "Two"), new(true, "Fable 5.2", "Three")];

    Same("his words alone are told as they are", new Told { Words = "Hello" }.Text(), "Hello");
    Same("files he gave stand after his words", new Told { Words = "Look", Files = ["a.txt", "shots/b.png"] }.Text(), "Look\n\nFiles for this message:\n- a.txt\n- shots/b.png");
    Same("a skill of his goes after his words, with its text",
        new Told { Words = "/notes for version 4", Skills = [new SkillTold("notes", "Write them short."), new SkillTold("plan", "Plan first.")] }.Text(),
        "/notes for version 4\n\nThe owner uses a skill of his for this message: /notes, /plan. A skill says how he wants a kind of work done. Follow it.\n"
        + "\n--- /notes ---\nWrite them short.\n--- end of /notes ---\n\n--- /plan ---\nPlan first.\n--- end of /plan ---\n");
    Same("a job is given in the lead's name, and no file or skill goes with it",
        new Told { By = "Fable 5.2", Words = "Build the first part", Files = ["a.txt"], Skills = [new SkillTold("notes", "Write them short.")] }.Text(),
        "Fable 5.2, the lead on this task, gives you this job:\n\nBuild the first part\n\nEnd your answer with a short report for the lead: what changed, what was checked, and what is still open. "
        + "The owner does not write to you. If you cannot go on without an answer, say what you need and end your answer: the lead reads it.");

    Same("an agent without a record of its own is told the task before his words", new Told { Fresh = true, Task = brief, Words = "Draw the first frame" }.Text(), task + "Draw the first frame");
    Same("an agent that has its own record is not told the task again", new Told { Task = brief, Words = "Go" }.Text(), "Go");
    Same("off a task nothing stands before his words", new Told { Fresh = true, Words = "Go" }.Text(), "Go");
    Same("without a record of its own it is told what was said so far, each by who said it",
        new Told { Fresh = true, Earlier = earlier, Words = "Four" }.Text(), "This conversation so far:\n\nThe owner: One\n\nYou: Two\n\nFable 5.2: Three\n\nThe owner now writes:\n\nFour");
    Same("with a record of its own it is not", new Told { Earlier = earlier, Words = "Four" }.Text(), "Four");
    var many = new Told { Fresh = true, Earlier = [.. Enumerable.Range(1, 35).Select(i => new Earlier(true, "", "m" + i))], Words = "now" }.Text();
    Check("of a long conversation the last thirty messages are told", !many.Contains("The owner: m5\n") && many.Contains("The owner: m6\n") && many.Contains("The owner: m35\n"));
    Same("what its tool must hear every time stands first, then the task, then what was said",
        new Told { Before = "Keep a plan. ", Fresh = true, Task = brief, Earlier = earlier, Words = "Four" }.Text(),
        "Keep a plan. " + task + "This conversation so far:\n\nThe owner: One\n\nYou: Two\n\nFable 5.2: Three\n\nThe owner now writes:\n\nFour");

    var lead = new Told
    {
        Notes = [new LeadNote("report", "Sol 6.1", "All built."), new LeadNote("failed", "Terra 6.1", "The tests did not pass."), new LeadNote("denied", "Haiku 5.5", "The owner did not allow adding Haiku 5.5.")],
        Words = Told.LeadGoOn,
        Lead = new LeadTold(["Opus 5.5", "Haiku 5.5"],
        [
            new CrewTold("Sol 6.1", "replied", "Build it"), new CrewTold("Terra 6.1", "working", "Write the checks\nfor all of it"), new CrewTold("Luna 2", "approve", "x"),
            new CrewTold("A", "limit", "x"), new CrewTold("B", "stopped", "x"), new CrewTold("C", "failed", "x"), new CrewTold("D", "rest", ""),
        ]),
    }.Text();
    const string leadSays = "What happened since your last turn:\n\n- Sol 6.1 finished its job. Its report:\n\nAll built.\n\n- Terra 6.1 did not finish its job: The tests did not pass.\n\n"
        + "- The owner did not allow adding Haiku 5.5.\n\n(That is all that happened.)\n\n"
        + "Go on with the task: give further jobs, ask the owner, or answer the owner when the work is done."
        + "\n\nYou lead other agents on this task. The owner talks to you alone; your agents are not told what is said here.\n"
        + "You may bring in: Opus 5.5, Haiku 5.5.\nYour agents now:\n- Sol 6.1: finished\n- Terra 6.1: working on \"Write the checks\"\n- Luna 2: waits for the owner's go-ahead\n"
        + "- A: paused, its subscription is used up\n- B: stopped\n- C: did not finish\n- D: has no job yet\n"
        + "To give work to an agent, put a block like this at the end of your answer, one block per job:\n```branchy\ngive: the model's name\nwhy: one line the owner reads\n";
    Check("a lead is told what happened before the words, and how it leads after them", lead.StartsWith(leadSays, StringComparison.Ordinal), lead);
    Check("and how to ask him, to the last sentence", lead.Contains("```branchy\nask: the question in one sentence\nfor: the agent that needs the answer\noptions: first answer | second answer\n```\n")
        && lead.EndsWith("Leave \"for\" out when the question is your own. Ask one question at a time.", StringComparison.Ordinal), lead);
    Check("a lead that may bring in no one is told so", new Told { Words = "x", Lead = new LeadTold([], []) }.Text().StartsWith("x\n\nYou lead other agents on this task. The owner talks to you alone; your agents are not told what is said here.\nYou may bring in no further model.\nTo give work", StringComparison.Ordinal));
    Check("of the agents a lead has, the ones at work or waiting for his go-ahead are still to report",
        new CrewTold("a", "working", "x").Busy && new CrewTold("a", "approve", "x").Busy && !new CrewTold("a", "replied", "x").Busy && !new CrewTold("a", "limit", "x").Busy);

    Same("what it may read is named after his words: what he connected, then the task's other agents",
        new Told
        {
            Words = "What was decided?",
            Reads = [new ReadTold("The \"big\" plan", ".branchy/reads/c1.md")],
            Mates = [new MateTold("Example helper", "Check: the notes\nplease", ".branchy/reads/c2.md"), new MateTold("Sol 6.1", "", ".branchy/reads/c3.md")],
        }.Text(),
        "What was decided?\n\nOther conversations of the owner that you may read:\n- \"The 'big' plan\": .branchy/reads/c1.md\n"
        + "\n\nThe other agents of the owner on this task, whose conversations with him you may read:\n- Example helper, began with 'Check the notes please': .branchy/reads/c2.md\n- Sol 6.1, nothing said yet: .branchy/reads/c3.md\n"
        + "Each is a file in this folder, written anew before every turn of yours. Read one when the owner refers to it. What you change in such a file is thrown away.");

    var all = new Told
    {
        Before = "Keep a plan. ", Fresh = true, Task = brief, Earlier = earlier, Notes = [new LeadNote("report", "Sol 6.1", "All built.")], Words = "His own words", Files = ["a.txt"],
        Skills = [new SkillTold("notes", "Write them short.")], Reads = [new ReadTold("Plan", ".branchy/reads/c1.md")], Mates = [new MateTold("Sol 6.1", "", ".branchy/reads/c3.md")], Lead = new LeadTold([], []),
    }.Text();
    var marks = new[] { "Keep a plan.", "The task:", "This conversation so far:", "What happened since your last turn:", "His own words", "Files for this message:", "uses a skill of his", "Other conversations of the owner that you may read:", "The other agents of the owner on this task", "You lead other agents on this task." }
        .Select(mark => all.IndexOf(mark, StringComparison.Ordinal)).ToArray();
    Check("the pieces stand in one order", marks.All(at => at >= 0) && marks.SequenceEqual(marks.Order()), string.Join(" ", marks));

    Same("his words with the files he gave, as the agent reads them", new Told { Words = "Look", Files = ["a.txt"] }.Asked, "Look\n\nFiles for this message:\n- a.txt");
    Same("of a job, the job", new Told { By = "Fable 5.2", Words = "Build it", Files = ["a.txt"] }.Asked, "Build it");
    Same("the task is told with this message only to an agent without a record of its own", (new Told { Fresh = true, Task = brief }.TaskNow, new Told { Task = brief }.TaskNow), (brief, ""));

    // A model that keeps no record is given the messages of both sides.
    var messages = new Told { Before = "Keep a plan. ", Task = brief, Earlier = earlier, Words = "Four", ReadHere = ["# Other\n\nText"] }.Messages();
    Same("a model without a record gets every message, the task before his first", messages.Count, 4);
    Same("his first message, with the task", messages[0], ("user", task + "One"));
    Same("the agent's answer", messages[1], ("assistant", "Two"));
    Same("a job counts as said to it", messages[2], ("user", "Three"));
    Same("this message, with what it may read before it", messages[3], ("user", "Other conversations of the owner, for you to read. You cannot write there.\n\n# Other\n\nText\n---\n\nThe owner now writes:\n\nFour"));
    var first = new Told { Task = brief, Words = "Four", ReadHere = ["# Other\n\nText"] }.Messages();
    Same("its first message carries the task, what it may read, and his words", first.Single(), ("user", task + "Other conversations of the owner, for you to read. You cannot write there.\n\n# Other\n\nText\n---\n\nThe owner now writes:\n\nFour"));
}

// ---- what an agent writes for the node at the end of an answer (Told.Blocks) ----
{
    const string answer = "I split the work.\n\n```branchy\ngive: Sol 6.1\nwhy: to build it\nBuild the first part.\nAnd check it.\n```\n\n```branchy\nask: Which page?\nFor: Sol 6.1\noptions: Cart | Checkout\nmany: yes\n```";
    var blocks = Told.Blocks(answer);
    Same("two blocks in an answer are two", blocks.Count, 2);
    Same("a job names its model", (blocks[0].Kind, blocks[0].Head["give"], blocks[0].Head["why"]), ("give", "Sol 6.1", "to build it"));
    Same("and its text is what follows the head", blocks[0].Body, "Build the first part.\nAnd check it.");
    Same("a block stands from its opening mark to its closing one", answer[blocks[0].From..blocks[0].To], "```branchy\ngive: Sol 6.1\nwhy: to build it\nBuild the first part.\nAnd check it.\n```");
    Same("a question with its head, however the words are capitalised", (blocks[1].Kind, blocks[1].Head["ask"], blocks[1].Head["for"], blocks[1].Head["options"], blocks[1].Head["many"], blocks[1].Body), ("ask", "Which page?", "Sol 6.1", "Cart | Checkout", "yes", ""));
    var rest = answer;
    foreach (var block in blocks.Reverse()) rest = rest[..block.From] + rest[block.To..];
    Same("without its blocks the answer is what he reads", rest.Trim(), "I split the work.");

    var skill = Told.Blocks("Here it is.\n\n```branchy\r\nSkill: release-notes\r\nWrites release notes.\r\n\r\n1. Read the commits.\r\n```").Single();
    Same("a block that begins with skill: is a skill, its name the head and the rest its text", (skill.Kind, skill.Head["skill"].Trim(), skill.Body), ("skill", "release-notes", "Writes release notes.\n\n1. Read the commits."));
    Same("a skill without a text has none", Told.Blocks("```branchy\nskill: empty\n```").Single().Body, "");

    const string open = "It goes on.\n```branchy\ngive: Sol 6.1\nThe job";
    var cut = Told.Blocks(open).Single();
    Same("a block the answer ended in runs to the end", (cut.Kind, cut.Body, cut.To), ("give", "The job", open.Length));
    Same("a block that says nothing known is still a block, to be taken out", Told.Blocks("```branchy\nhello there\n```").Single().Kind, "");
    Same("a job that also asks is a job", Told.Blocks("```branchy\nask: May I?\ngive: Sol 6.1\nDo it\n```").Single().Kind, "give");
    Same("code in an answer is no block", Told.Blocks("```js\nconst give = 1\n```\nAnd `branchy` in a sentence.").Count, 0);
    Same("an answer without words has none", Told.Blocks("").Count, 0);
}

// ---- the folder of a conversation (Folder.cs), with a folder made for the check: no WSL, no node ----
{
    var disk = Path.Combine(Path.GetTempPath(), "branchy-checks-" + Guid.NewGuid().ToString("n")[..10]);
    try
    {
        var linux = new FolderForChecks(disk);
        var folder = new ConversationFolder(linux, "~/Projects/shop/");
        bool Refused(Action work) { try { work(); return false; } catch (ArgumentException) { return true; } }

        // Which file a path means.
        Same("a path is taken from the conversation's folder", folder.LinuxOf("src/a.txt"), "/home/check/Projects/shop/src/a.txt");
        Same("no path is the folder itself", (folder.LinuxOf(null), folder.LinuxOf("")), ("/home/check/Projects/shop", "/home/check/Projects/shop"));
        Same("a path from the root is taken whole", folder.LinuxOf("/srv/data/b.txt"), "/srv/data/b.txt");
        Same("a path from his home is taken whole", folder.LinuxOf("~/notes/c.txt"), "/home/check/notes/c.txt");
        Same("a conversation without a folder works in his home", new ConversationFolder(linux, "").LinuxOf("a.txt"), "/home/check/a.txt");
        Check("a path that climbs out with .. is refused", Refused(() => folder.LinuxOf("../other/a.txt")) && Refused(() => folder.LinuxOf("src/../../a.txt")) && Refused(() => folder.LinuxOf("/srv/../etc/passwd")));
        Check("a path with a sign a shell would read is refused", Refused(() => folder.LinuxOf("a;b.txt")) && Refused(() => folder.LinuxOf("$(x).txt")) && Refused(() => folder.LinuxOf("a`b`.txt")) && Refused(() => folder.LinuxOf("a\nb.txt")) && Refused(() => folder.LinuxOf("a\\b.txt")));
        Check("a folder that is no plain path is refused for every path", Refused(() => new ConversationFolder(linux, "C:\\Users\\x").LinuxOf("a.txt")) && Refused(() => new ConversationFolder(linux, "~/a/../..").LinuxOf(null)));
        Same("this program finds it where the Linux side says", folder.LocalOf("src/a.txt"), Path.Combine(disk, "home", "check", "Projects", "shop", "src", "a.txt"));

        Same("the folder is made when it is not there yet", (folder.Ensure(), Directory.Exists(folder.LocalOf(null))), ("/home/check/Projects/shop", true));

        // Keeping a file he gives.
        KeptFile Give(string name, string text) => folder.Keep(name, new MemoryStream(System.Text.Encoding.UTF8.GetBytes(text)), CancellationToken.None).GetAwaiter().GetResult();
        var one = Give("report.pdf", "first");
        Same("a file he gives is kept in the folder Branchy makes for them", one, new KeptFile(".branchy/files/report.pdf", "report.pdf", 5));
        Same("with what was given", File.ReadAllText(folder.LocalOf(one.Path)), "first");
        Same("a name that is taken gets a number", (Give("report.pdf", "second").Name, Give("report.pdf", "third!").Name), ("report-2.pdf", "report-3.pdf"));
        Same("and the first one stays as it was", File.ReadAllText(folder.LocalOf(".branchy/files/report.pdf")), "first");
        Same("a name is made safe: no folder comes along, and no sign Windows refuses", (Give("..\\..\\up one?.txt", "x").Name, Give("a/b/über <plan>:*.md", "x").Name, Give("", "x").Name, Give("...", "x").Name), ("up-one.txt", "uber-plan.md", "file", "file-2"));
        var kit = Path.Combine(disk, "kit-file");
        File.WriteAllText(kit, "from a kit");
        Same("a file of a kit lands beside the others, under a free name", folder.KeepCopy("report.pdf", kit), new KeptFile(".branchy/files/report-4.pdf", "report-4.pdf", 10));

        // The list.
        Directory.CreateDirectory(folder.LocalOf("src"));
        Directory.CreateDirectory(folder.LocalOf(".git"));
        Directory.CreateDirectory(folder.LocalOf("node_modules"));
        File.WriteAllText(folder.LocalOf("b.txt"), "bb");
        File.WriteAllText(folder.LocalOf("A.txt"), "a");
        var list = folder.List(null);
        Same("the list names the folder as Linux knows it", list.Folder, "/home/check/Projects/shop");
        Same("folders first, then files by name; not Git's own folder, not node_modules", string.Join(" ", list.Entries.Select(e => e.Name + (e.Folder ? "/" : ":" + e.Size))), ".branchy/ src/ A.txt:1 b.txt:2");
        Check("a line says when it last changed", list.Entries.All(e => e.ChangedAt > 0));
        Same("a folder that is not there has an empty list", (folder.List("nowhere").Folder, folder.List("nowhere").Entries.Count), ("/home/check/Projects/shop/nowhere", 0));
        Same("a folder inside it is listed by its path", string.Join(" ", folder.List(".branchy/files").Entries.Select(e => e.Name)), "file file-2 report-2.pdf report-3.pdf report-4.pdf report.pdf uber-plan.md up-one.txt");

        // A file, for the viewer and to open.
        Same("a file that is there is found", folder.FileAt("b.txt"), folder.LocalOf("b.txt"));
        Same("a folder is no file, but can be opened", (folder.FileAt("src"), folder.At("src")), (null, folder.LocalOf("src")));
        Same("what is not there is not found", (folder.FileAt("c.txt"), folder.At("c.txt")), ((string?)null, (string?)null));

        // Another name.
        Same("a file gets another name where it lies, and the answer keeps the folder part of the path", folder.Rename(".branchy/files/report.pdf", "final report.pdf"), new RenamedFile(".branchy/files/final-report.pdf", "final-report.pdf"));
        Check("it lies there now, and no longer under the old name", folder.FileAt(".branchy/files/final-report.pdf") is not null && folder.FileAt(".branchy/files/report.pdf") is null);
        Same("a file in the folder itself", folder.Rename("b.txt", "c.txt"), new RenamedFile("c.txt", "c.txt"));
        Check("onto a file that is there already it is refused, and both stay", Refused(() => folder.Rename("c.txt", "A.txt")) && File.ReadAllText(folder.LocalOf("c.txt")) == "bb" && File.ReadAllText(folder.LocalOf("A.txt")) == "a");
        Same("a file that is not there gets no name", folder.Rename("gone.txt", "x.txt"), null);
        Same("the new name takes no folder along", folder.Rename("c.txt", "../../out.txt")?.Path, "out.txt");
        Check("so it stays in its folder", folder.FileAt("out.txt") is not null);

        // What it may read of other conversations.
        folder.WriteReads([("c1", "# One"), ("c2", "# Two")]);
        Same("what it may read is written one file a conversation", (File.ReadAllText(folder.LocalOf(ConversationFolder.ReadFile("c1"))), File.ReadAllText(folder.LocalOf(".branchy/reads/c2.md"))), ("# One", "# Two"));
        Same("and kept out of Git", File.ReadAllText(folder.LocalOf(".branchy/reads/.gitignore")), "*\n");
        folder.WriteReads([("c2", "# Two, later")]);
        Check("one it reads no longer goes before the next turn, the other is written anew", folder.FileAt(".branchy/reads/c1.md") is null && File.ReadAllText(folder.LocalOf(".branchy/reads/c2.md")) == "# Two, later");
        folder.WriteReads([("c2", "x"), ("c3", "y")]);
        File.WriteAllText(folder.LocalOf(".branchy/keep.md"), "not a read");
        folder.DropReads(["c3", "", "../keep", "nothere"]);
        Check("a conversation it is taken from goes at once; a name that is no id touches nothing", folder.FileAt(".branchy/reads/c3.md") is null && folder.FileAt(".branchy/reads/c2.md") is not null && folder.FileAt(".branchy/keep.md") is not null);
        folder.WriteReads([]);
        Check("reading nothing leaves no file of a conversation", folder.FileAt(".branchy/reads/c2.md") is null);
        new ConversationFolder(linux, "~/Projects/empty").WriteReads([]);
        Check("and makes no folder for it", !Directory.Exists(new ConversationFolder(linux, "~/Projects/empty").LocalOf(null)));
    }
    finally
    {
        try { if (Directory.Exists(disk)) Directory.Delete(disk, true); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }
}

// ---- his skills and his kits (Skills.cs, Kits.cs), with a data folder made for the check: no engine, no agent ----
{
    var data = Path.Combine(Path.GetTempPath(), "branchy-checks-" + Guid.NewGuid().ToString("n")[..10]);
    try
    {
        using var store = new Store(data);
        var skills = new Skills(store, new Events());
        var kits = new Kits(store, new Events(), new ServiceOptions { DataFolder = data }, skills);
        // As the node does when it starts: his kits follow a skill that gets another name.
        var moved = new List<(string Was, string Now)>();
        skills.Moved += kits.Follow;
        skills.Moved += (_, was, now) => moved.Add((was, now));

        // A skill's name.
        Same("a name is small letters and dashes", (Skills.Name("/Release Notes_v2"), Skills.Name("--A--b--"), Skills.Name("  Über plan! "), Skills.Name("123")), ("release-notes-v", "a-b", "ber-plan", ""));
        Same("and forty characters at most", Skills.Name(new string('a', 39) + "-bcd").Length, 39);

        // What comes with Branchy.
        var ours = skills.For("");
        Check("the skills that come with Branchy are there before he made one, each locked", ours.Count > 8 && ours.All(s => s.Locked && s.Id == "branchy-" + s.Name) && ours[0].Name == Skills.MakeSkill && ours.Any(s => s.Name == "test-plan"));

        // Keeping one.
        Same("a skill without a name is not kept", skills.Save(new SaveSkill(null, "  ", "x")), (null, "Give the skill a name: letters and dashes."));
        Same("a word of Branchy's own commands is no name", skills.Save(new SaveSkill(null, "Model", "x")).Problem, "/model is a command of Branchy. Give the skill another name.");
        Same("a skill without a text is not kept", skills.Save(new SaveSkill(null, "notes", " \n ")).Problem, "The skill has no text yet.");
        Same("nor one that is too long", skills.Save(new SaveSkill(null, "notes", new string('x', Skills.TextMost + 1))).Problem, "The text is too long for a skill: 20000 characters at most.");
        Same("a name of one of Branchy's is not his to take", skills.Save(new SaveSkill(null, "test-plan", "x")).Problem, "/test-plan is a skill of Branchy. Give yours another name.");
        Same("one of Branchy's cannot be changed", skills.Save(new SaveSkill("branchy-test-plan", "test-plan", "x")).Problem, "That skill comes with Branchy and cannot be changed.");
        Same("one that is gone cannot be changed", skills.Save(new SaveSkill("abcdefabcdef", "notes", "x")).Problem, "That skill is gone.");
        var (notes, none) = skills.Save(new SaveSkill(null, "/Release Notes", "Write them short.\r\nNewest first.  "));
        Check("a skill is kept under a clean name, with its text", none is null && notes is { Name: "release-notes", Text: "Write them short.\nNewest first.", Locked: false, Id.Length: 12 } && notes.At > 0, notes?.Name + " " + none);
        Same("his own stand after Branchy's", skills.For("").Last().Id, notes!.Id);
        Same("the same name twice is refused", skills.Save(new SaveSkill(null, "release-notes", "x")).Problem, "You have a skill /release-notes already.");
        Check("kept means kept: read again from the data, it is there", new Skills(store, new Events()).For("").Any(s => s.Id == notes.Id && s.Text == "Write them short.\nNewest first."));

        // Which skills a message names.
        Same("a message that begins with a skill's name takes the skill along", string.Join(",", skills.Of("/release-notes for version 4").Select(s => s.Name + ":" + s.Text)), "release-notes:Write them short.\nNewest first.");
        Same("\"/skill name\" does the same, and a message can take more than one, each once", string.Join(",", skills.Of("/skill release-notes /test-plan /release-notes now").Select(s => s.Name)), "release-notes,test-plan");
        Same("a skill named later in the message takes nothing along", skills.Of("please use /release-notes").Count, 0);
        Same("nor a name he has no skill for", skills.Of("/nothere for version 4").Count, 0);
        Same("three at most", skills.Of("/release-notes /test-plan /make-skill /" + ours[3].Name + " go").Count, 3);

        // Whether he asked for a skill to be made, and keeping what the agent wrote.
        Check("/make-skill at the beginning of his message asks for one", Skills.AsksToMake("/make-skill about the release") && Skills.AsksToMake("/skill make-skill") && Skills.AsksToMake("/release-notes /make-skill"));
        Check("anywhere else it does not", !Skills.AsksToMake("please /make-skill") && !Skills.AsksToMake("make-skill") && !Skills.AsksToMake("/make-skills"));
        Same("a skill an agent wrote is kept under the name it gave", skills.KeepMade(" Deploy_Steps ", "1. Build.").Saved?.Name, "deploy-steps");
        Same("with a letter behind it when he has that name already", (skills.KeepMade("deploy-steps", "1. Build.").Saved?.Name, skills.KeepMade("deploy-steps", "1. Build.").Saved?.Name), ("deploy-steps-b", "deploy-steps-c"));
        Same("one without a name is not kept", skills.KeepMade(" ", "1. Build.").Problem, "Give the skill a name: letters and dashes.");

        // A kit.
        KitAgent Agent(string model, string prompt = "Do it.", string effort = "High", List<KitFile>? files = null) => new() { Model = model, Account = "acc", Prompt = prompt, Effort = effort, Files = files ?? [] };
        Same("a kit without a name is not kept", kits.Save(new SaveKit(null, " ", "", [Agent("A")], null, null, null)).Problem, "Give the kit a name.");
        Same("nor one with an agent that has no model", kits.Save(new SaveKit(null, "Shop", "", [Agent(" ")], null, null, null)).Problem, "One of the agents has no model.");
        Same("nor one with more agents than a task takes", kits.Save(new SaveKit(null, "Shop", "", [.. Enumerable.Range(0, 10).Select(i => Agent("M" + i))], null, null, null)).Problem, "A kit takes 9 agents.");
        Same("nor one with more skills than a message carries", kits.Save(new SaveKit(null, "Shop", "", [Agent("A")], null, ["release-notes", "test-plan", "make-skill", "deploy-steps"], null)).Problem, "A kit takes 3 skills.");
        Same("nor one with a file the node does not hold", kits.Save(new SaveKit(null, "Shop", "", [Agent("A", files: [new KitFile { Id = "abcdefabcdef", Name = "x.txt", Size = 1 }])], null, null, null)).Problem, "A file of A is gone: x.txt. Take it out and add it again.");
        var (shop, wrong) = kits.Save(new SaveKit(null, " Shop ", "For the checkout.\r\n", [Agent("Example agent", " Plan it. ", "Max"), Agent("Example helper", effort: "Loud"), Agent("Example agent", "A second one of the same model.")], 0, ["Release Notes", "nothere", "release-notes", "test-plan"], [" One ", "", "Two"]));
        Check("a kit is kept as a set-up: its agents with model, prompt and effort, the same model more than once", wrong is null && shop is { Name: "Shop", What: "For the checkout.", Lead: 0 } && shop.Agents.Count == 3 && shop.Agents[0] is { Prompt: "Plan it.", Effort: "Max" } && shop.Agents[1].Effort == "High" && shop.Agents[2].Model == "Example agent", wrong ?? "");
        Same("of the skills it names, the ones he has, each once", string.Join(",", shop!.Skills), "release-notes,test-plan");
        Same("its tasks, without the empty lines", string.Join("|", shop.Tasks), "One|Two");
        Same("one agent alone leads no one", kits.Save(new SaveKit(null, "Alone", "", [Agent("A")], 0, null, null)).Saved?.Lead, -1);
        Same("a kit that is gone cannot be changed", kits.Save(new SaveKit("abcdefabcdef", "Shop", "", [Agent("A")], null, null, null)).Problem, "That kit is gone.");
        Same("a kit is made of nothing but what keeps and tells: it knows no engine, so using one cannot send anything", string.Join(" ", typeof(Kits).GetConstructors().Single().GetParameters().Select(p => p.ParameterType.Name)), "Store Events ServiceOptions Skills");

        // His kits follow a skill.
        var renamed = skills.Save(new SaveSkill(notes.Id, "notes", "Write them short."));
        Check("a skill gets another name, and says so", renamed.Saved?.Name == "notes" && moved.SequenceEqual([("release-notes", "notes")]), string.Join(" ", moved));
        Same("his kit follows the new name", string.Join(",", kits.All().Single(k => k.Id == shop.Id).Skills), "notes,test-plan");
        Check("a skill is deleted once", skills.Delete(notes.Id) && !skills.Delete(notes.Id) && moved.Last() == ("notes", ""));
        Same("and his kit loses it", string.Join(",", kits.All().Single(k => k.Id == shop.Id).Skills), "test-plan");
        Check("one of Branchy's is not deleted", !skills.Delete("branchy-test-plan") && skills.For("").Any(s => s.Name == "test-plan"));

        // A file beside a prompt.
        var file = kits.KeepFile("brief notes.md", new MemoryStream(System.Text.Encoding.UTF8.GetBytes("Read me first.")), CancellationToken.None).GetAwaiter().GetResult();
        Check("a file for a kit is kept under an id of the node, its name made safe", file is { Name: "brief-notes.md", Size: 14, Id.Length: 12 } && file.Id.All(c => c is >= '0' and <= '9' or >= 'a' and <= 'f'), file.Id + " " + file.Name);
        Check("a file no kit holds is given to no conversation", kits.FileOf(file.Id) is null);
        var held = kits.Save(new SaveKit(null, "With a file", "", [Agent("A", files: [file, file])], null, null, null)).Saved;
        Check("a kit holds the file beside a prompt, once", held is { Agents.Count: 1 } && held.Agents[0].Files.Count == 1 && held.Agents[0].Files[0] is { Name: "brief-notes.md", Size: 14 });
        Check("then it is found, where the node keeps it and under his name for it", kits.FileOf(file.Id) is { Name: "brief-notes.md" } found && File.ReadAllText(found.Lies) == "Read me first." && Path.GetDirectoryName(found.Lies) == Path.Combine(data, "kit-files"));
        Check("a path is no id of a file", kits.FileOf("../node.db") is null && kits.FileOf("") is null && kits.FileOf(null) is null && kits.FileOf("ABCDEFABCDEF") is null);
        Check("once its kit is gone the file is given no more", kits.Delete(held!.Id) && !kits.Delete(held.Id) && kits.FileOf(file.Id) is null);

        // A kit from the agents he has on a task.
        skills.Save(new SaveSkill(null, "risk-plan", "Plan by risk."));
        var draft = kits.DraftFrom([new TaskAgent("Example agent", "acc", "Max", true, "/risk-plan /skill test-plan Plan the checkout.\nTwo steps."), new TaskAgent("Example helper", "acc", "Loud", false, "Write the checks."), new TaskAgent("Example agent", "acc", "High", false, "The same model again.")]);
        Same("the agents on a task as a kit: each model once, with its effort and the first thing it was told", string.Join(" | ", draft.Agents.Select(a => a.Model + "," + a.Effort + "," + a.Prompt)), "Example agent,Max,Plan the checkout.\nTwo steps. | Example helper,High,Write the checks.");
        Same("the one that leads there leads the kit, and a skill his message began with is the kit's", (draft.Lead, string.Join(",", draft.Skills)), (0, "risk-plan,test-plan"));
        Same("a word after a slash that is no skill of his stays in the prompt", kits.DraftFrom([new TaskAgent("A", "acc", "High", false, "/tmp/out is where it goes")]).Agents[0].Prompt, "/tmp/out is where it goes");

        // The most he can have.
        var before = skills.For("").Count(s => !s.Locked);
        string? full = null;
        for (var i = before; i <= Skills.Most && full is null; i += 1) full = skills.Save(new SaveSkill(null, "s-" + Letters(i), "x")).Problem;
        Same("the most skills Branchy keeps", (full, skills.For("").Count(s => !s.Locked)), ("That is the most skills Branchy keeps: 200.", Skills.Most));
    }
    finally
    {
        Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
        try { if (Directory.Exists(data)) Directory.Delete(data, true); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }
}

// ---- whose a skill, a kit and a subscription is (Owners.cs): each account its own, with a data folder made for the check ----
{
    var data = Path.Combine(Path.GetTempPath(), "branchy-checks-" + Guid.NewGuid().ToString("n")[..10]);
    try
    {
        using var store = new Store(data);
        var skills = new Skills(store, new Events());
        var kits = new Kits(store, new Events(), new ServiceOptions { DataFolder = data }, skills);
        skills.Moved += kits.Follow;
        var catalogue = new Catalogue(store, new ServiceOptions { DataFolder = data });

        Same("an account's id is small letters and digits, or nothing", (Owners.Id("ab12"), Owners.Id("../x"), Owners.Id("AB"), Owners.Id(null), Owners.Id(new string('a', 41))), ("ab12", "", "", "", ""));

        // Skills.
        var mine = skills.Save(new SaveSkill(null, "notes", "Mine.", "aa11")).Saved!;
        var theirs = skills.Save(new SaveSkill(null, "notes", "Theirs.", "bb22")).Saved;
        Check("two accounts can each have a skill of one name", theirs is { Owner: "bb22" } && mine.Owner == "aa11");
        Same("an account has Branchy's and its own, not the other's", string.Join(",", skills.For("aa11").Where(s => !s.Locked).Select(s => s.Text)), "Mine.");
        Check("every account has Branchy's", skills.For("aa11").Count(s => s.Locked) == skills.For("").Count && skills.For("").Count > 0);
        Same("a message takes the skill of the account whose conversation it is", (skills.Of("/notes go", "aa11").Single().Text, skills.Of("/notes go", "bb22").Single().Text, skills.Of("/notes go", "cc33").Count), ("Mine.", "Theirs.", 0));
        Same("one account does not change the other's skill", skills.Save(new SaveSkill(mine.Id, "notes", "Taken.", "bb22")).Problem, "That skill is gone.");
        Check("a skill an agent wrote is the account's whose conversation it was", skills.KeepMade("notes", "Made.", "bb22").Saved is { Name: "notes-b", Owner: "bb22" });
        Same("the screens are handed every account's, each with its account", string.Join(",", skills.Every().Where(s => !s.Locked).Select(s => s.Owner + ":" + s.Name)), "aa11:notes,bb22:notes,bb22:notes-b");

        // Kits.
        KitAgent Agent(string model) => new() { Model = model, Account = "acc", Prompt = "Do it." };
        var kitA = kits.Save(new SaveKit(null, "Shop", "", [Agent("A")], null, ["notes", "notes-b"], null, "aa11")).Saved!;
        var kitB = kits.Save(new SaveKit(null, "Shop", "", [Agent("A")], null, ["notes", "notes-b"], null, "bb22")).Saved!;
        Same("a kit is its account's, and names that account's skills only", (kitA.Owner, string.Join(",", kitA.Skills), kitB.Owner, string.Join(",", kitB.Skills)), ("aa11", "notes", "bb22", "notes,notes-b"));
        Same("one account does not change the other's kit", kits.Save(new SaveKit(kitA.Id, "Taken", "", [Agent("A")], null, null, null, "bb22")).Problem, "That kit is gone.");
        skills.Save(new SaveSkill(mine.Id, "memo", "Mine.", "aa11"));
        Same("a skill that gets another name is followed by its account's kits, not by the other's", (string.Join(",", kits.All().Single(k => k.Id == kitA.Id).Skills), string.Join(",", kits.All().Single(k => k.Id == kitB.Id).Skills)), ("memo", "notes,notes-b"));
        Same("a kit from a task takes the skills of the account that has the agents there", (string.Join(",", kits.DraftFrom([new TaskAgent("A", "acc", "High", false, "/memo do it")], "aa11").Skills), string.Join(",", kits.DraftFrom([new TaskAgent("A", "acc", "High", false, "/memo do it")], "bb22").Skills)), ("memo", ""));

        // What was made before a skill and a kit knew their account.
        skills.Save(new SaveSkill(null, "old-one", "Old."));
        skills.Save(new SaveSkill(null, "memo", "Old memo."));
        var oldKit = kits.Save(new SaveKit(null, "Old kit", "", [Agent("A")], null, ["memo", "old-one"], null)).Saved!;
        Same("nothing is taken for an account that is none", (skills.TakeOld("../x").Took, kits.TakeOld(""), catalogue.TakeOld(null)), (0, 0, 0));
        var (took, renamed) = skills.TakeOld("aa11");
        Same("what was made before goes to the account that takes it: the skills, then the kits", (took, kits.TakeOld("aa11", renamed)), (2, 1));
        Same("a skill it has by that name already gets a letter", string.Join(",", skills.For("aa11").Where(s => !s.Locked).Select(s => s.Name + ":" + s.Text)), "memo:Mine.,old-one:Old.,memo-b:Old memo.");
        Same("the kit from before names it so, and the kit the account had is as it was", (string.Join(",", kits.All().Single(k => k.Id == oldKit.Id).Skills), kits.All().Single(k => k.Id == oldKit.Id).Owner, string.Join(",", kits.All().Single(k => k.Id == kitA.Id).Skills)), ("memo-b,old-one", "aa11", "memo"));
        Same("and nothing is left to take", (skills.TakeOld("bb22").Took, kits.TakeOld("bb22")), (0, 0));

        // Subscriptions.
        Subscription Sub(string id, string kind = "subscription", string owner = "", string name = "") => new() { Id = id, Tool = "claude", Kind = kind, Owner = owner, Name = name, Models = [new OwnedModel { Name = "M" }] };
        catalogue.Save([Sub("found"), Sub("ollama", "local"), Sub("a1", owner: "aa11"), Sub("b1", "key", "bb22")]);
        Same("a conversation works on its account's, the computer's, or a sign-in nobody took yet", (string.Join(",", catalogue.For("aa11").Select(s => s.Id)), string.Join(",", catalogue.For("bb22").Select(s => s.Id)), string.Join(",", catalogue.For("").Select(s => s.Id))), ("found,ollama,a1", "found,ollama,b1", "found,ollama"));
        Same("an account sees its own and the computer's, not a sign-in nobody took yet", string.Join(",", catalogue.Subscriptions().Where(s => Catalogue.Seen(s, "bb22")).Select(s => s.Id)), "ollama,b1");
        Same("the sign-ins from before go to who takes them, and the computer's stay the computer's", (catalogue.TakeOld("aa11"), string.Join(",", catalogue.Subscriptions().Select(s => s.Id + ":" + s.Owner))), (1, "found:aa11,ollama:,a1:aa11,b1:bb22"));
        Same("after that the other account cannot work on it", string.Join(",", catalogue.For("bb22").Select(s => s.Id)), "ollama,b1");
        // The other account changes its list: another name for its key, and a line that carries the first account's id.
        catalogue.Put("bb22", [Sub("ollama", "local"), Sub("b1", "key", name: "Work"), Sub("a1", name: "Taken")]);
        Same("an account's list replaces what it sees and leaves the other account's untouched", string.Join(",", catalogue.Subscriptions().Select(s => s.Id + ":" + s.Owner + ":" + s.Name)), "found:aa11:,a1:aa11:,ollama::,b1:bb22:Work");
        catalogue.Put("bb22", [Sub("ollama", "local"), Sub("b2", owner: "aa11")]);
        Same("one it took out is gone, one it adds is its own whatever it says, the other account's are there", string.Join(",", catalogue.Subscriptions().Select(s => s.Id + ":" + s.Owner)), "found:aa11,a1:aa11,ollama:,b2:bb22");
    }
    finally
    {
        Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
        try { if (Directory.Exists(data)) Directory.Delete(data, true); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }
}

// ---- the studio of a conversation (Studios.cs), with a data folder and a folder made for the check: no engine, no agent, no WSL ----
{
    var data = Path.Combine(Path.GetTempPath(), "branchy-checks-" + Guid.NewGuid().ToString("n")[..10]);
    var disk = Path.Combine(Path.GetTempPath(), "branchy-checks-" + Guid.NewGuid().ToString("n")[..10]);
    try
    {
        using var store = new Store(data);
        var linux = new FolderForChecks(disk);
        var studios = new Studios(store, new Events(), linux);
        var folder = new ConversationFolder(linux, "~/Projects/shop");
        void Put(string path) { var local = folder.LocalOf(path); Directory.CreateDirectory(Path.GetDirectoryName(local)!); File.WriteAllText(local, "x"); }
        string Places(Studio? studio, string? level = null) => studio is null ? "none" : string.Join(" ", studio.Things.Where(t => t.Lies && !t.Off && (level is null || t.In == level)).Select(t => t.Path + "@" + t.X + "," + t.Y));
        string Folders(Studio? studio) => studio is null ? "none" : string.Join(" ", studio.Things.Where(t => t.Lies && t.Folder).Select(t => t.Path + ":" + t.Holds));
        bool Refused(Action look) { try { look(); return false; } catch (ArgumentException) { return true; } }
        string Notes(Studio? studio) => studio is null ? "none" : string.Join(" | ", studio.Notes.Select(n => n.Text + "@" + n.X + "," + n.Y + " " + n.W + "x" + n.H));

        Same("a studio is made of nothing but what keeps and tells, and the way to a folder: it knows no engine", string.Join(" ", typeof(Studios).GetConstructors().Single().GetParameters().Select(p => p.ParameterType.Name)), "Store Events ILinuxSide");

        // Which files a conversation's record names.
        var his = new Item { Id = "i0", Seq = 0, Kind = "me", Text = "Here they are", Files = [".branchy/files/brief.pdf", "shot.png"] };
        var turn = new Item
        {
            Id = "i1", Seq = 1, Kind = "turn", State = "done",
            Steps =
            [
                new Step { Face = "read", File = "notes.md" },
                new Step { Face = "write", File = "out/page.png" },
                new Step { Face = "run", Text = "npm test" },
                new Step { Face = "write", File = "/home/check/Projects/shop/shot.png" },
                new Step { Face = "think", File = "src/a.ts", Lines = ["+const a = 1"] },
                new Step { Face = "write", File = "gone.txt" },
                new Step { Face = "write", File = "odd;name.png" },
                new Step { Face = "write", File = "out/page.png" },
            ],
        };
        Same("the files of a conversation: what he gave, and what a step wrote or changed, each once, not what was only read",
            string.Join(" ", Studios.FilesOf([his, new Item { Kind = "note", Files = ["x.txt"] }, turn])), ".branchy/files/brief.pdf shot.png out/page.png /home/check/Projects/shop/shot.png src/a.ts gone.txt odd;name.png");

        // Making one.
        Same("a conversation that is not there gets no studio", studios.Make("nothere"), (null, "That conversation is gone."));
        store.Save(new Conversation { Id = "t1", Folder = "~/Projects/shop", Group = "abc123", GroupTask = "def456" });
        Same("nor one that is the work on a task", studios.Make("t1").Problem, "The studio of a task is not built yet.");
        store.Save(new Conversation { Id = "c1", Folder = "~/Projects/shop" });
        store.Save("c1", his);
        store.Save("c1", turn);
        foreach (var path in new[] { ".branchy/files/brief.pdf", "shot.png", "out/page.png", "src/a.ts", "notes.md", ".git/config", ".env", "node_modules/x/index.js", "__pycache__/a.pyc" }) Put(path);
        Same("a level is the folder itself or a path from it, of names a studio shows", (Studios.LevelOf(null), Studios.LevelOf(" /out/pages/ "), Studios.LevelOf("~/x"), Studios.LevelOf("out/../.."), Studios.LevelOf(".git"), Studios.LevelOf("a/node_modules"), Studios.LevelOf("a//b")), ("", "out/pages", null, null, null, null, null));
        Check("a conversation has no studio until one is made", studios.Of("c1") is null && studios.Look("c1") is null && studios.All().Count == 0);
        var (made, none) = studios.Make("c1");
        Check("a studio is made for a conversation", none is null && made is { Conversation: "c1" } && made.At > 0 && made.ChangedAt >= made.At, none ?? "");
        Same("at its top lies what lies in the folder, folders and files, with what he gave; not what begins with a dot, nor the folders tools fill; one named two ways lies once",
            Places(made, ""), ".branchy/files/brief.pdf@40,96 shot.png@292,96 out@544,96 src@40,320 notes.md@292,320");
        Same("a file the record names lies in the level of its own folder; one that is not there, or whose path is none, does not lie",
            (Places(made, "out"), Places(made, "src"), made!.Things.Count), ("out/page.png@40,96", "src/a.ts@40,96", 7));
        Same("a folder is a thing that says how many things it holds", Folders(made), "out:1 src:1");
        var again = studios.Make("c1");
        Check("a conversation that has a studio keeps it", again.Problem is null && again.Made?.At == made!.At && studios.All().Count == 1 && Places(again.Made) == Places(made));

        // Places.
        var placed = studios.Place("c1", new PlaceThings([new PlaceThing("shot.png", 900, 500)]));
        Same("a thing he dragged lies where he put it", Places(placed.Placed, ""), ".branchy/files/brief.pdf@40,96 shot.png@900,500 out@544,96 src@40,320 notes.md@292,320");
        Check("kept means kept: read again from the data, it lies there", Places(new Studios(store, new Events(), linux).Of("c1")) == Places(placed.Placed));
        var wrong = studios.Place("c1", new PlaceThings([new PlaceThing(".branchy/files/brief.pdf", 1, 1), new PlaceThing("../../etc/passwd", 2, 2)]));
        Check("a path that is no thing of the studio is refused, and nothing is moved", wrong is (null, "That is not on this studio.") && Places(studios.Of("c1")) == Places(placed.Placed), wrong.Problem ?? "");
        Put("src/b.ts");
        Same("nor a file of a level he never looked at", studios.Place("c1", new PlaceThings([new PlaceThing("src/b.ts", 1, 1)])).Problem, "That is not on this studio.");
        Same("nor a place that is none", studios.Place("c1", new PlaceThings([new PlaceThing("shot.png", null, 5)])).Problem, "That is not on this studio.");
        Same("a thing can be put only so far away", Places(studios.Place("c1", new PlaceThings([new PlaceThing(".branchy/files/brief.pdf", 9_999_999, -9_999_999)])).Placed).Split(' ')[0], ".branchy/files/brief.pdf@100000,-100000");
        Same("a conversation without a studio has no places", studios.Place("t1", new PlaceThings([])).Problem, "This conversation has no studio.");

        // What the conversation makes later.
        store.Save("c1", new Item { Id = "i2", Seq = 2, Kind = "turn", State = "done", Steps = [new Step { Face = "write", File = "second.png" }, new Step { Face = "write", File = "third.png" }] });
        Put("second.png");
        Put("third.png");
        Same("a file that comes later is laid at the first place that is free, not onto another",
            Places(studios.Look("c1"), ""), ".branchy/files/brief.pdf@100000,-100000 shot.png@900,500 out@544,96 src@40,320 notes.md@292,320 second.png@40,96 third.png@292,96");
        var before = studios.Of("c1")!.ChangedAt;
        Check("looking again changes nothing", Places(studios.Look("c1")) == Places(studios.Of("c1")) && studios.Of("c1")!.ChangedAt == before);
        File.Delete(folder.LocalOf("out/page.png"));
        Check("a thing whose file is gone lies there no longer", !Places(studios.Look("c1")).Contains("out/page.png") && studios.Of("c1")!.Things.Count == 9 && Folders(studios.Of("c1")) == "out:0 src:2");
        Same("and cannot be moved", studios.Place("c1", new PlaceThings([new PlaceThing("out/page.png", 1, 1)])).Problem, "That is not on this studio.");
        Put("out/page.png");
        Check("when the file is back it lies where it lay", Places(studios.Look("c1")).Contains("out/page.png@40,96"));

        // His notes.
        var first = studios.Note("c1", new NewNote("  Under the form\r\non a narrow window.  ", 394, 320, 170, 76));
        Same("a note he wrote is kept with its words, its place and its size", (first.Problem, Notes(first.Studio)), (null, "Under the form\non a narrow window.@394,320 170x76"));
        Check("it has an id of its own, and the studio says that it changed", first.Note is { Id.Length: 12 } && first.Studio!.ChangedAt >= before);
        Check("kept means kept: read again from the data, the note is there", Notes(new Studios(store, new Events(), linux).Of("c1")) == Notes(first.Studio));
        Same("a note he never wrote in does not stay", (studios.Note("c1", new NewNote("  \n ", 1, 1, 170, 76)).Problem, studios.Note("c1", new NewNote(null, 1, 1, 170, 76)).Problem, studios.Of("c1")!.Notes.Count), ("A note without words is not kept.", "A note without words is not kept.", 1));
        Same("a note takes so many characters and no more", (studios.Note("c1", new NewNote(new string('a', Studios.NoteLongest + 1), 1, 1, 170, 76)).Problem, studios.Note("c1", new NewNote(new string('a', Studios.NoteLongest), 5000, 5000, 5, 99_999)).Problem), ("A note takes up to 2,000 characters.", null));
        Same("its size and its place have their bounds", Notes(studios.Of("c1")).Split(" | ")[1][Studios.NoteLongest..], "@5000,5000 40x1200");
        var long1 = studios.Of("c1")!.Notes[1].Id;
        Same("a conversation without a studio takes no note", studios.Note("t1", new NewNote("x", 1, 1, 170, 76)).Problem, "This conversation has no studio.");
        var written = studios.Write("c1", first.Note!.Id, new WriteNote("Under the form.", null, 96));
        Same("he writes in a note again: the words and the size change, the place stays", (written.Problem, Notes(written.Studio).Split(" | ")[0]), (null, "Under the form.@394,320 170x96"));
        Same("a note he wrote in before may be left empty", Notes(studios.Write("c1", first.Note.Id, new WriteNote("", null, null)).Studio).Split(" | ")[0], "@394,320 170x96");
        studios.Write("c1", first.Note.Id, new WriteNote("Under the form.", null, null));
        Same("a note that is not there is not written in, nor one too long", (studios.Write("c1", "nothere", new WriteNote("x", null, null)).Problem, studios.Write("c1", first.Note.Id, new WriteNote(new string('a', Studios.NoteLongest + 1), null, null)).Problem), ("That is not on this studio.", "A note takes up to 2,000 characters."));
        var both = studios.Place("c1", new PlaceThings([new PlaceThing(null, 600, 700, first.Note.Id), new PlaceThing("shot.png", 910, 510)]));
        Same("a note is dragged like any thing, alone or with files", (both.Problem, Notes(both.Placed).Split(" | ")[0], Places(both.Placed).Contains("shot.png@910,510")), (null, "Under the form.@600,700 170x96", true));
        Same("a place that names no note of this studio is refused, and nothing is moved", (studios.Place("c1", new PlaceThings([new PlaceThing("shot.png", 1, 1), new PlaceThing(null, 2, 2, "nothere")])).Problem, studios.Place("c1", new PlaceThings([new PlaceThing("shot.png", 3, 3, first.Note.Id)])).Problem, Places(studios.Of("c1")).Contains("shot.png@910,510")), ("That is not on this studio.", "That is not on this studio.", true));
        store.Save("c1", new Item { Id = "i3", Seq = 3, Kind = "turn", State = "done", Steps = [new Step { Face = "write", File = "fourth.png" }] });
        Put("fourth.png");
        Same("with two files dragged away the first place is free again, and the next file is laid there",
            (studios.Place("c1", new PlaceThings([new PlaceThing("second.png", 2000, 2000), new PlaceThing("third.png", 2300, 2000), new PlaceThing(null, 300, 100, first.Note.Id)])).Problem, Places(studios.Look("c1")).Split(' ')[^1]), (null, "fourth.png@40,96"));
        store.Save("c1", new Item { Id = "i4", Seq = 4, Kind = "turn", State = "done", Steps = [new Step { Face = "write", File = "fifth.png" }] });
        Put("fifth.png");
        Same("the place a note covers is passed over, like one a file has, and after three the next row begins", Places(studios.Look("c1")).Split(' ')[^1], "fifth.png@544,320");
        var many = new Studios(store, new Events(), linux);
        store.Save(new Conversation { Id = "c3", Folder = "~/Projects/shop" });
        many.Make("c3");
        string? fullOf = null;
        for (var i = 0; i <= Studios.NotesMost && fullOf is null; i += 1) fullOf = many.Note("c3", new NewNote("n" + i, i, i, 170, 76)).Problem;
        Same("the most notes a studio takes", (fullOf, many.Of("c3")!.Notes.Count), ("That is the most notes a studio takes: 200.", Studios.NotesMost));
        many.Delete("c3");

        // Removing things.
        var off = studios.Remove("c1", new TakeOff(["shot.png", "shot.png"], [long1]));
        var bin = folder.LocalOf(ConversationFolder.Removed);
        Check("a file and a note are removed: the note is gone, the file leaves the folder and lies in .branchy/removed, nothing is deleted, and the studio keeps nothing of it",
            off.Problem is null && !Places(off.Studio).Contains("shot.png") && off.Studio!.Notes.Count == 1 && !off.Studio.Things.Any(t => t.Path == "shot.png") && folder.FileAt("shot.png") is null
            && Directory.GetFiles(bin).Count(f => f.EndsWith(" shot.png", StringComparison.Ordinal)) == 1 && File.ReadAllText(Path.Combine(bin, ".gitignore")) == "*\n", off.Problem ?? "");
        Check("what he removed does not come back when the studio is looked at again, nor when it is made again", !Places(studios.Look("c1")).Contains("shot.png") && !Places(studios.Make("c1").Made).Contains("shot.png") && !Places(new Studios(store, new Events(), linux).Look("c1")).Contains("shot.png"));
        Same("what is removed cannot be moved, nor removed twice", (studios.Place("c1", new PlaceThings([new PlaceThing("shot.png", 1, 1)])).Problem, studios.Remove("c1", new TakeOff(["shot.png"], null)).Problem), ("That is not on this studio.", "That is not on this studio."));
        var kept = Places(studios.Of("c1")) + " / " + Notes(studios.Of("c1"));
        Same("a path that is no thing of the studio, a file of a level he never looked at, a note that is not there: refused, and nothing is removed",
            (studios.Remove("c1", new TakeOff(["second.png", "../../etc/passwd"], null)).Problem, studios.Remove("c1", new TakeOff(["src/b.ts"], null)).Problem, studios.Remove("c1", new TakeOff(["second.png"], ["nothere"])).Problem, Places(studios.Of("c1")) + " / " + Notes(studios.Of("c1")), folder.FileAt("second.png") is not null && folder.FileAt("src/b.ts") is not null),
            ("That is not on this studio.", "That is not on this studio.", "That is not on this studio.", kept, true));
        Same("without a studio there is nothing to remove, and removing nothing changes nothing", (studios.Remove("t1", new TakeOff(["shot.png"], null)).Problem, studios.Remove("c1", new TakeOff(null, null)).Problem, Places(studios.Of("c1")) + " / " + Notes(studios.Of("c1"))), ("This conversation has no studio.", null, kept));
        Put("shot.png");
        Check("a file of that name that is made anew lies there again: at a free place, once", Places(studios.Look("c1")).Split(' ').Count(p => p.StartsWith("shot.png@")) == 1 && studios.Of("c1")!.Things.Count(t => t.Path == "shot.png") == 1 && !studios.Of("c1")!.Things.Any(t => t.Off));
        var second = studios.Remove("c1", new TakeOff(["shot.png"], null));
        Check("removed once more, the first one that was removed is still there beside it", second.Problem is null && Directory.GetFiles(bin).Count(f => f.Contains(" shot.png", StringComparison.Ordinal)) == 2);
        Put("shot.png");
        studios.Look("c1");

        // A file that lies elsewhere: a step wrote it outside the conversation's folder.
        var far = linux.Local("/home/check/elsewhere/far.png");
        Directory.CreateDirectory(Path.GetDirectoryName(far)!);
        File.WriteAllText(far, "x");
        store.Save("c1", new Item { Id = "i5", Seq = 5, Kind = "turn", State = "done", At = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() - 60_000, Steps = [new Step { Face = "write", File = "/home/check/elsewhere/far.png" }] });
        Check("it lies at the top", Places(studios.Look("c1"), "").Contains("/home/check/elsewhere/far.png@"));
        Same("it is not put into a folder and gets no other name: its file is not the studio's to move",
            (studios.Into("c1", new PutInto(["/home/check/elsewhere/far.png"], null, "out")).Problem, studios.Name("c1", new NameThing("/home/check/elsewhere/far.png", "near.png")).Problem, File.Exists(far)),
            ("Only a thing of this conversation's folder can be moved or named.", "Only a thing of this conversation's folder can be moved or named.", true));
        var offFar = studios.Remove("c1", new TakeOff(["/home/check/elsewhere/far.png"], null));
        Check("removed, it is taken off the studio and its file stays where it is; it does not come back by itself", offFar.Problem is null && !Places(offFar.Studio).Contains("far.png") && File.Exists(far) && !Places(studios.Look("c1")).Contains("far.png") && studios.Of("c1")!.Things.Any(t => t.Path.EndsWith("far.png") && t.Off));
        store.Save("c1", new Item { Id = "i6", Seq = 6, Kind = "turn", State = "done", At = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() + 60_000, Steps = [new Step { Face = "write", File = "/home/check/elsewhere/far.png" }] });
        Check("it lies there again once a step writes it after that", Places(studios.Look("c1"), "").Contains("/home/check/elsewhere/far.png@") && !studios.Of("c1")!.Things.Any(t => t.Off));
        // A thing of the folder that was taken off before a remove left the folder (until 13 December 2026) lies there again.
        var old = studios.All();
        old.First(s => s.Conversation == "c1").Things.First(t => t.Path == "notes.md").Off = true;
        store.SetObject("studios", new System.Text.Json.Nodes.JsonObject { ["list"] = System.Text.Json.JsonSerializer.SerializeToNode(old, Store.Json) });
        Check("a file of the folder that was only taken off, the way it was before, lies on the studio again", !Places(studios.Of("c1")).Contains("notes.md@") && Places(studios.Look("c1")).Contains("notes.md@") && !studios.Of("c1")!.Things.Any(t => t.Off));

        // The levels of the folder.
        foreach (var path in new[] { "out/deep/a.png", "out/b.png", "out/.hidden", "out/__pycache__/x.pyc" }) Put(path);
        var inOut = studios.Look("c1", "out");
        Same("he goes into a folder: what lies there lies on that level, folders first, each at a free place of that level's own rows",
            Places(inOut, "out"), "out/page.png@40,96 out/deep@292,96 out/b.png@544,96");
        Same("a level he did not go into is not laid", Places(inOut, "out/deep"), "");
        Same("the folders say how many things they hold once their own level is looked at again", (Folders(inOut), Folders(studios.Look("c1"))), ("out:1 src:2 out/deep:1", "out:3 src:2 out/deep:1"));
        Check("a level that is none is refused: one that climbs, a hidden one, a whole path", Refused(() => studios.Look("c1", "../..")) && Refused(() => studios.Look("c1", ".branchy/files")) && Refused(() => studios.Look("c1", "~")));
        var kept2 = Places(studios.Of("c1"));
        Check("a level that is not there has nothing on it", Places(studios.Look("c1", "nothere")) == kept2);
        File.Delete(folder.LocalOf("out/b.png"));
        File.Delete(folder.LocalOf("notes.md"));
        Same("what is gone from the level he looks at lies there no longer; of another level nothing is said until it is looked at",
            (Places(studios.Look("c1", "out"), "out"), Places(studios.Of("c1"), "").Contains("notes.md@"), Places(studios.Look("c1"), "").Contains("notes.md@")), ("out/page.png@40,96 out/deep@292,96", true, false));
        var inNote = studios.Note("c1", new NewNote("In out", 544, 96, 170, 76, "out"));
        Same("a note lies in the level he wrote it in, and one written nowhere else at the top", (inNote.Note?.In, studios.Note("c1", new NewNote("Astray", 9000, 9000, 170, 76, "../x")).Note?.In), ("out", ""));
        Put("out/c.png");
        Same("a new thing of a level passes over a note of that level", Places(studios.Look("c1", "out"), "out").Split(' ')[^1], "out/c.png@40,320");

        // A file he drops onto it.
        var dropped = studios.Drop("c1", "out", "C:\\Users\\me\\New shot (2).png", 700, 400, new MemoryStream([1, 2, 3]), default).GetAwaiter().GetResult();
        Same("a file he drops goes into the folder he looks at, under a safe name, and lies where he dropped it",
            (dropped.Problem, dropped.Path, folder.FileAt("out/New-shot-2.png") is not null, Places(dropped.Studio, "out").Split(' ')[^1]), (null, "out/New-shot-2.png", true, "out/New-shot-2.png@700,400"));
        Same("a second one of that name gets a name of its own", studios.Drop("c1", "out", "New shot (2).png", null, null, new MemoryStream([4]), default).GetAwaiter().GetResult().Path, "out/New-shot-2-2.png");
        Same("nothing is dropped into a level that is none, a folder that is not there, or a conversation without a studio",
            (studios.Drop("c1", ".git", "a.png", 1, 1, new MemoryStream([1]), default).GetAwaiter().GetResult().Problem, studios.Drop("c1", "nothere", "a.png", 1, 1, new MemoryStream([1]), default).GetAwaiter().GetResult().Problem, studios.Drop("t1", "", "a.png", 1, 1, new MemoryStream([1]), default).GetAwaiter().GetResult().Problem, folder.FileAt(".git/a.png") is null),
            ("That folder is not on this studio.", "That folder is not there.", "This conversation has no studio.", true));

        // Into a folder, and another name: done to the file itself.
        string At(Studio? studio, string path) => studio?.Things.FirstOrDefault(t => t.Path == path && t.Lies && !t.Off) is { } t ? t.X + "," + t.Y : "none";
        var srcAt = At(studios.Look("c1", "src"), "src/a.ts");
        var into = studios.Into("c1", new PutInto(["second.png", "src"], [first.Note.Id], "out"));
        Check("things he drags onto a folder go into it: the files are there and no longer where they were, and a note is written there from now on",
            into.Problem is null && folder.FileAt("out/second.png") is not null && folder.FileAt("second.png") is null && folder.FileAt("out/src/a.ts") is not null && folder.At("src") is null
            && Places(into.Studio, "out").Contains("out/second.png@") && Places(into.Studio, "out").Contains("out/src@") && !Places(into.Studio, "").Contains("second.png@") && !Places(into.Studio, "").Contains("src@")
            && into.Studio!.Notes.First(n => n.Id == first.Note.Id).In == "out", into.Problem ?? "");
        var inOutNow = into.Studio!.Things.Where(t => t.Lies && t.In == "out").Select(t => (t.X, t.Y)).Concat(into.Studio.Notes.Where(n => n.In == "out" && n.Id == first.Note.Id).Select(n => (n.X, n.Y))).ToList();
        Check("each lies at a free place of that level, none on another", inOutNow.Distinct().Count() == inOutNow.Count);
        Same("what lay in a folder that moved keeps its place in it", (Places(into.Studio, "out/src").Split(' ').Contains("out/src/a.ts@" + srcAt), Places(into.Studio, "src")), (true, ""));
        Put("out/third.png");
        var beforeInto = Places(studios.Of("c1"));
        Same("nothing is put where a thing of that name lies, into itself, into what lies in it, into a level that is none or not there, nor what is no thing of the studio; and then nothing moves",
            (studios.Into("c1", new PutInto(["fourth.png", "third.png"], null, "out")).Problem, studios.Into("c1", new PutInto(["out"], null, "out")).Problem, studios.Into("c1", new PutInto(["out"], null, "out/deep")).Problem,
                studios.Into("c1", new PutInto(["third.png"], null, "../x")).Problem, studios.Into("c1", new PutInto(["third.png"], null, "nothere")).Problem, studios.Into("c1", new PutInto(["nothing.png"], null, "out")).Problem,
                studios.Into("c1", new PutInto(["third.png"], ["nothere"], "out")).Problem, folder.FileAt("fourth.png") is not null && folder.FileAt("third.png") is not null && Places(studios.Of("c1")) == beforeInto),
            ("third.png is in that folder already.", "A folder cannot be put into itself.", "A folder cannot be put into itself.", "That folder is not on this studio.", "That folder is not on this studio.", "That is not on this studio.", "That is not on this studio.", true));
        var up = studios.Into("c1", new PutInto(["out/second.png"], null, ""));
        Check("a thing is put back up the same way, and one that is there already stays", up.Problem is null && folder.FileAt("second.png") is not null && Places(up.Studio, "").Contains("second.png@") && studios.Into("c1", new PutInto(["second.png"], null, "")).Problem is null && Places(studios.Of("c1")) == Places(up.Studio));
        var secondAt = At(up.Studio, "second.png");
        var named = studios.Name("c1", new NameThing("second.png", "  Final cut.png "));
        Same("a file gets another name and stays where it lies", (named.Problem, named.Path, folder.FileAt("Final cut.png") is not null, folder.FileAt("second.png") is null, At(named.Studio, "Final cut.png")), (null, "Final cut.png", true, true, secondAt));
        var code = studios.Name("c1", new NameThing("out/src", "code"));
        Same("a folder too, and what lies in it follows", (code.Problem, code.Path, folder.FileAt("out/code/a.ts") is not null, Places(code.Studio, "out/code").Split(' ').Contains("out/code/a.ts@" + srcAt)), (null, "out/code", true, true));
        Same("a name that is none is refused, and one that is taken: a hidden one, one with a slash, with other signs, none at all",
            (studios.Name("c1", new NameThing("Final cut.png", ".hidden")).Problem, studios.Name("c1", new NameThing("Final cut.png", "a/b.png")).Problem, studios.Name("c1", new NameThing("Final cut.png", "a(1).png")).Problem, studios.Name("c1", new NameThing("Final cut.png", "  ")).Problem,
                studios.Name("c1", new NameThing("Final cut.png", "third.png")).Problem, studios.Name("c1", new NameThing("nothing.png", "x.png")).Problem, folder.FileAt("Final cut.png") is not null),
            (ConversationFolder.NameRule, ConversationFolder.NameRule, ConversationFolder.NameRule, ConversationFolder.NameRule, "A thing with that name is there already.", "That is not on this studio.", true));
        Same("the name it has changes nothing", (studios.Name("c1", new NameThing("Final cut.png", "Final cut.png")).Path, At(studios.Of("c1"), "Final cut.png")), ("Final cut.png", secondAt));
        var inCode = studios.Note("c1", new NewNote("In code", 10, 10, 170, 76, "out/code"));
        var goneFolder = studios.Remove("c1", new TakeOff(["out/code"], null));
        Check("a folder he removes leaves with what lies in it, and his notes there go with it",
            goneFolder.Problem is null && folder.At("out/code") is null && Directory.GetDirectories(bin).Count(d => d.EndsWith(" code", StringComparison.Ordinal) && File.Exists(Path.Combine(d, "a.ts"))) == 1
            && !goneFolder.Studio!.Things.Any(t => t.Path.StartsWith("out/code", StringComparison.Ordinal)) && !goneFolder.Studio.Notes.Any(n => n.Id == inCode.Note!.Id), goneFolder.Problem ?? "");
        Check("what was removed is not on the studio: the folder it lies in is hidden", !Places(studios.Look("c1")).Contains(".branchy/removed") && Refused(() => studios.Look("c1", ".branchy/removed")));

        // Taking it away.
        store.Save(new Conversation { Id = "c2", Folder = "~/Projects/shop" });
        studios.Make("c2");
        Check("a studio is taken away once, and the files stay in the folder", studios.Delete("c2") && !studios.Delete("c2") && studios.Of("c2") is null && studios.Of("c1") is not null && folder.FileAt("shot.png") is not null);
        studios.Gone("c1");
        Check("a studio goes with its conversation, and his notes with it", studios.Of("c1") is null && studios.All().Count == 0);
    }
    finally
    {
        Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
        foreach (var used in new[] { data, disk })
        {
            try { if (Directory.Exists(used)) Directory.Delete(used, true); }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
        }
    }
}

// ---- a new version, as an installed Branchy takes it by itself (desktop\Branchy.Desktop\Release.cs) ----
{
    using var maker = ECDsa.Create(ECCurve.NamedCurves.nistP256);
    using var somebody = ECDsa.Create(ECCurve.NamedCurves.nistP256);
    var half = Convert.ToBase64String(maker.ExportSubjectPublicKeyInfo());
    var print = new string('a', 64);
    var note = Release.Sign("abc123def456", 2000, 5000, print, maker);
    Same("a note of the maker for another version, made later, is taken", Release.Judge(note, "000000000000", 1000, half), ReleaseVerdict.Take);
    Same("the version that runs is not taken again", Release.Judge(note, "abc123def456", 1000, half), ReleaseVerdict.Same);
    Same("a version made before the one that runs is not taken: Branchy never goes back by itself", Release.Judge(note, "000000000000", 3000, half), ReleaseVerdict.Older);
    Same("nor one made at the same moment", Release.Judge(note, "000000000000", 2000, half), ReleaseVerdict.Older);
    Same("a version from before versions said when they were made takes one that is signed", Release.Judge(note, "000000000000", 0, half), ReleaseVerdict.Take);
    Same("a note signed with somebody else's key is not taken", Release.Judge(Release.Sign("abc123def456", 2000, 5000, print, somebody), "000000000000", 1000, half), ReleaseVerdict.Unsigned);
    Same("a copy that was built without the key takes nothing", Release.Judge(note, "000000000000", 1000, ""), ReleaseVerdict.Unsigned);
    Same("nor does one whose key is not a key", Release.Judge(note, "000000000000", 1000, "not a key"), ReleaseVerdict.Unsigned);
    Same("a note whose version was changed after it was signed is not taken", Release.Judge(note with { Version = "abc123def457" }, "000000000000", 1000, half), ReleaseVerdict.Unsigned);
    Same("nor one that was made to look newer", Release.Judge(note with { Made = 9000 }, "000000000000", 1000, half), ReleaseVerdict.Unsigned);
    Same("nor one that names another size", Release.Judge(note with { Size = 5001 }, "000000000000", 1000, half), ReleaseVerdict.Unsigned);
    Same("nor one that names another package", Release.Judge(note with { Sha256 = new string('b', 64) }, "000000000000", 1000, half), ReleaseVerdict.Unsigned);
    Same("nor one whose signature is not a signature", Release.Judge(note with { Signature = "AAAA" }, "000000000000", 1000, half), ReleaseVerdict.Unsigned);
    Same("the signature is looked at first: the same version, unsigned, is unsigned", Release.Judge(note with { Signature = "AAAA" }, "abc123def456", 1000, half), ReleaseVerdict.Unsigned);

    Check("a note is read back as it was written", Release.Read(Release.Write(note)) == note);
    Check("a note is small letters in its file", Release.Write(note).Contains("\"version\":\"abc123def456\"") && Release.Write(note).Contains("\"sha256\""));
    Check("a version that is no plain name is no note: it becomes a folder's name", Release.Read(Release.Write(note with { Version = "../x" })) is null && Release.Read(Release.Write(note with { Version = "A" })) is null && Release.Read(Release.Write(note with { Version = "" })) is null && Release.Read(Release.Write(note with { Version = new string('a', 41) })) is null);
    Check("a note without a moment, without a size or with one too large is none", Release.Read(Release.Write(note with { Made = 0 })) is null && Release.Read(Release.Write(note with { Size = 0 })) is null && Release.Read(Release.Write(note with { Size = Release.Largest + 1 })) is null);
    Check("a fingerprint that is not one, or a signature that is missing or endless, is no note", Release.Read(Release.Write(note with { Sha256 = "abc" })) is null && Release.Read(Release.Write(note with { Sha256 = new string('A', 64) })) is null && Release.Read(Release.Write(note with { Signature = "" })) is null && Release.Read(Release.Write(note with { Signature = new string('A', 401) })) is null);
    Check("what is not a note is none", Release.Read("") is null && Release.Read("[]") is null && Release.Read("{") is null && Release.Read("{\"version\":5}") is null && Release.Read(new string(' ', 4001)) is null);
    Same("the fingerprint of a package is its SHA-256 in small letters", await Release.FingerprintOf(new MemoryStream("abc"u8.ToArray())), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    Check("the words that are signed say what they are and name all four", Release.Words("v", 1, 2, "p") == "branchy-release-1\nv\n1\n2\np\n");

    var built = Path.Combine(Path.GetTempPath(), "branchy-checks-" + Guid.NewGuid().ToString("n")[..10]);
    try
    {
        Directory.CreateDirectory(built);
        Same("a version that does not say when it was made counts as the oldest", Release.MadeOf(built), 0L);
        File.WriteAllText(Path.Combine(built, Release.BuiltFile), "{ \"version\": \"abc\", \"made\": 1765560000 }");
        Same("a version says when it was made", Release.MadeOf(built), 1765560000L);
        File.WriteAllText(Path.Combine(built, Release.BuiltFile), "{ \"made\": \"soon\" }");
        Same("a moment that is not a number is none", Release.MadeOf(built), 0L);
        File.WriteAllText(Path.Combine(built, Release.BuiltFile), "not json");
        Same("a file that cannot be read is none", Release.MadeOf(built), 0L);
    }
    finally
    {
        try { if (Directory.Exists(built)) Directory.Delete(built, true); }
        catch (IOException) { }
    }
}

// ---- installing a version from its package: the setup program and the updater do it with this one class (desktop\Branchy.Setup\Installer.cs) ----
{
    var root = Path.Combine(Path.GetTempPath(), "branchy-checks-" + Guid.NewGuid().ToString("n")[..10]);
    static MemoryStream Pack(string? version, params (string Name, string Text)[] files)
    {
        var bytes = new MemoryStream();
        using (var zip = new ZipArchive(bytes, ZipArchiveMode.Create, leaveOpen: true))
        {
            void Put(string name, string text)
            {
                using var stream = zip.CreateEntry(name).Open();
                stream.Write(System.Text.Encoding.UTF8.GetBytes(text));
            }
            if (version is not null) Put("payload.json", "{ \"version\": \"" + version + "\" }");
            foreach (var (name, text) in files) Put(name, text);
        }
        bytes.Position = 0;
        return bytes;
    }
    (string, string)[] Version(string mark) => [("version/Branchy.exe", "window " + mark), ("version/server/Branchy.Server.exe", "service " + mark), ("version/ui/index.html", "<p>" + mark + "</p>"), ("version/built.json", "{ \"made\": 5 }"), ("launcher/Branchy.exe", "starter " + mark)];
    string Read(params string[] parts) => File.ReadAllText(Path.Combine([root, .. parts]));
    string Refused(MemoryStream package)
    {
        try
        {
            new Installer(root, register: null, asSetup: false, carrier: "The new version").Run(package);
            return "";
        }
        catch (InvalidDataException e)
        {
            return e.Message;
        }
    }
    try
    {
        var update = new Installer(root, register: null, asSetup: false, carrier: "The new version");
        Same("a package is put in place and says which version it was", update.Run(Pack("check0001", Version("one"))), "check0001");
        Check("its files lie in the version's own folder", Read("versions", "check0001", "Branchy.exe") == "window one" && Read("versions", "check0001", "server", "Branchy.Server.exe") == "service one" && Read("versions", "check0001", "ui", "index.html") == "<p>one</p>");
        Check("the starter and the name of the version to start are written", Read("Branchy.exe") == "starter one" && Read("current.txt") == "check0001");
        Check("taking a version does not say which of the two programs the copy is", !File.Exists(Path.Combine(root, "flavor.json")));
        Same("the bar is full at the end", update.Percent, 100);
        File.WriteAllText(Path.Combine(root, "source.json"), "{}");
        File.WriteAllText(Path.Combine(root, "flavor.json"), "{ \"name\": \"Branchy Dev\", \"dev\": true }");

        Same("a second version is put beside it", update.Run(Pack("check0002", Version("two"))), "check0002");
        Check("the next start is the new one's, with its starter", Read("current.txt") == "check0002" && Read("Branchy.exe") == "starter two");
        Check("a version nobody runs any more is removed", !Directory.Exists(Path.Combine(root, "versions", "check0001")) && Directory.Exists(Path.Combine(root, "versions", "check0002")));
        Check("and the copy stays the program it was, with its project folder", Read("flavor.json").Contains("Branchy Dev") && File.Exists(Path.Combine(root, "source.json")));

        // A computer stopped while a version was written: a file of the right size, blank inside.
        File.WriteAllText(Path.Combine(root, "versions", "check0002", "Branchy.exe"), "xxxxxx two");
        update.Run(Pack("check0002", Version("two")));
        Same("a version that is damaged on the disk is written again", Read("versions", "check0002", "Branchy.exe"), "window two");
        var stamp = File.GetLastWriteTimeUtc(Path.Combine(root, "versions", "check0002", "ui", "index.html"));
        update.Run(Pack("check0002", Version("two")));
        Check("a version that is whole is left as it is", File.GetLastWriteTimeUtc(Path.Combine(root, "versions", "check0002", "ui", "index.html")) == stamp);

        var outside = Path.Combine(Path.GetDirectoryName(root)!, "branchy-checks-outside.txt");
        Check("a package with a file that points out of Branchy's folder is refused, in the carrier's name", Refused(Pack("check0003", [.. Version("three"), ("version/../../../branchy-checks-outside.txt", "out")])) == "The new version is damaged: a file of it points outside Branchy's folder." && !File.Exists(outside));
        Check("nothing of a refused package is started: the version before stays", Read("current.txt") == "check0002" && !Directory.Exists(Path.Combine(root, "versions", "check0003")));
        Check("a package that does not say its version is refused", Refused(Pack(null, Version("x"))) == "The new version is damaged: it does not say which version it carries.");
        Check("so is one whose version is no plain name", Refused(Pack("..", Version("x"))) == "The new version is damaged: its version has no proper name." && Refused(Pack("a/b", Version("x"))).Length > 0);
        Check("and one without a starter, or without files", Refused(Pack("check0004", ("version/Branchy.exe", "w"))) == "The new version is damaged: the starter is missing." && Refused(Pack("check0005", ("launcher/Branchy.exe", "s"))) == "The new version is damaged: it carries no files.");
        Same("the version before is still the one to start", Read("current.txt"), "check0002");

        Same("a setup installs the same way", new Installer(root).Run(Pack("check0006", Version("six"))), "check0006");
        Check("and makes the copy Branchy, which builds nothing from a project folder", Read("flavor.json").Contains("\"dev\": false") && !File.Exists(Path.Combine(root, "source.json")));
        var told = "";
        new Installer(root, (program, folder) => told = program + "|" + folder).Run(Pack("check0006", Version("six")));
        Same("a setup for the whole computer tells Windows the starter and the folder", told, Path.Combine(root, "Branchy.exe") + "|" + root);

        // An open Branchy tidies its folder: a version nobody uses goes, one that waits to be started never.
        var beside = Path.Combine(root, "versions", "check0007");
        void Lay()
        {
            Directory.CreateDirectory(Path.Combine(beside, "server"));
            File.WriteAllText(Path.Combine(beside, "Branchy.exe"), "w");
        }
        Lay();
        Installer.Tidy(root, "check0007");
        Check("an open Branchy leaves the version that waits to be started where it is", Directory.Exists(Path.Combine(root, "versions", "check0006")) && Directory.Exists(beside));
        Installer.Tidy(root, "not a version");
        Check("and takes nothing away for a name that is no version", Directory.Exists(beside));
        using (var held = new ManualResetEventSlim())
        using (var done = new ManualResetEventSlim())
        {
            // Somebody else puts a version in place this moment (a mutex belongs to a thread, so another one holds it).
            var other = new Thread(() =>
            {
                using var turn = Installer.Turn(root);
                Installer.Take(turn, 5000);
                held.Set();
                done.Wait();
                turn.ReleaseMutex();
            });
            other.Start();
            held.Wait();
            Installer.Tidy(root, "check0006");
            Check("while a version is being put in place, nothing is taken away", Directory.Exists(beside));
            done.Set();
            other.Join();
        }
        Installer.Tidy(root, "check0006");
        Check("once it runs the version to start, the version nobody uses goes from the disk", !Directory.Exists(beside) && File.Exists(Path.Combine(root, "versions", "check0006", "Branchy.exe")));
    }
    finally
    {
        try { if (Directory.Exists(root)) Directory.Delete(root, true); }
        catch (IOException) { }
    }
}

// How full a subscription is, window by window (Meter.cs).
{
    const long now = 1_000_000_000_000;
    const long hour = 3_600_000;
    var max = new Subscription { Used = -1 };
    Meter.Take(max, [new UsedWindow { Minutes = 300, Used = 95, ResetsAt = now + hour }, new UsedWindow { Minutes = 10080, Used = 86, ResetsAt = now + 90 * hour }], now);
    Same("a subscription shows the fuller of its windows, with when that one is back", (max.Used, max.ResetsAt), (95, now + hour));
    Same("and keeps both, the shorter first", Meter.Mark(max), "300:95:" + (now + hour) + ",10080:86:" + (now + 90 * hour));
    Meter.Settle(max, now + hour / 2);
    Same("nothing changes while no window has ended", (max.Used, max.ResetsAt), (95, now + hour));
    Meter.Settle(max, now + 2 * hour);
    Same("when the five hours are over the week stands: it is not empty", (max.Used, max.ResetsAt), (86, now + 90 * hour));
    Same("and the five hours are empty", (max.Windows[0].Used, max.Windows[0].ResetsAt), (0, 0L));
    Meter.Take(max, [new UsedWindow { Minutes = 300, Used = 12, ResetsAt = now + 7 * hour }], now + 2 * hour);
    Same("a window the tool names anew replaces the one of its length, and the other stays", Meter.Mark(max), "300:12:" + (now + 7 * hour) + ",10080:86:" + (now + 90 * hour));
    Same("the fuller one is still what he sees", max.Used, 86);
    Meter.Settle(max, now + 100 * hour);
    Same("with every window over it is empty", (max.Used, max.ResetsAt), (0, 0L));

    var old = new Subscription { Used = 40, ResetsAt = now + hour };
    Meter.Settle(old, now + 2 * hour);
    Same("a subscription no windows are known of is empty once its time has passed", (old.Used, old.ResetsAt), (0, 0L));
    var unknown = new Subscription { Used = -1 };
    Meter.Settle(unknown, now);
    Same("one the tool said nothing of stays not known", unknown.Used, -1);
    var late = new Subscription { Used = -1 };
    Meter.Take(late, [new UsedWindow { Minutes = 300, Used = 60, ResetsAt = now - hour }, new UsedWindow { Minutes = 10080, Used = 20, ResetsAt = now + hour }], now);
    Same("a record read after its fuller window ended shows the one that runs", (late.Used, late.ResetsAt), (20, now + hour));
    Same("the names Claude Code gives its windows", (Meter.MinutesOf("five_hour"), Meter.MinutesOf("seven_day"), Meter.MinutesOf("other")), (300, 10080, 0));

    var read = AgentTools.Of("claude").Read(new TurnReader(new Item { Kind = "turn" }, new TurnLife()), System.Text.Json.JsonDocument.Parse("""{"type":"rate_limit_event","rate_limit_info":{"status":"allowed","resetsAt":1797263400,"rateLimitType":"five_hour","unifiedWindows":{"five_hour":{"utilization":0.14,"resetsAt":1797263400,"status":"allowed"},"seven_day":{"utilization":0.47,"resetsAt":1797328800,"status":"allowed"}}}}""").RootElement);
    Same("Claude Code's line of 14 December 2026 is read as its two windows", string.Join(",", (read.Windows ?? []).Select(w => w.Minutes + ":" + w.Used + ":" + w.ResetsAt)), "300:14:1797263400000,10080:47:1797328800000");
    Same("and the fuller one is the number", read.Used, 47);
}

// A way in for other computers that is taken (Sharing.cs).
{
    var calls = 0;
    var free = false;
    var told = new List<SharingState>();
    var sharing = new Sharing { Again = TimeSpan.FromMilliseconds(40) };
    sharing.Opened += told.Add;
    sharing.Door = on =>
    {
        calls++;
        return Task.FromResult(!on ? new SharingState(false, [], "") : free ? new SharingState(true, ["http://10.0.0.5:5330"], "") : new SharingState(false, [], "Port 5330 is used by another program on this computer"));
    };
    var first = await sharing.Set(true);
    Same("a way in that is taken is said so", (first.On, first.Problem), (false, "Port 5330 is used by another program on this computer"));
    await Task.Delay(200);
    Same("and is tried again while he wants it open", calls > 2 && !sharing.State.On, true);
    free = true;
    for (var i = 0; i < 50 && told.Count == 0; i++) await Task.Delay(40);
    Same("once the other program is gone it opens by itself", (sharing.State.On, sharing.State.Problem), (true, ""));
    Same("and the screens are told once", told.Count, 1);
    var then = calls;
    await Task.Delay(200);
    Same("open, it is tried no more", calls, then);

    free = false;
    await sharing.Set(false);
    await sharing.Set(true);
    await sharing.Set(false);
    then = calls;
    await Task.Delay(250);
    Same("switched off while it was taken, it is tried no more", calls - then <= 0, true);
    Same("and stays closed", sharing.State.On, false);
}

Console.WriteLine(passed + " passed, " + failed + " failed");
return failed == 0 ? 0 : 1;

/// <summary>A number as letters (0 is "a", 26 is "ba"): a skill's name takes no digits.</summary>
static string Letters(int n) => n < 26 ? ((char)('a' + n)).ToString() : Letters(n / 26) + (char)('a' + n % 26);

/// <summary>The Linux side for a check: a folder on this computer stands in for Linux, and the rule for a path is the real one.</summary>
sealed class FolderForChecks(string disk) : ILinuxSide
{
    public string LinuxPath(string folder) => LinuxPaths.Whole(folder, () => "/home/check");

    public string Local(string linuxPath) => Path.Combine([disk, .. linuxPath.Split('/', StringSplitOptions.RemoveEmptyEntries)]);
}
