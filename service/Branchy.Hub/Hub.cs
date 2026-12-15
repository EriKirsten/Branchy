namespace Branchy.Hub;

/// <summary>Something the hub refuses, with the words the screen shows.</summary>
public sealed class HubProblem(int status, string message, bool needsCode = false) : Exception(message)
{
    public int Status { get; } = status;
    public bool NeedsCode { get; } = needsCode;
}

/// <summary>
/// The hub: what people share. Accounts and their sign-ins, who knows whom, conversations of two,
/// circles of up to ten, groups (Groups.cs), their messages and files. It may run inside Branchy's
/// own service or alone on another machine; it knows nothing of terminals or agents.
/// </summary>
public sealed partial class Hub : IDisposable
{
    public const string Everyone = "Everyone on Branchy";
    public const string OnlyGroups = "People in my groups";
    public const int CircleMost = 10;
    public const long FileMost = 50L * 1024 * 1024;
    private const int TextMost = 8000;
    /// <summary>An answer of an agent shared into a chat may be longer than what a person writes.</summary>
    private const int AnswerMost = 20000;
    /// <summary>What one account may keep in files on a hub, all together.</summary>
    public const long AccountMost = 2L * 1024 * 1024 * 1024;
    /// <summary>A hub takes no more files when its disk has less room than this: the machine it runs on stays usable.</summary>
    private const long DiskFloor = 2L * 1024 * 1024 * 1024;
    /// <summary>A sign-in nobody used for this long is over.</summary>
    private const long SessionIdle = 30L * 24 * 3600 * 1000;
    /// <summary>A file that was added but never sent is thrown away after this long.</summary>
    private const long UnsentKept = 24L * 3600 * 1000;
    private const int ReactionsMost = 20;
    private const string Wait = "Too many tries. Wait ten minutes";
    private static readonly string[] Statuses = ["Online", "Away", "Busy", "Offline"];

    private readonly Lock gate = new();
    private readonly HubStore store;
    private readonly HubEvents events;
    private readonly string folder;
    private readonly string fileFolder;
    private readonly HubLog log;
    private readonly Dictionary<string, Account> accounts;
    private readonly Dictionary<string, Session> sessions;
    private readonly Dictionary<string, ChatDoc> chats;
    private readonly Dictionary<string, Dictionary<string, long>> typing = [];
    private readonly Dictionary<string, List<long>> tries = [];
    /// <summary>The bytes each account keeps in files, and how many files it is sending this moment.</summary>
    private readonly Dictionary<string, long> used = [];
    private readonly Dictionary<string, int> arriving = [];
    private readonly Timer tidy;
    /// <summary>Whose hub it is, the invitations that are open, and the code that makes an owner from another machine.</summary>
    private readonly HubRules rules;
    private readonly Dictionary<string, Invitation> invitations;
    private string ownerCode = "";
    private const long InvitationKept = 7L * 24 * 3600 * 1000;
    private const int InvitationsMost = 50;
    /// <summary>The calls between two people (Calls.cs): held in memory, never in the store.</summary>
    private readonly Calls calls;
    /// <summary>Who waits to read another person's agents on a task (TaskReads.cs): held in memory, never in the store.</summary>
    private readonly TaskReads reads;
    /// <summary>The packed version of Branchy this hub's computer holds, passed on to whoever is signed in (Releases.cs).</summary>
    private readonly Releases releases;

    /// <param name="release">The folder a packed version of Branchy lies in on this computer, or nothing: then the hub gives none.</param>
    public Hub(string folder, HubEvents events, CallTimes? callTimes = null, ReadTimes? readTimes = null, string? release = null)
    {
        this.events = events;
        this.folder = folder;
        releases = new Releases(release);
        calls = new Calls(events, Presence, callTimes);
        reads = new TaskReads(events, StillReads, readTimes);
        store = new HubStore(folder);
        log = new HubLog(folder);
        fileFolder = Path.Combine(folder, "files");
        Directory.CreateDirectory(fileFolder);
        rules = store.Get<HubRules>("hub", "rules") ?? new HubRules();
        invitations = store.All<Invitation>("invitation").ToDictionary(i => i.Id);
        accounts = store.All<Account>("account").ToDictionary(a => a.Id);
        sessions = store.All<Session>("session").ToDictionary(s => s.TokenHash);
        chats = store.All<ChatDoc>("chat").ToDictionary(c => c.Id);
        tasks = store.All<TaskDoc>("task").ToDictionary(t => t.Id);
        foreach (var file in store.All<FileDoc>("file")) used[file.Owner] = used.GetValueOrDefault(file.Owner) + file.Size;
        log.Add("hub-started", more: "version=" + HubApi.Version);
        // Now, and every hour: sign-ins nobody used for a long time, files that were never sent, and
        // once a day a copy of the database.
        tidy = new Timer(_ => Tidy(), null, TimeSpan.Zero, TimeSpan.FromHours(1));
    }

    public void Dispose()
    {
        tidy.Dispose();
        calls.Dispose();
        reads.Dispose();
        lock (gate) store.Dispose();
    }

    private void Tidy()
    {
        try
        {
            lock (gate)
            {
                var now = Now();
                foreach (var session in sessions.Values.Where(s => now - s.LastAt > SessionIdle).ToList()) End(session);
                foreach (var old in invitations.Values.Where(i => i.Until < now).ToList())
                {
                    invitations.Remove(old.Id);
                    store.Drop("invitation", old.Id);
                }
                foreach (var file in store.All<FileDoc>("file").Where(f => f.Chats.Count == 0))
                {
                    var path = Path.Combine(fileFolder, file.Id);
                    if (!File.Exists(path) || now - new DateTimeOffset(File.GetLastWriteTimeUtc(path)).ToUnixTimeMilliseconds() > UnsentKept) DropFile(file);
                }
            }
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or InvalidOperationException or Microsoft.Data.Sqlite.SqliteException)
        {
            // It is tried again in an hour.
        }
        try
        {
            // Not under the hub's lock: the copy has a line of its own to the database, and nobody waits for it.
            if (Branchy.Shared.Backups.Daily(folder, "hub") is not null) log.Add("copy-made");
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or InvalidDataException or Microsoft.Data.Sqlite.SqliteException)
        {
            log.Add("copy-failed");
        }
    }

    /// <summary>A file goes: from what the hub remembers, from the disk, and from what its owner has used.</summary>
    private void DropFile(FileDoc file)
    {
        store.Drop("file", file.Id);
        TryDelete(Path.Combine(fileFolder, file.Id));
        var left = used.GetValueOrDefault(file.Owner) - file.Size;
        if (left > 0) used[file.Owner] = left;
        else used.Remove(file.Owner);
    }

