using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text.Json;

namespace Branchy.Desktop;

/// <summary>
/// The service program behind the window. It is its own program now, so agents can go on working
/// while the window is closed, and so the same program can later run on another machine. The window
/// starts it when none is running for its data folder, and finds it again when one is.
/// </summary>
internal sealed class ServiceProcess
{
    public required string Url { get; init; }
    public required string Token { get; init; }

    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(3) };

    private sealed record Announced(string Url, int Pid, string Build);

    /// <summary>The running service of this data folder if it is this version's, else a newly started one.</summary>
    public static async Task<ServiceProcess> Connect(string data, string origin, bool dev, string build)
    {
        var announce = Path.Combine(data, "service.json");
        var keyFile = Path.Combine(data, "service.key");

        if (File.Exists(announce) && File.Exists(keyFile))
        {
            try
            {
                var known = JsonSerializer.Deserialize<Announced>(File.ReadAllText(announce), new JsonSerializerOptions(JsonSerializerDefaults.Web));
                var key = File.ReadAllText(keyFile).Trim();
                if (known is not null && await Health(known.Url, key) is { } running)
                {
                    if (running == build) return new ServiceProcess { Url = known.Url, Token = key };
                    // An older version is still running: it makes room for this one.
                    App.Log($"Service {running} is running; this is {build}. Asking it to stop.");
                    await Post(known.Url + "/api/shutdown", key);
                    await Task.Delay(1200);
                }
            }
            catch (Exception e) when (e is IOException or JsonException or UnauthorizedAccessException)
            {
                App.Log("Could not read the running service's note: " + e.Message);
            }
        }

        var program = Path.Combine(AppContext.BaseDirectory, "server", "Branchy.Server.exe");
        if (!File.Exists(program)) throw new FileNotFoundException("Branchy's service program is missing. Expected it at " + program);
        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(24));
        Directory.CreateDirectory(data);
        File.WriteAllText(keyFile, token);
        if (File.Exists(announce)) File.Delete(announce);

        var start = new ProcessStartInfo(program)
        {
            // Its own folder, never the one the window was started from.
            WorkingDirectory = Path.GetDirectoryName(program)!,
            UseShellExecute = false,
            CreateNoWindow = true,
        };
        foreach (var argument in new[] { "--url", "http://127.0.0.1:0", "--origin", origin, "--data", data, "--announce", announce }) start.ArgumentList.Add(argument);
        if (dev) start.ArgumentList.Add("--dev");
        // The secret travels in the environment, where other programs cannot read it off a command line.
        start.Environment["BRANCHY_TOKEN"] = token;
        using var process = Process.Start(start) ?? throw new InvalidOperationException("Branchy's service program did not start.");

        for (var i = 0; i < 150; i++)
        {
            if (File.Exists(announce))
            {
                try
                {
                    var made = JsonSerializer.Deserialize<Announced>(File.ReadAllText(announce), new JsonSerializerOptions(JsonSerializerDefaults.Web));
                    if (made is not null && await Health(made.Url, token) is not null) return new ServiceProcess { Url = made.Url, Token = token };
                }
                catch (Exception e) when (e is IOException or JsonException) { }
            }
            if (process.HasExited) throw new InvalidOperationException("Branchy's service program stopped as soon as it started (code " + process.ExitCode + ").");
            await Task.Delay(100);
        }
        throw new TimeoutException("Branchy's service program did not come up within fifteen seconds.");
    }

    /// <summary>The build the service at this address says it is, or null when nothing answers there.</summary>
    private static async Task<string?> Health(string url, string token)
    {
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, url + "/api/health");
            request.Headers.Add("x-branchy-token", token);
            using var response = await Http.SendAsync(request);
            if (!response.IsSuccessStatusCode) return null;
            using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            return document.RootElement.TryGetProperty("build", out var build) ? build.GetString() ?? "" : "";
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException)
        {
            return null;
        }
    }

    private static async Task Post(string url, string token)
    {
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, url);
            request.Headers.Add("x-branchy-token", token);
            using var response = await Http.SendAsync(request);
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException) { }
    }

    /// <summary>
    /// What closing the window does, as he chose in Settings ("Closing the window"): true, Branchy
    /// goes on beside the clock; false, it ends. Null when the service does not answer.
    /// </summary>
    public async Task<bool?> KeepsRunning()
    {
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, Url + "/api/state");
            request.Headers.Add("x-branchy-token", Token);
            using var response = await Http.SendAsync(request);
            if (!response.IsSuccessStatusCode) return null;
            using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            return !(document.RootElement.TryGetProperty("settings", out var settings) && settings.TryGetProperty("keepWorking", out var value) && value.ValueKind == JsonValueKind.False);
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException)
        {
            App.Log("Could not ask the service whether to go on: " + e.Message);
            return null;
        }
    }

    /// <summary>How many turns of agents run this moment, or null when the service does not say (it does not answer, or it is a version from before it did).</summary>
    public async Task<int?> Working()
    {
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, Url + "/api/health");
            request.Headers.Add("x-branchy-token", Token);
            using var response = await Http.SendAsync(request);
            if (!response.IsSuccessStatusCode) return null;
            using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            return document.RootElement.TryGetProperty("working", out var working) && working.TryGetInt32(out var count) ? count : null;
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException)
        {
            return null;
        }
    }

    /// <summary>Ends the service, and with it every agent and schedule of this Branchy.</summary>
    public Task Stop() => Post(Url + "/api/shutdown", Token);
}
