# Review: a conversation with one agent (`t3-src/T3Term.txt`)

Edit only `t3-src/T3Term.txt`. Read `PORTING.md` and `REVIEW-common.md` first. Keep every preset that exists
(ask, done, raw, modes, typed, steps, mention, connect, connected, slash, model, queued, sentnow, idle) and add
the new ones named below. `PopT3TermAsk` and `PopT3TermDone` are linked from other screens and keep their meaning.

What the owner said, point by point:

1. **The top.** The model and its effort are chosen in one place only: beside the writing box (keep that
   button). Remove the model button from the header. In its place the header has **one framed button that holds
   the face and the title of the conversation, with a small chevron: it switches the conversation.** It opens a
   pop-up list of his conversations (face, title, the letter tile when it belongs to a group, the word Approve /
   Asks / Replied when one needs him, a tick on the one he is in); a line leads to that conversation. Right beside
   that button a **pin** sign button (the pin drawing used on the Terminal page; filled when pinned). Pinning or
   unpinning changes the left side at once: pass `pins` to `T3Rail` (default `store,signal,task`; unpinned →
   that id leaves the list). At most three can be pinned; when three others are pinned the tip says "3 of 3
   pinned". The face in the header is the model chosen below and changes with it. The preset `model` now shows
   the model list opened from the button beside the box.
2. **Where the agent shows what it does.** Not in the flow of messages. It stands **directly above the writing
   box**, at its left edge: the small face, the word (class `shine`), the step in mono, with the step-change
   movement from `REVIEW-common.md`. **No time at the right.** When the turn is over the line goes away and the
   turn shows "Worked for 4:20 · 12 steps" as now.
3. **Edits can be opened.** "When it edits something I have to be able to click to see what it edited." In the
   opened steps of a turn, a step that edits a file has a small chevron; a press shows the change under it: a few
   mono lines, removed ones in red with "−", added ones in green with "+", line numbers in grey. The same for
   the step it is at this moment, when that step is an edit. In the Terminal view the change is printed under its
   Edit line. New preset `diff`: the steps open, one edit opened.
4. **Buttons at the right of the box.** With nothing written there is **no Send**. While it works and the box is
   empty: only Stop. Once something is written: Send (white), and while it works also "When it finishes".
5. **Sent while it works** (`sentnow`): remove the sentence under the message ("… reads this at its next step.
   It did not stop."). The message just appears (class `msgin`) and the agent goes on.
6. **Each answer shows the face of the model that wrote it** (16 px, before "Worked for …"; its name shows under
   the pointer by itself). Changing the model or the mode while it works applies from his next message: the
   answer in progress keeps its face.
7. **Kept message** (`queued`): the row says "Queued", then his text on one line (cut with "…"), then "Send now"
   and the × sign. Keep the button "When it finishes".
8. **Stopped** (`idle`): the text is only "Stopped". The face is `state="stop"` (also in the header). Under it a
   fold "Stopped after 0:48 · 3 steps" that opens what it had already done, because what is done is not undone
   by stopping. In the place of Stop there is now **Continue** (it goes on where it was; with text written,
   Send goes on with that message).
9. **Connected** (`connected`): the header must not print long titles. It shows "Reads 1" (the count); under the
   pointer, or on a press, a small list of the connected conversations, each with a × that ends the reading.
   The chip above the box stays, its title cut with "…".
10. **Connect** (`connect`): "Don't ask again" stands for every conversation, for good. Keep the card.
11. **Slash** (`slash`): two parts in one list that scrolls. First "Commands", about twenty that are Branchy's
    own, one short line each: /clear (start a new conversation in this folder; this one stays in Terminal),
    /compact, /model, /effort, /mode, /stop, /continue, /undo, /diff, /review, /connect, /studio, /pin, /rename,
    /schedule, /skill, /kit, /usage, /export, /help. Then "Your skills", the ones from his Market (/shop-pages,
    /product-photos, /landing-copy, /character-sheet, /game-asset, /test-plan). Last a line "More in Market" →
    `PopT3MarketSkills.dc.html`. /model and /effort open the model list beside the box as now; picking changes
    the button below and the face on top.
12. **Studio.** The button at the top right is called "Studio". Not every conversation has one. A press opens a
    **small pop-up in the top right corner** (class `pop`, origin top right), not another page: while there is
    none, it offers to make one and which kind: "Branchy" (its own), "Figma", "Penpot", "Adobe" (example kinds),
    then "Make it"; when there is one: its name, "Open" (→ `T3Board.dc.html`) and "Take it off". New preset
    `studio` (the pop-up open, none yet).
13. **Asks before a command** (`ask`): the word in the header is "Approve". The rest stays.
14. New things arrive with class `msgin`; nothing else is added.

Use the patterns in `REVIEW-common.md` (answer face, step change, Send only when written). When you are done,
run `node t3-one.js T3Term ",ask,done,raw,modes,typed,steps,mention,connect,connected,slash,model,queued,sentnow,idle,diff,studio"`
and look at every state.
