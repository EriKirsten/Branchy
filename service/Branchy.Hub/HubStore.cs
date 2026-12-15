using System.Text.Json;
using Microsoft.Data.Sqlite;

namespace Branchy.Hub;

/// <summary>A person's account. The password is kept only as what PBKDF2 makes of it.</summary>
public sealed class Account
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    /// <summary>The four digits of the tag: name#1234.</summary>
    public int Number { get; set; }
    public string Email { get; set; } = "";
    public string Password { get; set; } = "";
    /// <summary>The secret of the authenticator app, once the second step is on.</summary>
    public string Totp { get; set; } = "";
    /// <summary>A secret that was shown but not confirmed with its digits yet.</summary>
    public string TotpWaiting { get; set; } = "";
    /// <summary>The half minute of the digits he last signed in with: the same digits are not taken twice.</summary>
    public long TotpStep { get; set; }
    public string Status { get; set; } = "Online";
    public string Reach { get; set; } = Hub.Everyone;
    /// <summary>When it was made. Nothing for an account from before this was kept.</summary>
    public long MadeAt { get; set; }
    /// <summary>When its picture was chosen (Pictures.cs). Nothing while it has none.</summary>
    public long Picture { get; set; }
    /// <summary>A few words about himself, for the people who see him. Empty until he writes some.</summary>
    public string Bio { get; set; } = "";
    /// <summary>His phone number, if he gave one. Told to nobody but him.</summary>
    public string Phone { get; set; } = "";
}

/// <summary>Whose hub it is, and whether a new account needs an invitation from that person.</summary>
public sealed class HubRules
{
    /// <summary>The account that owns the hub. Empty until somebody at the hub's own machine takes it.</summary>
    public string Owner { get; set; } = "";
    public bool InviteOnly { get; set; }
}

/// <summary>An invitation for one new account. Its code is kept only as a hash.</summary>
public sealed class Invitation
{
    public string Id { get; set; } = "";
    public string CodeHash { get; set; } = "";
    public long MadeAt { get; set; }
    public long Until { get; set; }
}

/// <summary>One sign-in on one computer. Its secret is kept only as a hash.</summary>
public sealed class Session
{
    public string Id { get; set; } = "";
    public string Account { get; set; } = "";
    public string TokenHash { get; set; } = "";
    public string Device { get; set; } = "";
    public long LastAt { get; set; }
}

/// <summary>A conversation of two people (direct), of up to ten (circle), or a group with its roles and set-up.</summary>
public sealed class ChatDoc
{
    public string Id { get; set; } = "";
    public string Kind { get; set; } = "direct";
    public string Name { get; set; } = "";
    public List<string> Members { get; set; } = [];
    /// <summary>Who was in it once: their messages are still there.</summary>
    public List<string> Past { get; set; } = [];
    /// <summary>Who took a conversation of two off their list. It comes back with the next message.</summary>
    public List<string> Hidden { get; set; } = [];
    public string Last { get; set; } = "";
    public long LastAt { get; set; }
    public Dictionary<string, long> ReadAt { get; set; } = [];

    // ---- only a group has these ----

    /// <summary>One of the signs a group is shown with.</summary>
    public string Sign { get; set; } = "";
    /// <summary>When a group's own picture was chosen (Pictures.cs). Nothing while it has none.</summary>
    public long Picture { get; set; }
    /// <summary>A group's code to join: whoever has it comes in as a viewer. Made when somebody who runs the group first looks at it, and made anew when somebody is taken out.</summary>
    public string Code { get; set; } = "";
    public string About { get; set; } = "";
    /// <summary>Each member's role: Owner, Admin, Manager, Contributor or Viewer.</summary>
    public Dictionary<string, string> Roles { get; set; } = [];
    /// <summary>Who was asked in and did not answer yet.</summary>
    public Dictionary<string, Asked> Invited { get; set; } = [];
    /// <summary>The makers of models whose agents may work in it.</summary>
    public Dictionary<string, bool> Allow { get; set; } = [];
    public bool Skills { get; set; }
    /// <summary>Whether skills may be used in its tasks. On, unless who runs the group says no.</summary>
    public bool SkillsUse { get; set; } = true;
    /// <summary>Who keeps it at the top of their list.</summary>
    public List<string> Starred { get; set; } = [];
}

public sealed record HubFile(string Id, string Name, long Size);

public sealed class FileDoc
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public long Size { get; set; }
    public string Owner { get; set; } = "";
    /// <summary>The conversations it was sent in: their members may open it.</summary>
    public List<string> Chats { get; set; } = [];
}

public sealed class Message
{
    public string Id { get; set; } = "";
    public string Chat { get; set; } = "";
    public string From { get; set; } = "";
    public long At { get; set; }
    public string Text { get; set; } = "";
    public List<HubFile> Files { get; set; } = [];
    public string ReplyTo { get; set; } = "";
    public long EditedAt { get; set; }
    public Dictionary<string, List<string>> Reactions { get; set; } = [];
    public bool Pinned { get; set; }
    /// <summary>Not a message of a person: "Lena joined", "Tim left".</summary>
    public bool Note { get; set; }
    /// <summary>An invitation to a group, in a conversation of two.</summary>
    public GroupCard? Card { get; set; }
    /// <summary>An answer of an agent, in a group's chat: its owner shared it from a task.</summary>
    public SharedAnswer? Shared { get; set; }
}

/// <summary>
/// An answer of an agent as its owner shared it into a group's chat. It is the one thing of an agent's
/// work the hub ever holds as text, and it holds it only because its owner pressed Share on it.
/// </summary>
public sealed class SharedAnswer
{
    public string Task { get; set; } = "";
    /// <summary>The task's title when it was shared.</summary>
    public string From { get; set; } = "";
    public string Model { get; set; } = "";
    public string Text { get; set; } = "";
    /// <summary>What its owner's computer calls the answer, so the same one is not shared twice.</summary>
    public string Key { get; set; } = "";
}

