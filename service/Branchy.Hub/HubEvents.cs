using System.Collections.Concurrent;
using System.Net.WebSockets;
using System.Text.Json;
using System.Threading.Channels;

namespace Branchy.Hub;

/// <summary>The screens that are connected right now, and what is said to them.</summary>
public sealed class HubEvents
{
    /// <summary>What may wait for one screen. A screen that takes nothing is let go, and asks for everything again when it is back.</summary>
    private const int WaitingMost = 2000;
    /// <summary>The screens one sign-in may have connected at once.</summary>
    private const int ScreensMost = 8;
    private static readonly TimeSpan SendPatience = TimeSpan.FromSeconds(20);

    private sealed class Listener(string account, string session, string screen)
    {
        public string Account { get; } = account;
        public string Session { get; } = session;
        /// <summary>The name the screen gave itself; "" for one that gave none.</summary>
        public string Screen { get; } = screen;
        public Channel<byte[]> Out { get; } = Channel.CreateBounded<byte[]>(new BoundedChannelOptions(WaitingMost) { SingleReader = true });
        public CancellationTokenSource Gone { get; } = new();
        /// <summary>Its sign-in ended: it is told so and then let go; nothing more is for it.</summary>
        public volatile bool Ending;
    }

    private readonly ConcurrentDictionary<Guid, Listener> listeners = new();

    public bool Online(string account) => listeners.Values.Any(l => l.Account == account);

    /// <summary>Whether one screen of a person is connected: the one that gave itself this name.</summary>
    public bool Here(string account, string screen) => screen.Length > 0 && listeners.Values.Any(l => l.Account == account && l.Screen == screen);

    /// <summary>The screens that are connected with one sign-in.</summary>
    public List<string> ScreensOf(string session) => [.. listeners.Values.Where(l => l.Session == session && l.Screen.Length > 0).Select(l => l.Screen)];

    public void Send(string account, object change)
    {
        byte[]? bytes = null;
        foreach (var listener in listeners.Values)
            if (listener.Account == account && !listener.Ending && !listener.Out.Writer.TryWrite(bytes ??= JsonSerializer.SerializeToUtf8Bytes(change, HubStore.Json)))
                Drop(listener);
    }

    /// <summary>Says something to one screen of a person only: what is meant for the screen that is in a call.</summary>
    public void SendTo(string account, string screen, object change)
    {
        if (screen.Length == 0) return;
        byte[]? bytes = null;
        foreach (var listener in listeners.Values)
            if (listener.Account == account && listener.Screen == screen && !listener.Ending && !listener.Out.Writer.TryWrite(bytes ??= JsonSerializer.SerializeToUtf8Bytes(change, HubStore.Json)))
                Drop(listener);
    }

    /// <summary>A screen that does not take what it is sent: nothing more is kept for it.</summary>
    private static void Drop(Listener listener)
    {
        listener.Out.Writer.TryComplete();
        try
        {
            listener.Gone.Cancel();
        }
        catch (ObjectDisposedException)
        {
            // It left in this very moment.
        }
    }

    /// <summary>Tells the screens of one sign-in that it ended, and lets them go.</summary>
    public void End(string session)
    {
        var bytes = JsonSerializer.SerializeToUtf8Bytes(new { type = "signedOut" }, HubStore.Json);
        foreach (var listener in listeners.Values)
            if (listener.Session == session)
            {
                listener.Ending = true;
                listener.Out.Writer.TryWrite(bytes);
                listener.Out.Writer.TryComplete();
            }
    }

    /// <summary>
    /// Keeps a screen connected until it leaves. `arrived` runs when it is the person's first screen;
    /// `left` runs when it went, and is told whether it was their last.
    /// </summary>
    public async Task Listen(WebSocket socket, string account, string session, string screen, Action arrived, Action<bool> left, CancellationToken stop)
    {
        if (listeners.Values.Count(l => l.Session == session) >= ScreensMost)
        {
            await socket.CloseAsync(WebSocketCloseStatus.PolicyViolation, "Too many screens", stop);
            return;
        }
        var id = Guid.NewGuid();
        var listener = new Listener(account, session, screen);
        var first = !Online(account);
        listeners[id] = listener;
        if (first) arrived();
        using var ended = CancellationTokenSource.CreateLinkedTokenSource(stop, listener.Gone.Token);
        try
        {
            var writing = Task.Run(async () =>
            {
                await foreach (var bytes in listener.Out.Reader.ReadAllAsync(ended.Token))
                {
                    // A screen that stopped taking is not waited for without end.
                    using var patience = CancellationTokenSource.CreateLinkedTokenSource(ended.Token);
                    patience.CancelAfter(SendPatience);
                    await socket.SendAsync(bytes, WebSocketMessageType.Text, true, patience.Token);
                }
                // Its sign-in ended.
                if (socket.State == WebSocketState.Open) await socket.CloseAsync(WebSocketCloseStatus.NormalClosure, "", ended.Token);
            }, ended.Token);
            var reading = Task.Run(async () =>
            {
                var buffer = new byte[1024];
                while (socket.State == WebSocketState.Open)
                    if ((await socket.ReceiveAsync(buffer, ended.Token)).MessageType == WebSocketMessageType.Close) break;
            }, ended.Token);
            await Task.WhenAny(writing, reading);
        }
        catch (Exception e) when (e is OperationCanceledException or WebSocketException or IOException)
        {
            // It left.
        }
        finally
        {
            ended.Cancel();
            listeners.TryRemove(id, out _);
            listener.Out.Writer.TryComplete();
            listener.Gone.Dispose();
            left(!Online(account));
        }
    }
}
