namespace Branchy.Service;

/// <summary>Whether other computers may use the hub of this computer, where they find it, and what stands in the way.</summary>
public sealed record SharingState(bool On, string[] Addresses, string Problem);

/// <summary>
/// The hub inside Branchy answers this computer only. With "Other computers may use it" switched on, a
/// second way in is opened for the hub alone, so that this computer is the one others sign in on.
/// Nothing of the node is reachable through it. The node knows nothing of the hub, so the program
/// that runs both says how the way in is opened and closed.
///
/// A way in that is taken is tried again for as long as he wants it open. On 14 December 2026 Branchy was
/// started twice in one moment: the one that stayed had found the port taken by its twin, and kept saying so
/// after the twin was gone, so that no other Branchy reached the hub until it was started again.
/// </summary>
public sealed class Sharing
{
    private readonly SemaphoreSlim _one = new(1, 1);
    private bool _wanted;
    private bool _trying;

    /// <summary>Opens (true) or closes (false) the way in and says how it stands. Set by the program that runs the hub too.</summary>
    public Func<bool, Task<SharingState>>? Door { get; set; }

    /// <summary>How long until a way in that was taken is tried again (BRANCHY_SHARE_AGAIN_MS: the checks make it short).</summary>
    public TimeSpan Again { get; set; } = TimeSpan.FromMilliseconds(int.TryParse(Environment.GetEnvironmentVariable("BRANCHY_SHARE_AGAIN_MS"), out var ms) && ms is >= 20 and <= 600_000 ? ms : 5000);

    /// <summary>The way in opened by itself after it had been taken: the screens are told.</summary>
    public event Action<SharingState>? Opened;

    public SharingState State { get; private set; } = new(false, [], "");

    public async Task<SharingState> Set(bool on)
    {
        await _one.WaitAsync();
        try
        {
            _wanted = on;
            State = Door is null ? new SharingState(false, [], on ? "This copy of Branchy has no hub of its own" : "") : await Door(on);
            if (on && !State.On && Door is not null && !_trying)
            {
                _trying = true;
                _ = Task.Run(TryAgain);
            }
            return State;
        }
        finally
        {
            _one.Release();
        }
    }

    /// <summary>Until it is open, or he wants it open no longer.</summary>
    private async Task TryAgain()
    {
        while (true)
        {
            await Task.Delay(Again);
            await _one.WaitAsync();
            try
            {
                if (!_wanted || State.On || Door is null)
                {
                    _trying = false;
                    return;
                }
                try
                {
                    State = await Door(true);
                }
                catch (Exception e) when (e is IOException or InvalidOperationException or ObjectDisposedException)
                {
                    continue;
                }
                if (!State.On) continue;
                _trying = false;
            }
            finally
            {
                _one.Release();
            }
            Opened?.Invoke(State);
            return;
        }
    }
}
