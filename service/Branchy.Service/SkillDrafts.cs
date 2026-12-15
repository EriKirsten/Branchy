using System.Runtime.Versioning;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Branchy.Service;

/// <summary>
/// A model writes a draft of a skill: from his sentence, or from what was said in one of his
/// conversations. The model is asked once, apart from any conversation, and the tool keeps no record
/// of it. Nothing is kept here: he reads the draft, changes it, and saves it as any skill (Skills.cs).
/// </summary>
[SupportedOSPlatform("windows")]
public sealed partial class SkillDrafts(Catalogue catalogue, WslHost wsl, Engine engine)
{
    /// <summary>As much of a conversation as a model is given to write a skill from.</summary>
    private const int ReadMost = 60_000;

    private const string DraftHow = "Write a skill for the owner's agents. A skill is one plain text, in Markdown, that tells an agent how to do one kind of work: "
        + "a first sentence that says what it does, then the steps or the rules, short and concrete, in the order they are done. "
        + "Write only the text of the skill: no title line, no front matter, no code fence around it, nothing before it and nothing after it.\n\n";

    /// <summary>The draft, or what went wrong in words for him.</summary>
    public async Task<(SkillDraft? Draft, string? Problem)> Write(DraftSkill request)
    {
        // A model of the account that asks writes it.
        var subscriptions = catalogue.For(Owners.Id(request.Owner));
        var subscription = subscriptions.FirstOrDefault(s => s.Id == request.Account && s.Models.Any(m => m.Name == request.Model))
            ?? subscriptions.FirstOrDefault(s => s.Models.Any(m => m.On && m.Name == request.Model));
        if (subscription is null || request.Model is not { Length: > 0 } model) return (null, "Choose a model first.");
        var tool = subscription.Tool;
        if (catalogue.MakerOf(tool) is not { Answers: true }) return (null, model + " cannot write a skill here yet.");

        string name;
        string question;
        string made;
        if (request.From is { Length: > 0 } from)
        {
            // What was said there is the engine's to read: it holds the conversations.
            if (engine.SaidIn(from, ReadMost) is not var (title, said)) return (null, "That conversation is gone.");
            name = Skills.Name(request.Name) is { Length: > 0 } given ? given : Skills.Name(string.Join('-', Skills.Name(title).Split('-', StringSplitOptions.RemoveEmptyEntries).Take(3)));
            question = DraftHow + "Read the conversation below, and write the skill that lets an agent do this kind of work again the way it was done there: "
                + "what was done and in which order, and what the owner corrected or insisted on. Leave out what belongs to this one case only.\n\n" + said;
            made = "Do it the way it was done in “" + title + "”.\n\n1. Read the part you will change first.\n2. Change one thing at a time.\n3. Check it after every change.\n4. Say what you did not do, and why.";
        }
        else
        {
            var ask = (request.Ask ?? "").Trim();
            name = Skills.Name(request.Name);
            if (name.Length == 0) return (null, "Give the skill a name: letters and dashes.");
            if (ask.Length == 0) return (null, "Write what the skill should do.");
            if (ask.Length > 4000) return (null, "That is too long: say in a few sentences what the skill should do.");
            question = DraftHow + "The skill is called /" + name + ". The owner says what it should do:\n\n" + ask;
            made = ask + "\n\n1. Read what is there before you change anything.\n2. Do it in small steps; show each one.\n3. Check the result the way a person would.\n4. Say what you did not do, and why.";
        }

        string text;
        if (tool == Catalogue.Example.Tool)
        {
            // The made-up agent of Branchy Dev writes the same few lines every time, and says so, so this can be tried at no cost.
            await Task.Delay(1500);
            text = made + "\n\nThe example agent of Branchy Dev wrote this: it read nothing and thought of nothing.";
        }
        else
        {
            try { text = TidyDraft(await AgentTools.Of(tool).Once(wsl, subscription.Home, catalogue.ModelId(tool, model), question, TimeSpan.FromMinutes(4))); }
            catch (Exception e) when (e is ArgumentException or InvalidOperationException or IOException or HttpRequestException or JsonException or OperationCanceledException or System.ComponentModel.Win32Exception)
            {
                return (null, model + " did not answer: " + e.Message);
            }
        }
        if (text.Length == 0) return (null, model + " wrote nothing. Try it again.");
        return (new SkillDraft(name, text.Length > Skills.TextMost ? text[..Skills.TextMost] : text), null);
    }

    /// <summary>What a model wrote, without its thoughts and without a fence it put around the whole text.</summary>
    private static string TidyDraft(string said)
    {
        var text = DraftThoughts().Replace(said, "").Replace("\r\n", "\n", StringComparison.Ordinal).Trim();
        if (text.StartsWith("```", StringComparison.Ordinal) && text.EndsWith("```", StringComparison.Ordinal) && text.IndexOf('\n') is > 0 and var first && text.LastIndexOf('\n') > first)
            text = text[(first + 1)..text.LastIndexOf('\n')].Trim();
        return text;
    }

    [GeneratedRegex(@"<think>[\s\S]*?</think>")]
    private static partial Regex DraftThoughts();
}
