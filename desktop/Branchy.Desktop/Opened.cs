using System.IO;
using System.IO.Pipes;
using System.Security.Cryptography;
using System.Text;

namespace Branchy.Desktop;

/// <summary>
/// One Branchy at a time. A second start (the Desktop icon again, or a file he opened with Branchy
/// from Windows, "Open with") asks the Branchy that already runs, through a pipe only he can reach:
/// that one comes to the front, also when it only stood beside the clock, shows the file, and the
/// second start ends. A running Branchy of another version makes room instead, and the new one
/// opens. Each of the two programs (and every test copy) has a pipe of its own, named after its
/// data folder.
/// </summary>
internal static class Opened
{
    private const string Shown = "shown";
    private const string Left = "left";

    /// <summary>What tells one Branchy from another on this computer: its data folder.</summary>
    private static string Key => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(App.DataFolder.ToLowerInvariant())))[..16];

    private static string PipeName => "Branchy.open." + Key;

    /// <summary>The name of what only one start of this Branchy holds at a time (App.xaml.cs, OnStartup).</summary>
    public static string OneName => @"Local\Branchy.one." + Key;

    /// <summary>The file named when the program was started, when there is one and it exists.</summary>
    public static string? From(string[] args)
    {
        foreach (var arg in args)
        {
            if (arg.StartsWith("--", StringComparison.Ordinal) || arg.Length > 2000) continue;
            if (Real(arg)) return Path.GetFullPath(arg);
        }
        return null;
    }

    private static bool Real(string path)
    {
        try
        {
            return path.Length is > 0 and <= 2000 && Path.IsPathFullyQualified(path) && File.Exists(path);
        }
        catch (Exception e) when (e is ArgumentException or IOException or NotSupportedException)
        {
            return false;
        }
    }

    /// <summary>
    /// Asks a Branchy that already runs to show itself, with the file when there is one. True when
    /// it did, and this start has nothing left to do. False when none runs, or when the one that ran
    /// was another version and has made room.
    /// </summary>
    public static bool HandOver(string? path, string build)
    {
        try
        {
            using var pipe = new NamedPipeClientStream(".", PipeName, PipeDirection.InOut, PipeOptions.Asynchronous | PipeOptions.CurrentUserOnly);
            pipe.Connect(400);
            var bytes = Encoding.UTF8.GetBytes("open\t" + build + "\t" + (path ?? "") + "\n");
            pipe.Write(bytes, 0, bytes.Length);
            pipe.Flush();
            using var patience = new CancellationTokenSource(3000);
            // Read off this thread: it is the window's own, and it waits here. Read on it, the answer
            // could never be handed back to it, and this start would stay for good.
            var answer = Task.Run(() => ReadLine(pipe, patience.Token)).GetAwaiter().GetResult();
            if (answer == Shown) return true;
            // It was another version and goes: a moment for it to let go of what the two share.
            if (answer == Left) Thread.Sleep(800);
            return false;
        }
        catch (Exception e) when (e is TimeoutException or IOException or UnauthorizedAccessException or OperationCanceledException)
        {
            return false;
        }
    }

    /// <summary>
    /// Waits for later starts, for as long as the window lives. For each, <paramref name="asked"/>
    /// gets the version that asks (null when it did not say) and the file (null when there is none),
    /// and says whether this Branchy showed itself: when not, it is the one that leaves.
    /// </summary>
    public static void Listen(Func<string?, string?, bool> asked)
    {
        _ = Task.Run(async () =>
        {
            while (true)
            {
                NamedPipeServerStream pipe;
                try
                {
                    pipe = new NamedPipeServerStream(PipeName, PipeDirection.InOut, 1, PipeTransmissionMode.Byte, PipeOptions.Asynchronous | PipeOptions.CurrentUserOnly);
                }
                catch (Exception e) when (e is IOException or UnauthorizedAccessException)
                {
                    // Another window of the same Branchy listens already: that one answers.
                    return;
                }
                await using (pipe)
                {
                    try
                    {
                        await pipe.WaitForConnectionAsync();
                        using var patience = new CancellationTokenSource(3000);
                        var line = await ReadLine(pipe, patience.Token);
                        string? build = null;
                        string? path;
                        if (line.StartsWith("open\t", StringComparison.Ordinal))
                        {
                            var parts = line.Split('\t', 3);
                            if (parts.Length < 3 || parts[1].Length is 0 or > 100) continue;
                            build = parts[1];
                            path = Real(parts[2]) ? parts[2] : null;
                        }
                        else
                        {
                            // A version from before 8 December 2026 sends the path of a file and nothing else.
                            if (!Real(line)) continue;
                            path = line;
                        }
                        var answer = Encoding.UTF8.GetBytes((asked(build, path) ? Shown : Left) + "\n");
                        await pipe.WriteAsync(answer, patience.Token);
                        await pipe.FlushAsync(patience.Token);
                    }
                    catch (Exception e) when (e is IOException or UnauthorizedAccessException or OperationCanceledException or ObjectDisposedException)
                    {
                        // That start went away before it was answered. The next one is waited for.
                    }
                }
            }
        });
    }

    /// <summary>One line of what the other side wrote: up to its end, or to where it stopped writing.</summary>
    private static async Task<string> ReadLine(PipeStream pipe, CancellationToken patience)
    {
        var bytes = new List<byte>();
        var one = new byte[1];
        while (bytes.Count < 2600)
        {
            if (await pipe.ReadAsync(one.AsMemory(0, 1), patience) == 0 || one[0] == (byte)'\n') break;
            bytes.Add(one[0]);
        }
        return Encoding.UTF8.GetString([.. bytes]).Trim('\r', '\n', ' ');
    }
}
