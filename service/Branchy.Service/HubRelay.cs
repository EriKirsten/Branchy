using System.Net.WebSockets;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Features;

namespace Branchy.Service;

/// <summary>
/// The way to a hub on another machine. The screens talk only to the node on this computer; the node
/// passes what is for the hub on, and what the hub says back. So the screens never open a line to
/// another machine themselves, which the window would refuse for a plain http address.
/// </summary>
internal static class HubRelay
{
    private static readonly HttpClient Http = new(new SocketsHttpHandler { AllowAutoRedirect = false, PooledConnectionLifetime = TimeSpan.FromMinutes(5), ConnectTimeout = TimeSpan.FromSeconds(4) }) { Timeout = TimeSpan.FromMinutes(15) };

    private static readonly HttpMessageInvoker Streams = new(new SocketsHttpHandler { AllowAutoRedirect = false, PooledConnectionLifetime = TimeSpan.FromMinutes(5), ConnectTimeout = TimeSpan.FromSeconds(4) });

    private static readonly string[] Back = ["Content-Type", "Content-Disposition", "Content-Length", "Content-Range", "Accept-Ranges", "X-Content-Type-Options", "Content-Security-Policy", "Cache-Control"];

    /// <summary>
    /// The address on the hub a request is for. Which hub comes in a header (x-branchy-hub) or, where no
    /// header can be set, in the address (hub=); the sign-in's secret then comes as `as`.
    /// </summary>
    private static Uri? Target(HttpContext context, string rest, bool socket)
    {
        var request = context.Request;
        var hub = request.Headers["x-branchy-hub"].ToString();
        if (hub.Length == 0) hub = request.Query["hub"].ToString();
        if (!Uri.TryCreate(hub, UriKind.Absolute, out var found) || found.Scheme is not ("http" or "https") || found.AbsolutePath != "/" || found.Query.Length > 0) return null;
        var query = QueryString.Empty;
        foreach (var (name, value) in request.Query)
        {
            if (name is "token" or "hub") continue;
            query = query.Add(name == "as" ? "token" : name, value.ToString());
        }
        var path = "/hub/" + string.Join('/', rest.Split('/', StringSplitOptions.RemoveEmptyEntries).Select(Uri.EscapeDataString));
        var scheme = socket ? (found.Scheme == "https" ? "wss" : "ws") : found.Scheme;
        return new Uri(scheme + "://" + found.Authority + path + query);
    }

    private static async Task Problem(HttpContext context, int status, string words)
    {
        context.Response.StatusCode = status;
        await context.Response.WriteAsJsonAsync(new { error = words });
    }

    public static async Task Forward(HttpContext context, string rest)
    {
        if (context.WebSockets.IsWebSocketRequest)
        {
            await Listen(context, rest);
            return;
        }
        var target = Target(context, rest, false);
        if (target is null)
        {
            await Problem(context, 400, "That is not the address of a hub");
            return;
        }
        var request = context.Request;
        // A file on its way to the hub may be larger than what the node takes for itself.
        if (context.Features.Get<IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } limit) limit.MaxRequestBodySize = null;
        using var message = new HttpRequestMessage(new HttpMethod(request.Method), target);
        if (request.ContentLength > 0 || request.Headers.TransferEncoding.Count > 0)
        {
            message.Content = new StreamContent(request.Body);
            if (request.ContentType is { } type) message.Content.Headers.TryAddWithoutValidation("Content-Type", type);
            if (request.ContentLength is { } length) message.Content.Headers.ContentLength = length;
        }
        foreach (var name in new[] { "Authorization", "Range" })
            if (request.Headers[name].ToString() is { Length: > 0 } value) message.Headers.TryAddWithoutValidation(name, value);
        try
        {
            using var answer = await Http.SendAsync(message, HttpCompletionOption.ResponseHeadersRead, context.RequestAborted);
            context.Response.StatusCode = (int)answer.StatusCode;
            foreach (var name in Back)
            {
                if (answer.Content.Headers.TryGetValues(name, out var values) || answer.Headers.TryGetValues(name, out values))
                    context.Response.Headers[name] = values.ToArray();
            }
            await answer.Content.CopyToAsync(context.Response.Body, context.RequestAborted);
        }
        catch (Exception e) when (e is HttpRequestException or IOException || (e is OperationCanceledException && !context.RequestAborted.IsCancellationRequested))
        {
            if (!context.Response.HasStarted) await Problem(context, 502, "The hub cannot be reached");
        }
    }

    /// <summary>The stream of what changes on the hub, passed on as it comes.</summary>
    private static async Task Listen(HttpContext context, string rest)
    {
        var target = Target(context, rest, true);
        if (target is null)
        {
            context.Response.StatusCode = StatusCodes.Status400BadRequest;
            return;
        }
        using var far = new ClientWebSocket();
        try
        {
            using var patience = CancellationTokenSource.CreateLinkedTokenSource(context.RequestAborted);
            patience.CancelAfter(TimeSpan.FromSeconds(15));
            // As with everything else that is passed on: a hub cannot send the node on to another address.
            await far.ConnectAsync(target, Streams, patience.Token);
        }
        catch (Exception e) when (e is WebSocketException or OperationCanceledException or IOException)
        {
            context.Response.StatusCode = StatusCodes.Status502BadGateway;
            return;
        }
        using var near = await context.WebSockets.AcceptWebSocketAsync();
        using var ended = CancellationTokenSource.CreateLinkedTokenSource(context.RequestAborted);
        try
        {
            await Task.WhenAny(Pump(far, near, ended.Token), Pump(near, far, ended.Token));
        }
        finally
        {
            ended.Cancel();
        }
    }

    private static async Task Pump(WebSocket from, WebSocket to, CancellationToken stop)
    {
        var buffer = new byte[16 * 1024];
        try
        {
            while (from.State == WebSocketState.Open && to.State == WebSocketState.Open)
            {
                var got = await from.ReceiveAsync(buffer.AsMemory(), stop);
                if (got.MessageType == WebSocketMessageType.Close)
                {
                    if (to.State == WebSocketState.Open) await to.CloseAsync(WebSocketCloseStatus.NormalClosure, "", stop);
                    return;
                }
                await to.SendAsync(buffer.AsMemory(0, got.Count), got.MessageType, got.EndOfMessage, stop);
            }
        }
        catch (Exception e) when (e is WebSocketException or OperationCanceledException or IOException)
        {
            // One side left; the other is let go by the caller.
        }
    }
}
