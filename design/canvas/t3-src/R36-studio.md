# Round 36, the Studio: `t3-src/T3Board.txt` (and its test `t3-board-test.js`)

Read `PORTING.md`, `REVIEW-common.md`, then `R36-common.md`, then this. Write only `T3Board.txt`, and extend
`t3-board-test.js` in the scratchpad folder for the new behaviour (it must still end with 0 failed; run it with
`node t3-board-test.js`).
States now: (default), two, hand, pen, note. He said about the tools: "that's it, perfect" (select and drag, the
hand, T for text, the pen). Keep everything; the points are additions.

## His points

1. **The title on top switches the studio.** The title in the head ("Checkout screen redesign") is a button, like
   the title of a conversation: a press opens a list of the other studios he can go to (the studios of his
   conversations and of his tasks; each line: the face or the group's letter tile, the name, how many things),
   and a press on one goes there. There is one studio per conversation and one per task; a conversation or task
   without a studio is not in the list. New state `switch`.
2. **Pen.** Each loop he draws carries its small label ("Part 1", "Part 2"). Put a small "×" on that label: a
   press takes this one loop away (and its chip from the message). Ctrl+Z takes the last loop away. After the
   message is sent, all loops disappear (they exist only while he writes). State `pen` shows the labels with ×.
   New state `pensent` (right after sending: no loops, the message went with two parts).
3. **Select.** Dragging on empty ground draws a box, and everything it touches is picked; dragging a thing moves
   only that thing. Hand: drags the studio; Ctrl + wheel zooms. Make sure these work as said; new state
   `marquee` (a box being drawn over three things, two already inside it).
4. **Right click on a thing** (with Select or the Hand): a small menu that fits what the thing is. Always: "Mention
   in the message", "Copy", "Download", and last, red, "Remove". Before them the way to open it, by kind: a
   picture: "Open" (the shared viewer `T3Viewer`); a `.blend` or `.glb`: "Open in Blender"; a `.pdf`: "Open in the
   PDF reader"; a text: "Open". The menu's head line says what the thing is (its name and kind). Give the studio
   one `.blend` thing so this shows. New states `rightclick` (the menu on the .blend), `opened` (a picture opened
   in the viewer).
5. **The agent's pointer shows what the agent does.**
   - When it MAKES a new file: a placeholder stands where the file will be: black and white (a grey tile with a
     dashed frame and the name of the file to come), with a movement that shows it is being made (a light that
     sweeps across it, or the frame drawing itself); the agent's pointer sits at it in a different shape (the
     pointer with a small plus). New state `making`.
   - When it CHANGES a file that exists: its pointer sits on that file and the file is picked BY THE AGENT: a
     frame around it with the agent's small face tag at its corner (so it cannot be confused with his own
     selection), and the pointer in a writing shape (a small pencil stroke). New state `editing`.
   - With reduced motion nothing sweeps; the shapes say it.
6. Nothing on this screen may speak of kinds of studio; remove "Figma", "Penpot", "Adobe" if any stands here.
7. Patterns 4 (the box of the message: grows, "+", chip) and 8 of `R36-common.md`.

Report as `R36-common.md` asks, plus the last line of `node t3-board-test.js`.
