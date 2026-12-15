# The owner's second review of the Third look (29 November): what applies to every screen

Read `PORTING.md` and `REVIEW-common.md` in this folder first; they still hold (the folder, the source format, the
rules of the look, the words, how to check and look at your work). This file adds what changed for everyone in this
round; your own task file lists his points for your screen.

He liked the look and most of what is drawn. He wants care, not speed. **Keep everything that is on your screen
unless a point says otherwise, keep the names of the presets that exist, add no function that is not asked for,
and put no explaining sentences on the screen** (he does not read them; a screen must be understood without).
Where he was unsure and left the choice open, the task file says what to draw; do not invent more.

## Pieces (do not edit them; other screens use them too)

- **`T3Face`**: its name tip now places itself where there is room (above, below, right or left) so it is never
  cut. Nothing to do on your side, but: never put a face inside an element that is exactly the face's size with
  `overflow: hidden`, and remove any `data-tip`/`title` on a wrapper of a face.
- **`T3Viewer`** (new): THE viewer for an opened file, on every screen. Remove your own viewer markup and import it
  as the last child of your screen's root (the root is `position: relative`):
  `<sc-if value="{{hasFile}}" hint-placeholder-val="{{false}}"><dc-import name="T3Viewer" file="{{fileName}}" size="{{fileSize}}" from="{{fileFrom}}" on-close="{{closeFile}}" hint-size="100%,100%"></dc-import></sc-if>`
  Props: `file` (the name; the kind is read from its ending: png jpg webp gif = picture, mp4 webm = video, md txt
  json ts = text, csv = table, anything else = "no preview, Open in …"), `size` ("184 KB"), `from` (who sent or made
  it, short), `look="phone"` (a tall picture), `text` (the content of a text or table: lines separated by ` ~ `,
  cells by ` | `; give it for the files of your screen so the preview shows something fitting), `menu="true"` (its
  three-point menu open), `saved="true"` (after Download: it says where it went and offers "Show in folder").
  It covers the whole 1440 × 900 with its own shade; it has Download, the menu (Open, Open with…, Show in folder,
  Save as…, Rename, Copy; also on a right click on the file), a video plays. A file never leads to the Studio.
- **`T3Rail`**: new props besides `place cur small w pins`: `call="tim"` (you are in a call with Tim: his line in
  People becomes the call, with the time and, under the pointer, mute, stop sharing, hang up; a press opens the big
  call `PopT3PersonCallbig.dc.html`), `share="true"` (with `call`: you share your screen). It also has a gear beside
  "Erich" that leads to `T3Settings.dc.html` (a new screen; you may link to it where a setting is mentioned).
- **`T3Models`**: unchanged.
- Imports allowed: `T3Rail`, `T3Face`, `T3Models`, `T3Viewer`.

## New shared classes (already in `_shared.css`, read its last 25 lines)

- `drop`: the overlay while a file is dragged over a screen or a dialog (inside a `position: relative` box):
  `<div class="drop"><svg …></svg>Drop the file here</div>`.
- `shakea` / `shakeb`: a short sideways shake; flip between the two each time so it runs again (as with `stepa/b`).
- `warn`: a small red line of text that appears.
- `spin`: something that turns while a model reads or a list refreshes (a 14px ring: a circle with a gap).
- `goaway`: a row that leaves a list: it slides a little to the side and fades out.
- `speak`: a white ring that breathes around the picture of the person who is speaking in a call.
- `field`: a plain input. `hov` + `onhov`: an element with class `onhov` inside an element with class `hov` shows
  only while the pointer is over the `hov` element (and stays shown with `aria-expanded="true"`).

## Patterns he asked for on several screens

1. **Three points on a row.** Where a row has more to offer, a "…" sign button (`ic onhov`) appears at its end
   under the pointer; a press opens a small pop-up (`pop`, lines of class `opt`) right at it. A destructive line
   is last, after a hairline, in red text (`#f27f7f`).
2. **Delete asks, and for something big you type its name.** Deleting a task or a group (things many people lose)
   opens a dialog that says in one line what goes with it and has a field: the name must be typed exactly; the red
   Delete button is dim and dead until it matches. Smaller things (a file, a pin, an agent taken off, a
   conversation) keep a plain "Cancel / Delete" question.
3. **A dialog that changes something saves only with its button** ("Done" / "Save"). The "×" closes it without
   saving. A press beside the dialog does NOT close it when something was changed: the dialog shakes
   (`shakea`/`shakeb`), and a small red line (`warn`) appears in the middle of its foot: "Save your changes, or
   close with ×". When nothing was changed, a press beside it closes it as before. (Menus and small pop-ups still
   close with a press beside them.)
4. **The box where he writes** (a message to an agent, to people, a prompt in a dialog):
   - it grows with what is written: Enter sends, Shift+Enter makes a new line, up to about six lines, then it
     scrolls inside. Use a `<textarea rows="1">` whose height you set from the number of lines in the text
     (`Math.min(6, lines) * 21 + 'px'`); it must NEVER stretch to fill its card (see the bug in the task brief);
   - a small "+" sign button at its left end adds a file; an added file is a chip in the box (`name ×`);
   - dragging a file over the screen (or over the dialog the box is in) shows the `drop` overlay over that whole
     screen or dialog; letting go adds the chip. Draw it as a preset (state `drop`), since a drawing cannot be
     dragged onto: `onDragOver`/`onDrop`/`onDragLeave` on the root may set it too;
   - Send shows only when something is written or a file is added.
5. **"Replied" is a word for lists only** (the left side, a list of conversations, the agents' column). Inside an
   opened conversation nothing says "Replied": he is already reading it.
6. **An agent that finished its work says "Finished"** (not "Done"), with a small check sign before the word.
   ("Done" stays the name of the state of a task.)
7. **There is one studio per conversation and one per task**, made when something is first put into it. It has no
   "kinds": the names Figma, Penpot and Adobe must not appear anywhere. Details in the task files that have a
   Studio pop-up.
8. **Faces must stay still when he presses something that has nothing to do with them.** He saw agent faces
   change each time he pressed a file. A face's `state` and `who` must depend only on what that agent is doing,
   never on a counter that changes with any press, and a list of faces must not be rebuilt in another order
   because of an unrelated state. Look for this on your screen and fix it.

## Check your work, and report

As in `PORTING.md`: from the scratchpad folder `node t3-one.js <Name> ",state1,state2,…"` (it must end with 0 errors,
0 missing, no LINK or IMPORT line, no colour outside the allowed list), then LOOK at every state you changed or
added in your own browser tab at `http://localhost:5377/<Name>-<state|default>.html` (the server runs; use
`tabs_create`, pass your `tabId` to every browser call, `resize_window` 1440 × 900, switch animations off before a
screenshot as PORTING.md says, close your tab at the end). Imported pieces show in the drawings as they are built
in `branchy-v2/project/`; the left side there may still be the old one while you work, ignore that.
Other agents edit other files at the same time: write ONLY the file(s) named in your task. Do not publish, do
not touch `canvas.json`, `_rows.json`, `_shared.css`, the pieces or the server.

Report back, short:
1. The file(s) you wrote.
2. The full list of states that should have a board now, in the order they should stand, one per line:
   `state | title` (the default first with an empty state; the title under 90 characters, in his plain words, saying
   what the board shows). Mark NEW ones with `+` and say which old states are gone.
3. The last line(s) of the check.
4. Per point of your task file: done / partly (what is missing) / not done (why). Be exact: he reads the result
   board by board, and a point reported as done that is not there costs a whole round.
5. Anything you saw in the drawings that you could not fix.