    /// <summary>A conversation no longer carries a file. When no conversation does, the file itself goes.</summary>
    private void Release(FileDoc file, string chat)
    {
        if (!file.Chats.Remove(chat)) return;
        if (file.Chats.Count == 0) DropFile(file);
        else store.Put("file", file.Id, file);
    }

    /// <summary>Letters that cannot be seen or that turn the writing around make one name look like another.</summary>
    private static bool Unseen(char c) =>
        char.GetUnicodeCategory(c) is System.Globalization.UnicodeCategory.Control or System.Globalization.UnicodeCategory.Format
            or System.Globalization.UnicodeCategory.LineSeparator or System.Globalization.UnicodeCategory.ParagraphSeparator;

    private static long Now() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    // ---- what a screen is given ----

    private static string Slug(string name) => new string([.. name.Where(c => !char.IsWhiteSpace(c))]).ToLowerInvariant();

    private static string Tag(Account a) => Slug(a.Name) + "#" + a.Number.ToString("0000");

    private object Person(Account a) => new { id = a.Id, name = a.Name, tag = Tag(a), status = a.Status, online = a.Status != "Offline" && events.Online(a.Id), inCall = calls.On(a.Id), picture = a.Picture, bio = a.Bio };

    private object View(ChatDoc chat, string viewer)
    {
        var now = Now();
        var seen = chat.ReadAt.GetValueOrDefault(viewer);
        return new
        {
            id = chat.Id,
            kind = chat.Kind,
            name = chat.Name,
            members = chat.Members,
            unread = store.Unread(chat.Id, seen, viewer),
            last = chat.Last,
            lastAt = chat.LastAt,
            typing = typing.TryGetValue(chat.Id, out var who) ? who.Where(t => t.Value > now).ToDictionary(t => t.Key, t => t.Value) : new Dictionary<string, long>(),
            readAt = chat.ReadAt,
        };
    }

    private IEnumerable<ChatDoc> ChatsOf(string account) => chats.Values.Where(c => c.Members.Contains(account));

    /// <summary>Everyone he shares a conversation with.</summary>
    private HashSet<string> Known(string account)
    {
        var found = new HashSet<string>();
        foreach (var chat in ChatsOf(account)) found.UnionWith(chat.Members);
        found.Remove(account);
        return found;
    }

    public object State(Account me, Session session)
    {
        lock (gate)
        {
            var mine = ChatsOf(me.Id).ToList();
            var people = new HashSet<string>();
            foreach (var chat in mine)
            {
                people.UnionWith(chat.Members);
                people.UnionWith(chat.Past);
            }
            people.Remove(me.Id);
            return new
            {
                me = Person(me),
                // Whether the hub is his, and whose it is otherwise ("" while nobody took it).
                owner = rules.Owner == me.Id,
                hubOwner = Owner()?.Name ?? "",
                email = me.Email,
                phone = me.Phone,
                twoStep = me.Totp.Length > 0,
                reach = me.Reach,
                sessions = sessions.Values.Where(s => s.Account == me.Id).OrderByDescending(s => s.LastAt).Select(s => new { id = s.Id, device = s.Device, lastAt = s.LastAt, current = s.Id == session.Id }),
                people = people.Where(accounts.ContainsKey).Select(id => Person(accounts[id])).ToList(),
                chats = mine.Where(c => c.Kind is not ("group" or "task") && !c.Hidden.Contains(me.Id)).Select(c => View(c, me.Id)).ToList(),
                groups = mine.Where(c => c.Kind == "group").Select(c => GroupView(c, me.Id)).ToList(),
                // The call he is in, or that rings for him: a screen that was away for a moment learns where it stands.
                call = calls.Mine(me.Id),
            };
        }
    }

    // ---- telling the screens ----

    private void TellChat(ChatDoc chat)
    {
        // The chat of a task stands in no list: its messages are told, the chat itself is not.
        if (chat.Kind == "task") return;
        foreach (var member in chat.Members)
            if (!chat.Hidden.Contains(member)) events.Send(member, Told(chat, member));
    }

    private void TellMessage(ChatDoc chat, Message message)
    {
        foreach (var member in chat.Members) events.Send(member, new { type = "message", message });
    }

    private void TellPerson(Account a)
    {
        var person = Person(a);
        events.Send(a.Id, new { type = "person", person });
        foreach (var other in Known(a.Id)) events.Send(other, new { type = "person", person });
    }

    private void TellState(IEnumerable<string> who)
    {
        foreach (var account in who.Distinct().ToList()) events.Send(account, new { type = "state" });
    }

    /// <summary>A person's first screen connected, or their last one left: the people they know see it.</summary>
    public void Presence(string account)
    {
        lock (gate)
            if (accounts.TryGetValue(account, out var a)) TellPerson(a);
    }

    // ---- accounts and sign-ins ----

    private static string CleanName(string? name)
    {
        var clean = (name ?? "").Trim();
        if (clean.Length is < 2 or > 20) throw new HubProblem(400, "A name has 2 to 20 characters");
        if (clean.Contains('#')) throw new HubProblem(400, "A name cannot have a # in it");
        if (clean.Any(Unseen)) throw new HubProblem(400, "A name cannot have that character in it");
        return clean;
    }

    private string CleanEmail(string? email, string? except = null)
    {
        var clean = (email ?? "").Trim().ToLowerInvariant();
        var at = clean.IndexOf('@');
        if (at < 1 || clean.LastIndexOf('.') < at + 2 || clean.Any(char.IsWhiteSpace) || clean.Length > 200) throw new HubProblem(400, "Write your e-mail");
        if (accounts.Values.Any(a => a.Email == clean && a.Id != except)) throw new HubProblem(409, "That e-mail already has an account");
        return clean;
    }

    private static void GoodPassword(string? password)
    {
        // Ten since 12 December 2026, on his word; the dialog that makes an account shows the same rule (src/app/signup.ts).
        // A password made before is still taken at sign-in: this is asked of a new one only.
        if (password is null || password.Length < 10) throw new HubProblem(400, "The password needs at least 10 characters");
        if (password.Length > 200) throw new HubProblem(400, "The password is too long");
    }

    /// <summary>Four digits no other account of the same name has.</summary>
    private int FreeNumber(string name, string? except = null)
    {
        var slug = Slug(name);
        var taken = accounts.Values.Where(a => a.Id != except && Slug(a.Name) == slug).Select(a => a.Number).ToHashSet();
        if (taken.Count >= 9000) throw new HubProblem(409, "Too many people have that name. Choose another");
        while (true)
        {
            var number = System.Security.Cryptography.RandomNumberGenerator.GetInt32(1000, 10000);
            if (!taken.Contains(number)) return number;
        }
    }

