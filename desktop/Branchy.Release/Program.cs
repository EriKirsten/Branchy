using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using Branchy.Desktop;

// The maker's tool for a new version of Branchy that installed copies take by themselves
// (desktop\Branchy.Desktop\Release.cs says how). scripts\build-setup.ps1 calls it.
//
//   key  <private file> <public file>
//        Makes the maker's key when the private file is not there yet, and writes its public half.
//        The private file stays on the maker's computer, outside the project and outside Git; the
//        public half goes into the project (desktop\release-key.txt) and into every Branchy built.
//   sign <private file> <package> <version> <made> <note file>
//        Writes the note for a package (payload.zip): version, when made, size, fingerprint, signature.
//   check <public file> <note file> <package>
//        Ends with 0 when the note is signed with that key and the package is the one it names.
//   again <private file> <package> <version> <made> <folder>
//        For the check of updating (scripts\test-update.ps1) only: the same package under another
//        version's name and moment, with its note, in a folder. The program inside is the same.

static int Fail(string words)
{
    Console.Error.WriteLine(words);
    return 1;
}

static ECDsa Load(string file)
{
    var key = ECDsa.Create();
    key.ImportFromPem(File.ReadAllText(file));
    return key;
}

if (args.Length == 3 && args[0] == "key")
{
    var (secret, open) = (Path.GetFullPath(args[1]), Path.GetFullPath(args[2]));
    var made = false;
    if (!File.Exists(secret))
    {
        using var fresh = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        Directory.CreateDirectory(Path.GetDirectoryName(secret)!);
        // Written whole or not at all: a key cut short would sign nothing and still lie there.
        var temp = secret + ".new";
        File.WriteAllText(temp, fresh.ExportPkcs8PrivateKeyPem());
        File.Move(temp, secret);
        made = true;
    }
    using var key = Load(secret);
    var half = Convert.ToBase64String(key.ExportSubjectPublicKeyInfo());
    if (!File.Exists(open) || File.ReadAllText(open).Trim() != half) File.WriteAllText(open, half + "\n");
    Console.WriteLine(made ? "made" : "kept");
    return 0;
}

static async Task<int> SignIt(string secret, string package, string version, long made, string noteFile)
{
    if (!File.Exists(secret)) return Fail("The maker's key is not on this computer: " + secret);
    using var key = Load(secret);
    string fingerprint;
    long size;
    await using (var stream = File.OpenRead(package))
    {
        size = stream.Length;
        fingerprint = await Release.FingerprintOf(stream);
    }
    var note = Release.Sign(version, made, size, fingerprint, key);
    // Read back the way an installed Branchy reads it: a note that would not be taken is not written.
    var written = Release.Write(note);
    if (Release.Read(written) is not { } read || !Release.Signed(read, Convert.ToBase64String(key.ExportSubjectPublicKeyInfo()))) return Fail("The note would not be taken: its version, size or signature is not plain.");
    File.WriteAllText(noteFile, written);
    Console.WriteLine(version + " " + made + " " + size + " " + fingerprint);
    return 0;
}

if (args.Length == 6 && args[0] == "sign")
{
    if (!long.TryParse(args[4], out var made) || made <= 0) return Fail("When it was made is not a number.");
    return await SignIt(args[1], args[2], args[3], made, args[5]);
}

if (args.Length == 6 && args[0] == "again")
{
    var (package, version, folder) = (args[2], args[3], Path.GetFullPath(args[5]));
    if (!long.TryParse(args[4], out var made) || made <= 0) return Fail("When it was made is not a number.");
    Directory.CreateDirectory(folder);
    var copy = Path.Combine(folder, Release.PackFile);
    File.Delete(copy);
    using (var from = ZipFile.OpenRead(package))
    using (var to = ZipFile.Open(copy, ZipArchiveMode.Create))
    {
        foreach (var entry in from.Entries)
        {
            // Packed on Windows by the older .NET, the names inside carry backslashes.
            var name = entry.FullName.Replace('\\', '/');
            if (name.EndsWith('/')) continue;
            using var write = to.CreateEntry(name, CompressionLevel.Fastest).Open();
            if (name == "payload.json") write.Write(Encoding.ASCII.GetBytes("{ \"version\": \"" + version + "\" }"));
            else if (name == "version/" + Release.BuiltFile) write.Write(Encoding.ASCII.GetBytes("{ \"version\": \"" + version + "\", \"made\": " + made + " }"));
            else
            {
                using var read = entry.Open();
                read.CopyTo(write);
            }
        }
    }
    return await SignIt(args[1], copy, version, made, Path.Combine(folder, Release.NoteFile));
}

if (args.Length == 4 && args[0] == "check")
{
    if (Release.Read(File.ReadAllText(args[2])) is not { } note) return Fail("That is no note.");
    if (!Release.Signed(note, File.ReadAllText(args[1]).Trim())) return Fail("The note is not signed with that key.");
    await using var stream = File.OpenRead(args[3]);
    if (stream.Length != note.Size || await Release.FingerprintOf(stream) != note.Sha256) return Fail("The package is not the one the note names.");
    Console.WriteLine(note.Version + " " + note.Made);
    return 0;
}

return Fail("key <private file> <public file> | sign <private file> <package> <version> <made> <note file> | check <public file> <note file> <package> | again <private file> <package> <version> <made> <folder>");
