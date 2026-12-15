using System.Runtime.Versioning;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Branchy.Service;

public sealed record OpenFile(string? Path, string? How);

public sealed record RenameFile(string? Path, string? Name);

public sealed class ServiceOptions
{
    /// <summary>Where to listen. Always this computer only; use port 0 to take any free port.</summary>
    public string Url { get; init; } = "http://127.0.0.1:5311";

    /// <summary>The pages allowed to talk to the service. Anything else is refused.</summary>
    public string[] AllowedOrigins { get; init; } = [];

    /// <summary>A secret every request must carry. Null only when trying things in a browser during development.</summary>
    public string? Token { get; init; }

    /// <summary>The WSL distribution terminals run in.</summary>
    public string Distro { get; init; } = Environment.GetEnvironmentVariable("BRANCHY_WSL_DISTRO") ?? "Ubuntu";

    /// <summary>Where the node keeps what it remembers.</summary>
    public string DataFolder { get; init; } = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BranchyNextDev", "data");

    /// <summary>Branchy Dev: the made-up maker of models exists, and nothing here is his real work.</summary>
    public bool Dev { get; init; }

    /// <summary>Which built version this is (the name of its folder); the window compares it with its own.</summary>
    public string Build { get; init; } = "";
}

/// <summary>
/// The node: everything Branchy does for one person behind the screens. Terminals, sign-in status,
/// conversations with agents, his subscriptions and his settings.
/// </summary>
[SupportedOSPlatform("windows")]
public static class BranchyService
{
    public const string Version = "0.5.2";

    public static WebApplication Build(ServiceOptions options, Action<WebApplicationBuilder>? more = null)
    {
        // The service keeps to its own folder. Left alone it would use whatever folder the program was
        // started from, and watching a WSL folder from Windows for settings files can hang.
        var builder = WebApplication.CreateSlimBuilder(new WebApplicationOptions { ContentRootPath = AppContext.BaseDirectory });
        builder.WebHost.UseUrls(options.Url);
        builder.Logging.SetMinimumLevel(LogLevel.Warning);
        builder.Services.AddSingleton(options);
        builder.Services.AddSingleton<WslHost>();
        builder.Services.AddSingleton<TerminalManager>();
        builder.Services.AddSingleton<AgentRunner>();
        builder.Services.AddSingleton(new Store(options.DataFolder));
        builder.Services.AddSingleton<Events>();
        builder.Services.AddSingleton<Catalogue>();
        builder.Services.AddSingleton<Machine>();
        builder.Services.AddSingleton<Skills>();
        builder.Services.AddSingleton<Kits>();
        builder.Services.AddSingleton<ILinuxSide>(services => services.GetRequiredService<WslHost>());
        builder.Services.AddSingleton<Studios>();
        builder.Services.AddSingleton<Engine>();
        builder.Services.AddSingleton<SkillDrafts>();
        builder.Services.AddSingleton<Scheduler>();
        builder.Services.AddSingleton<Accounts>();
        builder.Services.AddSingleton<Sharing>();
        builder.Services.ConfigureHttpJsonOptions(o =>
        {
            o.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
            o.SerializerOptions.PropertyNameCaseInsensitive = true;
        });
        more?.Invoke(builder);

        var app = builder.Build();
        app.UseWebSockets();
        return app;
    }

