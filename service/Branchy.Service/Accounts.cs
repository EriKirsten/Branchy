using System.Collections.Concurrent;
using System.Globalization;
using System.Runtime.Versioning;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Branchy.Service;

public sealed record SignInStart(string? Maker, string? Owner = null);

public sealed record NewKey(string? Maker, string? Key, string? Name, string? Owner = null);

public sealed record PullModel(string? Name);

/// <summary>
/// Finds what he really has: the sign-ins of the agent tools on this computer, how full a subscription
/// is as far as its tool says, and the models of the program that runs models here. Adds a further
/// subscription through the tool's own sign-in, and a key, which is kept in a folder only he can read.
/// </summary>
[SupportedOSPlatform("windows")]
public sealed partial class Accounts(Catalogue catalogue, AgentRunner agents, WslHost wsl, TerminalManager terminals, Events events, Engine engine)
{
    private const string Separate = "~/.branchy/accounts/";
    private sealed record Pending(string Id, string Tool, string Home, string Terminal, string Owner);

    private const string LocalAddress = "http://127.0.0.1:11434";
    private static readonly HttpClient Quick = new() { Timeout = TimeSpan.FromSeconds(3) };
    private static readonly HttpClient Slow = new() { Timeout = Timeout.InfiniteTimeSpan };

    private readonly ConcurrentDictionary<string, Pending> _pending = new();
    private readonly ConcurrentDictionary<string, bool> _pulls = new();
    private readonly SemaphoreSlim _one = new(1, 1);

    private static long Now => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
    private static string[] Tools => [.. Catalogue.Makers.Where(m => m.Answers).Select(m => m.Tool)];

    private static string PlanOf(string tool, string? said) => AgentTools.Of(tool).PlanOf(said);

    private static List<OwnedModel> AllOf(Maker maker) => [.. maker.Models.Select(m => new OwnedModel { Name = m.Name })];

    private void Tell() => events.Send(new { type = "subscriptions", subscriptions = catalogue.Subscriptions() });

    /// <summary>Looks at the computer again and keeps what changed.</summary>
    public async Task Refresh(CancellationToken stop)
    {
        await _one.WaitAsync(stop);
        try
        {
            var list = catalogue.Subscriptions();
            var before = JsonSerializer.Serialize(list, Store.Json);
            var tools = Tools;

            var ask = tools.Select(t => new AccountRef("first" + t, t, null)).ToList();
            ask.AddRange(list.Where(s => s.Kind == "subscription" && s.Home.Length > 0 && tools.Contains(s.Tool)).Select(s => new AccountRef(s.Id, s.Tool, s.Home)));
            ask.AddRange(_pending.Values.Where(p => p.Home.Length > 0).Select(p => new AccountRef(p.Id, p.Tool, p.Home)));
            AgentsStatus? status = null;
            try { status = await agents.Check(new CheckAgents([.. ask]), stop); }
            catch (Exception e) when (e is ArgumentException or InvalidOperationException or IOException or UnauthorizedAccessException or System.ComponentModel.Win32Exception)
            {
                // WSL does not answer: what he had stays as it was.
            }

            if (status is not null)
            {
                foreach (var tool in tools)
                {
                    var maker = catalogue.MakerOf(tool)!;
                    var first = status.Accounts.FirstOrDefault(a => a.Id == "first" + tool);
                    var mine = list.FirstOrDefault(s => s.Tool == tool && s.Kind == "subscription" && s.Home.Length == 0);
                    if (mine is null && first?.SignedIn == true)
                    {
                        // The sign-in this computer already has is his first subscription of that maker: the account's
                        // that just signed in here, or nobody's yet when Branchy found it there.
                        var asked = _pending.Values.FirstOrDefault(p => p.Tool == tool && p.Home.Length == 0);
                        list.Add(new Subscription { Id = tool, Maker = maker.Name, Tool = tool, Plan = PlanOf(tool, first.Plan), SignedIn = true, Models = AllOf(maker), Who = first.Who, Owner = asked?.Owner ?? "" });
                        foreach (var waiting in _pending.Values.Where(p => p.Tool == tool && p.Home.Length == 0)) Forget(waiting.Id);
                    }
                    else if (mine is not null && first is not null)
                    {
                        mine.SignedIn = first.SignedIn;
                        if (first.SignedIn == true && mine.Plan is "" or "Claude" or "ChatGPT") mine.Plan = PlanOf(tool, first.Plan);
                        if (first.SignedIn == true && first.Who.Length > 0) mine.Who = first.Who;
                    }
                }
                foreach (var found in status.Accounts.Where(a => !a.Id.StartsWith("first", StringComparison.Ordinal)))
                {
                    if (list.FirstOrDefault(s => s.Id == found.Id) is { } known)
                    {
                        known.SignedIn = found.SignedIn;
                        if (found.SignedIn == true && found.Who.Length > 0) known.Who = found.Who;
                    }
                    else if (found.SignedIn == true && _pending.TryGetValue(found.Id, out var waiting))
                    {
                        var maker = catalogue.MakerOf(waiting.Tool)!;
                        if (found.Who.Length > 0 && list.Any(s => s.Tool == waiting.Tool && s.Kind == "subscription" && s.Who == found.Who && s.Owner == waiting.Owner))
                        {
                            // He signed in with an account that he has here already: it is not listed a second time.
                            // (Another account of Branchy may have the same one: neither sees the other's.)
                            Forget(waiting.Id);
                            RemoveHome(waiting.Home);
                            events.Send(new { type = "signInRefused", id = waiting.Id, why = "That " + maker.Plan + " account is already in Branchy." });
                            continue;
                        }
                        list.Add(new Subscription { Id = waiting.Id, Maker = maker.Name, Tool = waiting.Tool, Plan = PlanOf(waiting.Tool, found.Plan), Home = waiting.Home, SignedIn = true, Models = AllOf(maker), Who = found.Who, Owner = waiting.Owner });
                        Forget(waiting.Id);
                    }
                }
                Join(list);
            }

            // What a tool keeps itself about a subscription: how full it is, which models it offers.
            foreach (var kept in list.Where(s => s.Kind == "subscription")) AgentTools.Of(kept.Tool).ReadAccount(wsl, kept);
            // A meter that has reset since it was read is empty again.
            foreach (var kept in list) Meter.Settle(kept, Now);
            await ReadLocal(list, stop);

            if (JsonSerializer.Serialize(list, Store.Json) != before)
            {
                catalogue.Save(list);
                Tell();
            }
        }
        finally
        {
            _one.Release();
        }
    }