    /// <summary>Too many wrong tries from one place, or at one account, make the hub wait.</summary>
    private void Slow(string key, int most, int minutes, string words)
    {
        var from = Now() - minutes * 60_000L;
        if (!tries.TryGetValue(key, out var list)) return;
        list.RemoveAll(t => t < from);
        if (list.Count == 0) tries.Remove(key);
        else if (list.Count >= most)
        {
            // Which kind of try was slowed, never from where or at whom.
            log.Add("slowed", more: "kind=" + key.Split(' ')[0]);
            throw new HubProblem(429, words);
        }
    }

    private void Tried(string key)
    {
        // What is counted is forgotten after an hour at the latest, so the table cannot grow for ever.
        if (tries.Count > 5000)
        {
            var old = Now() - 3_600_000L;
            foreach (var done in tries.Where(t => t.Value.TrueForAll(at => at < old)).Select(t => t.Key).ToList()) tries.Remove(done);
        }
        if (!tries.TryGetValue(key, out var list)) tries[key] = list = [];
        list.Add(Now());
    }

    /// <summary>
    /// A try that turned out right is taken back. Tries are counted before the slow work of checking, so
    /// that tries sent in one moment are counted too; counted after it, each of them saw the count before.
    /// </summary>
    private void Untried(string key)
    {
        if (!tries.TryGetValue(key, out var list)) return;
        if (list.Count > 0) list.RemoveAt(list.Count - 1);
        if (list.Count == 0) tries.Remove(key);
    }

    private string Open(Account account, string? device)
    {
        var token = Secrets.NewToken();
        var session = new Session { Id = Secrets.NewId(), Account = account.Id, TokenHash = Secrets.HashToken(token), Device = Short(device, 40, "A computer"), LastAt = Now() };
        sessions[session.TokenHash] = session;
        store.Put("session", session.Id, session);
        TellState([account.Id]);
        return token;
    }

    private static string Short(string? text, int most, string or = "")
    {
        var clean = (text ?? "").Trim();
        if (clean.Length == 0) return or;
        return clean.Length > most ? clean[..most] : clean;
    }

    /// <summary>The invitation a code belongs to, when the hub wants one. Null when it wants none.</summary>
    private Invitation? Invited(string? code)
    {
        // A hub whose owner left stays closed: nobody can invite until somebody at its own machine takes it.
        if (!rules.InviteOnly) return null;
        if (Secrets.CleanCode(code).Length == 0) throw new HubProblem(403, "New accounts on this hub need an invitation from its owner");
        var hash = Secrets.HashCode(code);
        var now = Now();
        return invitations.Values.FirstOrDefault(i => i.Until >= now && Secrets.Same(i.CodeHash, hash)) ?? throw new HubProblem(403, "That invitation is not right, or it was used already");
    }

    public string SignUp(string? name, string? email, string? password, string? device, string from, string? invitation = null)
    {
        lock (gate)
        {
            Slow("make " + from, 20, 60, "Too many accounts were made from here. Try again in an hour");
            // Every try counts, made or not, and the invitation and the password are looked at before the
            // e-mail: asking again and again must not tell which e-mails have an account.
            Tried("make " + from);
            Invited(invitation);
            CleanName(name);
            GoodPassword(password);
        }
        // The slow work on a password is done outside the lock, so nobody else waits for it.
        var kept = Secrets.HashPassword(password!);
        lock (gate)
        {
            // Looked at again: it may have been used while the password was worked on.
            var invited = Invited(invitation);
            var cleanName = CleanName(name);
            var cleanEmail = CleanEmail(email);
            var account = new Account { Id = Secrets.NewId(), Name = cleanName, Number = FreeNumber(cleanName), Email = cleanEmail, Password = kept, MadeAt = Now() };
            var token = "";
            store.Together(() =>
            {
                accounts[account.Id] = account;
                store.Put("account", account.Id, account);
                if (invited is not null)
                {
                    // An invitation is for one account.
                    invitations.Remove(invited.Id);
                    store.Drop("invitation", invited.Id);
                }
                token = Open(account, device);
            });
            log.Add("account-made", to: account.Id, more: invited is not null ? "invited" : "");
            if (Owner() is { } owner) TellState([owner.Id]);
            return token;
        }
    }

    // ---- the owner of the hub ----

    private Account? Owner() => rules.Owner.Length > 0 && accounts.TryGetValue(rules.Owner, out var owner) ? owner : null;

    private void Owns(Account me)
    {
        if (rules.Owner != me.Id) throw new HubProblem(403, "Only the owner of this hub can do that");
    }

    /// <summary>What anyone may know before signing in: whether the hub has an owner, and whether a new account needs an invitation.</summary>
    public (bool Owned, bool Invite) Front()
    {
        lock (gate)
        {
            return (Owner() is not null, rules.InviteOnly);
        }
    }

    /// <summary>
    /// For a hub that runs alone: the code that makes its owner, shown where it was started and nowhere
    /// else. Empty once the hub has an owner. A hub inside Branchy has no such code: its owner is made
    /// at its own computer.
    /// </summary>
    public string OwnerCode()
    {
        lock (gate)
        {
            if (Owner() is not null) return "";
            if (ownerCode.Length == 0) ownerCode = Secrets.NewCode();
            return ownerCode;
        }
    }

    /// <summary>
    /// Makes him the owner of a hub that has none. Being at the hub's own machine is what proves it:
    /// either the request came in through that machine's own way in (here), or it carries the code
    /// that was shown where the hub was started. An account on the hub is not enough.
    /// </summary>
    public void Claim(Account me, string? password, string? code, bool here, string from)
    {
        Confirm(me, password);
        lock (gate)
        {
            if (Owner() is not null) throw new HubProblem(409, "This hub has an owner");
            if (!here)
            {
                if (ownerCode.Length == 0) throw new HubProblem(403, "The owner is made at the computer that runs this hub");
                Slow("own " + from, 5, 10, Wait);
                Slow("own " + me.Id, 5, 10, Wait);
                if (!Secrets.Same(Secrets.HashCode(code), Secrets.HashCode(ownerCode)))
                {
                    Tried("own " + from);
                    Tried("own " + me.Id);
                    log.Add("owner-refused", by: me.Id);
                    throw new HubProblem(403, "That code is not right. It is shown where the hub was started");
                }
            }
            rules.Owner = me.Id;
            // Whoever takes a hub decides who comes in: from now on a new account needs an invitation.
            rules.InviteOnly = true;
            store.Put("hub", "rules", rules);
            ownerCode = "";
            log.Add("owner-made", by: me.Id, more: here ? "here" : "code");
            TellState(accounts.Keys);
        }
    }

