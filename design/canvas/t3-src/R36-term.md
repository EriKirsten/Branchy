# Round 36, a conversation with one agent: `t3-src/T3Term.txt`

Read `PORTING.md`, `REVIEW-common.md`, then `R36-common.md`, then this. Write only `T3Term.txt`.
States now: (default), ask, done, modes, typed, raw, steps, mention, connect, connected, slash, model, queued,
sentnow, idle, diff, studio, switch, file. Keep them all.

## His points

1. **A command that takes a choice shows its choices.** He asked: "when I write /effort or /model, what comes
   next? Nothing appears." Wanted:
   - As soon as the box holds a command followed by a space (`/model `), the pop-up above the box changes from
     the list of commands to the choices of that command. A press on a choice WRITES it into the box as if he had
     typed it (it does not send). He can also keep typing; the list narrows to what matches.
   - `/model `: every model he has, in parts by subscription. Each part is headed by the subscription with his own
     name for it in quotes, as the Market shows it (`Claude Max “1”`, `Claude Max “2”`, `ChatGPT Pro “1”`,
     `ChatGPT Pro “work”`, `Gemini`, then keys and "On this computer"); use the same subscriptions and models as
     `T3Models.txt` / the model list of this screen. Each line: the face, the model's name, and at the right in mono
     what will be written. Because the same model exists in several subscriptions, what is written names both:
     `/model fable-5.2 "1"` (model in lower case with dashes, then his name of the subscription in straight quotes;
     no quotes part when the model exists only once). So it is always clear WHICH Fable 5.2 he means.
   - `/effort `: Low, Medium, High, Max (the current one marked).
   - If another command of the list has a fixed set of choices (for example the mode), treat it the same way; do
     not invent choices for commands that take free text.
   - New states: `slashmodel` (box holds `/model `, the list of models shown), `slashmodeltyped` (box holds
     `/model fab`, list narrowed to the Fables of his subscriptions), `slasheffort`.
2. **The opened file (state `file`) is ugly; use the shared viewer.** Replace your viewer with `T3Viewer`
   (`R36-common.md`). The file of this state is `step-2-narrow.png`: pass `look="phone"`, its size and
   `from="Fable 5.2"`. Add states `filemenu` (the same with `menu="true"`) and `filesaved` (`saved="true"`).
   Any other place of this screen that opens a file opens the viewer too.
3. **The Studio pop-up (state `studio`) must not offer kinds.** One conversation has one studio or none.
   - With a studio: a small pop-up with a still preview of what is in it (two or three grey tiles), a line like
     "3 things · changed 14:20", a button "Open studio" (to `T3Board.dc.html`), and three points with one line,
     "Delete studio…", which asks first (plain Cancel / Delete).
   - Without one (new state `nostudio`): the pop-up says only "No studio yet" and has one button, "Create studio".
   - Remove the kinds, the names Figma / Penpot / Adobe and any line like "Take it off".
4. **Every edit can be opened.** Wherever a step or a line says an edit (`Edit file +6 −2`, also in the steps under
   "Worked for …"), it has the small arrow and opens to the changed lines, as state `diff` does for one. He found
   edits without the arrow on another screen; make sure none is left here.
5. **The box** follows pattern 4 of `R36-common.md` (grows with lines, "+" for a file, the chip, the drop overlay).
   New state `drop` (a file is dragged over the conversation) and `attached` (a file chip in the box, Send shown).
6. Pattern 5: nothing inside this screen says "Replied". Pattern 6: where the head says the agent ended its work,
   the word is "Finished".
7. Pattern 8 (faces stay still).

Report as `R36-common.md` asks.