    /// <summary>
    /// One account that is listed twice (he signed in with it again when it was here already) becomes one
    /// subscription. The sign-in the computer had stays; what he ticked on either is kept, and the
    /// conversations of the one that goes are carried over. Left alone while one of them works.
    /// </summary>
    private void Join(List<Subscription> list)
    {
        var same = list.Where(s => s.Kind == "subscription" && s.Who.Length > 0).GroupBy(s => s.Tool + "|" + s.Who + "|" + s.Owner).Where(g => g.Count() > 1).ToList();
        foreach (var group in same)
        {
            var keep = group.FirstOrDefault(s => s.Home.Length == 0) ?? group.First();
            foreach (var extra in group.Where(s => s != keep).ToList())
            {
                if (!engine.MoveAccount(extra.Id, keep.Id)) continue;
                foreach (var model in extra.Models)
                {
                    var mine = keep.Models.FirstOrDefault(m => m.Name == model.Name);
                    if (mine is null) { keep.Models.Add(model); continue; }
                    mine.On = mine.On || model.On;
                    if (mine.Own.Length == 0) mine.Own = model.Own;
                }
                if (keep.Name.Length == 0) keep.Name = extra.Name;
                list.Remove(extra);
                RemoveHome(extra.Home);
            }
        }
    }

    /// <summary>Takes away the settings folder of a separate sign-in that is no longer used. Only ever a folder Branchy made itself.</summary>
    private void RemoveHome(string home)
    {
        if (!home.StartsWith(Separate, StringComparison.Ordinal) || home.Length <= Separate.Length) return;
        try
        {
            // Removed from inside Linux: from Windows some of a tool's files there cannot be deleted.
            using var process = wsl.Start(wsl.LinuxPath("~"), "forget", wsl.Word(home));
            process.StandardInput.Close();
            process.WaitForExit(20000);
        }
        catch (Exception e) when (e is IOException or InvalidOperationException or ArgumentException or System.ComponentModel.Win32Exception)
        {
            // It stays where it is; nothing uses it.
        }
    }

