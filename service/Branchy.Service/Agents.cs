using System.Diagnostics;
using System.Runtime.Versioning;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Features;

namespace Branchy.Service;

/// <summary>One account as the screens know it. Home is null for the sign-in this computer already has.</summary>
public sealed record AccountRef(string Id, string Tool, string? Home);

public sealed record CheckAgents(AccountRef[] Accounts);

public sealed record ToolStatus(string Tool, bool Installed, string? Version);

/// <param name="SignedIn">Null when Branchy has no way to tell for this tool.</param>
/// <param name="Who">A mark that is the same for the same account wherever it is signed in; empty when not known.</param>
public sealed record AccountStatus(string Id, bool? SignedIn, string? Plan, string Who = "");

public sealed record AgentsStatus(ToolStatus[] Tools, AccountStatus[] Accounts);

/// <summary>Asks the agent tools things without a terminal: whether they are signed in, and for answers.</summary>
[SupportedOSPlatform("windows")]
public sealed partial class AgentRunner(WslHost wsl)
{
    public async Task<AgentsStatus> Check(CheckAgents request, CancellationToken stop)
    {
        var specs = new List<string> { "check" };
        foreach (var account in request.Accounts ?? [])
        {
            if (!PlainId().IsMatch(account.Id) || !WslHost.Tools.Contains(account.Tool))
                throw new ArgumentException("Unknown account.");
            specs.Add($"{account.Id}:{account.Tool}:{wsl.Word(account.Home)}");
        }

        using var process = wsl.Start(wsl.LinuxPath("~"), [.. specs]);
        process.StandardInput.Close();
        _ = process.StandardError.ReadToEndAsync(stop);
        var output = await process.StandardOutput.ReadToEndAsync(stop);
        await process.WaitForExitAsync(stop);

        var tools = new List<ToolStatus>();
        var accounts = new List<AccountStatus>();
        var who = new Dictionary<string, string>();
        foreach (var line in output.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            var parts = line.Split(' ', 4);
            if (parts.Length < 3) continue;
            var rest = parts.Length > 3 && parts[3].Length > 0 ? parts[3] : null;
            if (parts[0] == "tool") tools.Add(new ToolStatus(parts[1], parts[2] == "1", rest));
            if (parts[0] == "acct") accounts.Add(new AccountStatus(parts[1], parts[2] == "?" ? null : parts[2] == "1", rest));
            if (parts[0] == "who" && PlainId().IsMatch(parts[2])) who[parts[1]] = parts[2];
        }
        accounts = [.. accounts.Select(a => who.TryGetValue(a.Id, out var mark) ? a with { Who = mark } : a)];
        if (tools.Count == 0) throw new InvalidOperationException("WSL did not answer when asked about the agent tools.");
        return new AgentsStatus([.. tools.OrderBy(t => Array.IndexOf(WslHost.Tools, t.Tool))], [.. accounts]);
    }

    [GeneratedRegex(@"^[A-Za-z0-9]{1,40}$")]
    private static partial Regex PlainId();
}
