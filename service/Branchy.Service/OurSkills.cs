using System.Text;

namespace Branchy.Service;

/// <summary>
/// The skills that come with Branchy (his words of 9 December 2026): they stand among his own with a
/// lock, are used like his own after a slash, and cannot be changed or deleted. /make-skill lets the
/// agent of a conversation write a skill out of that conversation; seven are the examples of the
/// design canvas; the rest are skills other people wrote, taken under their licences on his word of
/// the same day: each is one file of the folder OurSkills, with its source and licence at its foot
/// (THIRD-PARTY-NOTICES.md at the top of the repository).
/// </summary>
public sealed partial class Skills
{
    /// <summary>The name of the skill that has an agent write a skill.</summary>
    public const string MakeSkill = "make-skill";

    private static Skill Our(string name, string text) => new() { Id = "branchy-" + name, Name = name, Text = text.Trim(), Locked = true };

    private static readonly Skill[] Ours =
    [
        Our(MakeSkill, """
            Makes a skill for the owner out of this conversation.

            A skill is one plain text that tells an agent how to do one kind of work. Write the one that lets an agent do again what was done in this conversation, the way it was done here. What the owner wrote after /make-skill says what the skill is about; without it, take the main work of this conversation.

            1. Look at what was done here and in which order, and at what the owner corrected or insisted on. Leave out what belongs to this one case only.
            2. Give the skill a name: small letters and dashes, 40 characters at most, no slash.
            3. Write the skill in Markdown: a first sentence that says what it does, then the steps or the rules, short and concrete, in the order they are done. Do not use three backticks inside it.
            4. End your answer with the skill in a block fenced by three backticks and the word branchy. The first line of the block is "skill: " and the name; the text of the skill begins on the next line. Branchy keeps what is in that block as a skill of the owner and tells him its name. Nothing else of your answer is kept, so say outside the block only what the owner should know.
            """),
        Our("shop-pages", """
            Lays out the home, list and product pages of a shop.

            1. Read the brief and the list of products.
            2. Home: one large picture, three rows of products, the newsletter.
            3. List: filters on the left, 24 products a page.
            4. Product: pictures left, price and sizes right, the cart button always in view.
            5. Look at each page at 390 and at 1440 wide.
            """),
        Our("product-photos", """
            Product pictures on one background, in three sizes.

            1. Take the pictures from the folder you are given.
            2. Put every product on the same light grey background.
            3. Save each one 400, 800 and 1600 wide, as .webp.
            4. Name the files after the product number.
            """),
        Our("landing-copy", """
            A headline, three reasons and one thing to do.

            1. Ask who the page is for if the brief does not say.
            2. Write one headline of at most eight words.
            3. Write three reasons, one line each.
            4. End with one button: one thing to do, two words.
            """),
        Our("character-sheet", """
            Front, side and back of a character from one picture.

            1. Read the approved picture; change nothing about the design.
            2. Draw the character from the front, the side and the back, in the same pose.
            3. Keep the three views on one line, feet on the same ground.
            4. Flat light, no background.
            """),
        Our("game-asset", """
            From a mesh to a file the engine can load.

            1. Check the scale and the pivot.
            2. Clean up the mesh; keep the silhouette.
            3. Bake the materials to one set of maps.
            4. Export .fbx and open it in the engine once.
            """),
        Our("server-report", """
            Disk, memory, certificates and errors of the week.

            1. Read disk and memory of every server.
            2. List certificates that end within 30 days.
            3. Count the errors of the week by kind.
            4. Write the report on one page, the worst first.
            """),
        Our("test-plan", """
            What to test for a feature, by risk.

            1. Read the feature and the code it touches.
            2. List what can go wrong, the costly things first.
            3. Write one test for each, named after what it protects.
            4. Say what you did not test, and why.
            """),
        .. FromOthers(),
    ];

    /// <summary>The skills other people wrote: the files of the folder OurSkills, each named like its skill, in the order of their names.</summary>
    private static IEnumerable<Skill> FromOthers()
    {
        const string mark = "skill:";
        var program = typeof(Skills).Assembly;
        foreach (var file in program.GetManifestResourceNames().Where(n => n.StartsWith(mark, StringComparison.Ordinal)).Order(StringComparer.Ordinal))
        {
            using var reader = new StreamReader(program.GetManifestResourceStream(file)!, Encoding.UTF8);
            yield return Our(file[mark.Length..], reader.ReadToEnd().Replace("\r\n", "\n", StringComparison.Ordinal));
        }
    }
}