    /// <summary>What only the owner sees: the rule for new accounts, the open invitations, everyone with an account.</summary>
    public object Owned(Account me)
    {
        lock (gate)
        {
            Owns(me);
            var now = Now();
            return new
            {
                inviteOnly = rules.InviteOnly,
                invitations = invitations.Values.Where(i => i.Until >= now).OrderByDescending(i => i.MadeAt).Select(i => new { id = i.Id, madeAt = i.MadeAt, until = i.Until }).ToList(),
                accounts = accounts.Values.OrderBy(a => a.Name, StringComparer.OrdinalIgnoreCase).Select(a => new
                {
                    id = a.Id,
                    name = a.Name,
                    tag = Tag(a),
                    email = a.Email,
                    me = a.Id == me.Id,
                    files = used.GetValueOrDefault(a.Id),
                    lastAt = sessions.Values.Where(s => s.Account == a.Id).Select(s => s.LastAt).DefaultIfEmpty(0).Max(),
                }).ToList(),
            };
        }
    }

    public void InviteOnly(Account me, bool on)
    {
        lock (gate)
        {
            Owns(me);
            rules.InviteOnly = on;
            store.Put("hub", "rules", rules);
            log.Add(on ? "invitations-wanted" : "invitations-not-wanted", by: me.Id);
            TellState([me.Id]);
        }
    }

    /// <summary>A new invitation. Its code is given once, here; the hub keeps only its hash.</summary>
    public object Invite(Account me)
    {
        lock (gate)
        {
            Owns(me);
            var now = Now();
            if (invitations.Values.Count(i => i.Until >= now) >= InvitationsMost) throw new HubProblem(400, "There are " + InvitationsMost + " open invitations. Remove one first");
            var code = Secrets.NewCode();
            var made = new Invitation { Id = Secrets.NewId(), CodeHash = Secrets.HashCode(code), MadeAt = now, Until = now + InvitationKept };
            invitations[made.Id] = made;
            store.Put("invitation", made.Id, made);
            log.Add("invitation-made", by: me.Id, to: made.Id);
            TellState([me.Id]);
            return new { id = made.Id, code, until = made.Until };
        }
    }

    public void Uninvite(Account me, string id)
    {
        lock (gate)
        {
            Owns(me);
            if (!invitations.Remove(id)) throw new HubProblem(404, "That invitation is gone");
            store.Drop("invitation", id);
            log.Add("invitation-removed", by: me.Id, to: id);
            TellState([me.Id]);
        }
    }

    /// <summary>The owner takes an account off the hub, with everything deleting it oneself takes along.</summary>
    public void RemoveAccount(Account me, string id, string? password)
    {
        Confirm(me, password);
        lock (gate)
        {
            Owns(me);
            if (id == me.Id) throw new HubProblem(400, "Your own account is deleted under Account");
            if (!accounts.TryGetValue(id, out var other)) throw new HubProblem(404, "That account is gone");
            log.Add("account-removed", by: me.Id, to: other.Id);
            Gone(other);
            TellState([me.Id]);
        }
    }

    public string SignIn(string? email, string? password, string? code, string? device, string from)
    {
        const string wrong = "The e-mail or the password is not right";
        var clean = (email ?? "").Trim().ToLowerInvariant();
        // No account has an e-mail this long, and it is not kept to count tries by.
        if (clean.Length > 200 || (password?.Length ?? 0) > 200) throw new HubProblem(401, wrong);
        string? id;
        string kept;
        lock (gate)
        {
            Slow("in " + from, 20, 10, Wait);
            Slow("at " + clean, 8, 10, Wait);
            // Signing in again and again with the right password is work for the hub too.
            Slow("ok " + from, 30, 10, Wait);
            // Counted now, before the password is looked at, and taken back below when the try was right.
            Tried("in " + from);
            Tried("at " + clean);
            var found = accounts.Values.FirstOrDefault(a => a.Email == clean);
            id = found?.Id;
            kept = found?.Password ?? Secrets.Nobody;
        }
        // The work of checking is done either way, so the time it takes does not tell whether the e-mail
        // exists; and outside the lock, so nobody else waits for it.
        var right = Secrets.CheckPassword(password ?? "", kept);
        var better = right && id is not null && Secrets.Weak(kept) ? Secrets.HashPassword(password!) : null;
        lock (gate)
        {
            var account = id is not null && accounts.TryGetValue(id, out var a) && a.Password == kept ? a : null;
            if (account is null || !right) throw new HubProblem(401, wrong);
            if (account.Totp.Length > 0)
            {
                var step = string.IsNullOrWhiteSpace(code) ? 0 : Secrets.TotpStep(account.Totp, code);
                // Wrong digits stay counted. Asking for the digits, and digits that were right once, are no wrong try.
                if (step < 0) throw new HubProblem(401, "Those digits are not right", true);
                Untried("in " + from);
                Untried("at " + clean);
                if (string.IsNullOrWhiteSpace(code)) throw new HubProblem(401, "Write the six digits from your authenticator app", true);
                // Digits somebody saw being typed are worth nothing a second time.
                if (step <= account.TotpStep) throw new HubProblem(401, "Those digits were used already. Wait for the next ones", true);
                account.TotpStep = step;
            }
            else
            {
                Untried("in " + from);
                Untried("at " + clean);
            }
            if (better is not null) account.Password = better;
            if (better is not null || account.Totp.Length > 0) store.Put("account", account.Id, account);
            Tried("ok " + from);
            return Open(account, device);
        }
    }

    /// <summary>Who a request is from. Null when its secret belongs to no sign-in.</summary>
    public (Account Account, Session Session)? Who(string? token)
    {
        if (string.IsNullOrEmpty(token)) return null;
        lock (gate)
        {
            if (!sessions.TryGetValue(Secrets.HashToken(token), out var session) || !accounts.TryGetValue(session.Account, out var account)) return null;
            var now = Now();
            if (now - session.LastAt > SessionIdle)
            {
                End(session);
                return null;
            }
            if (now - session.LastAt > 60_000)
            {
                session.LastAt = now;
                store.Put("session", session.Id, session);
            }
            return (account, session);
        }
    }

    private void End(Session session)
    {
        sessions.Remove(session.TokenHash);
        store.Drop("session", session.Id);
        // A call of a screen that was signed in with it ends with it.
        calls.SignedOut(session.Account, events.ScreensOf(session.Id));
        events.End(session.Id);
    }