/// <summary>What the hub remembers, in one SQLite file. Used only under the hub's own lock.</summary>
internal sealed class HubStore : IDisposable
{
    public static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase, PropertyNameCaseInsensitive = true };

    private readonly SqliteConnection db;
    private bool together;

    public HubStore(string folder)
    {
        Directory.CreateDirectory(folder);
        db = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = Path.Combine(folder, "hub.db") }.ToString());
        db.Open();
        Run("PRAGMA journal_mode=WAL");
        Run("CREATE TABLE IF NOT EXISTS docs (kind TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY (kind, id))");
        Run("CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, chat TEXT NOT NULL, at INTEGER NOT NULL, sender TEXT NOT NULL, note INTEGER NOT NULL, body TEXT NOT NULL)");
        Run("CREATE INDEX IF NOT EXISTS messages_chat ON messages (chat, at)");
    }

    private SqliteCommand Command(string sql, params (string Name, object Value)[] values)
    {
        var command = db.CreateCommand();
        command.CommandText = sql;
        foreach (var (name, value) in values) command.Parameters.AddWithValue(name, value);
        return command;
    }

    private void Run(string sql, params (string Name, object Value)[] values)
    {
        using var command = Command(sql, values);
        command.ExecuteNonQuery();
    }

    /// <summary>
    /// Changes that belong together reach the disk all of them or none: a hub that stops in the middle
    /// of deleting an account does not come back with half of it. Inside one another they are one.
    /// </summary>
    public void Together(Action work)
    {
        if (together)
        {
            work();
            return;
        }
        together = true;
        try
        {
            Run("BEGIN IMMEDIATE");
            try
            {
                work();
                Run("COMMIT");
            }
            catch
            {
                try
                {
                    Run("ROLLBACK");
                }
                catch (SqliteException)
                {
                    // Nothing was begun, or the database already took it back.
                }
                throw;
            }
        }
        finally
        {
            together = false;
        }
    }

    public List<T> All<T>(string kind)
    {
        var found = new List<T>();
        using var command = Command("SELECT body FROM docs WHERE kind = $k", ("$k", kind));
        using var reader = command.ExecuteReader();
        while (reader.Read())
            if (JsonSerializer.Deserialize<T>(reader.GetString(0), Json) is { } doc) found.Add(doc);
        return found;
    }

    public T? Get<T>(string kind, string id) where T : class
    {
        using var command = Command("SELECT body FROM docs WHERE kind = $k AND id = $i", ("$k", kind), ("$i", id));
        return command.ExecuteScalar() is string body ? JsonSerializer.Deserialize<T>(body, Json) : null;
    }

    public void Put<T>(string kind, string id, T doc) =>
        Run("INSERT INTO docs (kind, id, body) VALUES ($k, $i, $b) ON CONFLICT (kind, id) DO UPDATE SET body = excluded.body", ("$k", kind), ("$i", id), ("$b", JsonSerializer.Serialize(doc, Json)));

    public void Drop(string kind, string id) => Run("DELETE FROM docs WHERE kind = $k AND id = $i", ("$k", kind), ("$i", id));

    public void PutMessage(Message m) =>
        Run("INSERT INTO messages (id, chat, at, sender, note, body) VALUES ($i, $c, $a, $s, $n, $b) ON CONFLICT (id) DO UPDATE SET body = excluded.body",
            ("$i", m.Id), ("$c", m.Chat), ("$a", m.At), ("$s", m.From), ("$n", m.Note ? 1 : 0), ("$b", JsonSerializer.Serialize(m, Json)));

    public Message? GetMessage(string chat, string id)
    {
        using var command = Command("SELECT body FROM messages WHERE id = $i AND chat = $c", ("$i", id), ("$c", chat));
        return command.ExecuteScalar() is string body ? JsonSerializer.Deserialize<Message>(body, Json) : null;
    }

    public void DropMessage(string id) => Run("DELETE FROM messages WHERE id = $i", ("$i", id));

    public void DropMessages(string chat) => Run("DELETE FROM messages WHERE chat = $c", ("$c", chat));

    /// <summary>Whether another message of the conversation still carries a file.</summary>
    public bool Carried(string chat, string file, string exceptMessage)
    {
        using var command = Command("SELECT COUNT(*) FROM messages WHERE chat = $c AND id <> $m AND instr(body, $f) > 0", ("$c", chat), ("$m", exceptMessage), ("$f", file));
        return Convert.ToInt32(command.ExecuteScalar()) > 0;
    }

    /// <summary>The newest messages of a conversation, oldest first.</summary>
    public List<Message> Messages(string chat, int most)
    {
        var found = new List<Message>();
        using var command = Command("SELECT body FROM messages WHERE chat = $c ORDER BY at DESC LIMIT $m", ("$c", chat), ("$m", most));
        using var reader = command.ExecuteReader();
        while (reader.Read())
            if (JsonSerializer.Deserialize<Message>(reader.GetString(0), Json) is { } m) found.Add(m);
        found.Reverse();
        return found;
    }

    /// <summary>How many messages of others came after a moment.</summary>
    public int Unread(string chat, long after, string viewer)
    {
        using var command = Command("SELECT COUNT(*) FROM messages WHERE chat = $c AND at > $a AND sender <> $v AND note = 0", ("$c", chat), ("$a", after), ("$v", viewer));
        return Convert.ToInt32(command.ExecuteScalar());
    }

    public void Dispose() => db.Dispose();
}