    /// <summary>The node's own addresses, all under /api and all behind the guard.</summary>
    public static void MapNode(this WebApplication app, ServiceOptions options)
    {
        // A skill that gets another name, or goes, is followed by his kits.
        app.Services.GetRequiredService<Skills>().Moved += app.Services.GetRequiredService<Kits>().Follow;
        // A way in for other computers that was taken and opened by itself later: the screens are told.
        var told = app.Services.GetRequiredService<Events>();
        app.Services.GetRequiredService<Sharing>().Opened += state => told.Send(new { type = "sharing", sharing = state });
        // A studio goes with its conversation, and is looked at again when its conversation may have a file more.
        var studios = app.Services.GetRequiredService<Studios>();
        app.Services.GetRequiredService<Engine>().Deleted += studios.Gone;
        app.Services.GetRequiredService<Engine>().Filed += id => _ = Task.Run(() => { try { studios.Look(id); } catch (Exception e) when (e is ArgumentException or InvalidOperationException or IOException or UnauthorizedAccessException) { } });
        app.Services.GetRequiredService<Engine>().Recover();
        app.Services.GetRequiredService<Scheduler>().Start();
        // What he really has is looked for when the node starts, and how full a subscription is after every turn on it.
        var found = app.Services.GetRequiredService<Accounts>();
        app.Services.GetRequiredService<Engine>().Ended += found.AfterTurn;
        _ = Task.Run(async () => { try { await found.Refresh(CancellationToken.None); } catch (Exception e) when (e is OperationCanceledException or IOException or InvalidOperationException) { } });
        var api = app.MapGroup("/api");
        api.AddEndpointFilter(async (context, next) => await Guard(context.HttpContext, options) ? await next(context) : Results.Empty);

        // "working" is how many turns of agents run this moment: a newer version that starts asks, and
        // does not take the place of one whose agents are in the middle of something.
        api.MapGet("/health", (Engine engine) => Results.Json(new { ok = true, name = "Branchy service", version = Version, build = options.Build, dev = options.Dev, working = engine.Working }));

        api.MapPost("/shutdown", (IHostApplicationLifetime life) =>
        {
            _ = Task.Run(async () => { await Task.Delay(200); life.StopApplication(); });
            return Results.NoContent();
        });

        // ---- everything the screens start with, and the stream of what changes ----

        api.MapGet("/state", (Store store, Catalogue catalogue, Engine engine, Scheduler scheduler, Sharing sharing, Skills skills, Kits kits, Studios studios) => Results.Json(new
        {
            dev = options.Dev,
            version = Version,
            settings = store.GetObject("settings"),
            sharing = sharing.State,
            conversations = engine.All(),
            subscriptions = catalogue.Subscriptions(),
            makers = catalogue.AllMakers,
            schedules = scheduler.All(),
            skills = skills.Every(),
            kits = kits.All(),
            studios = studios.All(),
        }, Store.Json));

        // ---- schedules ----

        api.MapPut("/schedules", (List<Schedule> list, Scheduler scheduler) =>
        {
            scheduler.Save(list);
            return Results.NoContent();
        });

        api.Map("/events", async (HttpContext context, Events events) =>
        {
            if (!context.WebSockets.IsWebSocketRequest)
            {
                context.Response.StatusCode = StatusCodes.Status400BadRequest;
                return;
            }
            using var socket = await context.WebSockets.AcceptWebSocketAsync();
            await events.Listen(socket, context.RequestAborted);
        });

        api.MapPatch("/settings", async (JsonObject change, Store store, Events events, Machine machine, Sharing sharing) =>
        {
            var settings = store.GetObject("settings");
            foreach (var (key, value) in change) settings[key] = value?.DeepClone();
            store.SetObject("settings", settings);
            if (change.ContainsKey("boot")) machine.StartWithWindows(settings["boot"]?.GetValue<bool>() == true);
            events.Send(new { type = "settings", settings });
            // The hub of this computer, opened to other computers or closed to them again.
            if (change.ContainsKey("shareHub")) events.Send(new { type = "sharing", sharing = await sharing.Set(settings["shareHub"]?.GetValue<bool>() == true) });
            return Results.Json(settings);
        });

        // ---- conversations ----

        api.MapPost("/conversations", (NewConversation request, Engine engine) => Try(() => Results.Json(engine.Create(request), Store.Json)));

        // What was made before conversations knew their account becomes the account's that the screens name.
        api.MapPost("/owned/take", (TakeOld request, Engine engine, Scheduler scheduler, Skills skills, Kits kits, Catalogue catalogue, Events events) =>
        {
            var subscriptions = catalogue.TakeOld(request.Owner);
            if (subscriptions > 0) events.Send(new { type = "subscriptions", subscriptions = catalogue.Subscriptions() });
            // The skills before the kits: a kit from before names its skills, and one of them may get another name on the way.
            var (tookSkills, renamed) = skills.TakeOld(request.Owner);
            return Results.Json(new { conversations = engine.TakeOld(request.Owner), schedules = scheduler.TakeOld(request.Owner), skills = tookSkills, kits = kits.TakeOld(request.Owner, renamed), subscriptions });
        });

        api.MapGet("/conversations/{id}", (string id, Store store) =>
            store.Conversation(id) is { } conversation ? Results.Json(new { conversation, items = store.Items(id) }, Store.Json) : Results.NotFound());

        api.MapPatch("/conversations/{id}", (string id, ChangeConversation change, Engine engine) =>
            Try(() => engine.Change(id, change) is { } conversation ? Results.Json(conversation, Store.Json) : Results.NotFound()));

        api.MapDelete("/conversations/{id}", (string id, Engine engine) => engine.Delete(id) ? Results.NoContent() : Results.NotFound());

        api.MapPost("/conversations/{id}/seen", (string id, Engine engine) => { engine.Seen(id); return Results.NoContent(); });

        api.MapPost("/conversations/{id}/messages", (string id, NewMessage message, Engine engine) =>
            Try(() => engine.Send(id, message) is { } problem ? Results.Json(new { error = problem }, statusCode: 400) : Results.NoContent()));

        api.MapPost("/conversations/{id}/queue/{queued}", (string id, string queued, bool? now, Engine engine) => { engine.TakeQueued(id, queued, now == true); return Results.NoContent(); });

        api.MapPost("/conversations/{id}/answer", (string id, AskAnswer answer, Engine engine) => engine.Answer(id, answer) ? Results.NoContent() : Results.NotFound());

        // A lead asked to add an agent, or asked him something: his answer.
        api.MapPost("/conversations/{id}/offer", (string id, LeadAnswer answer, Engine engine) => engine.Offer(id, answer.Item, answer.Allow) ? Results.NoContent() : Results.NotFound());

        api.MapPost("/conversations/{id}/reply", (string id, LeadAnswer answer, Engine engine) =>
            Try(() => engine.Reply(id, answer.Item, answer.Text ?? "") is { } problem ? Results.Json(new { error = problem }, statusCode: 400) : Results.NoContent()));

        api.MapPost("/conversations/{id}/stop", (string id, Engine engine) => engine.Stop(id) ? Results.NoContent() : Results.NotFound());

        api.MapPost("/conversations/{id}/continue", (string id, Engine engine) =>
            Try(() => engine.Continue(id) is { } problem ? Results.Json(new { error = problem }, statusCode: 400) : Results.NoContent()));

        // ---- his skills ----

        api.MapPost("/skills", (SaveSkill request, Skills skills) => Try(() =>
        {
            var (saved, problem) = skills.Save(request);
            return saved is null ? Results.Json(new { error = problem }, statusCode: 400) : Results.Json(saved, Store.Json);
        }));

        api.MapDelete("/skills/{id}", (string id, Skills skills) => skills.Delete(id) ? Results.NoContent() : Results.NotFound());

        // ---- his kits ----

        api.MapPost("/kits", (SaveKit request, Kits kits) => Try(() =>
        {
            var (saved, problem) = kits.Save(request);
            return saved is null ? Results.Json(new { error = problem }, statusCode: 400) : Results.Json(saved, Store.Json);
        }));

        api.MapDelete("/kits/{id}", (string id, Kits kits) => kits.Delete(id) ? Results.NoContent() : Results.NotFound());

        // A file beside a prompt of a kit: the node keeps it; the kit saved with its id holds it.
        api.MapPost("/kits/files", async (string name, HttpRequest request, Kits kits) =>
        {
            try
            {
                if (request.HttpContext.Features.Get<Microsoft.AspNetCore.Http.Features.IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } limit) limit.MaxRequestBodySize = Kits.FileMost + 1;
                return Results.Json(await kits.KeepFile(name, request.Body, request.HttpContext.RequestAborted), Store.Json);
            }
            catch (Exception e) when (e is ArgumentException or InvalidOperationException or IOException or UnauthorizedAccessException or BadHttpRequestException)
            {
                return Results.Json(new { error = e.Message }, statusCode: 400);
            }
        });