    public void SignOut(Account me, string id)
    {
        lock (gate)
        {
            var session = sessions.Values.FirstOrDefault(s => s.Account == me.Id && s.Id == id) ?? throw new HubProblem(404, "That sign-in is gone");
            End(session);
            TellState([me.Id]);
        }
    }

    /// <summary>
    /// The password, asked again before something that matters. Tries are counted, so a sign-in that
    /// fell into other hands cannot be used to guess it; and the slow work is done outside the lock.
    /// </summary>
    private void Confirm(Account me, string? password)
    {
        string kept;
        lock (gate)
        {
            Slow("pw " + me.Id, 8, 10, Wait);
            // Counted before the slow work, and taken back when the password was right (see Untried).
            Tried("pw " + me.Id);
            kept = me.Password;
        }
        if ((password?.Length ?? 0) <= 200 && Secrets.CheckPassword(password ?? "", kept))
        {
            lock (gate) Untried("pw " + me.Id);
            return;
        }
        throw new HubProblem(403, "The password is not right");
    }

    /// <summary>
    /// The account is still there. Its password is checked outside the lock, and the account can be removed
    /// in that time: written afterwards, it would be back when the hub starts next.
    /// </summary>
    private void Still(Account me)
    {
        if (!accounts.ContainsKey(me.Id)) throw new HubProblem(404, "That account is gone");
    }

    private const int BioMost = 190;

    /// <summary>A few words about himself: up to 190 characters, several lines if he likes.</summary>
    private static string CleanBio(string bio)
    {
        var clean = new string([.. bio.Replace("\r\n", "\n").Where(c => c == '\n' || !Unseen(c))]).Trim();
        return clean.Length > BioMost ? throw new HubProblem(400, "A bio has up to " + BioMost + " characters") : clean;
    }

    /// <summary>A phone number as it is written: a plus at most at its start, digits and spaces, 5 to 20 signs; or nothing, to take it away.</summary>
    private static string CleanPhone(string phone)
    {
        var clean = phone.Trim();
        if (clean.Length == 0) return "";
        var digits = clean.Count(char.IsAsciiDigit);
        var plain = clean.Length <= 20 && digits >= 5 && clean.Select((c, i) => char.IsAsciiDigit(c) || c == ' ' || (c == '+' && i == 0)).All(ok => ok);
        return plain ? clean : throw new HubProblem(400, "Write the number with digits only, like +49 170 1234567");
    }

    public void ChangeMe(Account me, string? name, string? status, string? reach, string? bio = null, string? phone = null)
    {
        lock (gate)
        {
            // Everything is looked at before anything is kept.
            var cleanBio = bio is null ? null : CleanBio(bio);
            var cleanPhone = phone is null ? null : CleanPhone(phone);
            if (name is not null)
            {
                var clean = CleanName(name);
                if (Slug(clean) != Slug(me.Name) && accounts.Values.Any(a => a.Id != me.Id && Slug(a.Name) == Slug(clean) && a.Number == me.Number)) me.Number = FreeNumber(clean, me.Id);
                me.Name = clean;
            }
            if (status is not null)
            {
                if (!Statuses.Contains(status)) throw new HubProblem(400, "That is not a status");
                me.Status = status;
            }
            if (reach is not null)
            {
                if (reach is not (Everyone or OnlyGroups)) throw new HubProblem(400, "That is not a choice");
                me.Reach = reach;
            }
            if (cleanBio is not null) me.Bio = cleanBio;
            if (cleanPhone is not null) me.Phone = cleanPhone;
            store.Put("account", me.Id, me);
            TellPerson(me);
        }
    }

    public void ChangeEmail(Account me, string? email, string? password)
    {
        Confirm(me, password);
        lock (gate)
        {
            Still(me);
            me.Email = CleanEmail(email, me.Id);
            store.Put("account", me.Id, me);
            log.Add("email-changed", by: me.Id);
        }
    }

    /// <summary>A new password ends every other sign-in of the account.</summary>
    public void ChangePassword(Account me, Session current, string? old, string? next)
    {
        Confirm(me, old);
        GoodPassword(next);
        var kept = Secrets.HashPassword(next!);
        lock (gate)
        {
            Still(me);
            me.Password = kept;
            store.Put("account", me.Id, me);
            log.Add("password-changed", by: me.Id);
            foreach (var other in sessions.Values.Where(s => s.Account == me.Id && s.Id != current.Id).ToList()) End(other);
        }
    }

    /// <summary>
    /// The password is asked first: a sign-in that fell into other hands must not be able to put a
    /// second step of its own on the account and lock its owner out.
    /// </summary>
    public object TwoStepStart(Account me, string? password)
    {
        Confirm(me, password);
        lock (gate)
        {
            Still(me);
            if (me.Totp.Length > 0) throw new HubProblem(400, "Two-step sign-in is already on");
            me.TotpWaiting = Secrets.NewTotpSecret();
            store.Put("account", me.Id, me);
            return new { secret = me.TotpWaiting, uri = "otpauth://totp/Branchy:" + Uri.EscapeDataString(me.Email) + "?secret=" + me.TotpWaiting + "&issuer=Branchy" };
        }
    }

    public void TwoStepOn(Account me, string? code)
    {
        lock (gate)
        {
            if (me.TotpWaiting.Length == 0) throw new HubProblem(400, "Start again");
            if (!Secrets.CheckTotp(me.TotpWaiting, code ?? "")) throw new HubProblem(400, "Those digits are not right");
            me.Totp = me.TotpWaiting;
            me.TotpWaiting = "";
            store.Put("account", me.Id, me);
            log.Add("two-step-on", by: me.Id);
        }
    }

    public void TwoStepOff(Account me, string? password)
    {
        Confirm(me, password);
        lock (gate)
        {
            Still(me);
            me.Totp = "";
            me.TotpWaiting = "";
            me.TotpStep = 0;
            store.Put("account", me.Id, me);
            log.Add("two-step-off", by: me.Id);
        }
    }

    public void DeleteAccount(Account me, string? password)
    {
        Confirm(me, password);
        lock (gate)
        {
            // Asked twice at once, the second finds it gone already.
            if (!accounts.ContainsKey(me.Id)) return;
            log.Add("account-deleted", by: me.Id);
            Gone(me);
        }
    }

