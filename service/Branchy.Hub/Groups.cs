namespace Branchy.Hub;

/// <summary>Who asked somebody into a group, and where the card of that invitation stands.</summary>
public sealed class Asked
{
    public string By { get; set; } = "";
    /// <summary>The conversation of the two, and the message in it that carries the card.</summary>
    public string Chat { get; set; } = "";
    public string Message { get; set; } = "";
    public long At { get; set; }
    /// <summary>The role they get when they join: whoever invited them chose it.</summary>
    public string Role { get; set; } = "Contributor";
}

/// <summary>An invitation to a group, as it stands in a conversation of two.</summary>
public sealed class GroupCard
{
    public string Group { get; set; } = "";
    public string Name { get; set; } = "";
    public string Sign { get; set; } = "";
    public string About { get; set; } = "";
    /// <summary>open, joined, back (taken back) or gone (the group was deleted).</summary>
    public string State { get; set; } = "open";
}

/// <summary>
/// Groups: a conversation of many with a name, a sign, roles and a set-up. People come in by an
/// invitation, which is a card in the conversation of the two. Its tasks and the agents on them are in Tasks.cs.
/// </summary>
public sealed partial class Hub
{
    /// <summary>People in one group, those invited counted with them.</summary>
    public const int GroupMost = 50;
    /// <summary>Groups one account can be in.</summary>
    public const int GroupsMost = 30;
    /// <summary>Groups one account keeps at the top of its list.</summary>
    public const int PinnedMost = 20;
    private static readonly string[] GroupRoles = ["Owner", "Admin", "Manager", "Contributor", "Viewer"];
    private static readonly string[] Signs = ["a", "b", "c", "d", "bag", "code", "pen", "chart"];
    private static readonly string[] Makers = ["anthropic", "openai", "google", "xai", "deepseek", "mistral", "alibaba", "meta", "moonshot", "zhipu", "minimax"];

    private ChatDoc Group(Account me, string id) =>
        chats.TryGetValue(id, out var group) && group.Kind == "group" && group.Members.Contains(me.Id) ? group : throw new HubProblem(404, "That group is gone");

    private IEnumerable<ChatDoc> GroupsOf(string account) => chats.Values.Where(c => c.Kind == "group" && c.Members.Contains(account));

    private static string RoleOf(ChatDoc group, string account) => group.Roles.GetValueOrDefault(account, "Contributor");

    /// <summary>A role somebody can be given: every role but the owner's. Nothing said is a contributor.</summary>
    private static string GivenRole(string? role) =>
        string.IsNullOrEmpty(role) ? "Contributor" : role != "Owner" && GroupRoles.Contains(role) ? role : throw new HubProblem(400, "That is not a role");

    private const string CodeSigns = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    private const int CodeLength = 8;

    private static string NewCode() => string.Create(CodeLength, 0, (signs, _) =>
    {
        for (var i = 0; i < signs.Length; i++) signs[i] = CodeSigns[System.Security.Cryptography.RandomNumberGenerator.GetInt32(CodeSigns.Length)];
    });

    /// <summary>The group's code to join, made the first time somebody who runs the group looks at it.</summary>
    private string CodeOf(ChatDoc group)
    {
        if (group.Code.Length == 0)
        {
            group.Code = NewCode();
            Save(group);
        }
        return group.Code;
    }

    /// <summary>The owner and the admins run a group: its people and its set-up.</summary>
    private static void Runs(ChatDoc group, Account me)
    {
        if (RoleOf(group, me.Id) is not ("Owner" or "Admin")) throw new HubProblem(403, "Only the owner or an admin of the group can do that");
    }

    /// <summary>A viewer of a group only looks.</summary>
    private void Speaks(ChatDoc chat, Account me)
    {
        // In the chat of a task a viewer of the group only looks too.
        var group = chat.Kind == "task" ? GroupOfTask(chat) : chat;
        if (group.Kind == "group" && RoleOf(group, me.Id) == "Viewer") throw new HubProblem(403, "A viewer only looks");
    }

    private static string CleanGroupName(string? name)
    {
        var clean = (name ?? "").Trim();
        if (clean.Length is < 2 or > 40) throw new HubProblem(400, "A group's name has 2 to 40 characters");
        if (clean.Any(Unseen)) throw new HubProblem(400, "A name cannot have that character in it");
        return clean;
    }

