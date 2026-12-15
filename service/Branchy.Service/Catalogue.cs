using System.Text.Json;
using System.Text.Json.Nodes;

namespace Branchy.Service;

/// <summary>One model of a maker, as the tool is asked for it.</summary>
public sealed record ModelInfo(string Name, string Id);

/// <summary>A maker of models and the command-line tool that runs them.</summary>
public sealed record Maker(string Name, string Tool, string Plan, ModelInfo[] Models, bool Answers);

/// <summary>A model inside one of his subscriptions: whether he brought it in, his own name for it, whether it resumes by itself.</summary>
public sealed class OwnedModel
{
    public string Name { get; set; } = "";
    public bool On { get; set; } = true;
    public string Own { get; set; } = "";
    public bool Resume { get; set; } = true;
    /// <summary>What the tool calls it, for a model Branchy learned from the tool itself; empty for the ones it knows.</summary>
    public string Id { get; set; } = "";
    /// <summary>How much room a model on this computer takes ("9.3 GB"); empty for the others.</summary>
    public string Size { get; set; } = "";
}

/// <summary>One subscription, key or set of local models.</summary>
public sealed class Subscription
{
    public string Id { get; set; } = "";
    public string Maker { get; set; } = "";
    public string Tool { get; set; } = "";
    /// <summary>subscription, key, local or example.</summary>
    public string Kind { get; set; } = "subscription";
    /// <summary>What the maker calls it ("Claude Max"), as far as the tool says.</summary>
    public string Plan { get; set; } = "";
    /// <summary>His own name for it, shown in quotes.</summary>
    public string Name { get; set; } = "";
    /// <summary>The settings folder of a separate sign-in; empty for the one this computer already has.</summary>
    public string Home { get; set; } = "";
    public bool Resume { get; set; } = true;
    public List<OwnedModel> Models { get; set; } = [];
    /// <summary>Null when Branchy cannot tell.</summary>
    public bool? SignedIn { get; set; }
    /// <summary>How full it is in percent; -1 when the tool does not say.</summary>
    public int Used { get; set; } = -1;
    /// <summary>When it resets (milliseconds); 0 when not known.</summary>
    public long ResetsAt { get; set; }
    /// <summary>Its windows, as far as its tool said them (Meter.cs): Used is the fuller one that still runs.</summary>
    public List<UsedWindow> Windows { get; set; } = [];
    /// <summary>The end of a key, so he knows which one it is ("…41d0"). The key itself is never kept here.</summary>
    public string Tail { get; set; } = "";
    /// <summary>A mark that is the same for the same account wherever it is signed in, so one account is not listed twice. Empty when not known.</summary>
    public string Who { get; set; } = "";
    /// <summary>
    /// The account of Branchy whose subscription or key it is (Owners.cs). Nothing: it is the computer's
    /// (the models that run on it, the made-up agents of Branchy Dev), or a sign-in found on this
    /// computer that waits for the account that takes those.
    /// </summary>
    public string Owner { get; set; } = "";
}

/// <summary>What Branchy knows about makers and their models, and the subscriptions he has.</summary>
public sealed class Catalogue(Store store, ServiceOptions options)
{
    public static readonly Maker[] Makers =
    [
        ClaudeCode.Maker,
        Codex.Maker,
        new("Google", "gemini", "Gemini", [new("Gemini 3.1 Pro", "gemini-3.1-pro"), new("Gemini 3.5 Flash", "gemini-3.5-flash")], false),
        new("xAI", "grok", "Grok", [new("Grok", "grok")], false),
    ];

    /// <summary>The made-up maker of Branchy Dev: its agents play scripted work and cost nothing.</summary>
    public static readonly Maker Example = new("Example", "example", "Example agents", [new("Example agent", "example"), new("Example helper", "example-helper")], true);

    /// <summary>The program that runs models on this computer. Its models are whatever he has loaded into it.</summary>
    public static readonly Maker Local = new("Ollama", "ollama", "On this computer", [], true);

    private readonly object _lock = new();

