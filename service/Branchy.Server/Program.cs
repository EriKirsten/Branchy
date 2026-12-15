using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text.Json;
using System.Text.Json.Nodes;
using Branchy.Hub;
using Branchy.Service;

// The service program. The window starts it and talks to it; it can also run alone for working on
// the screens in a browser (`dotnet run --project service/Branchy.Server`), or as a hub on another machine.
//
//   --url <address>      where to listen (default http://127.0.0.1:5311; port 0 takes any free port)
//   --origin <page>      a page that may talk to it (repeatable)
//   --data <folder>      where it keeps what it remembers
//   --dev                Branchy Dev: the made-up maker of models exists
//   --announce <file>    write the address it listens on to this file once it is up
//   --hub                the hub alone, without the node: for a machine other people reach
//                        (e.g. --hub --url http://0.0.0.0:5330 --data /var/lib/branchy-hub). Runs on Linux too.
//   --share <address>    where other computers reach this computer's hub once "Other computers may use it"
//                        is switched on (default http://0.0.0.0:5330; the checks give one on this computer only)
//   --release <folder>   where a packed version of Branchy lies that the hub passes on to its accounts
//                        (default: "release" beside "versions" of an installed Branchy; none for a hub alone)
// The secret every request to the node must carry comes in the environment (BRANCHY_TOKEN), never on the command line.

string? Arg(string name)
{
    var at = Array.IndexOf(args, name);
    return at >= 0 && at + 1 < args.Length ? args[at + 1] : null;
}

void Announce(string url, string version)
{
    if (Arg("--announce") is not { } file) return;
    Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(file))!);
    var temp = file + ".tmp";
    File.WriteAllText(temp, JsonSerializer.Serialize(new { url, pid = Environment.ProcessId, version }));
    File.Move(temp, file, true);
}

