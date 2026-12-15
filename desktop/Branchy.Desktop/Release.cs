using System.IO;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Branchy.Desktop;

/// <summary>
/// The note that goes with a packed version of Branchy: which version it is, when it was made, how
/// large the package is, the package's fingerprint, and the maker's signature over those four.
/// </summary>
internal sealed record ReleaseNote(string Version, long Made, long Size, string Sha256, string Signature);

/// <summary>What an installed Branchy does with a note it is shown.</summary>
internal enum ReleaseVerdict
{
    /// <summary>Signed by the maker, another version than this one, and made after it.</summary>
    Take,
    /// <summary>The version that runs.</summary>
    Same,
    /// <summary>Made before the version that runs, or at the same moment: Branchy never goes back by itself.</summary>
    Older,
    /// <summary>Not signed with the maker's key, or this copy has no key to check with.</summary>
    Unsigned,
}

/// <summary>
/// A new version of Branchy, as an installed Branchy takes it by itself: the same package
/// "Branchy Setup.exe" carries (payload.zip) and a note beside it (release.json).
///
/// It can reach a computer two ways: its own folder (root\release, where scripts\release.ps1 puts it
/// on the maker's computer), or the hub this Branchy is signed in to, which passes on what lies in
/// that folder on its own computer. Neither way is trusted: a package is taken only when its note is
/// signed with the maker's key, whose public half every installed Branchy carries, and the package
/// is byte for byte the one the note names. So a hub, or anything else between, can hold a version
/// back but can never make a computer run something the maker did not build.
///
/// Everything here decides and nothing here touches the disk beyond reading: the updater
/// (Updater.cs) fetches and installs, the tool (desktop\Branchy.Release) signs, and
/// service\Branchy.Checks tries each rule.
/// </summary>
internal static partial class Release
{
    public const string NoteFile = "release.json";
    public const string PackFile = "payload.zip";
    /// <summary>The file inside a version's folder that says when it was made.</summary>
    public const string BuiltFile = "built.json";
    /// <summary>No package is larger than this (the one of December 2026 has 130 MB).</summary>
    public const long Largest = 600L * 1024 * 1024;

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    /// <summary>The words the maker signs. Their first line says what they are, so a signature made for anything else never fits.</summary>
    public static string Words(string version, long made, long size, string sha256) => $"branchy-release-1\n{version}\n{made}\n{size}\n{sha256}\n";

    /// <summary>A note as it was written, or null when it is not one: every part has to be there and plain.</summary>
    public static ReleaseNote? Read(string json)
    {
        try
        {
            if (json.Length > 4000) return null;
            using var document = JsonDocument.Parse(json);
            var root = document.RootElement;
            if (root.ValueKind != JsonValueKind.Object) return null;
            string Text(string name) => root.TryGetProperty(name, out var found) && found.ValueKind == JsonValueKind.String ? found.GetString() ?? "" : "";
            long Number(string name) => root.TryGetProperty(name, out var found) && found.ValueKind == JsonValueKind.Number && found.TryGetInt64(out var n) ? n : 0;
            var note = new ReleaseNote(Text("version"), Number("made"), Number("size"), Text("sha256"), Text("signature"));
            // The version becomes a folder's name, so only plain names are taken.
            if (!VersionName().IsMatch(note.Version) || note.Version.Length > 40) return null;
            if (note.Made <= 0 || note.Size <= 0 || note.Size > Largest) return null;
            if (!Fingerprint().IsMatch(note.Sha256)) return null;
            if (note.Signature.Length is 0 or > 400) return null;
            return note;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    public static string Write(ReleaseNote note) => JsonSerializer.Serialize(note, Json);

    /// <summary>Whether a note carries the signature of the key whose public half is given.</summary>
    public static bool Signed(ReleaseNote note, string publicKey)
    {
        if (publicKey.Length == 0) return false;
        try
        {
            using var key = ECDsa.Create();
            key.ImportSubjectPublicKeyInfo(Convert.FromBase64String(publicKey), out _);
            return key.VerifyData(Encoding.UTF8.GetBytes(Words(note.Version, note.Made, note.Size, note.Sha256)), Convert.FromBase64String(note.Signature), HashAlgorithmName.SHA256);
        }
        catch (Exception e) when (e is FormatException or CryptographicException)
        {
            return false;
        }
    }

    /// <summary>The note for a package, signed with the maker's key. Only the tool on the maker's computer calls this.</summary>
    public static ReleaseNote Sign(string version, long made, long size, string sha256, ECDsa key) =>
        new(version, made, size, sha256, Convert.ToBase64String(key.SignData(Encoding.UTF8.GetBytes(Words(version, made, size, sha256)), HashAlgorithmName.SHA256)));

    /// <summary>What a Branchy of a version, made at a moment, does with a note. The signature is looked at first.</summary>
    public static ReleaseVerdict Judge(ReleaseNote note, string ownVersion, long ownMade, string publicKey)
    {
        if (!Signed(note, publicKey)) return ReleaseVerdict.Unsigned;
        if (note.Version == ownVersion) return ReleaseVerdict.Same;
        return note.Made > ownMade ? ReleaseVerdict.Take : ReleaseVerdict.Older;
    }

    /// <summary>The fingerprint of a package, as a note names it.</summary>
    public static async Task<string> FingerprintOf(Stream package)
    {
        using var sha = SHA256.Create();
        return Convert.ToHexString(await sha.ComputeHashAsync(package)).ToLowerInvariant();
    }

    /// <summary>When the version in a folder was made (seconds since 1970), or 0 for one from before versions said so.</summary>
    public static long MadeOf(string folder)
    {
        try
        {
            var file = Path.Combine(folder, BuiltFile);
            if (!File.Exists(file)) return 0;
            using var document = JsonDocument.Parse(File.ReadAllText(file));
            return document.RootElement.ValueKind == JsonValueKind.Object && document.RootElement.TryGetProperty("made", out var made) && made.ValueKind == JsonValueKind.Number && made.TryGetInt64(out var n) && n > 0 ? n : 0;
        }
        catch (Exception e) when (e is IOException or JsonException or UnauthorizedAccessException)
        {
            return 0;
        }
    }

    /// <summary>The public half of the maker's key that this program was built with, or nothing when it was built without one.</summary>
    public static string OwnKey()
    {
        using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("release-key.txt");
        if (stream is null) return "";
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd().Trim();
    }

    [GeneratedRegex(@"^[a-z0-9]+(-[a-z0-9]+)?$")]
    private static partial Regex VersionName();

    [GeneratedRegex(@"^[0-9a-f]{64}$")]
    private static partial Regex Fingerprint();
}
