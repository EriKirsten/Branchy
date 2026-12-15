using System.IO;
using System.Text.Json;

namespace Branchy.Desktop;

/// <summary>
/// Which of the two programs a copy is. The install writes "flavor.json" beside "versions":
/// Branchy is the one he works in; Branchy Dev is the one he tries things in, with example screens
/// and made-up agents, and with data of its own.
/// </summary>
public sealed record Flavor(string Name, bool Dev)
{
    public static Flavor Read(string? root)
    {
        // A copy that was not installed (started from a build folder) is for trying things.
        if (root is null) return new Flavor("Branchy Dev", true);
        try
        {
            var file = Path.Combine(root, "flavor.json");
            if (File.Exists(file) && JsonSerializer.Deserialize<Flavor>(File.ReadAllText(file), new JsonSerializerOptions(JsonSerializerDefaults.Web)) is { Name.Length: > 0 } found) return found;
        }
        catch (Exception e) when (e is IOException or JsonException or UnauthorizedAccessException)
        {
        }
        return new Flavor("Branchy", false);
    }
}