    /// <summary>After a turn: how full the subscription it ran on is now, and which models it offers, when its tool keeps that.</summary>
    public void AfterTurn(string account)
    {
        var subscription = catalogue.Subscription(account);
        if (subscription is not { Kind: "subscription" }) return;
        var (used, resets, plan, models, windows) = (subscription.Used, subscription.ResetsAt, subscription.Plan, subscription.Models.Count, Meter.Mark(subscription));
        AgentTools.Of(subscription.Tool).ReadAccount(wsl, subscription);
        if (subscription.Used == used && subscription.ResetsAt == resets && subscription.Plan == plan && subscription.Models.Count == models && Meter.Mark(subscription) == windows) return;
        catalogue.Change(account, s =>
        {
            s.Used = subscription.Used;
            s.ResetsAt = subscription.ResetsAt;
            s.Windows = Meter.Copy(subscription);
            s.Plan = subscription.Plan;
            foreach (var model in subscription.Models.Where(m => s.Models.All(had => had.Name != m.Name))) s.Models.Add(model);
        });
        Tell();
    }

    /// <summary>The models of the program that runs models on this computer. A model is brought into Branchy when he ticks it.</summary>
    private static async Task ReadLocal(List<Subscription> list, CancellationToken stop)
    {
        var mine = list.FirstOrDefault(s => s.Kind == "local" && s.Tool == Catalogue.Local.Tool);
        List<(string Name, long Size)> found;
        try
        {
            using var answer = JsonDocument.Parse(await Quick.GetStringAsync(LocalAddress + "/api/tags", stop));
            found = [.. answer.RootElement.GetProperty("models").EnumerateArray().Select(m => (m.GetProperty("name").GetString() ?? "", m.TryGetProperty("size", out var s) && s.ValueKind == JsonValueKind.Number ? s.GetInt64() : 0)).Where(m => m.Item1.Length > 0)];
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException or KeyNotFoundException or InvalidOperationException)
        {
            if (mine is not null) mine.SignedIn = false;
            return;
        }
        if (mine is null)
        {
            mine = new Subscription { Id = Catalogue.Local.Tool, Maker = Catalogue.Local.Name, Tool = Catalogue.Local.Tool, Kind = "local", Plan = Catalogue.Local.Plan, Resume = false };
            list.Add(mine);
        }
        mine.SignedIn = true;
        mine.Models = [.. found.Select(f =>
        {
            var had = mine.Models.FirstOrDefault(m => m.Name == f.Name);
            return new OwnedModel { Name = f.Name, On = had?.On ?? false, Own = had?.Own ?? "", Resume = false, Size = f.Size > 0 ? (f.Size / 1e9).ToString("0.0", CultureInfo.InvariantCulture) + " GB" : "" };
        })];
    }

    private void Forget(string id)
    {
        if (_pending.TryRemove(id, out var waiting)) terminals.Close(waiting.Terminal);
    }

    /// <summary>
    /// Starts the tool's own sign-in in a terminal. The first subscription of a maker is the sign-in the
    /// computer has; every further one gets a settings folder of its own, which the tool is pointed at.
    /// </summary>
    public object SignIn(SignInStart request)
    {
        var maker = Catalogue.Makers.FirstOrDefault(m => m.Name == request.Maker) ?? throw new ArgumentException("Unknown maker.");
        if (!maker.Answers) throw new ArgumentException("Branchy cannot work with the models of " + maker.Name + " yet.");
        foreach (var old in _pending.Values.Where(p => p.Tool == maker.Tool)) Forget(old.Id);
        var firstTaken = catalogue.Subscriptions().Any(s => s.Tool == maker.Tool && s.Kind == "subscription" && s.Home.Length == 0);
        var tail = Guid.NewGuid().ToString("n")[..6];
        var id = firstTaken ? maker.Tool + tail : maker.Tool;
        var home = firstTaken ? "~/.branchy/accounts/" + maker.Tool + "-" + tail : "";
        var terminal = terminals.Start(new StartTerminal(maker.Tool, "~", "signin:" + id, 96, 14, home.Length > 0 ? home : null, null, true));
        _pending[id] = new Pending(id, maker.Tool, home, terminal.Id, Owners.Id(request.Owner));
        return new { id, terminal = terminal.Id };
    }

    public void CancelSignIn(string id) => Forget(id);

