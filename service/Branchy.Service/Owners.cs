namespace Branchy.Service;

/// <summary>
/// Whose a thing of the node is. One Branchy can hold several accounts, and a conversation, a schedule,
/// a skill, a kit and a subscription each belong to one of them: the node keeps the account's id on its
/// hub with each. Nothing: it was made before that was kept, and waits for the account that takes
/// those (the screens say who may, src/real/owned.ts). His words of 13 December 2026: kits,
/// subscriptions, everything shared by the accounts on the computer, "tenta fazer com que não seja
/// possível".
/// </summary>
public static class Owners
{
    /// <summary>An account's id as a hub gives it (small letters and digits), or nothing.</summary>
    public static string Id(string? id) => id is { Length: > 0 and <= 40 } && id.All(c => c is >= 'a' and <= 'z' or >= '0' and <= '9') ? id : "";
}
