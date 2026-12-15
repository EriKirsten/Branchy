using System.Text;

namespace Branchy.Service;

/// <summary>Names of files that come from outside: made plain before they touch the disk.</summary>
public static class FileNames
{
    /// <summary>The name with everything but letters, digits, dot, dash and underscore turned into a dash; never empty, never hidden.</summary>
    public static string Safe(string? name)
    {
        var last = (name ?? "").Replace('\\', '/').Split('/').Last().Trim();
        var text = new StringBuilder();
        foreach (var ch in last.Normalize(NormalizationForm.FormD))
        {
            if (ch is >= 'a' and <= 'z' or >= 'A' and <= 'Z' or >= '0' and <= '9' or '.' or '-' or '_') text.Append(ch);
            else if (ch == ' ') text.Append('-');
            // Accents fall away with their marks; anything else is left out.
        }
        var safe = text.ToString().TrimStart('.', '-');
        if (safe.Length > 120) safe = safe[..80] + safe[^40..];
        return safe.Length == 0 ? "file" : safe;
    }

    private static readonly HashSet<string> Taken = new(StringComparer.OrdinalIgnoreCase)
    {
        "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
    };

    /// <summary>
    /// The name as he knows it, for a file that goes into his folder of downloads: spaces, brackets and
    /// accents stay. Only what Windows does not take in a name is left out, and no folder comes along.
    /// </summary>
    public static string Plain(string? name)
    {
        var last = (name ?? "").Replace('\\', '/').Split('/').Last();
        var text = new StringBuilder();
        foreach (var ch in last)
            if (ch >= ' ' && ch is not (':' or '*' or '?' or '"' or '<' or '>' or '|')) text.Append(ch);
        var plain = text.ToString().Trim().TrimEnd('.', ' ').TrimStart('.');
        if (plain.Length > 150) plain = plain[..100] + plain[^50..];
        if (plain.Length == 0) return "file";
        // A few names belong to Windows itself, with any ending.
        return Taken.Contains(plain.Split('.')[0].Trim()) ? "file-" + plain : plain;
    }

    /// <summary>A name that is not taken in the folder yet: report.pdf, report-2.pdf, …</summary>
    public static string Free(string folder, string name)
    {
        if (!File.Exists(Path.Combine(folder, name))) return name;
        var stem = Path.GetFileNameWithoutExtension(name);
        var ending = Path.GetExtension(name);
        for (var n = 2; ; n += 1)
        {
            var next = stem + "-" + n + ending;
            if (!File.Exists(Path.Combine(folder, next))) return next;
        }
    }

    public static string TypeOf(string path) => Path.GetExtension(path).ToLowerInvariant() switch
    {
        ".png" => "image/png", ".jpg" or ".jpeg" => "image/jpeg", ".gif" => "image/gif", ".webp" => "image/webp", ".svg" => "image/svg+xml", ".bmp" => "image/bmp", ".avif" => "image/avif",
        ".mp4" => "video/mp4", ".webm" => "video/webm", ".mov" => "video/quicktime", ".mkv" => "video/x-matroska",
        ".mp3" => "audio/mpeg", ".wav" => "audio/wav", ".ogg" => "audio/ogg", ".flac" => "audio/flac", ".m4a" => "audio/mp4",
        ".pdf" => "application/pdf", ".json" => "application/json",
        ".glb" => "model/gltf-binary", ".gltf" => "model/gltf+json",
        ".zip" => "application/zip",
        _ => "text/plain; charset=utf-8",
    };
}