        // A file of a kit is put into a conversation's folder, as a file he gives it himself would be.
        api.MapPost("/conversations/{id}/files/kit", (string id, string file, Store store, WslHost wsl, Kits kits) => Try(() =>
        {
            if (store.Conversation(id) is not { } conversation) return Results.NotFound();
            if (kits.FileOf(file) is not { } found) return Results.Json(new { error = "That file of the kit is gone." }, statusCode: 400);
            var kept = new ConversationFolder(wsl, conversation.Folder).KeepCopy(found.Name, found.Lies);
            return Results.Json(new { path = kept.Path, name = kept.Name, size = kept.Size });
        }));

        // The agents he has on one task, as a kit would have them. Nothing is kept.
        api.MapGet("/kits/from/{group}/{task}", (string group, string task, string? owner, Engine engine, Kits kits) =>
            engine.AgentsOn(group, task, Owners.Id(owner)) is { } agents ? Results.Json(kits.DraftFrom(agents, Owners.Id(owner)), Store.Json) : Results.NotFound());

        // A model writes a draft of a skill. Nothing is kept until he saves it.
        api.MapPost("/skills/draft", async (DraftSkill request, SkillDrafts drafts) =>
        {
            try
            {
                var (draft, problem) = await drafts.Write(request);
                return draft is null ? Results.Json(new { error = problem }, statusCode: 400) : Results.Json(draft, Store.Json);
            }
            catch (Exception e) when (e is ArgumentException or InvalidOperationException or IOException or UnauthorizedAccessException or System.ComponentModel.Win32Exception)
            {
                return Results.Json(new { error = e.Message }, statusCode: 400);
            }
        });

