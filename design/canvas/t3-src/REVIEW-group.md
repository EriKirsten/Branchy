# Review: a group (`t3-src/T3Group.txt`) and the new page of all groups (`t3-src/T3Groups.txt`)

Edit `t3-src/T3Group.txt` and write the new file `t3-src/T3Groups.txt`. Touch nothing else. Read `PORTING.md` and
`REVIEW-common.md` first. Keep every preset of T3Group (chat, newtask, info, mine, archived, people, invite,
agents, files, setup, newgroup, profile) and add the new ones named below. He said the Tasks list "is already the
board" and is good; keep its look.

What the owner said:

1. **The top left of a group.** The line under the name says only the people ("5 people"); take "4 agents at
   work" out. The button with the sign and the name is **only for switching the group**: its pop-up (preset
   `info`) lists his groups (pinned ones first, each with its tile, name, a number of new messages or the word
   Asks), then "All groups" (→ `T3Groups.dc.html`) and "New group". What the group is and its set-up are no
   longer in that pop-up: put one small sign button "Set up" at the right of the header that opens the set-up
   dialog (preset `setup`).
2. **Tasks.** The switch at the right has three: Everyone | Shared with me | Mine. Every row gets a small "…"
   button (between the people and the last column) with a menu: Info, Archive or Bring back where it applies,
   Delete in red. Delete asks first in a small dialog ("Delete “Cart badge”? Its conversation, its 3 files and
   its studio go with it." Cancel / Delete). Info opens a pop-up with who made it, who is on it, its agents,
   and for each person the tokens used and the time. New presets: `rowmenu`, `delete`, `taskinfo`.
   A task can be **dragged** only to where a person decides: Paused, Done, Archived. While one is held, the
   other groups dim, those three are lighter with their bar a little higher, and the pointer is a closed hand.
   New preset `drag` (one row held over "Done"). If real dragging is too much, the state alone is enough; keep
   the menu as the way that always works.
3. **Chat.**
   - "Agents at work": the number stands at the right end of that line, as a counting number (class `reel`, see
     REVIEW-common), not beside the words.
   - Who writes: one name "Lena is writing", up to three names "Lena, Tim and Mara are writing", more than three
     "Several people are writing".
   - A thumb that is given pops in (class `msgin`).
   - **Pinned messages**: several can be pinned. The bar on top shows the newest and "3 pinned" with a chevron;
     it opens a list (who, the day, one line of text, a × that takes the pin off). A press on one goes to that
     message (in the drawing: that message is lit for a moment). The pin button on a message toggles. New preset
     `pins` (the list open).
   - The box of a shared agent answer stays exactly as it is; its title is one line, cut with "…".
   - A file in a message opens the viewer pop-up (REVIEW-common). New preset `file`.
4. **New task.** Agents: the list offers only the models the group allows; the owner and an admin may add any.
   "Also on it": when the people do not fit, a chip "Add" opens a small pop-up with a search field and the people
   (circle and name). Tag: tags are made by the people: "Add" opens a small pop-up to search or make a tag.
5. **Roles**, five now: Owner (made the group, cannot be changed), Admin, Manager, Contributor, Viewer (only
   looks; a client). One short line each in the role menu. Everywhere the old words Member and Guest stood, use
   Contributor and Viewer; Lena stays Admin, Tim is Manager, Mara Contributor, Jonas Viewer.
6. **People.** Leave the tab that exists as it is. **Add a second version** as preset `people2`, for him to
   compare: what the owner and an admin need to run a group. One table, few words: person, role, subscriptions
   (small chips), tasks (a number), tokens this week (a number in mono and a thin bar), messages, time at work.
   A press on a person opens their tasks under them with the tokens per task. At the top right a small switch
   "Seen as: Owner | Contributor | Viewer": a contributor sees names, roles and tasks but no tokens and no
   subscriptions; a viewer sees names and roles.
7. **Agents.** Leave the tab as it is. **Add a second version** as preset `agents2`: arrange it by model
   instead of by person (each model once: its face, who uses it, on which subscription, on which tasks, the
   tokens), with the same information.
8. **Files**: days as centred lines, the viewer pop-up (REVIEW-common).
9. **Set up** (dialog): the name, the sign (a tile he can change) and what it is for can be edited; the code;
   the makers of models allowed; and one more switch: "Skills may be made from this group's tasks".
10. **New group** (dialog): name, sign, what it is for, people; when the people do not fit, "+7".
11. **A person's pop-up** (`profile`): fewer words. The circle, the name, the tag, the role as a small badge,
    online or offline. Then two small tabs: "Subscriptions" and "Tasks". Tasks: the title and a state word; when
    an agent works on it, its face (with `note` = what it does) and the step. Message and Call stay. Add preset
    `profile2`: the same pop-up as a Viewer sees it (no subscriptions tab).
12. **`T3Groups.txt`, the page of all groups** (`T3Rail place="groups"`, no `cur`): a list page like
    `T3Terms.txt`. Header "Groups", the count, at the right "New group" (→ `PopT3GroupNewgroup.dc.html`). One
    line per group: tile, name, how many people, how many tasks, his role, the word Asks or a number of new
    messages, and a pin button (three groups can be pinned to the left side; "3 of 3 pinned" under the pointer
    when full). Groups: Client product A (pinned, Asks, Owner), Company (pinned, 3 messages, Contributor),
    Client product B (Admin), WaveZ (Owner). A quiet line at the bottom: "4 of 30 groups" (the free plan holds
    30). A row opens `T3Group.dc.html`. Presets: none needed beyond the default.

When done: `node t3-one.js T3Group ",chat,newtask,info,mine,archived,people,invite,agents,files,setup,newgroup,profile,rowmenu,delete,taskinfo,drag,pins,file,people2,agents2,profile2"`
and `node t3-one.js T3Groups ""`, and look at every state.
