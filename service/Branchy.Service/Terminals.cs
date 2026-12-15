using System.Collections.Concurrent;
using System.Net.WebSockets;
using System.Runtime.Versioning;
using System.Text;
using System.Text.Json;

namespace Branchy.Service;

/// <summary>What the screens send to open a terminal.</summary>
/// <param name="Run">claude, codex, gemini, opencode or shell.</param>
/// <param name="Folder">A folder inside WSL, written from the home folder (~/Projects/x) or from the root.</param>
/// <param name="Tag">Free text the screens use to find their terminals again; Branchy passes the conversation.</param>
/// <param name="Home">The settings folder of a separate sign-in; null for the one this computer already has.</param>
/// <param name="Session">The tool's own id of a conversation to continue in this terminal.</param>
/// <param name="SignIn">Run the tool's sign-in instead of the tool itself.</param>
public sealed record StartTerminal(string Run, string Folder, string? Tag, int Columns, int Rows, string? Home = null, string? Session = null, bool SignIn = false);

public sealed record TerminalInfo(string Id, string Run, string Folder, string? Tag, bool Running, int? ExitCode);

/// <summary>Every open terminal. They keep running while no screen is looking at them.</summary>
[SupportedOSPlatform("windows")]
public sealed class TerminalManager(WslHost wsl) : IDisposable
{
    private readonly ConcurrentDictionary<string, TerminalSession> _sessions = new();

    public IEnumerable<TerminalInfo> List() => _sessions.Values.OrderBy(s => s.Started).Select(s => s.Info);

    public TerminalSession? Get(string id) => _sessions.GetValueOrDefault(id);

    public TerminalInfo Start(StartTerminal request)
    {
        var shell = request.Run == "shell";
        if (!shell && !WslHost.Tools.Contains(request.Run))
            throw new ArgumentException("Unknown program: " + request.Run);
        var folder = new ConversationFolder(wsl, request.Folder).Ensure();

        // The folder is checked above, the program comes from the list and the other words are
        // checked by the helper, so nothing typed by anyone reaches this command line unchecked.
        var command = shell
            ? $"wsl.exe -d {wsl.Distro} --cd \"{folder}\""
            : request.SignIn
                ? wsl.CommandLine(folder, "login", request.Run, wsl.Word(request.Home))
                : wsl.CommandLine(folder, "open", request.Run, wsl.Word(request.Home), WslHost.Session(request.Session));
        var terminal = PseudoTerminal.Start(command, null, request.Columns, request.Rows);
        var session = new TerminalSession(Guid.NewGuid().ToString("n")[..12], request.Run, request.Folder, request.Tag, terminal);
        _sessions[session.Id] = session;
        return session.Info;
    }

    public bool Close(string id)
    {
        if (!_sessions.TryRemove(id, out var session)) return false;
        session.Dispose();
        return true;
    }

    public void Dispose()
    {
        foreach (var id in _sessions.Keys) Close(id);
    }

}

/// <summary>One terminal: the program, what it has printed so far, and the screens watching it.</summary>
[SupportedOSPlatform("windows")]
public sealed class TerminalSession : IDisposable
{
    private const int KeptBytes = 256 * 1024;

    private readonly PseudoTerminal _terminal;
    private readonly object _lock = new();
    private readonly List<byte[]> _history = [];
    private int _historyBytes;
    private readonly List<Viewer> _viewers = [];
    private int? _exitCode;

    public string Id { get; }
    public string Run { get; }
    public string Folder { get; }
    public string? Tag { get; }
    public DateTime Started { get; } = DateTime.UtcNow;
    public TerminalInfo Info => new(Id, Run, Folder, Tag, _exitCode is null, _exitCode);

    public TerminalSession(string id, string run, string folder, string? tag, PseudoTerminal terminal)
    {
        Id = id;
        Run = run;
        Folder = folder;
        Tag = tag;
        _terminal = terminal;
        _ = Task.Run(Pump);
        _ = Task.Run(WatchExit);
    }