        // ---- the studio of a conversation ----
        // What a studio is, which files lie on it and where, is in Studios.cs: here a request is handed on.

        // He makes the studio of a conversation: one button. A conversation that has one keeps it.
        api.MapPost("/conversations/{id}/studio", (string id, Studios studios) => Try(() =>
        {
            var (made, problem) = studios.Make(id);
            return made is null ? Results.Json(new { error = problem }, statusCode: 400) : Results.Json(made, Store.Json);
        }));

        // The studio as it is now, looked at in one level of its folder (without one: the top).
        api.MapGet("/conversations/{id}/studio", (string id, string? level, Studios studios) => Try(() =>
            studios.Look(id, level) is { } studio ? Results.Json(studio, Store.Json) : Results.NotFound()));

        // A file he dropped onto the studio: it goes into the folder he looks at and lies where he dropped it.
        api.MapPost("/conversations/{id}/studio/files", async (string id, string name, string? level, int? x, int? y, HttpRequest request, Studios studios) =>
        {
            try
            {
                if (request.HttpContext.Features.Get<Microsoft.AspNetCore.Http.Features.IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } limit) limit.MaxRequestBodySize = 1L << 30;
                var (studio, path, problem) = await studios.Drop(id, level, name, x, y, request.Body, request.HttpContext.RequestAborted);
                return studio is null ? Results.Json(new { error = problem }, statusCode: 400) : Results.Json(new { path, studio }, Store.Json);
            }
            catch (Exception e) when (e is ArgumentException or InvalidOperationException or IOException or UnauthorizedAccessException)
            {
                return Results.Json(new { error = e.Message }, statusCode: 400);
            }
        });

        // Where he dragged things to.
        api.MapPatch("/conversations/{id}/studio", (string id, PlaceThings request, Studios studios) => Try(() =>
        {
            var (placed, problem) = studios.Place(id, request);
            return placed is null ? Results.Json(new { error = problem }, statusCode: 400) : Results.Json(placed, Store.Json);
        }));

        api.MapDelete("/conversations/{id}/studio", (string id, Studios studios) => studios.Delete(id) ? Results.NoContent() : Results.NotFound());

        // A note he wrote where he pressed. The answer names the note, so the screen knows which one it made.
        api.MapPost("/conversations/{id}/studio/notes", (string id, NewNote request, Studios studios) => Try(() =>
        {
            var (studio, note, problem) = studios.Note(id, request);
            return studio is null ? Results.Json(new { error = problem }, statusCode: 400) : Results.Json(new { note = note!.Id, studio }, Store.Json);
        }));

        // What he wrote into a note that is there.
        api.MapPatch("/conversations/{id}/studio/notes/{note}", (string id, string note, WriteNote request, Studios studios) => Try(() =>
        {
            var (studio, problem) = studios.Write(id, note, request);
            return studio is null ? Results.Json(new { error = problem }, statusCode: 400) : Results.Json(studio, Store.Json);
        }));

        // What he removes on the studio: a thing of the folder leaves the folder (it is put into .branchy/removed), a note is gone.
        api.MapPost("/conversations/{id}/studio/remove", (string id, TakeOff request, Studios studios) => Try(() =>
        {
            var (studio, problem) = studios.Remove(id, request);
            return studio is null ? Results.Json(new { error = problem }, statusCode: 400) : Results.Json(studio, Store.Json);
        }));

        // What he dragged onto a folder of the studio goes into that folder.
        api.MapPost("/conversations/{id}/studio/into", (string id, PutInto request, Studios studios) => Try(() =>
        {
            var (studio, problem) = studios.Into(id, request);
            return studio is null ? Results.Json(new { error = problem }, statusCode: 400) : Results.Json(studio, Store.Json);
        }));

        // Another name for a file or a folder of the studio.
        api.MapPost("/conversations/{id}/studio/name", (string id, NameThing request, Studios studios) => Try(() =>
        {
            var (studio, path, problem) = studios.Name(id, request);
            return studio is null ? Results.Json(new { error = problem }, statusCode: 400) : Results.Json(new { path, studio }, Store.Json);
        }));

        // ---- files of a conversation ----
        // Which file a path means, and everything done with one, is in Folder.cs (ConversationFolder): here a request is handed on.

        // A file he gives to a conversation is put into its folder, where its agent can read it.
        api.MapPost("/conversations/{id}/files", async (string id, string name, HttpRequest request, Store store, WslHost wsl) =>
        {
            if (store.Conversation(id) is not { } conversation) return Results.NotFound();
            try
            {
                if (request.HttpContext.Features.Get<Microsoft.AspNetCore.Http.Features.IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } limit) limit.MaxRequestBodySize = 1L << 30;
                var kept = await new ConversationFolder(wsl, conversation.Folder).Keep(name, request.Body, request.HttpContext.RequestAborted);
                return Results.Json(new { path = kept.Path, name = kept.Name, size = kept.Size });
            }
            catch (Exception e) when (e is ArgumentException or InvalidOperationException or IOException or UnauthorizedAccessException)
            {
                return Results.Json(new { error = e.Message }, statusCode: 400);
            }
        });

        // A file of a conversation, for the viewer: a path from its folder, or a whole Linux path.
        api.MapGet("/conversations/{id}/file", (string id, string path, Store store, WslHost wsl, HttpContext context) => Try(() =>
        {
            if (store.Conversation(id) is not { } conversation) return Results.NotFound();
            if (new ConversationFolder(wsl, conversation.Folder).FileAt(path) is not { } file) return Results.NotFound();
            Shown(context);
            return Results.File(file, FileNames.TypeOf(file), enableRangeProcessing: true);
        }));

        // What lies in a conversation's folder, for the list of files.
        api.MapGet("/conversations/{id}/folder", (string id, string? path, Store store, WslHost wsl) => Try(() =>
        {
            if (store.Conversation(id) is not { } conversation) return Results.NotFound();
            var list = new ConversationFolder(wsl, conversation.Folder).List(path);
            return Results.Json(new { folder = list.Folder, entries = list.Entries.Select(e => new { name = e.Name, folder = e.Folder, size = e.Size, changedAt = e.ChangedAt }) });
        }));

        // Opens a file of a conversation on his computer: in its program, with a program he chooses, or shown in its folder.
        api.MapPost("/conversations/{id}/open", (string id, OpenFile request, Store store, WslHost wsl, Machine machine) => Try(() =>
        {
            if (store.Conversation(id) is not { } conversation) return Results.NotFound();
            if (new ConversationFolder(wsl, conversation.Folder).At(request.Path) is not { } found) return Results.NotFound();
            machine.Open(found, request.How ?? "open");
            return Results.NoContent();
        }));

        // Gives a file of a conversation another name; answers with where it lies now.
        api.MapPost("/conversations/{id}/rename-file", (string id, RenameFile request, Store store, WslHost wsl) => Try(() =>
        {
            if (store.Conversation(id) is not { } conversation) return Results.NotFound();
            return new ConversationFolder(wsl, conversation.Folder).Rename(request.Path, request.Name) is { } renamed
                ? Results.Json(new { path = renamed.Path, name = renamed.Name })
                : Results.NotFound();
        }));

        // ---- a file he opened with Branchy from Windows ("Open with") ----

        // Read for the viewer. Any file of his: the guard has already made sure it is his own window that asks.
        api.MapGet("/file", (string path, HttpContext context) => Try(() =>
        {
            if (Outside(path) is not { } full) return Results.NotFound();
            Shown(context);
            return Results.File(full, FileNames.TypeOf(full), enableRangeProcessing: true);
        }));

        // Opened in its program, with a program he chooses, or shown in its folder.
        api.MapPost("/open", (OpenFile request, Machine machine) => Try(() =>
        {
            if (Outside(request.Path ?? "") is not { } full) return Results.NotFound();
            machine.Open(full, request.How ?? "open");
            return Results.NoContent();
        }));

        // ---- a file he downloads from the viewer ----

        // The node puts the copy into his folder of downloads itself, so the viewer can say where it lies
        // and show it there. The name stays as he knows it but for what Windows does not take, a name that
        // is taken gets a number, and the file is marked as one that came from outside.
        api.MapPost("/downloads", async (string name, HttpRequest request) =>
        {
            var target = "";
            try
            {
                if (request.HttpContext.Features.Get<Microsoft.AspNetCore.Http.Features.IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } limit) limit.MaxRequestBodySize = 1L << 30;
                var folder = Machine.Downloads();
                Directory.CreateDirectory(folder);
                var kept = FileNames.Free(folder, FileNames.Plain(name));
                target = Path.Combine(folder, kept);
                await using (var file = new FileStream(target, FileMode.CreateNew, FileAccess.Write)) await request.Body.CopyToAsync(file, request.HttpContext.RequestAborted);
                Machine.FromOutside(target);
                return Results.Json(new { path = target, name = kept, folder = Path.GetFileName(folder.TrimEnd('\\', '/')) });
            }
            catch (Exception e) when (e is ArgumentException or InvalidOperationException or IOException or UnauthorizedAccessException or OperationCanceledException)
            {
                // Half a file is no download.
                try { if (target.Length > 0 && File.Exists(target)) File.Delete(target); }
                catch (Exception gone) when (gone is IOException or UnauthorizedAccessException) { }
                return Results.Json(new { error = e is OperationCanceledException ? "The download was stopped." : e.Message }, statusCode: 400);
            }
        });

        // The folders inside a folder, for choosing where a conversation works.
        api.MapGet("/folders", (string? path, WslHost wsl) => Try(() =>
        {
            var kept = wsl.Kept(path is { Length: > 0 } ? path : "~/Projects");
            var windows = new DirectoryInfo(wsl.WindowsPath(wsl.LinuxPath(kept)));
            var folders = windows.Exists
                ? windows.EnumerateDirectories().Where(d => !d.Name.StartsWith('.') && d.Name != "node_modules").OrderByDescending(d => d.LastWriteTimeUtc).Take(60).Select(d => kept.TrimEnd('/') + "/" + d.Name).ToArray()
                : [];
            return Results.Json(new { folder = kept, folders });
        }));

        // ---- subscriptions ----

        api.MapGet("/subscriptions", (Catalogue catalogue) => Results.Json(catalogue.Subscriptions(), Store.Json));

        // The list of one account, as it just changed it. What the other accounts have is not in it and stays.
        api.MapPut("/subscriptions", (List<Subscription> list, string? owner, Catalogue catalogue, Events events) =>
        {
            catalogue.Put(Owners.Id(owner), list);
            events.Send(new { type = "subscriptions", subscriptions = catalogue.Subscriptions() });
            return Results.NoContent();
        });

        api.MapPost("/subscriptions/refresh", async (Accounts accounts, Catalogue catalogue, HttpContext context) =>
        {
            await accounts.Refresh(context.RequestAborted);
            return Results.Json(catalogue.Subscriptions(), Store.Json);
        });

        api.MapPost("/subscriptions/sign-in", (SignInStart request, Accounts accounts) => Try(() => Results.Json(accounts.SignIn(request))));

        api.MapDelete("/subscriptions/sign-in/{id}", (string id, Accounts accounts) => { accounts.CancelSignIn(id); return Results.NoContent(); });

        api.MapPost("/subscriptions/key", (NewKey request, Accounts accounts) => Try(() => Results.Json(accounts.AddKey(request), Store.Json)));

        api.MapPost("/local/pull", (PullModel request, Accounts accounts) => Try(() => { accounts.Pull(request); return Results.NoContent(); }));

        // ---- terminals ----

        api.MapGet("/terminals", (TerminalManager terminals) => Results.Json(terminals.List()));

        api.MapPost("/terminals", (StartTerminal request, TerminalManager terminals) => Try(() => Results.Json(terminals.Start(request))));

        api.MapDelete("/terminals/{id}", (string id, TerminalManager terminals) =>
            terminals.Close(id) ? Results.NoContent() : Results.NotFound());

        api.Map("/terminals/{id}/io", async (string id, HttpContext context, TerminalManager terminals) =>
        {
            if (!context.WebSockets.IsWebSocketRequest)
            {
                context.Response.StatusCode = StatusCodes.Status400BadRequest;
                return;
            }
            var session = terminals.Get(id);
            if (session is null)
            {
                context.Response.StatusCode = StatusCodes.Status404NotFound;
                return;
            }
            using var socket = await context.WebSockets.AcceptWebSocketAsync();
            await session.Attach(socket, context.RequestAborted);
        });

        // A hub on another machine is reached through here (see HubRelay).
        api.Map("/hub-relay/{**rest}", async (string rest, HttpContext context) =>
        {
            await HubRelay.Forward(context, rest);
            return Results.Empty;
        });

        // Which agent tools are installed, and which of the given accounts are signed in.
        api.MapPost("/agents/check", async (CheckAgents request, AgentRunner agents, HttpContext context) =>
        {
            try
            {
                return Results.Json(await agents.Check(request, context.RequestAborted));
            }
            catch (Exception e) when (e is ArgumentException or InvalidOperationException or IOException or UnauthorizedAccessException or System.ComponentModel.Win32Exception)
            {
                return Results.Json(new { error = e.Message }, statusCode: 400);
            }
        });
    }

    /// <summary>
    /// A file is shown, never run. Should its address ever be opened as a page of its own (an agent can
    /// write a picture or a page with a script in it), nothing in it does anything.
    /// </summary>
    private static void Shown(HttpContext context)
    {
        context.Response.Headers.XContentTypeOptions = "nosniff";
        context.Response.Headers.ContentSecurityPolicy = "default-src 'none'; style-src 'unsafe-inline'; sandbox";
    }

    /// <summary>A whole Windows path of a file that exists, or null. Nothing relative, so it never depends on the service's own folder.</summary>
    private static string? Outside(string path)
    {
        if (path.Length is 0 or > 2000 || !Path.IsPathFullyQualified(path)) return null;
        // A path on another machine makes Windows sign in there. Only the Linux of this computer is reached that way.
        if ((path.StartsWith(@"\\", StringComparison.Ordinal) || path.StartsWith("//", StringComparison.Ordinal))
            && !path.Replace('/', '\\').StartsWith(@"\\wsl.localhost\", StringComparison.OrdinalIgnoreCase) && !path.Replace('/', '\\').StartsWith(@"\\wsl$\", StringComparison.OrdinalIgnoreCase)) return null;
        var full = Path.GetFullPath(path);
        return File.Exists(full) ? full : null;
    }

    private static IResult Try(Func<IResult> work)
    {
        try
        {
            return work();
        }
        catch (Exception e) when (e is ArgumentException or InvalidOperationException or IOException or UnauthorizedAccessException or System.ComponentModel.Win32Exception)
        {
            return Results.Json(new { error = e.Message }, statusCode: 400);
        }
    }

    /// <summary>
    /// Terminals and agents can run anything, so the node answers only this computer, only the pages it
    /// was told about, and (outside development) only requests carrying its secret. Returns false when
    /// the request was turned away.
    /// </summary>
    private static Task<bool> Guard(HttpContext context, ServiceOptions options)
    {
        var request = context.Request;
        var host = request.Host.Host;
        // Only this computer: by where the request really comes from, and by the name it asked for.
        var near = context.Connection.RemoteIpAddress is not { } address || System.Net.IPAddress.IsLoopback(address);
        if (!near || host is not ("127.0.0.1" or "localhost"))
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            return Task.FromResult(false);
        }

        var origin = request.Headers.Origin.ToString();
        if (origin.Length > 0 && !options.AllowedOrigins.Contains(origin, StringComparer.OrdinalIgnoreCase))
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            return Task.FromResult(false);
        }

        if (options.Token is { } expected)
        {
            // Browsers cannot set headers on a WebSocket, so that one carries the secret in its address.
            var given = request.Headers["x-branchy-token"].ToString();
            if (given.Length == 0) given = request.Query["token"].ToString();
            if (!CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(given), Encoding.UTF8.GetBytes(expected)))
            {
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                return Task.FromResult(false);
            }
        }
        return Task.FromResult(true);
    }

    /// <summary>Lets the allowed pages call from another origin (the window's page, the development page).</summary>
    public static void UseBranchyCors(this WebApplication app, Func<string, bool> allowed)
    {
        app.Use(async (context, next) =>
        {
            var origin = context.Request.Headers.Origin.ToString();
            if (origin.Length > 0 && allowed(origin))
            {
                context.Response.Headers.AccessControlAllowOrigin = origin;
                context.Response.Headers.AccessControlAllowHeaders = "content-type, x-branchy-token, x-branchy-hub, authorization";
                context.Response.Headers.AccessControlAllowMethods = "GET, POST, PUT, PATCH, DELETE";
                context.Response.Headers.Vary = "Origin";
            }
            if (HttpMethods.IsOptions(context.Request.Method))
            {
                context.Response.StatusCode = StatusCodes.Status204NoContent;
                return;
            }
            await next(context);
        });
    }
}
