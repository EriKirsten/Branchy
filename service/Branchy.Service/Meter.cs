namespace Branchy.Service;

/// <summary>One window of a subscription: how long it is, how full, and when it is empty again.</summary>
public sealed class UsedWindow
{
    /// <summary>Its length in minutes: 300 is five hours, 10080 is seven days.</summary>
    public int Minutes { get; set; }
    /// <summary>How full it is in percent.</summary>
    public int Used { get; set; }
    /// <summary>When it is empty again (milliseconds); 0 when not known, or when it has ended.</summary>
    public long ResetsAt { get; set; }
}

/// <summary>
/// How full a subscription is. A subscription has more than one window (five hours and seven days at Claude and
/// at ChatGPT), and each ends at its own time: his words of 13 December 2026, the meter said 0% where the week
/// stood at 86%. Before, only the fuller window was kept, and when it ended the meter was empty. Every rule
/// about that is here: what a tool said is taken window by window, a window that has ended is empty and the
/// others stand, and the one number of a subscription (<see cref="Subscription.Used"/>) is the fuller window
/// that still runs. It knows no tool and no engine; `service/Branchy.Checks/` tries each rule.
/// </summary>
public static class Meter
{
    /// <summary>The length of a window by the name Claude Code gives it; 0 for a name Branchy does not know.</summary>
    public static int MinutesOf(string name) => name switch { "five_hour" => 300, "seven_day" => 10080, _ => 0 };

    /// <summary>A tool said how full some windows are: each replaces the one of its length, the others stay.</summary>
    public static void Take(Subscription subscription, IEnumerable<UsedWindow> said, long now)
    {
        foreach (var window in said.Where(w => w.Minutes > 0))
        {
            var had = subscription.Windows.FirstOrDefault(w => w.Minutes == window.Minutes);
            if (had is null) subscription.Windows.Add(had = new UsedWindow { Minutes = window.Minutes });
            had.Used = Math.Clamp(window.Used, 0, 100);
            had.ResetsAt = window.ResetsAt;
        }
        if (subscription.Windows.Count == 0) return;
        subscription.Windows.Sort((a, b) => a.Minutes.CompareTo(b.Minutes));
        var fuller = subscription.Windows.OrderByDescending(w => w.Used).First();
        subscription.Used = fuller.Used;
        subscription.ResetsAt = fuller.ResetsAt;
        Settle(subscription, now);
    }

    /// <summary>
    /// Time went on: a window that has ended is empty again, and the subscription's one number is the fuller of
    /// the windows that still run. A subscription Branchy knows no windows of keeps the rule it had: empty once
    /// its time has passed. Nothing changes while no time has passed.
    /// </summary>
    public static void Settle(Subscription subscription, long now)
    {
        var ended = false;
        foreach (var window in subscription.Windows.Where(w => w.ResetsAt > 0 && w.ResetsAt < now))
        {
            window.Used = 0;
            window.ResetsAt = 0;
            ended = true;
        }
        var over = subscription.ResetsAt > 0 && subscription.ResetsAt < now;
        if (!ended && !over) return;
        var runs = subscription.Windows.Where(w => w.ResetsAt > 0).OrderByDescending(w => w.Used).FirstOrDefault();
        if (runs is not null)
        {
            subscription.Used = runs.Used;
            subscription.ResetsAt = runs.ResetsAt;
        }
        else
        {
            if (subscription.Used >= 0) subscription.Used = 0;
            subscription.ResetsAt = 0;
        }
    }

    /// <summary>The windows as one word, to see whether anything changed.</summary>
    public static string Mark(Subscription subscription) => string.Join(",", subscription.Windows.Select(w => w.Minutes + ":" + w.Used + ":" + w.ResetsAt));

    /// <summary>The windows of one subscription, for another object of the same subscription.</summary>
    public static List<UsedWindow> Copy(Subscription subscription) => [.. subscription.Windows.Select(w => new UsedWindow { Minutes = w.Minutes, Used = w.Used, ResetsAt = w.ResetsAt })];
}
