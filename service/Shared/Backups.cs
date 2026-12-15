using Microsoft.Data.Sqlite;

namespace Branchy.Shared;

/// <summary>
/// Copies of a database in a folder "backups" beside it: one a day, the newest seven kept. A copy is
/// made while the program runs, through a line of its own to the database, and it counts only once it
/// was opened and found whole. Each copy is one file that needs nothing else.
///
/// They help against a database that broke, a version of the program that spoiled it, or something
/// removed by mistake. They are on the same disk, so they do not help against a lost disk.
///
/// This file is compiled into the hub and into the node; neither knows the other.
/// </summary>
internal static class Backups
{
    public const int Kept = 7;
    /// <summary>A little under a day, so a look every hour makes one copy each day.</summary>
    private static readonly TimeSpan Apart = TimeSpan.FromHours(23);

    public static string FolderOf(string folder) => Path.Combine(folder, "backups");

    /// <summary>
    /// Makes a copy of <paramref name="folder"/>\<paramref name="name"/>.db when the newest copy is a
    /// day old or there is none. Returns the file it made, or null when none was due.
    /// </summary>
    public static string? Daily(string folder, string name)
    {
        var source = Path.Combine(folder, name + ".db");
        if (!File.Exists(source)) return null;
        var into = FolderOf(folder);
        Directory.CreateDirectory(into);
        var have = Directory.GetFiles(into, name + "-*.db").OrderBy(f => f, StringComparer.Ordinal).ToList();
        if (have.Count > 0 && DateTime.UtcNow - File.GetLastWriteTimeUtc(have[^1]) < Apart) return null;

        var made = Path.Combine(into, name + "-" + DateTime.UtcNow.ToString("yyyyMMdd-HHmmss") + ".db");
        var part = made + ".part";
        foreach (var left in Directory.GetFiles(into, name + "-*.part*")) File.Delete(left);
        try
        {
            // Lines of their own, not kept open afterwards: the files can be moved and removed at once.
            using (var from = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = source, Mode = SqliteOpenMode.ReadWrite, Pooling = false }.ToString()))
            using (var copy = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = part, Pooling = false }.ToString()))
            {
                from.Open();
                copy.Open();
                from.BackupDatabase(copy);
                // One file that needs no other beside it.
                Ask(copy, "PRAGMA journal_mode=DELETE");
                if (Ask(copy, "PRAGMA integrity_check") != "ok") throw new InvalidDataException("The copy of " + name + ".db is not whole");
            }
            File.Move(part, made);
        }
        catch
        {
            foreach (var left in Directory.GetFiles(into, Path.GetFileName(part) + "*")) File.Delete(left);
            throw;
        }
        foreach (var old in have.Take(Math.Max(0, have.Count + 1 - Kept))) File.Delete(old);
        return made;
    }

    private static string Ask(SqliteConnection db, string sql)
    {
        using var command = db.CreateCommand();
        command.CommandText = sql;
        return command.ExecuteScalar() as string ?? "";
    }
}