    private static string CleanSign(string? sign) => sign is not null && Signs.Contains(sign) ? sign : throw new HubProblem(400, "That is not a sign");

    private static string CleanAbout(string? about)
    {
        var clean = new string([.. (about ?? "").Where(c => !Unseen(c))]).Trim();
        return clean.Length > 300 ? clean[..300] : clean;
    }

    /// <summary>What a member is told when something in a conversation changed: a group goes as a group.</summary>
    private object Told(ChatDoc chat, string member) =>
        chat.Kind == "group" ? new { type = "group", group = GroupView(chat, member) } : new { type = "chat", chat = View(chat, member) };

    private object GroupView(ChatDoc group, string viewer)
    {
        var now = Now();
        return new
        {
            id = group.Id,
            kind = group.Kind,
            name = group.Name,
            sign = group.Sign,
            picture = group.Picture,
            about = group.About,
            members = group.Members,
            roles = group.Members.ToDictionary(m => m, m => RoleOf(group, m)),
            role = RoleOf(group, viewer),
            // Only who runs the group is told its code.
            code = RoleOf(group, viewer) is "Owner" or "Admin" ? CodeOf(group) : "",
            invited = group.Invited.Where(i => accounts.ContainsKey(i.Key)).OrderBy(i => i.Value.At)
                .Select(i => new { id = i.Key, name = accounts[i.Key].Name, tag = Tag(accounts[i.Key]), by = i.Value.By, at = i.Value.At, role = i.Value.Role }).ToList(),
            allow = Makers.ToDictionary(m => m, m => group.Allow.GetValueOrDefault(m)),
            skills = group.Skills,
            skillsUse = group.SkillsUse,
            pinned = group.Starred.Contains(viewer),
            // How many tasks it has, the archived ones left out.
            tasks = TasksOf(group.Id).Count(t => t.State != "arch"),
            unread = store.Unread(group.Id, group.ReadAt.GetValueOrDefault(viewer), viewer),
            last = group.Last,
            lastAt = group.LastAt,
            typing = typing.TryGetValue(group.Id, out var who) ? who.Where(t => t.Value > now).ToDictionary(t => t.Key, t => t.Value) : new Dictionary<string, long>(),
            readAt = group.ReadAt,
        };
    }

    /// <summary>The account a tag (name#1234) belongs to.</summary>
    private Account ByTag(string? tag)
    {
        var clean = (tag ?? "").Trim();
        var hash = clean.LastIndexOf('#');
        if (hash < 1 || !int.TryParse(clean[(hash + 1)..], out var number)) throw new HubProblem(400, "A tag looks like name#1234");
        var slug = Slug(clean[..hash]);
        return accounts.Values.FirstOrDefault(a => a.Number == number && Slug(a.Name) == slug) ?? throw new HubProblem(404, "Nobody has that tag");
    }

    public object NewGroup(Account me, string? name, string? sign, string? about, List<string>? people, string? role = null)
    {
        lock (gate)
        {
            Slow("group " + me.Id, 20, 60, "You made many groups. Try again in an hour");
            var cleanName = CleanGroupName(name);
            var cleanSign = string.IsNullOrEmpty(sign) ? "a" : CleanSign(sign);
            // The role those he invites as he makes it will have: a contributor when he names none.
            var given = GivenRole(role);
            if (GroupsOf(me.Id).Count() >= GroupsMost) throw new HubProblem(400, "You are in " + GroupsMost + " groups. Leave one first");
            var known = Known(me.Id);
            var asked = (people ?? []).Where(p => p != me.Id).Distinct().ToList();
            if (asked.Count + 1 > GroupMost) throw new HubProblem(400, "A group has at most " + GroupMost + " people");
            if (asked.Any(p => !known.Contains(p) || !accounts.ContainsKey(p))) throw new HubProblem(403, "You can only invite people you know");
            Tried("group " + me.Id);
            var group = new ChatDoc
            {
                Id = Secrets.NewId(), Kind = "group", Name = cleanName, Sign = cleanSign, About = CleanAbout(about), Members = [me.Id],
                Roles = new() { [me.Id] = "Owner" },
                // The three makers most people have; the owner changes it in the set-up.
                Allow = new() { ["anthropic"] = true, ["openai"] = true, ["google"] = true },
            };
            store.Together(() =>
            {
                chats[group.Id] = group;
                var note = Note(group, me, me.Name + " made the group");
                group.ReadAt[me.Id] = note.At;
                Save(group);
                foreach (var person in asked) Ask(group, me, accounts[person], given);
            });
            log.Add("group-made", by: me.Id, to: group.Id);
            TellState([me.Id, .. asked]);
            return GroupView(group, me.Id);
        }
    }

