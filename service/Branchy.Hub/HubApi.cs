using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Branchy.Hub;

public sealed record NewAccount(string? Name, string? Email, string? Password, string? Device, string? Invitation);

public sealed record NewSession(string? Email, string? Password, string? Code, string? Device);

public sealed record MeChange(string? Name, string? Status, string? Reach, string? Bio = null, string? Phone = null);

public sealed record EmailChange(string? Email, string? Password);

public sealed record PasswordChange(string? Current, string? Next);

public sealed record CodeGiven(string? Code);

public sealed record PasswordGiven(string? Password);

public sealed record TagGiven(string? Tag);

public sealed record NewCircle(List<string>? Members, string? Name);

public sealed record PersonGiven(string? Person);

public sealed record NewMessage(string? Text, List<string>? Files, string? ReplyTo, AnswerGiven? Shared = null);
/// <summary>An answer of an agent its owner shares into a group's chat: the task it worked on, the model, the text, and what the owner's computer calls it.</summary>
public sealed record AnswerGiven(string? Task, string? Model, string? Text, string? Key);

public sealed record TextGiven(string? Text);

public sealed record EmojiGiven(string? Emoji);

public sealed record PinGiven(bool Pinned);

public sealed record ClaimGiven(string? Password, string? Code);

public sealed record RuleGiven(bool InviteOnly);

public sealed record NewGroup(string? Name, string? Sign, string? About, List<string>? People, string? Role = null);

public sealed record GroupChange(string? Name, string? Sign, string? About, Dictionary<string, bool>? Allow, bool? Skills, bool? SkillsUse);

public sealed record AskGiven(string? Tag, string? Person, string? Role = null);

public sealed record RoleGiven(string? Role);

public sealed record NameGiven(string? Name);

public sealed record NewTask(string? Title, string? About, string? Tag, List<string>? People);

public sealed record MoveGiven(string? To);

public sealed record AgentGiven(string? Id, string? Model, string? Maker, string? State, string? Word, string? Face, long? Tokens, long? Seconds);

/// <summary>The hub's addresses, all under /hub. Every one but health, making an account and signing in wants a sign-in's secret.</summary>
public static class HubApi
{
    public const string Version = "0.14.0";

    /// <param name="release">The folder a packed version of Branchy lies in on this computer (Releases.cs), or nothing.</param>
    public static void AddHub(this IServiceCollection services, string folder, string? release = null)
    {
        services.AddSingleton<HubEvents>();
        services.AddSingleton(found => new Hub(folder, found.GetRequiredService<HubEvents>(), CallTimes.FromEnvironment(), ReadTimes.FromEnvironment(), release));
    }

    /// <summary>A hub by itself, without Branchy's node: for another machine. Runs on Windows and on Linux.</summary>
    public static WebApplication Alone(string url, string folder, string? release = null) => Door(url, services => services.AddHub(folder, release));

    /// <summary>
    /// A second way in to a hub that already runs inside Branchy: the same accounts, the same messages,
    /// and what is said through one way reaches those who listen through the other. Closing it leaves the hub as it is.
    /// </summary>
    public static WebApplication Beside(string url, Hub hub, HubEvents events) => Door(url, services =>
    {
        // Given as they are, so closing this way in does not close what they hold.
        services.AddSingleton(events);
        services.AddSingleton(hub);
    });

