using System.Text.Json;
using System.Text.Json.Nodes;

namespace Branchy.Service;

/// <summary>A skill of his: the name he calls it by after a slash, and one plain text that says how a kind of work is done.</summary>
public sealed class Skill
{
    public string Id { get; set; } = "";
    /// <summary>Small letters and dashes, without the slash.</summary>
    public string Name { get; set; } = "";
    public string Text { get; set; } = "";
    /// <summary>When it was last saved (milliseconds).</summary>
    public long At { get; set; }
    /// <summary>One that comes with Branchy: it cannot be changed or deleted.</summary>
    public bool Locked { get; set; }
    /// <summary>The account whose skill it is (Owners.cs). Nothing for one of Branchy's, which every account has.</summary>
    public string Owner { get; set; } = "";
}

/// <summary>A skill to keep: a new one without an id, or the one with that id changed.</summary>
public sealed record SaveSkill(string? Id, string? Name, string? Text, string? Owner = null);

/// <summary>A skill a model is to write: from his sentence (Ask, with a Name), or from one of his conversations (From, its id).</summary>
public sealed record DraftSkill(string? Model, string? Account, string? Name, string? Ask, string? From, string? Owner = null);

/// <summary>What the model wrote. It is kept only when he saves it.</summary>
public sealed record SkillDraft(string Name, string Text);

/// <summary>
/// His skills. He writes one himself, or a model writes a draft from a sentence of his or from a
/// conversation of his, which he reads and changes before he saves it. A message of his that begins
/// with a skill's name after a slash carries that skill's text to the agent, after his words, the same
/// way for every tool. Branchy writes nothing into a tool's own folder of skills.
///
/// This keeps them, his own and the ones that come with Branchy (OurSkills.cs), and holds every rule
/// about a skill's name, the locked ones and how many there can be. It runs no agent and knows no
/// conversation: the engine asks it which skills a message names, and to keep the skill an answer
/// closed with when he asked for one (Engine.cs, MadeSkill). A draft is written in SkillDrafts.cs.
/// </summary>
public sealed partial class Skills(Store store, Events events)
{
    public const int Most = 200;
    public const int TextMost = 20_000;
    private const int NameMost = 40;
    /// <summary>How many skills one message can carry, and one kit.</summary>
    public const int AMessage = 3;

    /// <summary>The words Branchy's own commands begin with: no skill is called that.</summary>
    private static readonly string[] Taken = ["clear", "model", "effort", "mode", "folder", "stop", "continue", "connect", "pin", "rename", "usage", "export", "skill", "kit", "help"];

    private readonly object _skills = new();

    private static long Now => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
    private static string NewId() => Guid.NewGuid().ToString("n")[..12];

    /// <summary>A skill of an account got another name, or is gone ("" as its new name): told to who keeps its name (that account's kits).</summary>
    public event Action<string, string, string>? Moved;

    /// <summary>A name as a skill has one: small letters and dashes, no dash at either end.</summary>
    public static string Name(string? name)
    {
        var clean = new string([.. (name ?? "").Trim().TrimStart('/').ToLowerInvariant().Select(c => c == ' ' || c == '_' ? '-' : c).Where(c => c is >= 'a' and <= 'z' or '-')]).Trim('-');
        while (clean.Contains("--", StringComparison.Ordinal)) clean = clean.Replace("--", "-", StringComparison.Ordinal);
        return clean.Length > NameMost ? clean[..NameMost].Trim('-') : clean;
    }

    /// <summary>The skills he made himself, as they are kept.</summary>
    private List<Skill> Own()
    {
        lock (_skills)
        {
            var saved = store.GetObject("skills")["list"];
            return saved is null ? [] : saved.Deserialize<List<Skill>>(Store.Json) ?? [];
        }
    }

    /// <summary>Every skill an account can use: the ones that come with Branchy, then its own. One of its own that an earlier version let him call like one of Branchy's stands in its place.</summary>
    public List<Skill> For(string owner)
    {
        var own = Own().Where(s => s.Owner == owner).ToList();
        return [.. Ours.Where(o => own.All(s => s.Name != o.Name)), .. own];
    }

    /// <summary>The ones that come with Branchy and the own skills of every account, each with its account: what the screens are handed. They show an account its own (src/real/owned.ts).</summary>
    public List<Skill> Every() => [.. Ours, .. Own()];

    private void Keep(List<Skill> list)
    {
        store.SetObject("skills", new JsonObject { ["list"] = JsonSerializer.SerializeToNode(list, Store.Json) });
        events.Send(new { type = "skills", skills = Every() });
    }

    /// <summary>
    /// The skills from before a skill knew its account become this account's (see Engine.TakeOld). One it
    /// has by that name already gets a letter behind its name: which ones did is answered, for the kits
    /// from before, which are taken after this and name them (Kits.TakeOld).
    /// </summary>
    public (int Took, List<(string Was, string Now)> Renamed) TakeOld(string? owner)
    {
        var moved = new List<(string Was, string Now)>();
        if (Owners.Id(owner) is not { Length: > 0 } account) return (0, moved);
        lock (_skills)
        {
            var list = Own();
            var old = list.Where(s => s.Owner.Length == 0).ToList();
            if (old.Count == 0) return (0, moved);
            foreach (var skill in old)
            {
                var was = skill.Name;
                skill.Name = Free(was, n => list.Any(s => s.Owner == account && s.Name == n) || Ours.Any(o => o.Name == n && o.Name != was));
                skill.Owner = account;
                if (skill.Name != was) moved.Add((was, skill.Name));
            }
            Keep(list);
            return (old.Count, moved);
        }
    }

