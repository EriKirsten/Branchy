# Round 36, a task of a group: `t3-src/T3Work.txt`

Read `PORTING.md`, `REVIEW-common.md`, then `R36-common.md`, then this. Write only `T3Work.txt`.
States now: (default), agent, accepted, review, limit, hand, handed, each, talk, waited, setup, files, question,
simple, side, theirs, question2, question3, take, studio, menu, lead, file, held. Keep them unless a point changes
one. He likes this screen a lot ("I want to keep this forever" about side by side); most points are repairs.

## His points

1. **No "Replied" in the head of the opened task (state `review`).** He is inside the conversation, so the word
   there makes no sense. "Replied" belongs in lists: in the agents' column on the card of an agent whose answer he
   has NOT opened (not the conversation he is reading), and on the left side. Rework `review` so it shows that:
   he reads the lead's conversation; another of his agents answered meanwhile and its card carries `Replied`.
2. **"Share" on every answer of an agent, with a choice where.** Under each answer of an agent stands "Share"
   (not "Share in the group chat"). A press opens a tiny pop-up with two lines: "In the task's chat" and
   "In the group's chat". (Agents never write into a chat by themselves; an answer gets there only when a person
   shares it.) After sharing, the line under the answer says where it was shared. New state `share` (the pop-up).
3. **The tab "People" is called "Chat"** (it is the chat of the people on the task). State `talk` keeps its name.
4. **A finished agent says "Finished"** with a small check (pattern 6), so he sees at once which of the lead's
   agents ended their work. And the lead's own card shows that it got it: a line in the lead's list such as
   `Got Opus 5.5's result  14:17`.
5. **A used-up subscription can always be dealt with.**
   - The card "wait or switch" above the box (state `limit`) STAYS there as long as one of his agents that has
     not finished stands at 100%, until he switched it or chose to wait. It does not go away by itself.
   - The three-point menu of an agent whose subscription is used up has "Switch model…" (opens the same choice
     for that one agent). In state `handed` he found an agent at 100% with no way to change it: fix that case.
     An agent that is at 100% but already "Finished" needs nothing (its bar may stay red).
   - The tick "resume by itself when the tokens are back" is drawn the way Settings has it (ticked here). No
     visible change, just keep it ticked by default in every state.
6. **Without a lead (state `each`): the line above the box shows ALL of his agents that run right now.** Not only
   the one he talks to. Up to three, each as: its small face, its working word and step, cut short, separated by
   commas; if more than three run, `+N` at the end, and the pointer on `+N` opens a small pop-up that lists the
   others (face, model, word, step). Only his own agents. New state `eachmany` (five of his agents run: three
   shown, `+2`, the pop-up open).
7. **Other people's agents: one conversation per person, not per agent.** His own agents each have their own
   conversation. For Lena, a press on LENA (the head of her part; not on one of her agents) opens her one
   conversation with all her agents: read only, and inside it small divider lines say which agent a stretch
   belongs to (her prompt "to Haiku 5.5", the answer with Haiku's face, then a divider and the part with her
   other agent). Give Lena two agents in this state. Rework state `theirs` to show exactly this. Her agents'
   cards in her part are no longer pressable one by one; her head is.
8. **Before the first message (states `setup`, `lead`).**
   - Nothing is predefined at the right: before a message the agents' column shows only the agent he is about
     to write to. A lead has no agents under it until it asks for them.
   - At the box, small buttons (as now): the model, the mode, and **"Lead"** (a switch-button: this agent leads).
     When Lead is on, one more button appears beside it: **"May use"**; its pop-up has a tick list of the models
     the lead may bring in (his own models, by subscription) and one choice under it, "New agents": "Ask me each
     time" / "Add without asking". State `lead` shows this pop-up open.
   - While the lead thinks it adds agents at the right, one by one. With "Ask me each time" each comes as the
     card he already knows (state `accepted` shows the result); with "Add without asking" they just appear
     (`msgin`).
9. **A task can hold both: a lead with its agents, and agents on their own.** A new agent he adds with "+ Agent"
   stands on its own; it is NOT hung under the lead automatically (he saw that and did not want it). He connects
   them himself: dragging one of his agents onto the lead's card hangs it under the lead; dragging it out to the
   part "On their own" under the lead's tree takes it back. The same two moves are lines in the agent's
   three-point menu ("Put under Fable 5.2" / "Take from the lead"). Dragging between agents of the same lead only
   changes their order (that is fine, he found it unimportant). The drop place that appears while dragging must
   say what it does by its look (the lead's card lights up; the "On their own" part lights up), because he did
   not understand the empty corner that appeared. New state `mixed` (a lead with two agents and one agent on its
   own); `menu` shows the new lines.
10. **Every edit can be opened, also in the cards at the right.** A line like `Edit docs/task-report.md +6 −2` in
    an agent's card, and every edit in the steps under "Worked for …", has the small arrow and opens to the
    changed lines (as the conversation screen's `diff`). He found edits without it here. New state `diff`.
11. **Faces changed whenever he pressed a file in the Files tab (state `files`)** (pattern 8): find why and stop
    it. Faces move only by what their agent does, and react to the pointer only when it is on them.
12. **Side by side (state `side`, `held`) has layout bugs; the idea stays exactly as it is.**
    - The box of a column grew to fill the whole card as soon as he typed, and the card spilled out of its row.
      The box follows pattern 4 (one line, grows to at most about five lines); the conversation above it takes
      the rest and scrolls; a card never grows past its column.
    - Each box needs the "+" to add a file (pattern 4), left of where Send appears.
    - With many agents (he made nine) the columns became so narrow that the text broke word by word, heads ran
      into each other and the two signs of a head (open big, three points) floated outside. A column is never
      narrower than about 300px. If they do not fit, the whole row scrolls sideways (a thin scrollbar at the
      bottom); the parts of the people follow each other to the right (You, Lena, the next person), each under
      the person's head, and he scrolls to see them.
    - A head never overlaps: face, name (cut with "…"), state word, then at the right end the two signs.
    - The sign "open big" brings that agent into the main conversation view, as now.
    - New state `sidemany` (nine agents of his: the row scrolls, nothing is squeezed).
13. **Side by side with a lead looks different from agents on their own** (he asked for another picture for it).
    Draw: the lead and its agents stand together in ONE frame. The lead's conversation is the first, wider
    column, with the only box (everything goes through the lead); its agents are narrower columns to its right
    inside the same frame, hung on a branch line that runs along the top from the lead (the tree of the right
    column laid on its side); they have no box, only their work and "Ask the lead". Agents on their own stand
    outside the frame as columns with their own box, as in `side`. New state `sidelead`.
14. **The Studio pop-up (state `studio`) must not offer kinds.** A task has one studio or none. With one: a small
    pop-up with a still preview (two or three grey tiles), a line like "4 things · changed 14:20", "Open studio"
    (to `T3Board.dc.html`), and three points with "Delete studio…" (asks first). Without one (new state
    `nostudio`): "No studio yet" and one button "Create studio". Remove the kinds, the names Figma / Penpot /
    Adobe, and the words "Take it off".
15. **Questions (states `question`, `question2`, `question3`)**: with a lead every question reaches him through
    the lead, whatever kind it is; he never talks with a sub-agent. That is how it is drawn; keep it.
16. Opened files (state `file` and any file elsewhere) use `T3Viewer`. The Files tab stays as it is (he said it
    is right: by day, no lines between the rows of a day).
17. The main box follows pattern 4 (grows, "+", chip, drop overlay): new state `drop`.

Report as `R36-common.md` asks.
