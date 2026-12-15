using System.Text.Json;
using System.Text.Json.Nodes;

namespace Branchy.Service;

/// <summary>A file beside an agent's prompt in a kit: the node keeps it under this id; its name is what he sees.</summary>
public sealed class KitFile
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public long Size { get; set; }
}

/// <summary>One agent of a kit: the model it runs on, what it is told first, and how hard it thinks.</summary>
public sealed class KitAgent
{
    public string Model { get; set; } = "";
    /// <summary>The subscription the model runs on (its id), or nothing: then the first of his that has the model.</summary>
    public string Account { get; set; } = "";
    public string Prompt { get; set; } = "";
    public string Effort { get; set; } = "High";
    /// <summary>The files that go with the prompt into the agent's box.</summary>
    public List<KitFile> Files { get; set; } = [];
}

/// <summary>A kit of his: a team of agents set up once, to start a task from.</summary>
public sealed class Kit
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    /// <summary>What it is for.</summary>
    public string What { get; set; } = "";
    public List<KitAgent> Agents { get; set; } = [];
    /// <summary>Which of the agents leads the others (its place in the list), or -1: each on its own.</summary>
    public int Lead { get; set; } = -1;
    /// <summary>The names of his skills its agents are given with their first message.</summary>
    public List<string> Skills { get; set; } = [];
    /// <summary>The tasks it starts with, one line each.</summary>
    public List<string> Tasks { get; set; } = [];
    /// <summary>When it was last saved (milliseconds).</summary>
    public long At { get; set; }
    /// <summary>The account whose kit it is (Owners.cs); nothing while it is from before a kit knew its account.</summary>
    public string Owner { get; set; } = "";
}

/// <summary>A kit to keep: a new one without an id, or the one with that id changed.</summary>
public sealed record SaveKit(string? Id, string? Name, string? What, List<KitAgent>? Agents, int? Lead, List<string>? Skills, List<string>? Tasks, string? Owner = null);

/// <summary>The agents of one of his tasks, as a kit would have them. Nothing is kept.</summary>
public sealed record KitDraft(List<KitAgent> Agents, int Lead, List<string> Skills);

/// <summary>An agent he has on a task, as the engine names it for a kit made from that task: its model, its subscription, its effort, whether it leads there, and the first message it got.</summary>
public sealed record TaskAgent(string Model, string Account, string Effort, bool Leads, string First);

/// <summary>
/// His kits. A kit is a set-up, not work: which models, what each is told first, who leads, which of his
/// skills they get, and the tasks it starts with. The node keeps it; the screens make a task of it.
///
/// This keeps them and the files beside their prompts. It runs no agent, starts no conversation and
/// sends nothing: it does not know the engine, so using a kit cannot send anything by itself. For a
/// kit made from a task the engine names the agents he has there (Engine.cs, AgentsOn).
/// </summary>
public sealed class Kits(Store store, Events events, ServiceOptions options, Skills skills)
{
    public const int Most = 100;
    public const int AgentsMost = 9;
    private const int NameMost = 80;
    private const int WhatMost = 2000;
    private const int PromptMost = 20_000;
    private const int TasksMost = 30;
    private const int TaskMost = 2000;
    private const int FilesMost = 10;
    /// <summary>One file of a kit: 100 MB at most.</summary>
    public const long FileMost = 100L << 20;
    /// <summary>A file given to a kit that no kit was saved with is kept this long, then removed.</summary>
    private static readonly TimeSpan FileLoose = TimeSpan.FromDays(1);
    private static readonly string[] Efforts = ["Low", "Medium", "High", "Max"];

    private readonly object _kits = new();

    private static long Now => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
    private static string NewId() => Guid.NewGuid().ToString("n")[..12];

    public List<Kit> All()
    {
        lock (_kits)
        {
            var saved = store.GetObject("kits")["list"];
            return saved is null ? [] : saved.Deserialize<List<Kit>>(Store.Json) ?? [];
        }
    }

    private void Keep(List<Kit> list)
    {
        store.SetObject("kits", new JsonObject { ["list"] = JsonSerializer.SerializeToNode(list, Store.Json) });
        events.Send(new { type = "kits", kits = list });
    }

