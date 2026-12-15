# Round 36, Market: `t3-src/T3Market.txt`

Read `PORTING.md`, `REVIEW-common.md`, then `R36-common.md`, then this. Write only `T3Market.txt`.
States now: (default = Models), modelname, modeladd, modelsub, modelkey, modellocal, modelconn, kits, kit, kitprompt,
newkit, kitnew, skills, menu, skillwrite, skillmodel, skillfrom, skilldraft, conns, connadd, connsign, conngithub,
connstripe, connblender, apps, appadd. He likes this screen very much (the model cards, the kit editor with "who
leads", the skill format, the connections with their little animation). Keep all of it; the points are additions.

## His points

1. **A model card is one big button.** The whole card of a subscription (or key, or "On this computer") can be
   pressed; under the pointer it shows that (the frame lights up and a small arrow sign appears in its corner).
   A press opens a big pop-up for that subscription (new state `modelcard`, for `Claude Max “1”`):
   - his own name for the subscription, as a field. The name is changed ONLY here: remove the renaming inside the
     card and the state `modelname`.
   - how full it is and when it resets (as on the card);
   - a switch "Agents resume by themselves when the tokens are back" for the whole subscription;
   - the list of ALL models this subscription offers, one line each: a tick (ticked = brought into Branchy; the
     cards and every list of models show only ticked ones), the face, the model's name, a small field for his own
     name for that model (empty by default; when set it shows beside the model's name in quotes, the same way as
     the subscription's name, and in the tip of the face), and at the right the same resume switch for this one
     model (it follows the subscription's switch until he changes it).
   - A subscription has more models than he uses: `ChatGPT Pro` shows only Sol 6.1 and Terra 6.1 on its card, so
     in its pop-up (new state `modelcard2`) list those two ticked and two or three more unticked.
   - It is a dialog that changes things: pattern 3 of `R36-common.md` (Done saves, × does not, shake).
2. **"Models of a connection" (state `modelconn`) is not understandable.** What it is: one account at a service
   that passes requests on to many makers' models (OpenRouter, Amazon Bedrock, Google Vertex). Call this way
   "A router" everywhere (in `modeladd` its line reads: `A router` with `OpenRouter, Bedrock, Vertex` in grey),
   and head the list in `modelconn` with the router's name and "one key, models of many makers".
3. **On this computer (state `modellocal`).** Add a refresh sign in its head (it turns with class `spin` for a
   moment after a press, then the list is there again, for when he installed a model meanwhile). Add a way to
   GET a model: one field "Name of a model" with the button "Download" beside it; it pulls the model through
   Ollama, and a name like `hf.co/user/repo` takes it from Hugging Face. While it loads, the new model stands in
   the list with a thin progress line and a percent; then it is ticked like the others. LM Studio's models are
   downloaded inside LM Studio and appear after a refresh. New state `modelpull` (one model at 42%).
4. **Kits "From your groups": where they come from.** A kit is made from a task: it copies the task's set-up,
   not its conversation: the agents with their models and efforts, who leads, the skills and connections, the
   titles of the task's first sub-tasks; each agent's prompt is the FIRST message that agent got in the task
   (its brief), which he can change before saving. Draw the way: in `newkit` the line "From a task" opens a list
   of his tasks to pick one (new state `kitfrom`), and picking one opens the editor already filled (state `kit`
   may stand for it; its head says "From Checkout screen redesign"). Models do not make kits (he decided that).
5. **The kit editor (states `kit`, `kitnew`, `kitprompt`).**
   - "Tasks it starts with": a task's text may have several lines. Each is a box that grows up to three lines
     and then cuts with "…"; a long title must wrap inside the dialog, never run out of it (he typed a long one
     and it ran in one line).
   - What the kit is for (its description): up to about five lines, then it scrolls.
   - An agent's prompt, opened (`kitprompt`): the box follows pattern 4 of `R36-common.md`: a "+" at its lower
     left adds a file, the file shows as a chip, and dragging a file over the dialog shows the `drop` overlay over
     the dialog. New state `kitdrop`.
   - The editor is a dialog that changes things: pattern 3.
6. **A skill from a task or a conversation (states `skillfrom`, `skilldraft`).** After he picks one and presses
   the button, the model needs time to read: the button turns into a ring that spins with "Reading…" and nothing
   else can be pressed (new state `skillreading`); when the model is done the dialog changes to the draft
   (`skilldraft`), which is the .md text. "Write again" in the draft does the same: the ring, then the text is
   replaced.
7. **A skill with a model (state `skillmodel`): he asked what he writes there.** Make it plain: two fields, the
   skill's name, and under it a bigger one "What should it do…" (a few lines); then the model to write it and
   "Write it" → the same spinning ring ("Writing…") → the draft.
8. **A skill's name** (in `skillwrite`, `skillmodel`, `skilldraft`): only lower-case letters and dashes. A space
   he types becomes a dash at once; a dot or any other sign is not taken. Never empty.
9. **A connection he already has can be opened and changed.** A press on a connection in `conns` opens its own
   pop-up (new state `connedit`, GitHub): its accounts, one line each (the account's name, what it may read: "All
   repositories" or "3 repositories", a "Change" button that leads to the repositories choice, and "Remove…"),
   then "Add account" (the sign-in on github.com again). If agents use this connection right now, a quiet line
   with their faces says so ("2 agents use it now"): a change reaches them at once, and an agent that can no
   longer do what it was doing pauses and asks.
10. **Stripe (state `connstripe`).** Every Stripe account carries a small word that says what it is: `Test` or
    `Live`. Adding a key with the switch off must clearly make a `Live` account (the word turns to Live, in red
    text). In `conns` the Stripe line shows the word beside each of its accounts.
11. **An application can be opened and changed.** A press on an application in `apps` opens its pop-up (new
    state `appedit`): name, description, the program file with "Choose another file…", "Remove…", and the same
    quiet line of faces when agents use it now. After Save a ring spins for a moment ("Checking…") before it
    closes. Pattern 3.
12. Patterns 1, 2, 4, 6, 8 of `R36-common.md` where they apply (deleting a kit or a skill is a plain question).

Report as `R36-common.md` asks.
