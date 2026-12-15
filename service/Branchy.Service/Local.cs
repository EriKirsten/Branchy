using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using System.Threading.Channels;

namespace Branchy.Service;

/// <summary>
/// A model on this computer as a tool. It keeps no record of a conversation, so it is given what was
/// said so far with every turn; it opens no files, so nothing is written into its folder for it.
/// </summary>
public sealed class LocalModel : AgentTool
{
    /// <summary>How long an answer may take is said with each question.</summary>
    private static readonly HttpClient Long = new() { Timeout = Timeout.InfiniteTimeSpan };

    public override string Id => Catalogue.Local.Tool;

    public override bool ReadsFiles => false;

    public override IAgentRun Start(TurnStart start, ToolSeat seat) => new LocalRun(start, start.Told.Messages());

    public override async Task<string> Once(WslHost wsl, string home, string modelId, string question, TimeSpan most)
    {
        // A model that thinks is asked not to; one that cannot be told so is asked plainly.
        using var time = new CancellationTokenSource(most);
        foreach (var plain in new[] { false, true })
        {
            var messages = new[] { new { role = "user", content = question } };
            var body = plain ? JsonSerializer.Serialize(new { model = modelId, stream = false, messages }) : JsonSerializer.Serialize(new { model = modelId, stream = false, think = false, messages });
            using var answer = await Long.PostAsync("http://127.0.0.1:11434/api/chat", new StringContent(body, Encoding.UTF8, "application/json"), time.Token);
            if (!answer.IsSuccessStatusCode) continue;
            using var said = JsonDocument.Parse(await answer.Content.ReadAsStringAsync(time.Token));
            return said.RootElement.TryGetProperty("message", out var message) && message.TryGetProperty("content", out var content) ? content.GetString() ?? "" : "";
        }
        return "";
    }
}

/// <summary>
/// A model on this computer, asked through the program that runs it (Ollama). It answers in words:
/// it reads no files and runs no commands. What it prints is turned into the same lines Claude Code
/// prints, so the rest of Branchy reads it like any other agent.
/// </summary>
public sealed class LocalRun(TurnStart start, IReadOnlyList<(string Role, string Text)> said) : IAgentRun
{
    private static readonly HttpClient Http = new() { Timeout = Timeout.InfiniteTimeSpan };

    private readonly Channel<string> _lines = Channel.CreateUnbounded<string>();
    private readonly CancellationTokenSource _stop = new();
    private string _errors = "";

    public bool TakesMessages => false;
    public string Errors => _errors;
    public Task Say(string text, string id = "") => Task.CompletedTask;
    public Task Unsay(string id) => Task.CompletedTask;
    public Task Answer(string request, bool allow, JsonElement input) => Task.CompletedTask;
    public void Done() { }
    public void CloseInput() { }

    public Task Interrupt()
    {
        _stop.Cancel();
        return Task.CompletedTask;
    }

    public async IAsyncEnumerable<string> Lines([EnumeratorCancellation] CancellationToken stop)
    {
        _ = Task.Run(Play, CancellationToken.None);
        await foreach (var line in _lines.Reader.ReadAllAsync(stop)) yield return line;
    }

    private void Emit(object line) => _lines.Writer.TryWrite(JsonSerializer.Serialize(line));

    private void Block(string type) => Emit(new { type = "stream_event", @event = new { type = "content_block_start", index = 0, content_block = new { type } } });

    private async Task Play()
    {
        var stop = _stop.Token;
        try
        {
            var body = JsonSerializer.Serialize(new { model = start.ModelId, stream = true, messages = said.Select(m => new { role = m.Role, content = m.Text }) });
            using var ask = new HttpRequestMessage(HttpMethod.Post, "http://127.0.0.1:11434/api/chat") { Content = new StringContent(body, Encoding.UTF8, "application/json") };
            using var answer = await Http.SendAsync(ask, HttpCompletionOption.ResponseHeadersRead, stop);
            if (!answer.IsSuccessStatusCode)
            {
                var why = await answer.Content.ReadAsStringAsync(stop);
                Emit(new { type = "result", subtype = "error_during_execution", is_error = true, result = why.Length > 0 && why.Length < 400 ? why : "The program that runs models here refused (" + (int)answer.StatusCode + ")." });
                return;
            }
            using var reader = new StreamReader(await answer.Content.ReadAsStreamAsync(stop));
            var writing = false;
            var thinking = false;
            while (await reader.ReadLineAsync(stop) is { } line)
            {
                if (line.Length == 0) continue;
                using var step = JsonDocument.Parse(line);
                var root = step.RootElement;
                if (root.TryGetProperty("error", out var bad))
                {
                    Emit(new { type = "result", subtype = "error_during_execution", is_error = true, result = bad.GetString() ?? "It did not answer." });
                    return;
                }
                if (root.TryGetProperty("message", out var message))
                {
                    if (!writing && !thinking && message.TryGetProperty("thinking", out var thought) && thought.GetString() is { Length: > 0 })
                    {
                        thinking = true;
                        Block("thinking");
                    }
                    if (message.TryGetProperty("content", out var content) && content.GetString() is { Length: > 0 } text)
                    {
                        if (!writing)
                        {
                            writing = true;
                            Emit(new { type = "stream_event", @event = new { type = "message_start" } });
                            Block("text");
                        }
                        Emit(new { type = "stream_event", @event = new { type = "content_block_delta", index = 0, delta = new { type = "text_delta", text } } });
                    }
                }
                if (root.TryGetProperty("done", out var done) && done.ValueKind == JsonValueKind.True) break;
            }
            Emit(new { type = "result", subtype = "success", is_error = false, result = "" });
        }
        catch (OperationCanceledException)
        {
            // He pressed Stop.
        }
        catch (Exception e) when (e is HttpRequestException or IOException or JsonException or InvalidOperationException)
        {
            _errors = "The program that runs models on this computer does not answer. Is Ollama running?";
        }
        finally
        {
            _lines.Writer.TryComplete();
        }
    }

    public ValueTask DisposeAsync()
    {
        _stop.Cancel();
        _lines.Writer.TryComplete();
        return ValueTask.CompletedTask;
    }
}