    /// <summary>An account goes: its conversations of two, its place in circles, its files, its picture, its sign-ins.</summary>
    private void Gone(Account who)
    {
        var told = Known(who.Id);
        store.Together(() =>
        {
            foreach (var chat in ChatsOf(who.Id).ToList())
            {
                // The chat of a task may have gone with the group it was in.
                if (!chats.ContainsKey(chat.Id)) continue;
                if (chat.Kind == "direct") Erase(chat);
                else Quit(chat, who);
            }
            foreach (var file in store.All<FileDoc>("file").Where(f => f.Owner == who.Id)) DropFile(file);
            foreach (var session in sessions.Values.Where(s => s.Account == who.Id).ToList()) End(session);
            PictureWent(who.Id);
            accounts.Remove(who.Id);
            store.Drop("account", who.Id);
            if (rules.Owner == who.Id)
            {
                // A hub whose owner left has none, until somebody at its own machine takes it again.
                rules.Owner = "";
                store.Put("hub", "rules", rules);
                log.Add("owner-left", by: who.Id);
                told.UnionWith(accounts.Keys);
            }
            else if (Owner() is { } owner) told.Add(owner.Id);
        });
        TellState(told);
    }

    private static void TryDelete(string path)
    {
        try
        {
            File.Delete(path);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            // It stays on the disk; nothing points at it any more.
        }
    }

    // ---- people and circles ----

    private ChatDoc Mine(Account me, string id) =>
        chats.TryGetValue(id, out var chat) && chat.Members.Contains(me.Id) ? chat : throw new HubProblem(404, "That conversation is gone");

    private void Save(ChatDoc chat) => store.Put("chat", chat.Id, chat);

    private void Erase(ChatDoc chat)
    {
        foreach (var member in chat.Members) events.Send(member, new { type = "gone", chat = chat.Id });
        calls.ChatGone(chat.Id);
        store.Together(() =>
        {
            if (chat.Kind == "group")
            {
                // Whoever was asked into it sees on their card that it is gone.
                foreach (var asked in chat.Invited.Keys.ToList()) CardTo(chat, asked, "gone");
                TellState(chat.Invited.Keys);
                TasksWent(chat);
                GroupPictureWent(chat);
            }
            chats.Remove(chat.Id);
            typing.Remove(chat.Id);
            store.Drop("chat", chat.Id);
            store.DropMessages(chat.Id);
            // What was sent in it goes with it, unless another conversation carries the same file.
            foreach (var file in store.All<FileDoc>("file").Where(f => f.Chats.Contains(chat.Id))) Release(file, chat.Id);
            if (chat.Kind == "direct") CardsWent(chat);
        });
    }

    private Message Note(ChatDoc chat, Account who, string text)
    {
        var note = new Message { Id = Secrets.NewId(), Chat = chat.Id, From = who.Id, At = Math.Max(Now(), chat.LastAt + 1), Text = text, Note = true };
        store.PutMessage(note);
        chat.LastAt = note.At;
        chat.Last = text;
        return note;
    }

    /// <summary>Takes someone out of a circle or a group. It goes when nobody is left in it.</summary>
    private void Quit(ChatDoc chat, Account who, string? words = null)
    {
        chat.Members.Remove(who.Id);
        if (!chat.Past.Contains(who.Id)) chat.Past.Add(who.Id);
        chat.ReadAt.Remove(who.Id);
        if (chat.Kind == "group")
        {
            LeftGroup(chat, who.Id);
            TasksLeft(chat, who.Id);
        }
        events.Send(who.Id, new { type = "gone", chat = chat.Id });
        if (chat.Members.Count == 0)
        {
            Erase(chat);
            return;
        }
        var note = Note(chat, who, words ?? who.Name + " left");
        Save(chat);
        TellMessage(chat, note);
        TellState(chat.Members);
    }

    /// <summary>Starts (or finds again) the conversation with the person who has this tag.</summary>
    public object Add(Account me, string? tag)
    {
        lock (gate)
        {
            // Tags are short: without a limit somebody could try them all and write to everyone.
            Slow("add " + me.Id, 30, 60, "You added many people. Try again in an hour");
            Tried("add " + me.Id);
            var clean = (tag ?? "").Trim();
            var hash = clean.LastIndexOf('#');
            if (hash < 1 || !int.TryParse(clean[(hash + 1)..], out var number)) throw new HubProblem(400, "A tag looks like name#1234");
            var slug = Slug(clean[..hash]);
            var other = accounts.Values.FirstOrDefault(a => a.Number == number && Slug(a.Name) == slug) ?? throw new HubProblem(404, "Nobody has that tag");
            if (other.Id == me.Id) throw new HubProblem(400, "That is your own tag");

            var chat = chats.Values.FirstOrDefault(c => c.Kind == "direct" && c.Members.Contains(me.Id) && c.Members.Contains(other.Id));
            if (chat is null)
            {
                if (other.Reach == OnlyGroups && !ChatsOf(me.Id).Any(c => c.Kind != "direct" && c.Members.Contains(other.Id)))
                    throw new HubProblem(403, other.Name + " takes messages only from people in their groups");
                chat = new ChatDoc { Id = Secrets.NewId(), Kind = "direct", Members = [me.Id, other.Id], LastAt = Now() };
                chats[chat.Id] = chat;
                Save(chat);
                TellState(chat.Members);
            }
            else if (chat.Hidden.Remove(me.Id))
            {
                Save(chat);
                TellState([me.Id]);
            }
            return View(chat, me.Id);
        }
    }

    public object Circle(Account me, List<string>? members, string? name)
    {
        lock (gate)
        {
            var known = Known(me.Id);
            var others = (members ?? []).Where(m => m != me.Id).Distinct().ToList();
            if (others.Count < 2) throw new HubProblem(400, "A circle has at least three people");
            if (others.Count + 1 > CircleMost) throw new HubProblem(400, "A circle has at most " + CircleMost + " people");
            if (others.Any(m => !known.Contains(m) || !accounts.ContainsKey(m))) throw new HubProblem(403, "You can only add people you know");
            var chat = new ChatDoc { Id = Secrets.NewId(), Kind = "circle", Name = Short(name, 40), Members = [me.Id, .. others] };
            chats[chat.Id] = chat;
            var note = Note(chat, me, me.Name + " started a circle");
            chat.ReadAt[me.Id] = note.At;
            Save(chat);
            TellState(chat.Members);
            return View(chat, me.Id);
        }
    }

    public void AddToCircle(Account me, string id, string? person)
    {
        lock (gate)
        {
            var chat = Mine(me, id);
            if (chat.Kind != "circle") throw new HubProblem(400, "That is not a circle");
            if (person is null || !accounts.TryGetValue(person, out var other) || !Known(me.Id).Contains(person)) throw new HubProblem(403, "You can only add people you know");
            if (chat.Members.Contains(person)) return;
            if (chat.Members.Count >= CircleMost) throw new HubProblem(400, "A circle has at most " + CircleMost + " people");
            chat.Members.Add(person);
            chat.Past.Remove(person);
            var note = Note(chat, me, me.Name + " added " + other.Name);
            Save(chat);
            TellMessage(chat, note);
            TellState(chat.Members);
        }
    }

