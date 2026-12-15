using System.Runtime.Versioning;
using System.Text.RegularExpressions;

namespace Branchy.Service;

/// <summary>
/// A conversation gets its name from the agent: once it has answered the first time, the same tool is
/// asked once more, apart from the conversation, for a few words that say what it is about. The tool
/// keeps no record of that question. How a tool is asked is the tool's own (Tools.cs, `Once` and `Name`);
/// here is what it is asked, and what is made of its words.
/// </summary>
internal static partial class Naming
{
    private static string Cut(string text, int most)
    {
        var clean = text.Trim();
        return clean.Length > most ? clean[..most] + "…" : clean;
    }

    public static string Question(string asked, string answered) =>
        "Give this conversation a short name of two to five words, in the language the owner writes in. " +
        "Answer with the name only: no quotes, no full stop, nothing else.\n\n" +
        "The owner wrote:\n" + Cut(asked, 800) + "\n\nThe agent answered:\n" + Cut(answered, 800);

    /// <summary>
    /// One question to a tool inside WSL, through the helper script (`name`): the question goes onto its
    /// input, what it said comes back as plain text. Empty when it took longer than it was given.
    /// </summary>
    [SupportedOSPlatform("windows")]
    public static async Task<string> FromHelper(WslHost wsl, string tool, string home, string modelId, string question, TimeSpan most)
    {
        // Not in his project: the question is asked from a folder of Branchy's own.
        var folder = wsl.LinuxPath("~/.branchy/run");
        wsl.EnsureFolder(folder);
        using var process = wsl.Start(folder, "name", tool, wsl.Word(home), modelId.Length > 0 ? modelId : "-");
        _ = process.StandardError.ReadToEndAsync();
        await process.StandardInput.WriteAsync(question);
        process.StandardInput.Close();
        using var limit = new CancellationTokenSource(most);
        try
        {
            var text = await process.StandardOutput.ReadToEndAsync(limit.Token);
            await process.WaitForExitAsync(limit.Token);
            return text;
        }
        catch (OperationCanceledException)
        {
            try { if (!process.HasExited) process.Kill(entireProcessTree: true); }
            catch (Exception e) when (e is InvalidOperationException or System.ComponentModel.Win32Exception) { }
            return "";
        }
    }

    /// <summary>One line, without quotes or marks around it, short enough for the left side. Empty when nothing usable was said.</summary>
    public static string Tidy(string said)
    {
        var text = Thoughts().Replace(said, "");
        var line = text.Split('\n').Select(l => l.Trim()).FirstOrDefault(l => l.Length > 0) ?? "";
        line = Label().Replace(line, "");
        line = line.Trim('"', '\'', '“', '”', '‘', '’', '*', '#', '`', '_', ' ').TrimEnd('.', ' ');
        line = Spaces().Replace(line, " ");
        if (line.Length < 2) return "";
        return line.Length > 48 ? line[..48].TrimEnd() + "…" : line;
    }

    [GeneratedRegex(@"<think>[\s\S]*?</think>")]
    private static partial Regex Thoughts();

    [GeneratedRegex(@"^(name|title)\s*:\s*", RegexOptions.IgnoreCase)]
    private static partial Regex Label();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Spaces();
}