    public IEnumerable<Maker> AllMakers => options.Dev ? Makers.Append(Local).Append(Example) : Makers.Append(Local);

    public Maker? MakerOf(string tool) => AllMakers.FirstOrDefault(m => m.Tool == tool);

    public List<Subscription> Subscriptions()
    {
        lock (_lock)
        {
            var saved = store.GetObject("subscriptions")["list"];
            var list = saved is null ? [] : saved.Deserialize<List<Subscription>>(Store.Json) ?? [];
            if (options.Dev && list.All(s => s.Kind != "example"))
            {
                list.Add(new Subscription
                {
                    Id = "example", Maker = Example.Name, Tool = Example.Tool, Kind = "example", Plan = Example.Plan, SignedIn = true, Used = 12,
                    Models = [.. Example.Models.Select(m => new OwnedModel { Name = m.Name })],
                });
                Save(list);
            }
            return list;
        }
    }

    public void Save(List<Subscription> list)
    {
        lock (_lock) store.SetObject("subscriptions", new JsonObject { ["list"] = JsonSerializer.SerializeToNode(list, Store.Json) });
    }

    public Subscription? Subscription(string id) => Subscriptions().FirstOrDefault(s => s.Id == id);

    /// <summary>What is the computer's and so every account's: the models that run on it, and the made-up agents of Branchy Dev.</summary>
    public static bool Shared(Subscription subscription) => subscription.Kind is "local" or "example";

    /// <summary>Whether a conversation of that account may work on it: its own, the computer's, or a sign-in nobody took yet.</summary>
    public static bool Usable(Subscription subscription, string owner) => subscription.Owner.Length == 0 || subscription.Owner == owner;

    /// <summary>What an account sees in its lists: its own and the computer's. A sign-in nobody took yet is seen by who takes it, not before.</summary>
    public static bool Seen(Subscription subscription, string owner) => Shared(subscription) || subscription.Owner == owner;

    /// <summary>The subscriptions a conversation of that account may work on.</summary>
    public List<Subscription> For(string owner) => [.. Subscriptions().Where(s => Usable(s, owner))];

    /// <summary>
    /// An account changed its list (a name, a tick at a model, one taken out): what it sees is replaced by
    /// what it gives, and what the other accounts have stays untouched, whatever the list says.
    /// </summary>
    public void Put(string owner, List<Subscription> given)
    {
        lock (_lock)
        {
            var others = Subscriptions().Where(s => !Seen(s, owner)).ToList();
            var mine = given.Where(s => others.All(o => o.Id != s.Id)).ToList();
            foreach (var subscription in mine) subscription.Owner = Shared(subscription) ? "" : owner;
            Save([.. others, .. mine]);
        }
    }

    /// <summary>The sign-ins and keys from before a subscription knew its account become this account's (see Engine.TakeOld). What is the computer's stays the computer's.</summary>
    public int TakeOld(string? owner)
    {
        if (Owners.Id(owner) is not { Length: > 0 } account) return 0;
        lock (_lock)
        {
            var list = Subscriptions();
            var old = list.Where(s => s.Owner.Length == 0 && !Shared(s)).ToList();
            if (old.Count == 0) return 0;
            foreach (var subscription in old) subscription.Owner = account;
            Save(list);
            return old.Count;
        }
    }

    /// <summary>Changes one subscription and keeps it.</summary>
    public Subscription? Change(string id, Action<Subscription> change)
    {
        lock (_lock)
        {
            var list = Subscriptions();
            var found = list.FirstOrDefault(s => s.Id == id);
            if (found is null) return null;
            change(found);
            Save(list);
            return found;
        }
    }

    /// <summary>The id the tool knows a model by; empty for a model Branchy cannot name, which lets the tool use its own.</summary>
    public string ModelId(string tool, string name) => tool == Local.Tool ? name
        : MakerOf(tool)?.Models.FirstOrDefault(m => m.Name == name)?.Id
        ?? Subscriptions().Where(s => s.Tool == tool).SelectMany(s => s.Models).FirstOrDefault(m => m.Name == name && m.Id.Length > 0)?.Id
        ?? "";
}