// What is typed on another computer to reach a hub that listens on every address of this machine:
// the address of each network card that leads somewhere, and the machine's name.
string[] Reach(string url)
{
    if (!Uri.TryCreate(url, UriKind.Absolute, out var at) || at.Host is not ("0.0.0.0" or "[::]")) return [];
    var found = new List<string>();
    try
    {
        foreach (var card in NetworkInterface.GetAllNetworkInterfaces())
        {
            if (card.OperationalStatus != OperationalStatus.Up || card.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
            var properties = card.GetIPProperties();
            // A card with no way out belongs to a virtual machine or the like: nobody else comes in through it.
            if (properties.GatewayAddresses.Count == 0) continue;
            foreach (var one in properties.UnicastAddresses)
                if (one.Address.AddressFamily == AddressFamily.InterNetwork) found.Add(at.Scheme + "://" + one.Address + ":" + at.Port);
        }
    }
    catch (Exception e) when (e is NetworkInformationException or PlatformNotSupportedException)
    {
        // The name alone is told then.
    }
    // The name comes last: not every network at home knows its machines by name (his did not).
    found.Add(at.Scheme + "://" + Environment.MachineName.ToLowerInvariant() + ":" + at.Port);
    return [.. found];
}

if (args.Contains("--hub"))
{
    var folder = Arg("--data") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BranchyHub");
    var hub = HubApi.Alone(Arg("--url") ?? "http://0.0.0.0:5330", folder, Arg("--release"));
    await hub.StartAsync();
    Announce(hub.Urls.First(), HubApi.Version);
    Console.WriteLine("Branchy hub on " + string.Join(", ", hub.Urls) + ", keeping what it remembers in " + folder);
    if (Reach(hub.Urls.First()) is { Length: > 0 } reach)
    {
        Console.WriteLine("From another computer on this network, its address is one of:");
        foreach (var address in reach) Console.WriteLine("    " + address);
    }
    // Being at this machine is what makes an owner: the code is shown here and nowhere else.
    if (hub.Services.GetRequiredService<Hub>().OwnerCode() is { Length: > 0 } code)
    {
        Console.WriteLine("Nobody owns this hub yet. To own it: make an account in Branchy, then Settings, About,");
        Console.WriteLine("\"Become the owner\", and type this code:");
        Console.WriteLine("    " + code);
    }
    await hub.WaitForShutdownAsync();
    return 0;
}

if (!OperatingSystem.IsWindows())
{
    Console.Error.WriteLine("The Branchy node runs on Windows only for now. The hub alone runs here: add --hub.");
    return 1;
}

var origins = args.Select((a, i) => (a, i)).Where(x => x.a == "--origin" && x.i + 1 < args.Length).Select(x => args[x.i + 1]).ToArray();
var alone = origins.Length == 0;
var options = new ServiceOptions
{
    Url = Arg("--url") ?? "http://127.0.0.1:5311",
    // Alone, it answers the development pages on this computer: 5310 and 5320 are `npm run dev`, 4173 the built screens.
    AllowedOrigins = alone ? ["http://localhost:5310", "http://127.0.0.1:5310", "http://localhost:5320", "http://127.0.0.1:5320", "http://localhost:4173"] : origins,
    Token = Environment.GetEnvironmentVariable("BRANCHY_TOKEN") is { Length: > 0 } token ? token : null,
    DataFolder = Arg("--data") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BranchyNextDev", "data-browser"),
    Dev = args.Contains("--dev") || alone,
    // An installed copy lives in ...\versions\<version>\server\.
    Build = new DirectoryInfo(AppContext.BaseDirectory.TrimEnd('\\', '/')).Parent?.Name ?? "",
};

// The node and, beside it, a hub of this computer's own: what people share is kept apart from what is his alone.
// An installed copy lives in root\versions\<version>\server\, and a packed version it may pass on in root\release.
var server = new DirectoryInfo(AppContext.BaseDirectory.TrimEnd('\\', '/'));
var release = Arg("--release") ?? (server.Parent?.Parent is { Name: "versions", Parent: { } root } ? Path.Combine(root.FullName, "release") : null);
var app = BranchyService.Build(options, builder => builder.Services.AddHub(Path.Combine(options.DataFolder, "hub"), release));
app.UseBranchyCors(origin => options.AllowedOrigins.Contains(origin, StringComparer.OrdinalIgnoreCase));
app.MapNode(options);
// The hub on this listener is for this computer: asked for by the computer's own name only, so a page
// elsewhere that makes its name point here is not answered.
app.Use(async (context, next) =>
{
    if (context.Request.Path.StartsWithSegments("/hub") && context.Request.Host.Host is not ("127.0.0.1" or "localhost"))
    {
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        return;
    }
    await next(context);
});
// This way in is this computer's own: through it the hub's owner is made without a code.
app.MapHub(here: true);

// The hub answers this computer only until its owner lets other computers use it. Then a second way
// in is opened for the hub alone: nothing of the node (agents, terminals, files of this computer) is behind it.
var shareUrl = Arg("--share") ?? "http://0.0.0.0:5330";
var sharing = app.Services.GetRequiredService<Sharing>();
WebApplication? door = null;
sharing.Door = async on =>
{
    if (door is not null)
    {
        // Those who listen through it are let go after a moment rather than waited for.
        await door.StopAsync(TimeSpan.FromSeconds(2));
        await door.DisposeAsync();
        door = null;
    }
    if (!on) return new SharingState(false, [], "");
    var next = HubApi.Beside(shareUrl, app.Services.GetRequiredService<Hub>(), app.Services.GetRequiredService<HubEvents>());
    try
    {
        await next.StartAsync();
    }
    catch (IOException)
    {
        await next.DisposeAsync();
        return new SharingState(false, [], "Port " + new Uri(shareUrl).Port + " is used by another program on this computer");
    }
    door = next;
    return new SharingState(true, Reach(shareUrl) is { Length: > 0 } reach ? reach : [.. next.Urls], "");
};

await app.StartAsync();
// As it was left: a computer that hosts the hub hosts it again after every start.
if (app.Services.GetRequiredService<Store>().GetObject("settings")["shareHub"] is JsonValue shared && shared.TryGetValue<bool>(out var open) && open) await sharing.Set(true);

var url = app.Urls.First();
Announce(url, BranchyService.Version);
Console.WriteLine("Branchy service on " + url + (options.Dev ? " (Dev)" : ""));
await app.WaitForShutdownAsync();
return 0;
