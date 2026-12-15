# Round 36, a group: `t3-src/T3Group.txt` and `t3-src/T3Groups.txt`

Read `PORTING.md`, `REVIEW-common.md`, then `R36-common.md`, then this. Write only these two files.
States of T3Group now: (default), chat, newtask, info, archived, people, people2, invite, agents, agents2, files,
setup, newgroup, profile, rowmenu, delete, taskinfo, drag, pins, file, profile2. Keep them all (people and people2,
agents and agents2 both stay: he compares versions).

## His points

1. **Chat, the column at the right (state `chat`).** Four parts, in this order, each with a small head (name and a
   number) that folds its part with a press:
   - **Online**: the people who are here (as now).
   - **Agents at work**: the agents working now, each with its face (moving), its model, its task. The number in
     this head is the one that rolls (the `reel`); he likes it but it is "not prominent enough": make this number
     clearly bigger and brighter than the other heads (for example 15px/600 `$t1` in a small `$pick` tile), so the
     eye catches it when it changes.
   - **Waiting for you**: agents that stopped and want something, or answered and nobody opened it yet, each with
     its word at the right (`Approve`, `Asks`, `Replied`). Only those that concern HIM (his own agents, or tasks
     he is on).
   - **Offline**: the people who are not here (dim, as now).
   - Movement: when an agent stops working, its row leaves "Agents at work" with class `goaway` (slides a little
     aside, fades) and appears in "Waiting for you" with `msgin`; the number rolls down by one. The example timer
     (4000 ms) should move ONE agent across once, some seconds after the board opens, and then leave things alone
     (no endless loop of rows jumping).
   - When he opens an agent's answer it leaves "Waiting for you". Under the four parts stands one more folded
     line, "Seen" with a number: the agents whose answer he already opened; a press unfolds it. Drawn folded.
     New state `chatseen` with it unfolded.
2. **Pinned messages (states `chat`, `pins`).** The pinned message that shows in the bar is the pinned one whose
   MESSAGE is the newest, not the one pinned last. (If he pins today's message first and then one from Friday,
   the bar still shows today's.) The list in `pins` is ordered the same way, newest message first, each with its
   day and time.
3. **People, a third version (new state `people3`, board under `people2`).** He does not like the second version's
   "Tokens this week" with bars ("how would I know whether that is a lot?"), nor "Time worked", nor "Messages"
   ("mine or the agents'?"). What an owner must see is: which subscriptions each person has, what their agents are
   doing right now, and how each person controls them. Draw one table, a row per person:
   picture, name, role | their subscriptions (one small line each: name and how full, the bar red at 100%) |
   their agents in this group as small faces (moving if at work; under the pointer the face's tip says the task)
   with a count like "2 at work · 1 waits" | how they let agents work: the mode their agents mostly run in
   (`Manual`, `Auto`, … use the mode names of `T3Term.txt`) | how many agent requests wait for that person
   (a `badge ask` with the word and a number, or nothing).
   Keep "Seen as" from the second version if it has it. No bars for tokens, no time, no message counts.
4. **Set up (state `setup`) saves only with Done** (pattern 3 of `R36-common.md`): Done saves, × closes without
   saving, a press beside it after a change shakes the dialog and shows the red line in the middle of the foot.
   New state `setupshake` (after a press beside it: the red line shown). The same rule for the New group dialog
   (`newgroup`) and New task (`newtask`).
5. **Agents, second version (state `agents2`).** Remove "Not used by …" at the right of each model's head
   entirely. A model's part lists every agent of that model that is ON A TASK, also when it stands still
   (stopped, finished, waiting): a person's agent that is on a task shows with that task and its state word, not
   only the ones working now. Models nobody has on a task stay in "Not used" at the bottom.
6. **Files (state `files`).** Remove the bar "Sent in the chat 5". Group the files by day the way the task screen
   does (`T3Work.txt`, tab Files, he said that one is right): the day as a centred line, and under it the files
   of that day as ONE block (a framed, slightly lifted box holding its rows, no line between the block and the
   next day other than the day line); each row keeps who sent it, the name, from which agent, the size and the
   time at the right.
7. **New group (state `newgroup`): the picture.** He likes how name and description are written; he does not like
   the picture part. Draw: a row of about eight ready-made signs to pick from (the letter tile in a few shapes
   and simple line signs), and beside it "Upload a picture". Under it one short grey line with the rule:
   "PNG, JPG or WebP · up to 2 MB · shown as a square". The same picture part in `setup`.
8. **Info of a task (state `taskinfo`): people in front, their agents hanging under them.** He liked this idea
   and wants it exactly so: the person's picture and name first; that person's agents under the name, set in a
   little to the right, each joined to the person by a thin line (the branch line of `T3Work.txt`'s lead column),
   each with its face, its model and what it did; at the right of every line (person and agent) the tokens and
   the time. The next person follows the same way. This is THE way to show that agents belong to a person; use
   it wherever this screen lists a person's agents (also point 10).
9. **Delete a task (state `delete`): type its name** (pattern 2 of `R36-common.md`): one line that says what goes
   (its conversation, its files, the work of its agents), a field, the red button dead until the name matches.
   New state `deletetyped` (the name typed, the button alive).
10. **A person's profile opened from the chat's right column (state `profile`).** It shows the person (picture,
    name, role, online) and under the name, set in to the right with the branch line, the agents this person has
    in the group; an agent that works right now moves its face and says its working word with its step
    ("Reading… delivery.ts", class `shine` on the word), one that stands still says its state. Keep the buttons
    Subscriptions / Tasks. `profile2` (seen by a Viewer) keeps the agents but no subscriptions.
11. **Three points on a group's line in `T3Groups.txt`** (pattern 1): Pin / Unpin (takes effect at once, up to 20
    pins now, not 3), Info (opens `PopT3GroupSetup.dc.html`), Leave group…, and for the owner Delete group…
    (pattern 2, typed name). New states for T3Groups: `menu` (the pop-up open on one group), `delete`.
12. The chat's box follows pattern 4 (grows, "+", chip, drop overlay): new state `chatdrop`.
13. Opened files (state `file` and anywhere else) use `T3Viewer`; the file of `file` keeps its name; give `text`
    for the csv / md files of this screen.
14. Patterns 5, 6 and 8 of `R36-common.md` (no "Replied" inside an opened thing; "Finished"; faces stay still).

Report as `R36-common.md` asks, for both files.
