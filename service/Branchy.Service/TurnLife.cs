namespace Branchy.Service;

/// <summary>What is to be done after a line of an agent's output.</summary>
/// <param name="Over">The turn is over and nothing the agent started still runs: no further line of it is wanted.</param>
/// <param name="Closing">The line closed a turn of the tool: the screens hear of it at once.</param>
/// <param name="Quiet">Should the tool say nothing for this many seconds, it is told that no more words come. 0: nothing to wait for.</param>
public readonly record struct Next(bool Over, bool Closing, int Quiet);

/// <summary>
/// The life of one turn: whether it is over, and how it ended. Every rule about the end of a turn
/// is here and nowhere else. The reader tells it what a line said (the model spoke, something runs
/// in the background, the tool closed a turn), the engine tells it what he did meanwhile (a message
/// given to the agent, Stop), and it answers with what to do. It starts nothing and stops nothing
/// itself, and it needs neither Windows nor WSL, so every case that ever broke can be played to it
/// as a short list of calls (service/Branchy.Checks).
///
/// The cases it holds:
/// - A closing line ends the turn, unless something the agent started still runs in the background:
///   Claude Code goes on by itself when that is finished, and ending it would end the command too.
/// - A closing line before the model was heard, without a word and without an error, closes a
///   notice of the tool's own (its session was cut off while commands ran): the answer still comes.
/// - A closing line while a message of his waits to be read is not the end: the tool reads the
///   message now, in a turn of its own.
/// - Wherever the tool may wait for words that will not come, it is told so after a silence, and
///   ends by itself when it has nothing left to do.
/// </summary>
public sealed class TurnLife
{
    /// <summary>Seconds of silence after the tool closed a notice of its own before his message was answered.</summary>
    public const int AfterNotice = 120;
    /// <summary>Seconds of silence after a closing line while a message of his still waits to be read.</summary>
    public const int AfterAnswer = 30;
    /// <summary>Seconds of silence after the last thing it waited for in the background was over.</summary>
    public const int AfterWait = 45;

    /// <summary>What the agent left running in the background: the tool's id for it and what it is.</summary>
    private readonly Dictionary<string, string> _waits = [];
    /// <summary>True once the tool has named the whole set of what runs in the background: from then on that set counts.</summary>
    private bool _sawSet;
    /// <summary>True from a closing line until the agent goes on.</summary>
    private bool _idle;
    /// <summary>True once the model was heard: a message of it began or arrived.</summary>
    private bool _heard;
    /// <summary>True once a turn of the tool has closed, until it reads a message of his.</summary>
    private bool _closed;
    private volatile bool _over;
    private volatile bool _told;
    private string _error = "";

    // What the line that is being read brought. After() takes it and forgets it.
    private bool _lineClosed;
    private bool _lineEarly;
    private bool _lineEnded;

    // ---- what the reader tells ----

    /// <summary>The model spoke or worked: a wait after a closing line is over.</summary>
    public void Spoke()
    {
        _idle = false;
        _heard = true;
    }

    /// <summary>The tool said again what it was given (a message of his, the result of a command): it goes on.</summary>
    public void Echoed() => _idle = false;

    /// <summary>The tool named everything that runs in the background, as it stands now.</summary>
    public void WaitsAre(IEnumerable<(string Id, string What)> all)
    {
        _sawSet = true;
        _waits.Clear();
        foreach (var (id, what) in all) _waits[id] = what;
    }

    /// <summary>Something began in the background. False when the tool names the whole set itself: then that set counts.</summary>
    public bool WaitBegan(string id, string what)
    {
        if (_sawSet) return false;
        _waits[id] = what;
        return true;
    }

    /// <summary>Something the agent started changed: it is over, or it was moved into the background. False as for <see cref="WaitBegan"/>.</summary>
    public bool WaitMoved(string id, bool over, bool behind, string what)
    {
        if (_sawSet) return false;
        if (over) _waits.Remove(id);
        else if (behind) _waits.TryAdd(id, what);
        return true;
    }

