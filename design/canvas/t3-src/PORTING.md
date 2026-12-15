# Bringing a screen into the "Third look"

Branchy is a desktop program for working with AI agents, alone and in groups. It is being designed as
pictures on a design canvas; nothing is built. The owner reviewed a page called "New look" and then chose a
newer visual system, the "Third look". Your job is to bring ONE screen from the New look into the Third look:
**every function and every state it has, nothing added, drawn by the rules below.**

Everything lived in a scratchpad folder of the session that did the port (call it S); it is gone:

- `S/branchy-v2/project/<Name>.dc.html`: the New look screens (your source to read). Do not edit them.
- `S/t3-src/<Name>.txt`: the sources of the Third look. You write or edit ONLY the file named in your task.
- Read first, in this order: `S/t3-src/_shared.css`, `S/t3-src/T3Terms.txt` (a list page), `S/t3-src/T3Group.txt`
  (tabs, a list with group bars, a chat, a dialog), `S/t3-src/T3Term.txt` (a conversation, pop-ups, a timer),
  `S/t3-src/T3Face.txt`, `S/t3-src/T3Models.txt`. They are the standard; copy their patterns.

## The source format

A source is plain text with parts that start at a line beginning with `@`:

```
@title One line that names the board
@props start
@css
(optional extra CSS for this screen only)
@body
(the template)
@logic
componentDidMount() { ... }      (optional)
renderVals() { ... return { ... }; }
```

The build wraps this into an artboard file. Colours and fonts are written as `$names` and replaced by the build:
`$ground $panel $lift $raised $pick $hair $frame $strong` (surfaces and lines, dark to light),
`$t1 $t2 $t3 $t4` (text: names, reading, controls, labels), `$green $red $gtint $rtint`, `$out` (the easing curve),
`$font $serif $mono`. Use these names everywhere, in the template and in strings of the logic. The only other
colours allowed are the person circles (`#1f3d3a #3d321f #4a2330 #27314d`), `#f27f7f` (red text on a dark ground),
`#45474e` (an unlit letter) and `rgba(0,0,0,…)` shadows. No other hex values.

Template rules (the canvas engine is strict):
- A hole is `{{name}}` or `{{item.name}}`. No expressions, no calls, no `!`.
- `<sc-if value="{{flag}}" hint-placeholder-val="{{false}}">…</sc-if>` (the value must be a real boolean).
- `<sc-for list="{{rows}}" as="r" hint-placeholder-count="3">…</sc-for>`. Every `{{r.x}}` used inside must exist
  on EVERY item of that list (the check reports `MISSING`).
- A piece: `<dc-import name="T3Face" who="{{m}}" size="20" state="{{f}}" hint-size="20px,20px"></dc-import>`.
  A callback to a piece is a hyphenated attribute: `on-pick="{{fn}}"` arrives as `pr.onPick`.
- Events: `onClick="{{fn}}"`, `onChange="{{fn}}"` (inputs, `e.target.value`). Pointer events as in the source
  you port, if it has them.
- State: start `renderVals` with
  `const pre = { name: { … }, … };`
  `const s = { …defaults, ...(pre[pr.start] || {}), ...(this.state || {}) };`
  The words `const pre = {` and the `name:` keys are read by the tools. Keep the preset names of the source screen.
- Every function you return must be safe to call twice in a row in every state, with a fake event
  `{ target: { value: 'Abcdefg' }, key: 'Enter' }` (the check does exactly that).
- A timer, when the screen shows an agent at work: see `componentDidMount` in T3Terms.txt (a `tick` in state).

Only these pieces may be imported: `T3Rail` (props `place` = home|groups|terminal|board|market, `cur` =
store|wavez|signal|task|groupA|company|lena, `small`), `T3Face` (`who`, `size`, `state` = think|read|write|run|ask|rest
or empty, `ring`), `T3Models` (`cur`, `many`, `tall`, `from`, `effort`, `on-pick(model, account)`, `on-effort`).
Do not edit them, `_shared.css`, `_wraps.json`, `t3-build.js` or any other screen. If you need a class that is
not in `_shared.css`, put it in your own `@css`.

Links: `href` only to boards of this look: `T3Home T3Terms T3Term T3Group T3Market T3Work T3Person T3Board`
(+ `.dc.html`), or to a state board named `PopT3<Screen><State>.dc.html`, where Screen is the name without T3 and
State is the preset name with its first letter in upper case (`PopT3WorkReview.dc.html`, `PopT3TermAsk.dc.html`).
Two older exceptions: `PopT3GroupNewTask.dc.html`, `PopT3HomeModel.dc.html`. Never link to a New look board.

## The look (what must be different from the New look source)

1. **The page is a panel.** Copy the skeleton of T3Terms.txt: the root is 900px high on `$ground`, the left side
   (`T3Rail`, 240px) stands on it, `<main>` is the panel (`$panel`, hairline, radius 10, margin 8px 8px 8px 0).
   A header is 52px high with a 14px/600 title. Nothing may spill out of the 1440×900 board.
