using System.Security.Cryptography;
using System.Text;

namespace Branchy.Hub;

/// <summary>Passwords, the secrets of sessions, and the six digits of an authenticator app.</summary>
public static class Secrets
{
    // What is advised for PBKDF2 with SHA-256. A kept password says how many rounds made it, so older ones still check.
    private const int Rounds = 600_000;

    /// <summary>Whether a kept password was made with fewer rounds than today's: it is made anew at the next sign-in.</summary>
    public static bool Weak(string kept)
    {
        var parts = kept.Split('$');
        return parts.Length == 4 && int.TryParse(parts[1], out var rounds) && rounds < Rounds;
    }

    /// <summary>A password is never kept: only what comes out of running it through PBKDF2 with a salt of its own.</summary>
    public static string HashPassword(string password)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        var hash = Rfc2898DeriveBytes.Pbkdf2(password, salt, Rounds, HashAlgorithmName.SHA256, 32);
        return $"pbkdf2${Rounds}${Convert.ToBase64String(salt)}${Convert.ToBase64String(hash)}";
    }

    public static bool CheckPassword(string password, string kept)
    {
        var parts = kept.Split('$');
        if (parts.Length != 4 || parts[0] != "pbkdf2" || !int.TryParse(parts[1], out var rounds)) return false;
        try
        {
            var salt = Convert.FromBase64String(parts[2]);
            var hash = Convert.FromBase64String(parts[3]);
            return CryptographicOperations.FixedTimeEquals(Rfc2898DeriveBytes.Pbkdf2(password, salt, rounds, HashAlgorithmName.SHA256, hash.Length), hash);
        }
        catch (FormatException)
        {
            return false;
        }
    }

    /// <summary>What is checked when no account has the e-mail, so that a wrong e-mail takes as long as a wrong password.</summary>
    public static readonly string Nobody = HashPassword(NewToken());

    /// <summary>The secret of a session, as the window keeps it. The hub keeps only its hash.</summary>
    public static string NewToken() => Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)).Replace('+', '-').Replace('/', '_').TrimEnd('=');

    public static string HashToken(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));

    public static string NewId() => Convert.ToHexString(RandomNumberGenerator.GetBytes(8)).ToLowerInvariant();

    // Letters and digits that are not mistaken for one another when read aloud or typed off a screen.
    private const string Plain = "ABCDEFGHJKMNPQRSTVWXYZ23456789";

    /// <summary>A code a person types: twelve characters in three groups. About as many as 59 bits.</summary>
    public static string NewCode()
    {
        var code = new StringBuilder();
        for (var i = 0; i < 12; i += 1)
        {
            if (i > 0 && i % 4 == 0) code.Append('-');
            code.Append(Plain[RandomNumberGenerator.GetInt32(Plain.Length)]);
        }
        return code.ToString();
    }

    /// <summary>A code as it was typed, without what does not count: small letters, spaces, the lines between the groups.</summary>
    public static string CleanCode(string? typed) => new string([.. (typed ?? "").Where(char.IsAsciiLetterOrDigit).Take(40)]).ToUpperInvariant();

    /// <summary>What is kept of a code. Two codes are compared by this, in a time that tells nothing.</summary>
    public static string HashCode(string? typed) => HashToken("code " + CleanCode(typed));

    public static bool Same(string a, string b) => CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(a), Encoding.UTF8.GetBytes(b));

    // ---- the second step: six digits that change every thirty seconds (RFC 6238) ----

    private const string Letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

    public static string NewTotpSecret()
    {
        var bytes = RandomNumberGenerator.GetBytes(20);
        var text = new StringBuilder();
        int buffer = 0, bits = 0;
        foreach (var b in bytes)
        {
            buffer = (buffer << 8) | b;
            bits += 8;
            while (bits >= 5)
            {
                text.Append(Letters[(buffer >> (bits - 5)) & 31]);
                bits -= 5;
            }
        }
        if (bits > 0) text.Append(Letters[(buffer << (5 - bits)) & 31]);
        return text.ToString();
    }

    private static byte[] FromBase32(string secret)
    {
        var bytes = new List<byte>();
        int buffer = 0, bits = 0;
        foreach (var c in secret.ToUpperInvariant())
        {
            var value = Letters.IndexOf(c);
            if (value < 0) continue;
            buffer = (buffer << 5) | value;
            bits += 5;
            if (bits >= 8)
            {
                bytes.Add((byte)((buffer >> (bits - 8)) & 255));
                bits -= 8;
            }
        }
        return [.. bytes];
    }

    public static string TotpAt(string secret, long step)
    {
        var counter = BitConverter.GetBytes(step);
        if (BitConverter.IsLittleEndian) Array.Reverse(counter);
        var hash = HMACSHA1.HashData(FromBase32(secret), counter);
        var at = hash[^1] & 15;
        var number = ((hash[at] & 127) << 24) | (hash[at + 1] << 16) | (hash[at + 2] << 8) | hash[at + 3];
        return (number % 1_000_000).ToString("000000");
    }

    /// <summary>The digits of now, or of the half minute before or after: clocks differ a little.</summary>
    public static bool CheckTotp(string secret, string code) => TotpStep(secret, code) >= 0;

    /// <summary>
    /// Which half minute the digits belong to, or -1 when they are not right. The hub remembers it, so
    /// digits somebody saw being typed cannot be used a second time.
    /// </summary>
    public static long TotpStep(string secret, string? code)
    {
        var given = new string([.. (code ?? "").Where(char.IsDigit)]);
        if (given.Length != 6 || secret.Length == 0) return -1;
        var step = DateTimeOffset.UtcNow.ToUnixTimeSeconds() / 30;
        long found = -1;
        for (var d = -1; d <= 1; d++)
            if (CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(TotpAt(secret, step + d)), Encoding.ASCII.GetBytes(given))) found = step + d;
        return found;
    }
}