    /// <summary>A name that is not taken: the name itself, or with a letter behind it.</summary>
    private static string Free(string name, Func<string, bool> taken)
    {
        var free = name;
        foreach (var letter in "bcdefghij")
        {
            if (!taken(free)) break;
            free = Name((name.Length > 36 ? name[..36] : name) + "-" + letter);
        }
        return free;
    }

    /// <summary>Keeps a skill. Returns it, or what is wrong with it in words for him.</summary>
    public (Skill? Saved, string? Problem) Save(SaveSkill request)
    {
        var name = Name(request.Name);
        var text = (request.Text ?? "").Replace("\r\n", "\n", StringComparison.Ordinal).Trim();
        if (name.Length == 0) return (null, "Give the skill a name: letters and dashes.");
        if (Taken.Contains(name)) return (null, "/" + name + " is a command of Branchy. Give the skill another name.");
        if (text.Length == 0) return (null, "The skill has no text yet.");
        if (text.Length > TextMost) return (null, "The text is too long for a skill: " + TextMost + " characters at most.");
        if (Ours.Any(o => o.Id == request.Id)) return (null, "That skill comes with Branchy and cannot be changed.");
        var owner = Owners.Id(request.Owner);
        lock (_skills)
        {
            var list = Own();
            var id = request.Id ?? "";
            // A skill is changed by the account it belongs to.
            var old = id.Length > 0 ? list.FirstOrDefault(s => s.Id == id && s.Owner == owner) : null;
            if (id.Length > 0 && old is null) return (null, "That skill is gone.");
            if (Ours.Any(o => o.Name == name) && old?.Name != name) return (null, "/" + name + " is a skill of Branchy. Give yours another name.");
            if (list.Any(s => s.Owner == owner && s.Name == name && s != old)) return (null, "You have a skill /" + name + " already.");
            if (old is null && list.Count(s => s.Owner == owner) >= Most) return (null, "That is the most skills Branchy keeps: " + Most + ".");
            var skill = old ?? new Skill { Id = NewId(), Owner = owner };
            var was = old?.Name ?? name;
            skill.Name = name;
            skill.Text = text;
            skill.At = Now;
            if (old is null) list.Add(skill);
            Keep(list);
            if (was != name) Moved?.Invoke(owner, was, name);
            return (skill, null);
        }
    }

    public bool Delete(string id)
    {
        lock (_skills)
        {
            var list = Own();
            var gone = list.FirstOrDefault(s => s.Id == id);
            if (gone is null) return false;
            list.Remove(gone);
            Keep(list);
            Moved?.Invoke(gone.Owner, gone.Name, "");
            return true;
        }
    }

    /// <summary>
    /// The skills a message of his begins with ("/name what he wants", or "/skill name what he wants"): they
    /// go to the agent after his words (Told.cs). None when it names none of the account's whose conversation it is.
    /// </summary>
    public List<SkillTold> Of(string text, string owner = "")
    {
        var words = text.Split([' ', '\n', '\t', '\r'], StringSplitOptions.RemoveEmptyEntries);
        var names = new List<string>();
        for (var i = 0; i < words.Length && names.Count < AMessage; i += 1)
        {
            if (words[i] == "/skill" && i + 1 < words.Length) names.Add(words[i += 1].TrimStart('/'));
            else if (words[i].Length > 1 && words[i][0] == '/') names.Add(words[i][1..]);
            else break;
        }
        if (names.Count == 0) return [];
        var all = For(owner);
        return [.. names.Select(n => all.FirstOrDefault(s => s.Name == n)).OfType<Skill>().DistinctBy(s => s.Id).Select(s => new SkillTold(s.Name, s.Text))];
    }

    /// <summary>Whether a message of his begins with /make-skill (or "/skill make-skill"): only then an answer's block becomes a skill.</summary>
    public static bool AsksToMake(string text)
    {
        var words = text.Split([' ', '\n', '\t', '\r'], StringSplitOptions.RemoveEmptyEntries);
        for (var i = 0; i < words.Length && i < 6; i += 1)
        {
            if (words[i] == "/skill" && i + 1 < words.Length) { if (words[i += 1].TrimStart('/') == MakeSkill) return true; }
            else if (words[i].Length > 1 && words[i][0] == '/') { if (words[i][1..] == MakeSkill) return true; }
            else break;
        }
        return false;
    }

    /// <summary>
    /// Keeps a skill an agent wrote, under the name the agent gave it, with a letter behind it when he
    /// has that name already. Whether an answer may leave a skill at all is not decided here: the
    /// engine calls this only for a turn he asked with /make-skill.
    /// </summary>
    public (Skill? Saved, string? Problem) KeepMade(string? named, string text, string owner = "")
    {
        var all = For(owner);
        return Save(new SaveSkill(null, Free(Name(named), n => all.Any(s => s.Name == n)), text, owner));
    }
}