    private static WebApplication Door(string url, Action<IServiceCollection> hub)
    {
        var builder = WebApplication.CreateSlimBuilder(new WebApplicationOptions { ContentRootPath = AppContext.BaseDirectory });
        builder.WebHost.UseUrls(url);
        // What is said to the hub is small; only a file is large, and its own address allows for it.
        builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = 256 * 1024);
        builder.Logging.SetMinimumLevel(LogLevel.Warning);
        hub(builder.Services);
        builder.Services.ConfigureHttpJsonOptions(o =>
        {
            o.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
            o.SerializerOptions.PropertyNameCaseInsensitive = true;
        });
        var app = builder.Build();
        app.UseWebSockets();
        app.MapHub();
        return app;
    }

    private static (Account Account, Session Session) Signed(HttpContext context, Hub hub)
    {
        var header = context.Request.Headers.Authorization.ToString();
        // A picture or a WebSocket cannot carry a header, so those two, and only those, may carry the
        // secret in their address: an address is written down in more places than a header is.
        var path = context.Request.Path.Value ?? "";
        var inAddress = HttpMethods.IsGet(context.Request.Method) && (path.EndsWith("/events", StringComparison.Ordinal) || path.Contains("/files/", StringComparison.Ordinal)
                || ((path.Contains("/people/", StringComparison.Ordinal) || path.Contains("/groups/", StringComparison.Ordinal)) && path.EndsWith("/picture", StringComparison.Ordinal)));
        var token = header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase) ? header[7..].Trim() : inAddress ? context.Request.Query["token"].ToString() : "";
        return hub.Who(token) ?? throw new HubProblem(401, "Sign in");
    }

    private static string From(HttpContext context) => context.Connection.RemoteIpAddress?.ToString() ?? "?";

    private static readonly Dictionary<string, string> Types = new(StringComparer.OrdinalIgnoreCase)
    {
        [".png"] = "image/png", [".jpg"] = "image/jpeg", [".jpeg"] = "image/jpeg", [".gif"] = "image/gif", [".webp"] = "image/webp", [".svg"] = "image/svg+xml", [".avif"] = "image/avif",
        [".pdf"] = "application/pdf", [".mp4"] = "video/mp4", [".webm"] = "video/webm", [".mov"] = "video/quicktime", [".mp3"] = "audio/mpeg", [".wav"] = "audio/wav", [".ogg"] = "audio/ogg",
        [".txt"] = "text/plain; charset=utf-8", [".md"] = "text/plain; charset=utf-8", [".json"] = "application/json",
    };

    /// <param name="app">Where the addresses go.</param>
    /// <param name="here">
    /// True for the way in that only the hub's own computer can use (Branchy's own service). Through it,
    /// and only through it, a hub without an owner is taken without a code.
    /// </param>
    public static void MapHub(this WebApplication app, bool here = false)
    {
        var hub = app.MapGroup("/hub");
        hub.AddEndpointFilter(async (context, next) =>
        {
            try
            {
                return await next(context);
            }
            catch (HubProblem problem)
            {
                return Results.Json(new { error = problem.Message, needsCode = problem.NeedsCode }, statusCode: problem.Status);
            }
        });

        hub.MapGet("/health", (Hub the) =>
        {
            var (owned, invite) = the.Front();
            return Results.Json(new { ok = true, name = "Branchy hub", version = Version, owned, invite });
        });

        // ---- the owner of the hub ----

        hub.MapPost("/owner/claim", (ClaimGiven given, Hub the, HttpContext context) =>
        {
            // "Here" is the hub's own computer talking to itself, and nothing else.
            var atHome = here && context.Connection.RemoteIpAddress is { } from && System.Net.IPAddress.IsLoopback(from);
            the.Claim(Signed(context, the).Account, given.Password, given.Code, atHome, From(context));
            return Results.NoContent();
        });

        hub.MapGet("/owner", (Hub the, HttpContext context) => Results.Json(the.Owned(Signed(context, the).Account), HubStore.Json));

        hub.MapPatch("/owner", (RuleGiven given, Hub the, HttpContext context) =>
        {
            the.InviteOnly(Signed(context, the).Account, given.InviteOnly);
            return Results.NoContent();
        });

        hub.MapPost("/owner/invitations", (Hub the, HttpContext context) => Results.Json(the.Invite(Signed(context, the).Account), HubStore.Json));

        hub.MapDelete("/owner/invitations/{id}", (string id, Hub the, HttpContext context) =>
        {
            the.Uninvite(Signed(context, the).Account, id);
            return Results.NoContent();
        });

        hub.MapPost("/owner/accounts/{id}/remove", (string id, PasswordGiven given, Hub the, HttpContext context) =>
        {
            the.RemoveAccount(Signed(context, the).Account, id, given.Password);
            return Results.NoContent();
        });

        // ---- accounts and sign-ins ----

        hub.MapPost("/accounts", (NewAccount request, Hub the, HttpContext context) =>
            Results.Json(new { token = the.SignUp(request.Name, request.Email, request.Password, request.Device, From(context), request.Invitation) }));

        hub.MapPost("/sessions", (NewSession request, Hub the, HttpContext context) =>
            Results.Json(new { token = the.SignIn(request.Email, request.Password, request.Code, request.Device, From(context)) }));

        hub.MapDelete("/sessions/current", (Hub the, HttpContext context) =>
        {
            var (me, session) = Signed(context, the);
            the.SignOut(me, session.Id);
            return Results.NoContent();
        });

        hub.MapDelete("/sessions/{id}", (string id, Hub the, HttpContext context) =>
        {
            the.SignOut(Signed(context, the).Account, id);
            return Results.NoContent();
        });

        hub.MapGet("/state", (Hub the, HttpContext context) =>
        {
            var (me, session) = Signed(context, the);
            return Results.Json(the.State(me, session), HubStore.Json);
        });

        hub.MapPatch("/me", (MeChange change, Hub the, HttpContext context) =>
        {
            the.ChangeMe(Signed(context, the).Account, change.Name, change.Status, change.Reach, change.Bio, change.Phone);
            return Results.NoContent();
        });

        hub.MapPost("/me/picture", async (Hub the, HttpContext context) =>
        {
            var me = Signed(context, the).Account;
            // Room to read one that is somewhat too big to its end, so it is refused in words.
            if (context.Features.Get<IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } limit) limit.MaxRequestBodySize = Hub.PictureRead;
            if (context.Request.ContentLength > Hub.PictureRead) throw new HubProblem(413, "A picture can have up to 512 KB");
            await the.SetPicture(me, context.Request.Body, context.RequestAborted);
            return Results.NoContent();
        });

        hub.MapGet("/people/{id}/picture", (string id, Hub the, HttpContext context) =>
        {
            var (path, type) = the.OpenPicture(Signed(context, the).Account, id);
            // Shown, never run, like every file. Its address changes with the picture, so a screen may keep it.
            context.Response.Headers.XContentTypeOptions = "nosniff";
            context.Response.Headers.ContentSecurityPolicy = "default-src 'none'; sandbox";
            context.Response.Headers.CacheControl = "private, max-age=31536000, immutable";
            return Results.File(path, type);
        });

        hub.MapPost("/me/email", (EmailChange change, Hub the, HttpContext context) =>
        {
            the.ChangeEmail(Signed(context, the).Account, change.Email, change.Password);
            return Results.NoContent();
        });

        hub.MapPost("/me/password", (PasswordChange change, Hub the, HttpContext context) =>
        {
            var (me, session) = Signed(context, the);
            the.ChangePassword(me, session, change.Current, change.Next);
            return Results.NoContent();
        });

        hub.MapPost("/me/two-step/start", (PasswordGiven given, Hub the, HttpContext context) => Results.Json(the.TwoStepStart(Signed(context, the).Account, given.Password)));

        hub.MapPost("/me/two-step/on", (CodeGiven given, Hub the, HttpContext context) =>
        {
            the.TwoStepOn(Signed(context, the).Account, given.Code);
            return Results.NoContent();
        });

        hub.MapPost("/me/two-step/off", (PasswordGiven given, Hub the, HttpContext context) =>
        {
            the.TwoStepOff(Signed(context, the).Account, given.Password);
            return Results.NoContent();
        });

        hub.MapPost("/me/delete", (PasswordGiven given, Hub the, HttpContext context) =>
        {
            the.DeleteAccount(Signed(context, the).Account, given.Password);
            return Results.NoContent();
        });

        // ---- people and circles ----

        hub.MapPost("/people", (TagGiven given, Hub the, HttpContext context) => Results.Json(the.Add(Signed(context, the).Account, given.Tag), HubStore.Json));

        hub.MapPost("/circles", (NewCircle request, Hub the, HttpContext context) =>
            Results.Json(the.Circle(Signed(context, the).Account, request.Members, request.Name), HubStore.Json));

        hub.MapPost("/chats/{id}/members", (string id, PersonGiven given, Hub the, HttpContext context) =>
        {
            the.AddToCircle(Signed(context, the).Account, id, given.Person);
            return Results.NoContent();
        });

        hub.MapPost("/chats/{id}/leave", (string id, Hub the, HttpContext context) =>
        {
            the.Leave(Signed(context, the).Account, id);
            return Results.NoContent();
        });

        // ---- groups ----

        hub.MapPost("/groups", (NewGroup request, Hub the, HttpContext context) =>
            Results.Json(the.NewGroup(Signed(context, the).Account, request.Name, request.Sign, request.About, request.People, request.Role), HubStore.Json));

        hub.MapPatch("/groups/{id}", (string id, GroupChange change, Hub the, HttpContext context) =>
        {
            the.SetUp(Signed(context, the).Account, id, change.Name, change.Sign, change.About, change.Allow, change.Skills, change.SkillsUse);
            return Results.NoContent();
        });

        hub.MapPost("/groups/{id}/picture", async (string id, Hub the, HttpContext context) =>
        {
            var me = Signed(context, the).Account;
            if (context.Features.Get<IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } limit) limit.MaxRequestBodySize = Hub.PictureRead;
            if (context.Request.ContentLength > Hub.PictureRead) throw new HubProblem(413, "A picture can have up to 512 KB");
            await the.SetGroupPicture(me, id, context.Request.Body, context.RequestAborted);
            return Results.NoContent();
        });

        hub.MapGet("/groups/{id}/picture", (string id, Hub the, HttpContext context) =>
        {
            var (path, type) = the.OpenGroupPicture(Signed(context, the).Account, id);
            // Shown, never run, like every file. Its address changes with the picture, so a screen may keep it.
            context.Response.Headers.XContentTypeOptions = "nosniff";
            context.Response.Headers.ContentSecurityPolicy = "default-src 'none'; sandbox";
            context.Response.Headers.CacheControl = "private, max-age=31536000, immutable";
            return Results.File(path, type);
        });

        hub.MapPost("/groups/{id}/pin", (string id, PinGiven given, Hub the, HttpContext context) =>
        {
            the.Star(Signed(context, the).Account, id, given.Pinned);
            return Results.NoContent();
        });

        hub.MapPost("/groups/{id}/invitations", (string id, AskGiven given, Hub the, HttpContext context) =>
        {
            the.AskIn(Signed(context, the).Account, id, given.Tag, given.Person, given.Role);
            return Results.NoContent();
        });

        hub.MapDelete("/groups/{id}/invitations/{account}", (string id, string account, Hub the, HttpContext context) =>
        {
            the.TakeBack(Signed(context, the).Account, id, account);
            return Results.NoContent();
        });

        hub.MapGet("/groups/{id}/invitation", (string id, Hub the, HttpContext context) => Results.Json(the.Asking(Signed(context, the).Account, id), HubStore.Json));

        hub.MapPost("/groups/{id}/join", (string id, Hub the, HttpContext context) => Results.Json(the.Join(Signed(context, the).Account, id), HubStore.Json));

        hub.MapPost("/groups/join", (CodeGiven given, Hub the, HttpContext context) => Results.Json(the.JoinByCode(Signed(context, the).Account, given.Code), HubStore.Json));

        hub.MapPatch("/groups/{id}/members/{account}", (string id, string account, RoleGiven given, Hub the, HttpContext context) =>
        {
            the.Role(Signed(context, the).Account, id, account, given.Role);
            return Results.NoContent();
        });

        hub.MapDelete("/groups/{id}/members/{account}", (string id, string account, Hub the, HttpContext context) =>
        {
            the.TakeOut(Signed(context, the).Account, id, account);
            return Results.NoContent();
        });

        hub.MapPost("/groups/{id}/delete", (string id, NameGiven given, Hub the, HttpContext context) =>
        {
            the.DeleteGroup(Signed(context, the).Account, id, given.Name);
            return Results.NoContent();
        });

        // ---- the tasks of a group ----

        hub.MapGet("/groups/{id}/tasks", (string id, Hub the, HttpContext context) => Results.Json(the.TaskList(Signed(context, the).Account, id), HubStore.Json));

        hub.MapPost("/groups/{id}/tasks", (string id, NewTask request, Hub the, HttpContext context) =>
            Results.Json(the.NewTask(Signed(context, the).Account, id, request.Title, request.About, request.Tag, request.People), HubStore.Json));

        hub.MapPost("/groups/{id}/tasks/{task}/chat", (string id, string task, Hub the, HttpContext context) =>
            Results.Json(the.TaskChat(Signed(context, the).Account, id, task), HubStore.Json));

        hub.MapPost("/groups/{id}/tasks/{task}/move", (string id, string task, MoveGiven given, Hub the, HttpContext context) =>
        {
            the.MoveTask(Signed(context, the).Account, id, task, given.To);
            return Results.NoContent();
        });

        hub.MapPost("/groups/{id}/tasks/{task}/delete", (string id, string task, NameGiven given, Hub the, HttpContext context) =>
        {
            the.DeleteTask(Signed(context, the).Account, id, task, given.Name);
            return Results.NoContent();
        });

        hub.MapPost("/groups/{id}/tasks/{task}/agents", (string id, string task, AgentGiven given, Hub the, HttpContext context) =>
        {
            the.PutAgent(Signed(context, the).Account, id, task, given.Id, given.Model, given.Maker, given.State, given.Word, given.Face, given.Tokens, given.Seconds);
            return Results.NoContent();
        });

        hub.MapPost("/groups/{id}/tasks/{task}/agents/{agent}/remove", (string id, string task, string agent, Hub the, HttpContext context) =>
        {
            the.DropAgent(Signed(context, the).Account, id, task, agent);
            return Results.NoContent();
        });

        // ---- reading another person's agents on a task: the hub asks their screens and passes the answer on, keeping none of it ----

        hub.MapPost("/groups/{id}/tasks/{task}/reads", (string id, string task, ReadGiven given, Hub the, HttpContext context) =>
            Results.Json(the.ReadAgents(Signed(context, the).Account, id, task, given.Person, given.Screen), HubStore.Json));

        hub.MapPost("/reads/{ask}", async (string ask, Hub the, HttpContext context) =>
        {
            var me = Signed(context, the).Account;
            // What is passed on has a size (TaskReads.Most). Room to read one that is somewhat too big to its end, so it is refused in words.
            if (context.Features.Get<IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } limit) limit.MaxRequestBodySize = TaskReads.Room;
            if (context.Request.ContentLength > TaskReads.Room) throw new HubProblem(413, "What is passed on can have up to 512 KB");
            PassedGiven? given;
            try
            {
                given = await context.Request.ReadFromJsonAsync<PassedGiven>(HubStore.Json, context.RequestAborted);
            }
            catch (Exception e) when (e is JsonException or BadHttpRequestException)
            {
                throw new HubProblem(e is BadHttpRequestException ? 413 : 400, e is BadHttpRequestException ? "What is passed on can have up to 512 KB" : "That is not a conversation");
            }
            if (given is null) throw new HubProblem(400, "That is not a conversation");
            the.AnswerRead(me, ask, given.Data);
            return Results.NoContent();
        });

        // ---- messages ----

        hub.MapGet("/chats/{id}/messages", (string id, Hub the, HttpContext context) => Results.Json(the.Messages(Signed(context, the).Account, id), HubStore.Json));

        hub.MapPost("/chats/{id}/messages", (string id, NewMessage request, Hub the, HttpContext context) =>
            Results.Json(the.Send(Signed(context, the).Account, id, request.Text, request.Files, request.ReplyTo, request.Shared), HubStore.Json));

        hub.MapPatch("/chats/{id}/messages/{message}", (string id, string message, TextGiven given, Hub the, HttpContext context) =>
        {
            the.Edit(Signed(context, the).Account, id, message, given.Text);
            return Results.NoContent();
        });

        hub.MapDelete("/chats/{id}/messages/{message}", (string id, string message, Hub the, HttpContext context) =>
        {
            the.Remove(Signed(context, the).Account, id, message);
            return Results.NoContent();
        });

        hub.MapPost("/chats/{id}/messages/{message}/react", (string id, string message, EmojiGiven given, Hub the, HttpContext context) =>
        {
            the.React(Signed(context, the).Account, id, message, given.Emoji);
            return Results.NoContent();
        });

        hub.MapPost("/chats/{id}/messages/{message}/pin", (string id, string message, PinGiven given, Hub the, HttpContext context) =>
        {
            the.Pin(Signed(context, the).Account, id, message, given.Pinned);
            return Results.NoContent();
        });

        hub.MapPost("/chats/{id}/read", (string id, Hub the, HttpContext context) =>
        {
            the.Read(Signed(context, the).Account, id);
            return Results.NoContent();
        });

        hub.MapPost("/chats/{id}/typing", (string id, Hub the, HttpContext context) =>
        {
            the.Typing(Signed(context, the).Account, id);
            return Results.NoContent();
        });

        // ---- calls: the hub connects the two screens, and passes nothing else ----

        hub.MapPost("/calls", (CallGiven given, Hub the, HttpContext context) =>
            Results.Json(the.StartCall(Signed(context, the).Account, given.Chat, given.Screen), HubStore.Json));

        hub.MapPost("/calls/{id}/answer", (string id, ScreenGiven given, Hub the, HttpContext context) =>
            Results.Json(the.AnswerCall(Signed(context, the).Account, id, given.Screen), HubStore.Json));

        hub.MapPost("/calls/{id}/decline", (string id, Hub the, HttpContext context) =>
        {
            the.DeclineCall(Signed(context, the).Account, id);
            return Results.NoContent();
        });

        hub.MapPost("/calls/{id}/signal", async (string id, Hub the, HttpContext context) =>
        {
            var me = Signed(context, the).Account;
            // A signal is small. What is larger is not read to its end.
            const long room = Calls.SignalMost + 4096;
            if (context.Features.Get<IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } limit) limit.MaxRequestBodySize = room;
            if (context.Request.ContentLength > room) throw new HubProblem(413, "A signal can have up to 64 KB");
            SignalGiven? given;
            try
            {
                given = await context.Request.ReadFromJsonAsync<SignalGiven>(HubStore.Json, context.RequestAborted);
            }
            catch (Exception e) when (e is JsonException or BadHttpRequestException)
            {
                throw new HubProblem(e is BadHttpRequestException ? 413 : 400, e is BadHttpRequestException ? "A signal can have up to 64 KB" : "That is not a signal");
            }
            if (given is null) throw new HubProblem(400, "That is not a signal");
            the.SignalCall(me, id, given.Screen, given.Data);
            return Results.NoContent();
        });

        hub.MapPost("/calls/{id}/end", async (string id, Hub the, HttpContext context) =>
        {
            var me = Signed(context, the).Account;
            // Why it ends may be said or not: a window that closes says nothing.
            WhyGiven? given = null;
            if (context.Request.ContentLength > 0)
            {
                try
                {
                    given = await context.Request.ReadFromJsonAsync<WhyGiven>(HubStore.Json, context.RequestAborted);
                }
                catch (JsonException)
                {
                    // An ordinary end, then.
                }
            }
            the.EndCall(me, id, given?.Why);
            return Results.NoContent();
        });

        // ---- files ----

        hub.MapPost("/files", async (Hub the, HttpContext context) =>
        {
            var me = Signed(context, the).Account;
            if (context.Features.Get<IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } limit) limit.MaxRequestBodySize = Hub.FileMost + 4096;
            if (context.Request.ContentLength > Hub.FileMost) throw new HubProblem(413, "A file can have up to 50 MB");
            return Results.Json(await the.Keep(me, context.Request.Query["name"].ToString(), context.Request.Body, context.RequestAborted), HubStore.Json);
        });

        hub.MapGet("/files/{id}", (string id, Hub the, HttpContext context) =>
        {
            var (path, name) = the.OpenFile(Signed(context, the).Account, id);
            // What people send each other is shown, never run: no page made of it may do anything.
            context.Response.Headers.XContentTypeOptions = "nosniff";
            context.Response.Headers.ContentSecurityPolicy = "default-src 'none'; style-src 'unsafe-inline'; sandbox";
            return Results.File(path, Types.GetValueOrDefault(Path.GetExtension(name), "application/octet-stream"), name, enableRangeProcessing: true);
        });

        // ---- a new version of Branchy, passed on ----

        // The note says which version this hub's computer holds; whoever is signed in may ask.
        hub.MapGet("/release", (Hub the, HttpContext context) => Results.Json(the.Release(Signed(context, the).Account)));
        hub.MapPost("/release/ticket", (Hub the, HttpContext context) => Results.Json(new { ticket = the.ReleaseTicket(Signed(context, the).Account) }));
        // The package is fetched by Branchy's window, not by its page: it carries a ticket instead of the sign-in.
        hub.MapGet("/release/payload", (Hub the, HttpContext context) =>
            Results.File(the.ReleasePackage(context.Request.Headers["x-branchy-ticket"].ToString()), "application/zip"));

        // ---- what changes, as it changes ----

        hub.Map("/events", async (Hub the, HubEvents events, HttpContext context) =>
        {
            if (!context.WebSockets.IsWebSocketRequest) return Results.BadRequest();
            var (me, session) = Signed(context, the);
            // A screen gives itself a name, so what is meant for the one screen that is in a call reaches that one.
            var screen = context.Request.Query["screen"].ToString();
            if (!Calls.IsScreen(screen)) screen = "";
            using var socket = await context.WebSockets.AcceptWebSocketAsync();
            await events.Listen(socket, me.Id, session.Id, screen, () => the.Presence(me.Id), last => the.ScreenLeft(me.Id, screen, last), context.RequestAborted);
            return Results.Empty;
        });
    }
}