    /// <summary>Keeps a kit. Returns it, or what is wrong with it in words for him.</summary>
    public (Kit? Saved, string? Problem) Save(SaveKit request)
    {
        var name = Told.Plain(request.Name ?? "").Trim();
        if (name.Length == 0) return (null, "Give the kit a name.");
        if (name.Length > NameMost) return (null, "The name is too long: " + NameMost + " characters at most.");
        var what = (request.What ?? "").Replace("\r\n", "\n", StringComparison.Ordinal).Trim();
        if (what.Length > WhatMost) return (null, "What it is for is too long: " + WhatMost + " characters at most.");
        var agents = new List<KitAgent>();
        foreach (var asked in request.Agents ?? [])
        {
            var model = Told.Plain(asked.Model ?? "").Trim();
            var account = Told.Plain(asked.Account ?? "").Trim();
            if (model.Length == 0 || model.Length > 80 || account.Length > 120) return (null, "One of the agents has no model.");
            var prompt = (asked.Prompt ?? "").Replace("\r\n", "\n", StringComparison.Ordinal).Trim();
            if (prompt.Length > PromptMost) return (null, "The prompt of " + model + " is too long: " + PromptMost + " characters at most.");
            var files = new List<KitFile>();
            foreach (var file in asked.Files ?? [])
            {
                if (files.Any(f => f.Id == file.Id)) continue;
                if (FilePath(file.Id) is not { } lies || !File.Exists(lies)) return (null, "A file of " + model + " is gone: " + FileNames.Safe(file.Name) + ". Take it out and add it again.");
                files.Add(new KitFile { Id = file.Id, Name = FileNames.Safe(file.Name), Size = new FileInfo(lies).Length });
            }
            if (files.Count > FilesMost) return (null, "An agent of a kit takes " + FilesMost + " files.");
            agents.Add(new KitAgent { Model = model, Account = account, Prompt = prompt, Effort = Efforts.Contains(asked.Effort) ? asked.Effort : "High", Files = files });
        }
        if (agents.Count > AgentsMost) return (null, "A kit takes " + AgentsMost + " agents.");
        var lead = request.Lead is { } at && at >= 0 && at < agents.Count && agents.Count > 1 ? at : -1;
        var owner = Owners.Id(request.Owner);
        var all = skills.For(owner);
        var named = (request.Skills ?? []).Select(Skills.Name).Where(n => all.Any(s => s.Name == n)).Distinct().ToList();
        if (named.Count > Skills.AMessage) return (null, "A kit takes " + Skills.AMessage + " skills.");
        var tasks = (request.Tasks ?? []).Select(t => (t ?? "").Replace("\r\n", "\n", StringComparison.Ordinal).Trim()).Where(t => t.Length > 0).ToList();
        if (tasks.Count > TasksMost || tasks.Any(t => t.Length > TaskMost)) return (null, "That is too much for the tasks of a kit.");
        lock (_kits)
        {
            var list = All();
            var id = request.Id ?? "";
            // A kit is changed by the account it belongs to.
            var old = id.Length > 0 ? list.FirstOrDefault(k => k.Id == id && k.Owner == owner) : null;
            if (id.Length > 0 && old is null) return (null, "That kit is gone.");
            if (old is null && list.Count(k => k.Owner == owner) >= Most) return (null, "That is the most kits Branchy keeps: " + Most + ".");
            var kit = old ?? new Kit { Id = NewId(), Owner = owner };
            kit.Name = name;
            kit.What = what;
            kit.Agents = agents;
            kit.Lead = lead;
            kit.Skills = named;
            kit.Tasks = tasks;
            kit.At = Now;
            if (old is null) list.Add(kit);
            Keep(list);
            SweepFiles(list);
            return (kit, null);
        }
    }

    public bool Delete(string id)
    {
        lock (_kits)
        {
            var list = All();
            if (list.RemoveAll(k => k.Id == id) == 0) return false;
            Keep(list);
            SweepFiles(list);
            return true;
        }
    }

    /// <summary>Where the files of his kits lie: a folder of the node's own, never an agent's.</summary>
    private string Files => Path.Combine(options.DataFolder, "kit-files");

    /// <summary>Where the file with this id lies, or nothing when that is no id of the node's.</summary>
    private string? FilePath(string? id) =>
        id is { Length: 12 } && id.All(c => c is >= '0' and <= '9' or >= 'a' and <= 'f') ? Path.Combine(Files, id) : null;

    /// <summary>Takes a file for a kit. It is kept under a new id; a kit saved with that id holds it.</summary>
    public async Task<KitFile> KeepFile(string? name, Stream body, CancellationToken stop)
    {
        Directory.CreateDirectory(Files);
        var file = new KitFile { Id = NewId(), Name = FileNames.Safe(name) };
        var lies = FilePath(file.Id)!;
        try
        {
            await using (var made = File.Create(lies))
            {
                var part = new byte[81920];
                int read;
                while ((read = await body.ReadAsync(part, stop)) > 0)
                {
                    file.Size += read;
                    if (file.Size > FileMost) throw new InvalidOperationException("That file is too large for a kit: " + (FileMost >> 20) + " MB at most.");
                    await made.WriteAsync(part.AsMemory(0, read), stop);
                }
            }
            return file;
        }
        catch
        {
            try { File.Delete(lies); } catch (IOException) { /* it goes with the next sweep */ } catch (UnauthorizedAccessException) { /* the same */ }
            throw;
        }
    }