    /// <summary>
    /// A key of a maker. It is written into a folder of its own that only he can read, and handed to the
    /// tool from there when a turn starts: it is never on a command line and never among what Branchy keeps.
    /// </summary>
    public Subscription AddKey(NewKey request)
    {
        var maker = Catalogue.Makers.FirstOrDefault(m => m.Name == request.Maker) ?? throw new ArgumentException("Unknown maker.");
        if (!maker.Answers) throw new ArgumentException("Branchy cannot work with the models of " + maker.Name + " yet.");
        var key = (request.Key ?? "").Trim();
        if (key.Length < 12 || key.Any(char.IsWhiteSpace) || key.Any(c => c > 126)) throw new ArgumentException("That does not look like a key.");
        var tail = Guid.NewGuid().ToString("n")[..6];
        var home = "~/.branchy/accounts/" + maker.Tool + "-key-" + tail;
        var folder = wsl.LinuxPath(home);
        wsl.EnsureFolder(folder);
        File.WriteAllText(wsl.WindowsPath(folder + "/branchy-key"), key, new UTF8Encoding(false));
        using (var process = wsl.Start(wsl.LinuxPath("~"), "lock", wsl.Word(home)))
        {
            process.StandardInput.Close();
            process.WaitForExit(15000);
        }
        var name = (request.Name ?? "").Trim();
        var made = new Subscription
        {
            Id = maker.Tool + "key" + tail, Maker = maker.Name, Tool = maker.Tool, Kind = "key", Plan = "Key", Name = name[..Math.Min(40, name.Length)], Home = home,
            SignedIn = true, Resume = false, Tail = "…" + key[^4..], Models = AllOf(maker), Owner = Owners.Id(request.Owner),
        };
        var list = catalogue.Subscriptions();
        list.Add(made);
        catalogue.Save(list);
        Tell();
        return made;
    }

    /// <summary>Loads a model into the program that runs models here, and says how far it is while it loads.</summary>
    public void Pull(PullModel request)
    {
        var name = (request.Name ?? "").Trim();
        if (!ModelName().IsMatch(name)) throw new ArgumentException("That is not the name of a model.");
        if (!_pulls.TryAdd(name, true)) return;
        _ = Task.Run(async () =>
        {
            var error = "";
            try
            {
                using var ask = new HttpRequestMessage(HttpMethod.Post, LocalAddress + "/api/pull") { Content = new StringContent(JsonSerializer.Serialize(new { name, stream = true }), Encoding.UTF8, "application/json") };
                using var answer = await Slow.SendAsync(ask, HttpCompletionOption.ResponseHeadersRead);
                answer.EnsureSuccessStatusCode();
                using var reader = new StreamReader(await answer.Content.ReadAsStreamAsync());
                var told = -1;
                while (await reader.ReadLineAsync() is { } line)
                {
                    if (line.Length == 0) continue;
                    using var step = JsonDocument.Parse(line);
                    if (step.RootElement.TryGetProperty("error", out var bad)) { error = bad.GetString() ?? "It did not load."; break; }
                    if (!step.RootElement.TryGetProperty("total", out var total) || total.GetInt64() <= 0) continue;
                    var done = step.RootElement.TryGetProperty("completed", out var c) ? c.GetInt64() : 0;
                    var percent = (int)(done * 100 / total.GetInt64());
                    if (percent == told) continue;
                    told = percent;
                    events.Send(new { type = "pull", name, percent, size = (total.GetInt64() / 1e9).ToString("0.0", CultureInfo.InvariantCulture) + " GB" });
                }
            }
            catch (Exception e) when (e is HttpRequestException or IOException or JsonException or TaskCanceledException or InvalidOperationException)
            {
                error = "The program that runs models here does not answer.";
            }
            _pulls.TryRemove(name, out _);
            if (error.Length == 0)
            {
                try { await Refresh(CancellationToken.None); } catch (OperationCanceledException) { }
                // What he asked for by name he wants to use: it is ticked when it has arrived.
                var list = catalogue.Subscriptions();
                if (list.FirstOrDefault(s => s.Kind == "local")?.Models.FirstOrDefault(m => m.Name == name || m.Name == name + ":latest") is { On: false } got)
                {
                    got.On = true;
                    catalogue.Save(list);
                    Tell();
                }
            }
            events.Send(new { type = "pull", name, percent = 100, done = true, error });
        });
    }

    [GeneratedRegex(@"^[A-Za-z0-9][A-Za-z0-9._:/\-]{0,119}$")]
    private static partial Regex ModelName();
}
