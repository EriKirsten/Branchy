# Review: a task of a group (`t3-src/T3Work.txt`): rethink it

Edit only `t3-src/T3Work.txt`. Read `PORTING.md` and `REVIEW-common.md` first, then `t3-src/T3Term.txt` (a
conversation with one agent; another agent is changing that file right now, so read it for the idea, not for
exact lines). This screen needs more than small changes: the owner asked to rethink how a task works. Keep the
visual parts he praised and rebuild around the idea below. Other screens link to `T3Work.dc.html` and
`PopT3WorkReview.dc.html`; both must keep existing.

## What he said

- "A task has to be basically the same as the normal terminal, only that the people can read what you are doing."
  A lead is **an option**, not what every task has.
- "If there is more than one person: I have my agents in the task, and you have your agents in the same task. I
  have my part with my agents, you have your part with yours. I can see what you do with yours and you can see
  mine." Nobody uses another person's agent.
- He likes the right column very much (the lead on top, a line with a branch to each agent) and wants that way
  of showing agents used for the task in general. Without a lead: the same cards, no lines.
- On the right column of agents he found the idea: "when an agent answers, it gives a little shake and then it
  writes here in the chat" (the left side).
- Lead | People | Files: when he looks at Files or at the talk of the people he does **not** want the column of
  agents; it belongs to the work only.
- "Accept / Send back" when the lead says it is done: he does not think that exists; take it out.
- When a subscription runs out: wait, or switch. Switching has to say **which agent goes on with which model**:
  if the lead and another agent ran on the same subscription, each of them gets its own new model. A small
  checkbox "Resume by itself when it is back". A model on his own computer has no percent; show it its own way.
- The sentence "The first Claude Max is back at 16:00" after switching: take it out.
- Agents side by side (the old 7g): "almost there". The plus to add an agent belongs at the top right, not at
  the bottom. The sign that opens one agent big stays inside each agent. He wants to drag an agent by its head
  into another column (the columns grow down and to the right), and a way to delete an agent that asks first.
- The set-up "before the first message" as a page of switches: he did not like it. Think of another way.
- A question that reaches him through the lead: right. The answer can be two buttons, or a list to tick, or his
  own text. Show all three.
- Each agent needs a small way to say "resume by itself when its tokens are back".
- Files: days as centred lines (REVIEW-common). The Studio is a pop-up as in the conversation: a task has its
  own studio.

## The design to build (decided by the lead designer; follow it)

**Header:** the face of the agent he talks to, the title, the tile and name of the group, the state word
(Approve / Asks / Replied on soft red, or grey "Paused until 16:00"), the people (maker with the crown), then
the tabs **Work | People | Files**, then "Studio" (small pop-up at the top right: make one, or Open →
`T3Board.dc.html`), then on the Work tab only: a view switch with two signs, "Conversation" and "Side by side",
and **"Agent"** with a plus (opens `T3Models`; the new agent appears in his part).

**Work tab, view Conversation** (the default): two parts.
- Left, the conversation, drawn exactly like a conversation with one agent: his messages on the raised ground,
  each answer free under it with the small face of the agent that wrote it, turns folded into "Worked for …",
  what the agent does this moment directly above the writing box (face, shining word, step, no time), the box
  with the model button, the mode button, Stop while it works, Send only when something is written. "Share in
  the group chat" stays under an answer.
- Right, a column 330 wide: **the agents of the task, in parts by person.** First "You" with his agents, then
  each other person ("Lena") with theirs. An agent is a compact card as now: face (moving), name, subscription
  with its thin meter, its job in one line, its last three steps, what it does now. A card of his can be
  dragged by its head to change the order. Each card has a small "…" menu: Open big (→ view Side by side with
  that one first), Resume by itself when its tokens are back (a tick), Take off the task (asks first).
  - **With a lead** (his part only): the lead card on top, the line with a branch to each of its agents, as now.
    He talks to the lead; the other cards of that part say "Ask the lead" as now.
  - **Without a lead:** flat cards, no lines. A press on a card of his picks who he talks to: the left side
    becomes the conversation with that agent and the card is marked. When an agent finishes an answer its card
    gives one small shake (a class with a short keyframe) and the answer comes into the left side (`msgin`).
  - A press on a card of **another person** shows that agent's conversation at the left to read: the box is
    replaced by one grey line "Lena's agent. You can read." and nothing can be sent.

**Work tab, view Side by side:** every agent of the task as a narrow conversation in columns, as the old "each"
board, grouped the same way (his first). His cards can be dragged by the head into another column or lower in
the same one; while one is held the others make room. Each has the sign that opens it big (back to view
Conversation with that agent picked) and the "…" menu. The plus is in the header, nothing at the bottom.

**Before the first message** (replaces the page of switches): the task opens in view Conversation with its
agents on the right as cards that say "Not started". The choices are small buttons, one each, in the row of the
writing box: who he writes to or who leads ("Lead: none" / "Lead: Fable 5.2", a small pop-up with "No lead" and
his agents), the mode, and in the head of his part of the right column a tick "Resume when tokens are back".
No sentences that explain.

**People tab:** the talk of the people on the task, full width, like the chat of a group (copy it from
`T3Group.txt`), no column of agents. **Files tab:** full width, by day, viewer pop-up.

**When a subscription is used up:** the card above the box says "Fable 5.2 is paused · Claude Max is used up
until 16:00", a small tick "Resume by itself when it is back", and two buttons: Wait, and "Switch". Switch opens
a list with **one row per agent that ran on that subscription** (the lead Fable 5.2, and Opus 5.5): each row
shows the agent and a button with the model it goes on with (opens `T3Models`), the subscription and its
percent beside it, or "on this computer" with no percent; then one white button "Switch 2 agents". After it:
they go on, no sentence about the old subscription.

**A question:** a card above the box: "Fable 5.2 asks, for Opus 5.5" and the question, then one of three forms.

## Presets (wrapper boards are made from these names)

Keep with their meaning: (default) a task with a lead, working · `agent` he asks the lead about one agent ·
`accepted` the lead asked for a third agent and he accepted · `limit` used up, the card · `hand` Switch opened,
one row per agent · `handed` after switching · `waited` he chose to wait · `each` no lead, several agents of his,
view Conversation, one picked · `talk` People tab · `files` Files tab · `question` a question with two buttons ·
`setup` before the first message (the new way) · `review` now means: the agent answered and he has not read it
(the word "Replied"; no Accept, no Send back) · `sidelist` keep the name, same picture as the default.
Add: `simple` a task with one agent of his and Lena's agent in her part · `side` view Side by side · `theirs`
reading the conversation of Lena's agent · `question2` a list to tick · `question3` his own text · `take`
taking an agent off the task asks first · `studio` the Studio pop-up.

Run `node t3-one.js T3Work ",agent,accepted,review,limit,hand,handed,each,talk,files,setup,question,waited,sidelist,simple,side,theirs,question2,question3,take,studio"`
and look at every state. Nothing may spill out of the panel. In your report say plainly what you could not make
work the way it is described and what you did instead.