    /// <summary>The file of one of his kits with this id: where it lies and what it is called.</summary>
    public (string Lies, string Name)? FileOf(string? id)
    {
        if (FilePath(id) is not { } lies || !File.Exists(lies)) return null;
        var held = All().SelectMany(k => k.Agents).SelectMany(a => a.Files).FirstOrDefault(f => f.Id == id);
        return held is null ? null : (lies, held.Name);
    }

    /// <summary>Removes the files no kit holds any more; one that was only just given is left a day, for a kit not saved yet.</summary>
    private void SweepFiles(List<Kit> list)
    {
        try
        {
            if (!Directory.Exists(Files)) return;
            var held = list.SelectMany(k => k.Agents).SelectMany(a => a.Files).Select(f => f.Id).ToHashSet();
            foreach (var lies in Directory.GetFiles(Files))
                if (!held.Contains(Path.GetFileName(lies)) && DateTime.UtcNow - File.GetLastWriteTimeUtc(lies) > FileLoose) File.Delete(lies);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }

    /// <summary>A skill got another name, or is gone ("" as its new name): his kits follow. The node ties this to <see cref="Skills.Moved"/> when it starts.</summary>
    public void Follow(string owner, string was, string now)
    {
        lock (_kits)
        {
            var list = All();
            // The skill is one account's, and so are the kits that name it.
            var mine = list.Where(k => k.Owner == owner && k.Skills.Contains(was)).ToList();
            if (mine.Count == 0) return;
            foreach (var kit in mine) kit.Skills = [.. kit.Skills.Select(n => n == was ? now : n).Where(n => n.Length > 0).Distinct()];
            Keep(list);
        }
    }

    /// <summary>
    /// The kits from before a kit knew its account become this account's (see Engine.TakeOld), after the
    /// skills from before: one of those that got another name on the way is named so in these kits.
    /// </summary>
    public int TakeOld(string? owner, IReadOnlyList<(string Was, string Now)>? renamed = null)
    {
        if (Owners.Id(owner) is not { Length: > 0 } account) return 0;
        lock (_kits)
        {
            var list = All();
            var old = list.Where(k => k.Owner.Length == 0).ToList();
            if (old.Count == 0) return 0;
            foreach (var kit in old)
            {
                kit.Owner = account;
                kit.Skills = [.. kit.Skills.Select(n => (renamed ?? []).FirstOrDefault(r => r.Was == n) is { Now.Length: > 0 } other ? other.Now : n).Distinct()];
            }
            Keep(list);
            return old.Count;
        }
    }

    /// <summary>
    /// The agents he has on one task, as a kit would have them: each with its model and effort, and as its
    /// prompt the first message it got there (his, or its lead's). Who leads is the one that leads there. The
    /// skills are the ones his first messages there began with. Nothing of what the agents answered is read.
    /// </summary>
    public KitDraft DraftFrom(IReadOnlyList<TaskAgent> on, string owner = "")
    {
        var mine = skills.For(owner);
        var named = new List<string>();
        var agents = new List<KitAgent>();
        foreach (var agent in on.Take(AgentsMost))
        {
            var first = agent.First.Trim();
            if (agents.Any(a => a.Model == agent.Model && a.Account == agent.Account)) continue;
            // A skill he began the message with is the kit's, not a part of the prompt.
            var words = first.Split([' ', '\n', '\t'], StringSplitOptions.RemoveEmptyEntries);
            var taken = 0;
            for (var i = 0; i < words.Length; i += 1)
            {
                var skill = words[i] == "/skill" && i + 1 < words.Length ? words[i += 1] : words[i].StartsWith('/') ? words[i][1..] : null;
                if (skill is null || mine.All(s => s.Name != skill)) break;
                if (!named.Contains(skill) && named.Count < Skills.AMessage) named.Add(skill);
                taken = i + 1;
            }
            for (var k = 0; k < taken; k += 1)
            {
                first = first.TrimStart();
                var cut = first.IndexOfAny([' ', '\n', '\t']);
                first = cut < 0 ? "" : first[cut..];
            }
            first = first.Trim();
            agents.Add(new KitAgent { Model = agent.Model, Account = agent.Account, Prompt = first.Length > PromptMost ? first[..PromptMost] : first, Effort = Efforts.Contains(agent.Effort) ? agent.Effort : "High" });
        }
        var leads = on.Take(AgentsMost).FirstOrDefault(a => a.Leads);
        var lead = leads is null || agents.Count < 2 ? -1 : agents.FindIndex(a => a.Model == leads.Model && a.Account == leads.Account);
        return new KitDraft(agents, lead, named);
    }
}
