# Review: a person (`t3-src/T3Person.txt`) and the Studio (`t3-src/T3Board.txt`, `t3-board-test.js`)

Edit only those three files. Read `PORTING.md` and `REVIEW-common.md` first. Keep the presets that exist and add
the new ones named below.

## A person (`T3Person.txt`; presets call, add, files)

1. **The task card in a message goes.** ("How can she make that button? It makes no sense.") A person can only
   **mention** a task or a group inside a message: the name stands in the text as a small link (the group's
   letter tile and the name, or the task's name), and a press opens it (`T3Work.dc.html`, `T3Group.dc.html`).
   Lena's message becomes "Can you look at Checkout screen redesign before noon?" with the task mentioned.
2. **Two ways to bring people together**, and they must look different:
   - "Add people" (exists): makes a **circle**, people only, no tasks. Its sign is the circles of its people
     overlapped. Show how many fit: "3 of 10".
   - New, beside it: "Add to a group": puts Lena into one of his work groups. A small pop-up lists his groups
     (rounded tile, name; the ones she is already in are ticked and grey). Preset `togroup`.
3. **Files**: days as centred lines; a press on a file opens the viewer pop-up with Download (REVIEW-common). It
   does not lead to the Studio. Preset `file` (the viewer open on a picture).
4. **The call** has three sizes. `call` (exists): the bar pinned on top, now with two more sign buttons,
   "Bigger" and "Unpin". New `callbig`: the call as the whole page: two large tiles (Lena, him), the shared
   screen when one is shared, the same buttons under it, "Smaller". New `callsmall`: unpinned, a small card in
   the bottom right corner over the conversation (two small circles, the time, microphone, end, a sign that
   pins it back, a sign that hides it).
5. Messages arrive with class `msgin`; the thumb pops in the same way; "Lena is writing" stays.

## The Studio (`T3Board.txt`; presets two, hand, frame, note)

The owner: "Leave it for now", with these changes.

1. Every visible "Board" becomes "Studio".
2. **The Frame tool becomes a pen.** "What I normally do is circle something. When I circle a part of the
   studio, it turns into a picture and goes to the chat, as the part I want to talk about." Tool P, "Pen":
   he draws a loop by hand around something; on release the looped part becomes a small picture chip in the
   message box ("Part 1", with a tiny drawing) the same way picked things become chips now; the loop stays on
   the studio as a thin line until the message is sent. Beside the tool, three small ink colours to choose
   (`$t1`, `$red`, `$green`). The Frame tool and its key are gone. Rename the preset `frame` to `pen` (a loop
   drawn around step two, its chip in the box).
3. **An agent's pointer.** While an agent makes something on the studio, a small pointer arrow stands at the
   thing it is working on, with the agent's face (14 px) and its name on a small tag beside the arrow. It moves
   in steps with the example timer. It replaces the small "Writing…" tag on the thing being made, or sits with
   it, whichever reads better.
4. The behaviour test `t3-board-test.js` has tests about the frame: change those to the pen (a loop is drawn,
   its chip appears, it is named in the message), keep every other test, and get all of them to pass. Say in
   your report which tests changed.

Run `node t3-one.js T3Person ",call,add,files,togroup,file,callbig,callsmall"`, `node t3-one.js T3Board ",two,hand,pen,note"`
and `node t3-board-test.js`, and look at every state.