    public void Leave(Account me, string id)
    {
        lock (gate)
        {
            var chat = Mine(me, id);
            if (chat.Kind == "task") throw new HubProblem(400, "The chat of a task stays with who is on the task");
            // A group is never without its owner: the owner deletes it, or stays.
            if (chat.Kind == "group" && RoleOf(chat, me.Id) == "Owner") throw new HubProblem(400, "The owner of a group deletes it instead of leaving");
            if (chat.Kind != "direct")
            {
                if (chat.Kind == "group") log.Add("group-left", by: me.Id, to: chat.Id);
                Quit(chat, me);
                return;
            }
            // A conversation of two goes from his list only. When both took it off, it is gone.
            if (!chat.Hidden.Contains(me.Id)) chat.Hidden.Add(me.Id);
            if (chat.Members.All(chat.Hidden.Contains))
            {
                Erase(chat);
                TellState(chat.Members);
                return;
            }
            Save(chat);
            events.Send(me.Id, new { type = "gone", chat = chat.Id });
            // A call with somebody he took off his list ends with that.
            calls.ChatGone(chat.Id);
        }
    }

    // ---- messages ----

    public List<Message> Messages(Account me, string id)
    {
        lock (gate) return store.Messages(Mine(me, id).Id, 500);
    }

    private void Latest(ChatDoc chat)
    {
        var last = store.Messages(chat.Id, 1).FirstOrDefault();
        chat.Last = last is null ? "" : Line(last);
    }

    private static string Line(Message m) =>
        m.Card is not null ? "Invitation to " + m.Card.Name : m.Text.Length > 0 ? Short(m.Text.ReplaceLineEndings(" "), 160) : m.Shared is not null ? "A shared answer" : m.Files.Count > 0 ? m.Files[0].Name : "";

    /// <summary>
    /// An answer of an agent as it goes into a group's chat. Only somebody who is on the task it worked on
    /// shares one, and the same answer goes into a chat once.
    /// </summary>
    private SharedAnswer Answer(Account me, ChatDoc chat, AnswerGiven given)
    {
        if (chat.Kind is not ("group" or "task")) throw new HubProblem(400, "An answer is shared in a group");
        var task = TaskOf(chat.Kind == "task" ? GroupOfTask(chat) : chat, given.Task ?? "");
        if (chat.Kind == "task" && task.Id != chat.Id) throw new HubProblem(400, "An answer goes into the chat of its own task");
        if (!OnTask(task, me.Id)) throw new HubProblem(403, "Only who is on a task shares an answer from it");
        var said = new string([.. (given.Text ?? "").Replace("\r\n", "\n").Where(c => c == '\n' || c == '\t' || !Unseen(c))]).Trim();
        if (said.Length == 0) throw new HubProblem(400, "There is nothing to share");
        if (said.Length > AnswerMost) throw new HubProblem(400, "That answer is too long to share");
        var key = new string([.. (given.Key ?? "").Where(c => char.IsAsciiLetterOrDigit(c) || c is '-' or '_').Take(64)]);
        if (key.Length > 0 && store.Messages(chat.Id, 500).Any(m => m.From == me.Id && m.Shared is { } before && before.Task == task.Id && before.Key == key))
            throw new HubProblem(409, "That answer is in the chat already");
        return new SharedAnswer { Task = task.Id, From = task.Title, Model = CleanModel(given.Model), Text = said, Key = key };
    }

    public Message Send(Account me, string id, string? text, List<string>? files, string? replyTo, AnswerGiven? shared = null)
    {
        lock (gate)
        {
            var chat = Mine(me, id);
            Speaks(chat, me);
            // More than any person writes; it stops a program from filling the hub.
            Slow("say " + me.Id, 240, 1, "That is a lot at once. Wait a moment");
            Tried("say " + me.Id);
            var clean = (text ?? "").Trim();
            if (clean.Length > TextMost) throw new HubProblem(400, "That message is too long");
            var answer = shared is null ? null : Answer(me, chat, shared);
            var sent = new List<HubFile>();
            Message message = null!;
            store.Together(() =>
            {
                foreach (var fileId in (files ?? []).Distinct().Take(20))
                {
                    var file = store.Get<FileDoc>("file", fileId);
                    if (file is null || file.Owner != me.Id) throw new HubProblem(400, "A file is gone. Add it again");
                    if (!file.Chats.Contains(chat.Id))
                    {
                        file.Chats.Add(chat.Id);
                        store.Put("file", file.Id, file);
                    }
                    sent.Add(new HubFile(file.Id, file.Name, file.Size));
                }
                if (clean.Length == 0 && sent.Count == 0 && answer is null) throw new HubProblem(400, "Write something");
                var reply = string.IsNullOrEmpty(replyTo) || store.GetMessage(chat.Id, replyTo) is null ? "" : replyTo;
                message = new Message { Id = Secrets.NewId(), Chat = chat.Id, From = me.Id, At = Math.Max(Now(), chat.LastAt + 1), Text = clean, Files = sent, ReplyTo = reply, Shared = answer };
                store.PutMessage(message);
                chat.LastAt = message.At;
                chat.Last = Line(message);
                chat.ReadAt[me.Id] = message.At;
                chat.Hidden.Clear();
                if (typing.TryGetValue(chat.Id, out var who)) who.Remove(me.Id);
                Save(chat);
            });
            TellMessage(chat, message);
            TellChat(chat);
            return message;
        }
    }

    private Message Found(ChatDoc chat, string id) => store.GetMessage(chat.Id, id) ?? throw new HubProblem(404, "That message is gone");

    public void Edit(Account me, string id, string messageId, string? text)
    {
        lock (gate)
        {
            var chat = Mine(me, id);
            var message = Found(chat, messageId);
            if (message.From != me.Id || message.Note) throw new HubProblem(403, "That is not your message");
            if (message.Card is not null) throw new HubProblem(400, "An invitation cannot be changed");
            Speaks(chat, me);
            var clean = (text ?? "").Trim();
            if (clean.Length > TextMost) throw new HubProblem(400, "That message is too long");
            if (clean.Length == 0 && message.Files.Count == 0 && message.Shared is null) throw new HubProblem(400, "Write something");
            message.Text = clean;
            message.EditedAt = Now();
            store.PutMessage(message);
            TellMessage(chat, message);
            if (message.At == chat.LastAt)
            {
                chat.Last = Line(message);
                Save(chat);
                TellChat(chat);
            }
        }
    }

