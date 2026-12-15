# The owner's review of the Third look (28 November): what applies to every screen

The owner reviewed every board and said: the third look is right, keep everything, adjust the points below. He
wants care, not speed. Read `PORTING.md` in this folder first (the folder, the source format, the rules of the
look, how to check your work); it still holds. This file adds what changed for everyone. Your own task file adds
what changes on your screen. **Keep everything that is on your screen now unless a point says otherwise, keep the
names of the presets that exist, and add no function that is not asked for.**

## Pieces that changed (already done, do not edit them)

- **`T3Face`** now shows its own name under the pointer (a small hop, a "!" and the name above it). So: remove
  every `data-tip` or `title` that sits on an element wrapped around a face. Props: `who`, `size`, `state`
  (`think` `read` `write` `run` `ask` `rest`, new: `stop` = you stopped it, eyes half closed, greyer; empty =
  awake, blinks now and then), `ring`, `tip="false"` (no name, for places where the model's name already stands
  right beside the face), `note` (text after the name in the tip, for example `note="Reading delivery.ts"`:
  the tip then reads "Opus 5.5 — Reading delivery.ts").
- **`T3Rail`** was rebuilt (three pinned terminals, three pinned groups, a fold that opens under the pointer).
  Props: `place` (home|groups|terminal|board|market), `cur`, `small`, `w`, `pins` (ids separated by commas, for
  example `pins="store,signal,task"`; the default is exactly that).
- **`T3Models`** keeps the favourites between openings.
- The place and the screen that were called **Board are now called "Studio"** in every visible word. File names
  stay (`T3Board.dc.html`, `PopT3Board…`), and `place="board"` stays.
- The Groups place now leads to a new page `T3Groups.dc.html` (all groups). `T3Group.dc.html` is one group.

## Words

- What needs him is one word on soft red (`<span class="badge ask">`): **Approve** (an agent wants his go-ahead
  to do something), **Asks** (an agent asks him a question), **Replied** (an agent answered and he has not opened
  it yet). The words "Asks you" and "Review" are gone.
- What an agent does, as a word with "…": Thinking… Planning… Reading… Searching… Fetching… Editing… Writing…
  Running… Testing… Building… The face follows: think (Thinking, Planning), read (Reading, Searching, Fetching),
  write (Editing, Writing), run (Running, Testing, Building).
- A timer that walks an agent through example steps ticks every **4000 ms**, not faster.

## Reusable movement (classes in `_shared.css`, read the end of that file)

- **The working word shines**: give the word ("Reading…") the class `shine`.
- **A step that changes**: the old line leaves upward and fades, the new one comes from below. Pattern (the
  container is `position: relative`; `prev…` is the step before, `stepCls` / `goneCls` flip between a and b each
  time the step changes so the animation runs again):
  `<span style="position: relative; …"><span class="{{goneCls}}">{{prevWord}} {{prevStep}}</span><span class="{{stepCls}}">…the current word and step…</span></span>`
  with `stepCls: n % 2 ? 'stepa' : 'stepb'`, `goneCls: n % 2 ? 'gonea' : 'goneb'`.
- **Something new arrives** (a message, an answer, a card, an opened diff): class `msgin`.
- **A pop-up** keeps class `pop` with its `transform-origin` at its button; **a dialog** keeps `shade` + `dlg`.
- **A number that counts** (how many agents work, and so on): one `reel` per digit:
  `<span class="reel"><span style="transform: translateY({{d.y}})">0&#10;1&#10;2&#10;3&#10;4&#10;5&#10;6&#10;7&#10;8&#10;9</span></span>` with `y: '-' + digit * 1.5 + 'em'`.
  Show at most 9999, then "9999+".

## Patterns he asked for on several screens

- **Send shows only when something is written.** With an empty box there is no Send button.
- **An answer shows the face of the model that wrote it** (small, 16 to 18 px, at the start of the answer).
- **Files, wherever they are listed**: grouped by day, each day under a centred line
  `<div class="dayline">Friday 27 November</div>`, the time of each file at the right of its row. A press on a
  file opens a **viewer pop-up** (a dialog: the name, the size, a "Download" button, a close sign, and under it a
  plain preview that fits the kind: a picture as a grey drawing, text or a table in mono lines). A file never
  leads to the Studio.
- **A "New …" button that has several ways**: the button opens a small pop-up with the ways (one line each);
  picking one opens a bigger dialog for that way.
- One line of text that may be too long is cut with "…" (class `cut`), never wrapped.

## Check your work

As in `PORTING.md`: `node t3-one.js <Name> ",state1,state2"` from the scratchpad folder, then look at every
state in your own browser tab at `http://localhost:5377/<file>` (the server is running). Other agents work at
the same time on other files: edit only the file(s) named in your task, use only your own tab, and close it when
done. Report as `PORTING.md` asks: the states with a board title each (new or changed ones), the last output of
the check, what you left out and why, what you were unsure about.