2. **Type:** `$font` 13px for everything read and pressed, 14px for the text of a conversation, 12px or 11.5px
   `$t4` for labels, `$mono` (class `mono`) for what a machine wrote and for times. `$serif` is NOT used on your
   screen. Numbers that line up get class `num` or `mono`.
3. **No bare dots, no lamps.** The New look marks things with small coloured circles ("lamp"), a pulsing dot
   (`beat`), a green running line (`run`) and a piece called `Words`. None of them exists here.
   - An agent at work: its face moves (`T3Face` with `state`), and a word says it: "Thinking…", "Reading…",
     "Writing…", "Running…", with the step in mono beside it (see T3Terms.txt, T3Term.txt).
   - An agent that needs the owner: `<span class="badge ask">Asks you</span>` (or "Review"). Paused or at rest:
     `state="rest"` (the face dims itself).
   - Messages from people: `<span class="count">2</span>`. Someone offline: opacity .45, no dot.
   - A group of rows has a bar on top (32px, `$lift`) with a sign, a name and a count: copy the `glyphs` of
     T3Group.txt (ask, work, pause, todo, done).
4. **Three shapes:** a square face is an agent, a rounded tile with a letter is a group, a circle with two
   letters is a person (colours: Erich `$t1` on `$ground` "Er", Lena `#1f3d3a` "LE", Tim `#3d321f` "TI",
   Mara `#4a2330` "MA", Jonas `#27314d` "JO"). The one who made a task has a small crown over the circle
   (copy the svg from T3Group.txt).
5. **Controls:** `.b` (plain), `.b line` (framed), `.b main` (white; at most one per view), `.ic` (a sign button:
   always `aria-label` and `data-tip`), `.tab` with `aria-selected` or `aria-pressed`, `.opt` (a line in a menu),
   `.chip`, `.tog` (copy from T3Group.txt `@css` if you need a small switch-button). Hover styles come with them.
   `data-tip` shows a name under the pointer; never put it on an element that cuts its content (`.cut`,
   `overflow: hidden`).
6. **Pop-ups and dialogs:** a pop-up is a pop-up, never a page. Class `pop` plus `transform-origin` at the corner
   nearest its button; a transparent full-size `<button aria-label="Close" …>` behind it closes it with a click
   beside (pattern at the end of T3Term.txt). A dialog: overlay, a `shade` button, a `dlg` panel (copy the
   "New task" dialog of T3Group.txt: title and text without boxes, the choices as small switches under them).
7. **Words on screen:** short, plain English, sentence case ("New task", not "New Task"). No sentence that
   explains the program. Use the real "…" character and curly quotes. The owner dislikes reading; a screen must
   be understood without it. Keep the wording of the source where it is already short.
8. **Colour:** green only for something that runs and for a `+` in a change; red only for what needs the owner,
   for a `−` in a change and for a destructive choice. Everything else is grey.
9. **Decisions of the owner you must not break:** nobody uses another person's agent or subscription (no
   "Ask to use", no sharing switch); the chat is for people, an agent's answer appears there only when someone
   shares it; an agent that leads others exists only inside a task of a group; a task is never "stuck", it is
   "paused" with its reason or it "waits for you"; do not add any function the source does not have.

## Check your work

In Bash, from S:

```
node t3-one.js <Name> ",state1,state2"
```

(a leading comma includes the default state). It builds only your screen, draws every state, presses every
function twice, checks the loops and the links, lists the colours you used, and writes one plain HTML drawing
per state to `S/render-out/<Name>-<state|default>.html`. It must end with `0 errors`, `0 missing`, no `LINK`
or `IMPORT` line and no colour outside the list above.

Then LOOK at every state. A local server shows the drawings at `http://localhost:5377/<file>`. Open your own
browser tab (`tabs_create`), and pass that `tabId` to every browser call; other agents use the same browser, so
never act without your tabId and never touch another tab. `resize_window` to 1440×900 on your tab, `navigate`,
then run this in the page before a screenshot so pop-ups are not caught half faded:
`document.querySelectorAll('.pop,.dlg,.shade,.stepa,.stepb').forEach(e=>e.style.animation='none')`.
The drawings are still pictures: nothing moves and nothing can be pressed in them. Look for text that is cut
or overlaps, things that spill out of the panel, uneven spacing, rows that do not line up, anything that looks
unlike T3Terms / T3Group. Fix and look again. Close your tab when you are done.

Do not publish anything, do not edit `canvas.json`, do not start or stop the server.

## Report back

1. The file you wrote.
2. One line per state: `state | title of its board` (the title says in the owner's plain words what the board
   shows, under 90 characters; the default state first, with an empty state name).
3. The last output of `node t3-one.js …`.
4. What you did not bring over and why; anything you were unsure about; anything you saw in the drawings that
   you could not fix.