    /// <summary>Copies what the program prints to the history and to every screen watching.</summary>
    private async Task Pump()
    {
        var buffer = new byte[8192];
        try
        {
            while (true)
            {
                var read = await _terminal.Output.ReadAsync(buffer);
                if (read <= 0) break;
                var chunk = buffer[..read];
                Viewer[] viewers;
                lock (_lock)
                {
                    _history.Add(chunk);
                    _historyBytes += chunk.Length;
                    while (_historyBytes > KeptBytes && _history.Count > 1)
                    {
                        _historyBytes -= _history[0].Length;
                        _history.RemoveAt(0);
                    }
                    viewers = [.. _viewers];
                }
                foreach (var viewer in viewers) await viewer.Send(chunk, WebSocketMessageType.Binary);
            }
        }
        catch (Exception e) when (e is IOException or ObjectDisposedException or OperationCanceledException)
        {
            // The terminal was closed.
        }
    }

    private async Task WatchExit()
    {
        var code = await _terminal.WaitForExitAsync();
        Viewer[] viewers;
        lock (_lock)
        {
            _exitCode = code;
            viewers = [.. _viewers];
        }
        var note = JsonSerializer.SerializeToUtf8Bytes(new { type = "exit", code });
        foreach (var viewer in viewers) await viewer.Send(note, WebSocketMessageType.Text);
    }

    /// <summary>Connects one screen: it first gets what was printed so far, then everything new, and can type.</summary>
    public async Task Attach(WebSocket socket, CancellationToken stop)
    {
        var viewer = new Viewer(socket);
        byte[] past;
        // The viewer's gate is held while the history goes out, so new output queues up behind it.
        await viewer.Gate.WaitAsync(stop);
        try
        {
            lock (_lock)
            {
                past = [.. _history.SelectMany(c => c)];
                _viewers.Add(viewer);
            }
            if (past.Length > 0) await socket.SendAsync(past, WebSocketMessageType.Binary, true, stop);
            if (_exitCode is { } code)
                await socket.SendAsync(JsonSerializer.SerializeToUtf8Bytes(new { type = "exit", code }), WebSocketMessageType.Text, true, stop);
        }
        finally
        {
            viewer.Gate.Release();
        }

        try
        {
            var buffer = new byte[16 * 1024];
            using var message = new MemoryStream();
            while (socket.State == WebSocketState.Open)
            {
                var received = await socket.ReceiveAsync(buffer, stop);
                if (received.MessageType == WebSocketMessageType.Close) break;
                message.Write(buffer, 0, received.Count);
                if (!received.EndOfMessage) continue;
                if (received.MessageType == WebSocketMessageType.Text) Handle(message.ToArray());
                message.SetLength(0);
            }
        }
        catch (Exception e) when (e is WebSocketException or OperationCanceledException or IOException)
        {
            // The screen went away.
        }
        finally
        {
            lock (_lock) _viewers.Remove(viewer);
        }
    }

    private void Handle(byte[] json)
    {
        try
        {
            using var document = JsonDocument.Parse(json);
            var root = document.RootElement;
            switch (root.GetProperty("type").GetString())
            {
                case "input":
                    var bytes = Encoding.UTF8.GetBytes(root.GetProperty("data").GetString() ?? "");
                    lock (_terminal.Input)
                    {
                        _terminal.Input.Write(bytes);
                        _terminal.Input.Flush();
                    }
                    break;
                case "resize":
                    _terminal.Resize(root.GetProperty("columns").GetInt32(), root.GetProperty("rows").GetInt32());
                    break;
            }
        }
        catch (Exception e) when (e is JsonException or KeyNotFoundException or InvalidOperationException or IOException or ObjectDisposedException)
        {
            // A malformed message, or the program has already ended. Nothing to do.
        }
    }

    public void Dispose() => _terminal.Dispose();

    /// <summary>One connected screen. Sends are queued so two never overlap on the same socket.</summary>
    private sealed class Viewer(WebSocket socket)
    {
        public SemaphoreSlim Gate { get; } = new(1, 1);

        public async Task Send(byte[] data, WebSocketMessageType type)
        {
            await Gate.WaitAsync();
            try
            {
                if (socket.State == WebSocketState.Open) await socket.SendAsync(data, type, true, CancellationToken.None);
            }
            catch (Exception e) when (e is WebSocketException or ObjectDisposedException or IOException)
            {
                // The screen went away; Attach removes it.
            }
            finally
            {
                Gate.Release();
            }
        }
    }
}
