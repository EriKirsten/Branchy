# Round 36, a person: `t3-src/T3Person.txt`

Read `PORTING.md`, `REVIEW-common.md`, then `R36-common.md`, then this. Write only `T3Person.txt`.
States now: (default), call, files, add, togroup, file, callbig, callsmall, callshare. He likes the call and the
Files button.

## His points

1. **Adding someone to a group is an invitation with steps, not one press.**
   - "Add to a group" (state `togroup`) lists his groups. A press on one asks: "Invite Lena to Client product A?"
     with Cancel / Invite (new state `toconfirm`).
   - After Invite, a card appears in THIS conversation (new state `invited`): the group's sign and name,
     "Invitation sent", and for him "Withdraw". Lena sees the same card with the button "Join group".
   - What the invited person sees is drawn from HIS side with another example: Tim invited him to a group. New
     state `invite`: Tim's card in the conversation with "Join group". A press opens a big pop-up (new state
     `join`): the group's picture, its name, what it is for, the people who are in it (pictures and names), the
     models that may work there (faces), and the buttons "Not now" / "Join". Only after "Join" is he in the group.
2. **The strange message.** In the conversation one of his messages stands as "Answered in Client product A" with
   a line of text, written differently from every other message. He does not want that: every message is a
   normal message. A task, a group or a person can be MENTIONED inside the text and shows as a link in it. So:
   - make that message an ordinary one whose text mentions the task as a link (for example: "Looked at the
     delivery block in #Checkout screen redesign, it is fine now.");
   - in the box, `@` opens a small list to pick from: people, groups and tasks (new state `mention`), like the
     `@` of the conversation screen (`T3Term.txt`, state `mention`).
3. **The box** follows pattern 4 of `R36-common.md`: several lines (he could not write more than one), "+" for a
   file, the chip, and the drop overlay over the whole screen when a file is dragged in. New states `lines` (a
   message of three lines being written), `drop`, `attached`.
4. **The call.**
   - The headset sign switches off BOTH what he hears and his microphone; a second press brings both back. The
     microphone sign switches only the microphone. (Draw the muted signs with a stroke through them.)
   - A camera sign beside the microphone (camera on / off).
   - "Share screen" first opens a pop-up to choose WHAT to share: his screens and open windows as small tiles, a
     switch "Share sound", and Cancel / Share. Only then it shares. New state `sharepick`.
   - Whoever speaks is marked: the picture grows a little and a white ring breathes around it (class `speak`).
     Never red.
   - **The pinned call lives on the left side, not in a bar on top.** State `call` (the bar pinned on top) goes
     away. Instead pass `call="tim"` to `T3Rail` in every call state: Tim's line there becomes the call (the left
     side draws it), it stays while he moves through Branchy, and a press on it opens the big call. Rework:
     `call` = he is in a call and is reading the conversation; the page shows nothing of the call except a small
     grey line in the head ("In a call · 12:40"); `callbig` = the call as the whole page (keep); `callsmall` (the
     small card in the corner) is removed, the left side replaces it; `callshare` keeps (pass `share="true"` too).
5. **Circles.** A circle (people only) stands in the left side's People part, drawn by the left side. Add one
   state `circle`: the conversation of a circle with Lena and Tim (the head shows the two pictures overlapping
   and the names; messages show who wrote). Use `cur="circle"` for the left side there.
6. Opened files (state `file`, and the Files list) use `T3Viewer`. Add state `video`: a short screen recording
   (`checkout-walkthrough.mp4`) opened, to show that a video plays.
7. Patterns 5 and 8 of `R36-common.md`.

Report as `R36-common.md` asks.
