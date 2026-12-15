using System.Collections.Concurrent;
using System.Net.WebSockets;
using System.Text.Json;

namespace Branchy.Service;

/// <summary>Tells every open screen what changed, the moment it changes: a working agent, a new item, a setting.</summary>
public sealed class Events
{
    private readonly ConcurrentDictionary<Guid, Listener> _listeners = new();

    public void Send(object message)
    {
        var bytes = JsonSerializer.SerializeToUtf8Bytes(message, Store.Json);
        foreach (var listener in _listeners.Values) _ = listener.Send(bytes);
    }

    /// <summary>One screen listening. Returns when it goes away.</summary>
    public async Task Listen(WebSocket socket, CancellationToken stop)
    {
        var id = Guid.NewGuid();
        var listener = new Listener(socket);
        _listeners[id] = listener;
        try
        {
            var buffer = new byte[1024];
            while (socket.State == WebSocketState.Open)
            {
                var received = await socket.ReceiveAsync(buffer, stop);
                if (received.MessageType == WebSocketMessageType.Close) break;
            }
        }
        catch (Exception e) when (e is WebSocketException or OperationCanceledException or IOException)
        {
            // The screen went away.
        }
        finally
        {
            _listeners.TryRemove(id, out _);
        }
    }

    private sealed class Listener(WebSocket socket)
    {
        private readonly SemaphoreSlim _gate = new(1, 1);

        public async Task Send(byte[] data)
        {
            await _gate.WaitAsync();
            try
            {
                if (socket.State == WebSocketState.Open) await socket.SendAsync(data, WebSocketMessageType.Text, true, CancellationToken.None);
            }
            catch (Exception e) when (e is WebSocketException or ObjectDisposedException or IOException)
            {
                // Listen removes it.
            }
            finally
            {
                _gate.Release();
            }
        }
    }
}
