using System.Globalization;
using System.Runtime.Versioning;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Branchy.Service;

/// <summary>Something an agent does by itself at set times: on days of the week, or once on a date.</summary>
public sealed class Schedule
{
    public string Id { get; set; } = "";
    /// <summary>Days of the week it runs on, Monday is 0. Empty when it runs once on a date.</summary>
    public int[] Days { get; set; } = [];
    /// <summary>The one day it runs on, as 2026-12-04; empty when it runs by the week.</summary>
    public string Date { get; set; } = "";
    /// <summary>Times of the day, as 08:00.</summary>
    public string[] Times { get; set; } = [];
    public string What { get; set; } = "";
    public string Model { get; set; } = "";
    public string Account { get; set; } = "";
    public bool On { get; set; } = true;
    /// <summary>The account on the hub that set it up: the conversations it makes are that account's. Nothing: from before.</summary>
    public string Owner { get; set; } = "";
    /// <summary>When it last ran (milliseconds), and the conversation that run made.</summary>
    public long RanAt { get; set; }
    public string Conversation { get; set; } = "";
}

/// <summary>
/// Keeps the schedules and runs them: every half minute it looks for a time that has just come, starts
/// a conversation with the schedule's model and gives it the text. A time that passed while the service
/// was not running is not made up for.
/// </summary>
[SupportedOSPlatform("windows")]
public sealed class Scheduler(Store store, Events events, Engine engine)
{
    private static readonly TimeSpan Late = TimeSpan.FromMinutes(5);
    private readonly object _lock = new();
    private Timer? _timer;

    public List<Schedule> All()
    {
        lock (_lock)
        {
            var saved = store.GetObject("schedules")["list"];
            return saved is null ? [] : saved.Deserialize<List<Schedule>>(Store.Json) ?? [];
        }
    }

    public void Save(List<Schedule> list)
    {
        lock (_lock) store.SetObject("schedules", new JsonObject { ["list"] = JsonSerializer.SerializeToNode(list, Store.Json) });
        events.Send(new { type = "schedules", schedules = list });
    }

    /// <summary>The schedules from before they knew their account become this account's (see Engine.TakeOld).</summary>
    public int TakeOld(string? owner)
    {
        if (owner is not { Length: > 0 and <= 40 } account || !account.All(c => c is >= 'a' and <= 'z' or >= '0' and <= '9')) return 0;
        List<Schedule> list;
        int took;
        lock (_lock)
        {
            list = All();
            took = list.Count(s => s.Owner.Length == 0);
            if (took == 0) return 0;
            foreach (var schedule in list.Where(s => s.Owner.Length == 0)) schedule.Owner = account;
            store.SetObject("schedules", new JsonObject { ["list"] = JsonSerializer.SerializeToNode(list, Store.Json) });
        }
        events.Send(new { type = "schedules", schedules = list });
        return took;
    }

    public void Start() => _timer ??= new Timer(_ => { try { Look(DateTime.Now); } catch (Exception e) when (e is IOException or InvalidOperationException or ArgumentException) { } }, null, TimeSpan.FromSeconds(5), TimeSpan.FromSeconds(30));

    /// <summary>Runs what is due at this moment. Returns how many ran.</summary>
    public int Look(DateTime now)
    {
        var due = new List<Schedule>();
        lock (_lock)
        {
            var list = All();
            foreach (var schedule in list.Where(s => s.On && s.What.Trim().Length > 0))
            {
                var today = schedule.Date.Length > 0 ? schedule.Date == now.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) : schedule.Days.Contains(((int)now.DayOfWeek + 6) % 7);
                if (!today) continue;
                foreach (var time in schedule.Times)
                {
                    if (!TimeSpan.TryParseExact(time, @"hh\:mm", CultureInfo.InvariantCulture, out var at)) continue;
                    var moment = now.Date + at;
                    if (now < moment || now - moment > Late) continue;
                    var ranAt = DateTimeOffset.FromUnixTimeMilliseconds(schedule.RanAt).LocalDateTime;
                    if (schedule.RanAt > 0 && ranAt >= moment) continue;
                    schedule.RanAt = new DateTimeOffset(now).ToUnixTimeMilliseconds();
                    due.Add(schedule);
                    break;
                }
            }
            if (due.Count == 0) return 0;
            // It works in the mode he chose for new conversations; in Manual it waits for his go-ahead like any other.
            var quick = store.GetObject("settings")["quick"] as JsonObject;
            var mode = quick?["mode"]?.GetValue<string>();
            var effort = quick?["effort"]?.GetValue<string>();
            foreach (var schedule in due)
            {
                var conversation = engine.Create(new NewConversation(null, schedule.Model, schedule.Account, effort, mode, null, null, Owner: schedule.Owner));
                schedule.Conversation = conversation.Id;
                engine.Send(conversation.Id, new NewMessage(schedule.What, null));
            }
            store.SetObject("schedules", new JsonObject { ["list"] = JsonSerializer.SerializeToNode(list, Store.Json) });
            events.Send(new { type = "schedules", schedules = list });
        }
        return due.Count;
    }
}