    /// <summary>The tool told the agent that something in the background is over. True when it was waited for.</summary>
    public bool WaitOver(string id) => _waits.Remove(id);

    /// <summary>
    /// The tool's closing line of a turn. False when it closed something of the tool's own before
    /// the model was heard: that line is no answer, and the reader leaves the turn as it is.
    /// </summary>
    public bool Closes(bool failed, bool wordless)
    {
        if (!_heard && !failed && wordless)
        {
            _lineEarly = true;
            return false;
        }
        _lineClosed = true;
        _idle = true;
        // A turn that failed is over at once, whatever still runs.
        _lineEnded = failed || _waits.Count == 0;
        return true;
    }

    /// <summary>A tool that does nothing after its turn said that the turn is over (Codex).</summary>
    public void Ends() => _lineEnded = true;

    /// <summary>What it waits for, when its turn has closed while something it started still runs.</summary>
    public string? Waiting => _idle && _waits.Count > 0 ? _waits.Values.First() : null;

    /// <summary>True when its turn has closed and the last thing it waited for is over: it should go on by itself now.</summary>
    public bool Lingering => _idle && _waits.Count == 0;

    // ---- what the engine tells ----

    /// <summary>It read a message he gave it while it worked: what follows is a turn after that message.</summary>
    public void Took() => _closed = false;

    /// <summary>
    /// The line has been read: what is to be done. The engine asks this and carries out the answer
    /// while it holds its lock, so a message he sends in the same moment either still counts as
    /// waiting here or finds <see cref="TakesWords"/> false.
    /// </summary>
    /// <param name="error">What the line named as an error, or nothing.</param>
    /// <param name="stopped">He pressed Stop.</param>
    /// <param name="given">How many messages of his it was given and has not read yet.</param>
    public Next After(string error, bool stopped, int given)
    {
        if (error.Length > 0) _error = error;
        var quiet = 0;
        if (_lineClosed) _closed = true;
        if (_lineEarly)
        {
            _closed = true;
            quiet = AfterNotice;
        }
        var over = false;
        if (_lineEnded)
        {
            if (error.Length == 0 && !stopped && given > 0) quiet = Shorter(quiet, AfterAnswer);
            else
            {
                _over = true;
                over = true;
            }
        }
        else if (Lingering) quiet = Shorter(quiet, AfterWait);
        var closing = _lineClosed || _lineEnded;
        _lineClosed = _lineEarly = _lineEnded = false;
        return new Next(over, closing, quiet);
    }

    private static int Shorter(int a, int b) => a == 0 ? b : Math.Min(a, b);

    /// <summary>The tool was told that no more words come, or its lines have ended.</summary>
    public void Told() => _told = true;

    /// <summary>
    /// False once the turn is over or the tool was told that no more words come: a message of his
    /// then waits for its turn instead of being lost.
    /// </summary>
    public bool TakesWords => !_over && !_told;

    /// <summary>
    /// The tool is gone. How the turn ended ("done", "stopped" or "failed") and what is said about it.
    /// </summary>
    /// <param name="stopped">He pressed Stop.</param>
    /// <param name="broke">What went wrong while its lines were read, or nothing.</param>
    /// <param name="said">What the tool wrote as errors.</param>
    /// <param name="empty">The turn holds no word, no step and no list.</param>
    public (string State, string Error) Ended(bool stopped, string broke, string said, bool empty)
    {
        var error = broke.Length > 0 ? broke : _error;
        // Its turn had closed, and the tool ended while Branchy waited for what ran in the background: that is an end.
        var ended = _over || (_closed && error.Length == 0);
        if (!ended && !stopped && error.Length == 0)
            error = said.Length > 0 ? said : "The agent stopped before it was finished.";
        // A turn that ended without a word and without having done anything is not an answer: it says so.
        if (!stopped && error.Length == 0 && empty) error = "The agent gave no answer. Send your message again.";
        return (stopped ? "stopped" : error.Length > 0 ? "failed" : "done", stopped ? "" : error);
    }
}