    public void Remove(Account me, string id, string messageId)
    {
        lock (gate)
        {
            var chat = Mine(me, id);
            var message = Found(chat, messageId);
            if (message.From != me.Id || message.Note) throw new HubProblem(403, "That is not your message");
            store.Together(() =>
            {
                // Removing the card of an invitation that is still open takes the invitation back.
                if (message.Card is { State: "open" } card && chats.TryGetValue(card.Group, out var group))
                {
                    foreach (var asked in group.Invited.Where(i => i.Value.Message == message.Id).Select(i => i.Key).ToList()) group.Invited.Remove(asked);
                    Save(group);
                    TellState(group.Members);
                }
                store.DropMessage(message.Id);
                // A removed message takes its files along, unless another message of the conversation carries them too.
                foreach (var sent in message.Files)
                    if (store.Get<FileDoc>("file", sent.Id) is { } file && !store.Carried(chat.Id, sent.Id, message.Id)) Release(file, chat.Id);
                Latest(chat);
                Save(chat);
            });
            foreach (var member in chat.Members) events.Send(member, new { type = "removed", chat = chat.Id, message = message.Id });
            TellChat(chat);
        }
    }

    /// <summary>Puts his reaction on a message, or takes it off when it is there.</summary>
    public void React(Account me, string id, string messageId, string? emoji)
    {
        lock (gate)
        {
            var chat = Mine(me, id);
            var message = Found(chat, messageId);
            Speaks(chat, me);
            var clean = (emoji ?? "").Trim();
            if (clean.Length is 0 or > 16 || message.Note || message.Card is not null || clean.Any(char.IsControl) || clean.Any(char.IsWhiteSpace)) throw new HubProblem(400, "That is not a reaction");
            if (!message.Reactions.TryGetValue(clean, out var who))
            {
                if (message.Reactions.Count >= ReactionsMost) throw new HubProblem(400, "That message has enough reactions");
                message.Reactions[clean] = who = [];
            }
            if (!who.Remove(me.Id)) who.Add(me.Id);
            if (who.Count == 0) message.Reactions.Remove(clean);
            store.PutMessage(message);
            TellMessage(chat, message);
        }
    }

    public void Pin(Account me, string id, string messageId, bool pinned)
    {
        lock (gate)
        {
            var chat = Mine(me, id);
            var message = Found(chat, messageId);
            if (message.Note || message.Card is not null) throw new HubProblem(400, "That cannot be pinned");
            Speaks(chat, me);
            message.Pinned = pinned;
            store.PutMessage(message);
            TellMessage(chat, message);
        }
    }

    public void Read(Account me, string id)
    {
        lock (gate)
        {
            var chat = Mine(me, id);
            if (chat.ReadAt.GetValueOrDefault(me.Id) >= chat.LastAt) return;
            chat.ReadAt[me.Id] = chat.LastAt;
            Save(chat);
            TellChat(chat);
        }
    }

    public void Typing(Account me, string id)
    {
        lock (gate)
        {
            var chat = Mine(me, id);
            if (!typing.TryGetValue(chat.Id, out var who)) typing[chat.Id] = who = [];
            var now = Now();
            // The others are told when he starts, and again only when what they were told is about to run out.
            var told = who.GetValueOrDefault(me.Id);
            who[me.Id] = now + 6000;
            if (told > now + 3000) return;
            foreach (var member in chat.Members)
                if (member != me.Id && !chat.Hidden.Contains(member)) events.Send(member, Told(chat, member));
        }
    }

    // ---- files ----

    /// <summary>Keeps a file so it can go with a message. Nobody else can open it until it was sent.</summary>
    public async Task<HubFile> Keep(Account me, string? name, Stream body, CancellationToken stop)
    {
        var clean = new string([.. Path.GetFileName((name ?? "").Trim().Replace('\\', '/')).Where(c => !Unseen(c))]).Trim();
        if (clean.Length is 0 or > 200) throw new HubProblem(400, "The file needs a name");
        const string full = "Your files on this hub are full. Remove messages with files to make room";
        long before;
        lock (gate)
        {
            before = used.GetValueOrDefault(me.Id);
            if (before >= AccountMost) throw new HubProblem(413, full);
            // Two at a time for one account: more only serves to get past what an account may keep.
            if (arriving.GetValueOrDefault(me.Id) >= 2) throw new HubProblem(429, "Two files at a time. Wait for one to arrive");
            arriving[me.Id] = arriving.GetValueOrDefault(me.Id) + 1;
        }
        var id = Secrets.NewId() + Secrets.NewId();
        var path = Path.Combine(fileFolder, id);
        long size = 0;
        try
        {
            if (Room() < DiskFloor) throw new HubProblem(507, "The hub has no room for more files");
            try
            {
                await using var file = File.Create(path);
                var buffer = new byte[81920];
                int read;
                while ((read = await body.ReadAsync(buffer, stop)) > 0)
                {
                    size += read;
                    if (size > FileMost) throw new HubProblem(413, "A file can have up to 50 MB");
                    if (before + size > AccountMost) throw new HubProblem(413, full);
                    await file.WriteAsync(buffer.AsMemory(0, read), stop);
                }
            }
            catch
            {
                TryDelete(path);
                throw;
            }
            if (size == 0)
            {
                TryDelete(path);
                throw new HubProblem(400, "That file is empty");
            }
            lock (gate)
            {
                store.Put("file", id, new FileDoc { Id = id, Name = clean, Size = size, Owner = me.Id });
                used[me.Id] = used.GetValueOrDefault(me.Id) + size;
            }
            return new HubFile(id, clean, size);
        }
        finally
        {
            lock (gate)
            {
                var left = arriving.GetValueOrDefault(me.Id) - 1;
                if (left > 0) arriving[me.Id] = left;
                else arriving.Remove(me.Id);
            }
        }
    }

    /// <summary>The room left on the disk the files are kept on. Where it cannot be told, there is taken to be enough.</summary>
    private long Room()
    {
        try
        {
            return new DriveInfo(Path.GetFullPath(fileFolder)).AvailableFreeSpace;
        }
        catch (Exception e) when (e is ArgumentException or IOException or UnauthorizedAccessException)
        {
            return long.MaxValue;
        }
    }

    /// <summary>Where a file is on the disk, for someone who may open it.</summary>
    public (string Path, string Name) OpenFile(Account me, string id)
    {
        lock (gate)
        {
            var file = store.Get<FileDoc>("file", id);
            var may = file is not null && (file.Owner == me.Id || file.Chats.Any(c => chats.TryGetValue(c, out var chat) && chat.Members.Contains(me.Id)));
            var path = Path.Combine(fileFolder, file?.Id ?? "-");
            if (!may || !File.Exists(path)) throw new HubProblem(404, "That file is gone");
            return (path, file!.Name);
        }
    }
}