    /// <summary>The invitation itself: a card where the two talk. Their conversation is made when they had none.</summary>
    private void Ask(ChatDoc group, Account me, Account other, string role = "Contributor")
    {
        if (group.Members.Contains(other.Id)) throw new HubProblem(400, other.Name + " is in the group already");
        if (group.Invited.ContainsKey(other.Id)) throw new HubProblem(400, other.Name + " is invited already");
        if (group.Members.Count + group.Invited.Count >= GroupMost) throw new HubProblem(400, "A group has at most " + GroupMost + " people");
        var chat = chats.Values.FirstOrDefault(c => c.Kind == "direct" && c.Members.Contains(me.Id) && c.Members.Contains(other.Id));
        if (chat is null)
        {
            if (other.Reach == OnlyGroups && !ChatsOf(me.Id).Any(c => c.Kind != "direct" && c.Members.Contains(other.Id)))
                throw new HubProblem(403, other.Name + " takes invitations only from people in their groups");
            chat = new ChatDoc { Id = Secrets.NewId(), Kind = "direct", Members = [me.Id, other.Id], LastAt = Now() };
            chats[chat.Id] = chat;
        }
        var card = new Message
        {
            Id = Secrets.NewId(), Chat = chat.Id, From = me.Id, At = Math.Max(Now(), chat.LastAt + 1),
            Card = new GroupCard { Group = group.Id, Name = group.Name, Sign = group.Sign, About = group.About },
        };
        store.PutMessage(card);
        chat.LastAt = card.At;
        chat.Last = Line(card);
        chat.ReadAt[me.Id] = card.At;
        chat.Hidden.Clear();
        Save(chat);
        group.Invited[other.Id] = new Asked { By = me.Id, Chat = chat.Id, Message = card.Id, At = card.At, Role = role };
        Save(group);
        TellMessage(chat, card);
        TellChat(chat);
    }

    /// <summary>The card of an invitation says what became of it.</summary>
    private void CardTo(ChatDoc group, string account, string state)
    {
        if (!group.Invited.TryGetValue(account, out var asked) || !chats.TryGetValue(asked.Chat, out var chat)) return;
        if (store.GetMessage(asked.Chat, asked.Message) is not { Card: not null } card) return;
        card.Card.State = state;
        store.PutMessage(card);
        TellMessage(chat, card);
    }

    /// <summary>Asks somebody into a group: by their tag, or someone he knows by their id. They join with the role he chose.</summary>
    public void AskIn(Account me, string id, string? tag, string? person, string? role = null)
    {
        lock (gate)
        {
            var group = Group(me, id);
            Runs(group, me);
            var given = GivenRole(role);
            Slow("ask " + me.Id, 60, 60, "You invited many people. Try again in an hour");
            Tried("ask " + me.Id);
            Account other;
            if (!string.IsNullOrEmpty(person))
            {
                if (!accounts.TryGetValue(person, out var found) || !Known(me.Id).Contains(person)) throw new HubProblem(403, "You can only invite people you know that way");
                other = found;
            }
            else other = ByTag(tag);
            if (other.Id == me.Id) throw new HubProblem(400, "That is you");
            store.Together(() => Ask(group, me, other, given));
            log.Add("group-asked", by: me.Id, to: group.Id);
            TellState([.. group.Members, other.Id]);
        }
    }

    public void TakeBack(Account me, string id, string account)
    {
        lock (gate)
        {
            var group = Group(me, id);
            Runs(group, me);
            if (!group.Invited.ContainsKey(account)) throw new HubProblem(404, "That invitation is gone");
            store.Together(() =>
            {
                CardTo(group, account, "back");
                group.Invited.Remove(account);
                Save(group);
            });
            TellState([.. group.Members, account]);
        }
    }

    /// <summary>What somebody who was asked sees of a group before joining: its name, what it is for, who is in it.</summary>
    public object Asking(Account me, string id)
    {
        lock (gate)
        {
            if (!chats.TryGetValue(id, out var group) || group.Kind != "group" || !group.Invited.TryGetValue(me.Id, out var asked)) throw new HubProblem(404, "That invitation is gone");
            return new
            {
                id = group.Id,
                name = group.Name,
                sign = group.Sign,
                picture = group.Picture,
                about = group.About,
                from = accounts.TryGetValue(asked.By, out var by) ? by.Name : "",
                role = asked.Role,
                people = group.Members.Where(accounts.ContainsKey).Select(m => new { id = m, name = accounts[m].Name }).ToList(),
                allow = Makers.ToDictionary(m => m, m => group.Allow.GetValueOrDefault(m)),
            };
        }
    }

    public object Join(Account me, string id)
    {
        lock (gate)
        {
            if (!chats.TryGetValue(id, out var group) || group.Kind != "group" || !group.Invited.TryGetValue(me.Id, out var asked)) throw new HubProblem(404, "That invitation is gone");
            if (GroupsOf(me.Id).Count() >= GroupsMost) throw new HubProblem(400, "You are in " + GroupsMost + " groups. Leave one first");
            Message note = null!;
            store.Together(() =>
            {
                CardTo(group, me.Id, "joined");
                group.Invited.Remove(me.Id);
                group.Members.Add(me.Id);
                group.Past.Remove(me.Id);
                group.Roles[me.Id] = asked.Role != "Owner" && GroupRoles.Contains(asked.Role) ? asked.Role : "Contributor";
                note = Note(group, me, me.Name + " joined");
                group.ReadAt[me.Id] = note.At;
                Save(group);
            });
            log.Add("group-joined", by: me.Id, to: group.Id);
            TellMessage(group, note);
            TellState(group.Members);
            return GroupView(group, me.Id);
        }
    }

    /// <summary>
    /// Joins a group by its code. Whoever has the code comes in as a viewer, the least a member can be; somebody who
    /// was invited as well gets the role of the invitation.
    /// </summary>
    public object JoinByCode(Account me, string? code)
    {
        lock (gate)
        {
            Slow("code " + me.Id, 10, 60, "You tried many codes. Try again in an hour");
            var clean = new string([.. (code ?? "").Where(char.IsLetterOrDigit)]).ToUpperInvariant();
            var group = clean.Length == CodeLength ? chats.Values.FirstOrDefault(c => c.Kind == "group" && c.Code == clean) : null;
            if (group is null)
            {
                Tried("code " + me.Id);
                throw new HubProblem(404, "No group has that code");
            }
            if (group.Members.Contains(me.Id)) throw new HubProblem(400, "You are in " + group.Name + " already");
            var wasAsked = group.Invited.TryGetValue(me.Id, out var asked);
            if (!wasAsked && group.Members.Count + group.Invited.Count >= GroupMost) throw new HubProblem(400, "A group has at most " + GroupMost + " people");
            if (GroupsOf(me.Id).Count() >= GroupsMost) throw new HubProblem(400, "You are in " + GroupsMost + " groups. Leave one first");
            Message note = null!;
            store.Together(() =>
            {
                if (wasAsked)
                {
                    CardTo(group, me.Id, "joined");
                    group.Invited.Remove(me.Id);
                }
                group.Members.Add(me.Id);
                group.Past.Remove(me.Id);
                group.Roles[me.Id] = wasAsked && asked!.Role != "Owner" && GroupRoles.Contains(asked.Role) ? asked.Role : "Viewer";
                note = Note(group, me, me.Name + " joined with the code");
                group.ReadAt[me.Id] = note.At;
                Save(group);
            });
            log.Add("group-joined", by: me.Id, to: group.Id, more: "by=code");
            TellMessage(group, note);
            TellState(group.Members);
            return GroupView(group, me.Id);
        }
    }

    public void SetUp(Account me, string id, string? name, string? sign, string? about, Dictionary<string, bool>? allow, bool? skills, bool? skillsUse = null)
    {
        lock (gate)
        {
            var group = Group(me, id);
            Runs(group, me);
            // Everything is looked at before anything is changed.
            var cleanName = name is null ? group.Name : CleanGroupName(name);
            // Its own picture stands for a sign only while it has one.
            var cleanSign = sign is null ? group.Sign : sign == "pic" && group.Picture > 0 ? "pic" : CleanSign(sign);
            if (allow is not null && allow.Keys.Any(k => !Makers.Contains(k))) throw new HubProblem(400, "That is not a maker of models");
            group.Name = cleanName;
            group.Sign = cleanSign;
            if (about is not null) group.About = CleanAbout(about);
            if (allow is not null) group.Allow = Makers.ToDictionary(m => m, m => allow.GetValueOrDefault(m, group.Allow.GetValueOrDefault(m)));
            if (skills is not null) group.Skills = skills.Value;
            if (skillsUse is not null) group.SkillsUse = skillsUse.Value;
            Save(group);
            log.Add("group-set-up", by: me.Id, to: group.Id);
            // A maker that is no longer allowed has no agent on a task here any more.
            AgentsOff(group, a => a.Maker != "local" && !group.Allow.GetValueOrDefault(a.Maker));
            TellState(group.Members);
        }
    }

    public void Role(Account me, string id, string account, string? role)
    {
        lock (gate)
        {
            var group = Group(me, id);
            Runs(group, me);
            if (!group.Members.Contains(account)) throw new HubProblem(404, "That person is not in the group");
            if (RoleOf(group, account) == "Owner") throw new HubProblem(403, "The owner's role cannot be changed");
            if (role is null || role == "Owner" || !GroupRoles.Contains(role)) throw new HubProblem(400, "That is not a role");
            group.Roles[account] = role;
            Save(group);
            log.Add("group-role", by: me.Id, to: group.Id);
            // A viewer only looks: their agents go from the tasks.
            if (role == "Viewer") AgentsOff(group, a => a.Owner == account);
            TellState(group.Members);
        }
    }

    public void TakeOut(Account me, string id, string account)
    {
        lock (gate)
        {
            var group = Group(me, id);
            Runs(group, me);
            if (account == me.Id) throw new HubProblem(400, "Leave the group instead");
            if (!group.Members.Contains(account) || !accounts.TryGetValue(account, out var other)) throw new HubProblem(404, "That person is not in the group");
            if (RoleOf(group, account) == "Owner") throw new HubProblem(403, "The owner cannot be taken out");
            log.Add("group-taken-out", by: me.Id, to: group.Id);
            // The code they may have does not let them back in: the group gets a new one.
            if (group.Code.Length > 0) group.Code = NewCode();
            Quit(group, other, other.Name + " was taken out");
        }
    }

    /// <summary>Keeps a group at the top of his own list, or lets it go from there.</summary>
    public void Star(Account me, string id, bool on)
    {
        lock (gate)
        {
            var group = Group(me, id);
            if (on == group.Starred.Contains(me.Id)) return;
            if (on && GroupsOf(me.Id).Count(g => g.Starred.Contains(me.Id)) >= PinnedMost) throw new HubProblem(400, "You have " + PinnedMost + " pinned groups. Unpin one first");
            if (on) group.Starred.Add(me.Id);
            else group.Starred.Remove(me.Id);
            Save(group);
            TellState([me.Id]);
        }
    }

    /// <summary>The owner deletes a group, with its name typed: its chat and its files go.</summary>
    public void DeleteGroup(Account me, string id, string? name)
    {
        lock (gate)
        {
            var group = Group(me, id);
            if (RoleOf(group, me.Id) != "Owner") throw new HubProblem(403, "Only the owner deletes a group");
            if ((name ?? "").Trim() != group.Name) throw new HubProblem(400, "Type the name of the group to delete it");
            var told = group.Members.Concat(group.Invited.Keys).ToList();
            log.Add("group-deleted", by: me.Id, to: group.Id);
            Erase(group);
            TellState(told);
        }
    }

    /// <summary>When somebody leaves a group: their role and their pin go, and a group never stays without an owner.</summary>
    private static void LeftGroup(ChatDoc group, string account)
    {
        var owned = RoleOf(group, account) == "Owner";
        group.Roles.Remove(account);
        group.Starred.Remove(account);
        if (!owned || group.Members.Count == 0) return;
        // The first admin takes it over; where there is none, whoever has been in it longest.
        var next = group.Members.FirstOrDefault(m => RoleOf(group, m) == "Admin") ?? group.Members[0];
        group.Roles[next] = "Owner";
    }

    /// <summary>A conversation of two went: the invitations whose card stood in it go with it.</summary>
    private void CardsWent(ChatDoc direct)
    {
        foreach (var group in chats.Values.Where(c => c.Kind == "group").ToList())
        {
            var gone = group.Invited.Where(i => i.Value.Chat == direct.Id).Select(i => i.Key).ToList();
            if (gone.Count == 0) continue;
            foreach (var account in gone) group.Invited.Remove(account);
            Save(group);
            TellState(group.Members);
        }
    }
}
