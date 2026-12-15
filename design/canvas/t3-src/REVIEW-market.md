# Review: Market (`t3-src/T3Market.txt`)

Edit only `t3-src/T3Market.txt`. Read `PORTING.md` and `REVIEW-common.md` first. Keep the presets that exist
(kit, skills, conns, apps, models, menu) and add the new ones named below. The Market is where he sets up what
his agents work with: his models, kits, skills, connections, applications.

What the owner said:

1. **Models come first and must be the best-looking tab.** "Models is the main one … the one you made is very
   ugly … think of another way." Put the Models tab first and make it the default tab of the page (so add a
   preset `kits` for the Kits tab; `models` stays and shows the same as the default). Draw it again, not as a
   table. Suggested: one card per subscription or key, in a grid: the maker in small grey, the plan as the name
   with **his own name for it in quotes beside it, which he can change** (a press on it turns it into a small
   field; "Claude Max “1”", "Claude Max “2”", "ChatGPT Pro “work”"), a clear meter of how much is used with the
   percent and when it resets, and its models as faces with their names. A key has no meter and says "Key"; a
   model on this computer says "On this computer" and has no percent. One card is "used up" (100%, back 14:00)
   so that state is seen. Order: maker (Anthropic), subscription (Claude Max), model (Fable 5.2).
   "Add model" opens a small pop-up with the ways (A subscription, A key, A connection, On this computer); each
   opens a bigger dialog: a subscription = pick the maker, then "Sign in on the maker's page" (Branchy never
   sees the password); a key = maker, a field for the key, his name for it; on this computer = what was found
   (Ollama, LM Studio) with their models to tick. New presets: `modeladd` (the small pop-up), `modelsub`,
   `modelkey`, `modellocal`, `modelname` (his name for a subscription being changed).
2. **A kit can be edited.** "I have to be able to edit the tasks it starts with, the skills, the connections,
   the agents, the prompt of each one, the effort of each one, whether there is a lead or each works on its
   own." Make the kit dialog an editor: name and purpose as text without boxes; "How they work": Each on its
   own, or which agent leads; one row per agent with its face, the model (a button that opens `T3Models`), its
   job in one line that opens into a text field for its whole prompt, the effort (Low, Medium, High, Max), and a
   sign that takes it out; "Add agent"; skills and connections as chips that can be taken off, with "Add" opening
   a small list; "Tasks it starts with" as lines that can be changed, taken out and added; Save. "Start a
   conversation" and "Use in a new task" stay.
   "New kit" opens a small pop-up with the ways (Empty, From a task: keep how a task was set up, A copy of one
   of yours) and then the same editor. Presets: `kit` (a kit open in the editor), `kitprompt` (one agent's
   prompt open), `newkit` (the small pop-up), `kitnew` (the editor empty).
3. **Skills.** "New skill" has three ways now: "Write it yourself" (a skill is one text file), "With a model"
   (say what it should do; a model writes it), "From a task or a conversation" (a model reads one and keeps how
   it was done; only groups that allow it are offered, and it is marked "Paid plan"). Each opens its dialog:
   write = the name (/name) and a plain text field in mono; with a model = what it should do, the model button,
   "Write it", then the draft to change; from = a list of his conversations and tasks to pick, then the draft.
   A press on a skill in the list opens its text in the same dialog. Presets: `menu` (the small pop-up, three
   ways), `skillwrite`, `skillmodel`, `skillfrom`.
4. **Connections.** "Take the connections Claude Code and Codex have, as many as you can, and offer them." "Add
   connection" opens a big dialog: a search field and a grid of connections, each with a plus: GitHub, GitLab,
   Linear, Jira, Notion, Slack, Discord, Figma, Stripe, Supabase, Postgres, Sentry, Vercel, Cloudflare, Google
   Drive, Gmail, Google Calendar, a browser, Blender, Unreal Editor, Docker, SSH, files on this computer, web
   search. (Letter tiles, no logos.) "Each has its own way to connect; show me how you would do it": draw three:
   GitHub = "Sign in on github.com", then which repositories it may read; Stripe = paste a key, with a switch
   "Test mode"; Blender = "Install the add-on" and a line that waits until Blender answers on this computer.
   Presets: `connadd` (the grid), `conngithub`, `connstripe`, `connblender`.
5. **Applications.** An application is a program on this computer. "Add application": choose the program file
   (a field with the path and "Browse"), its name, what it is for; its picture is taken from the program by
   itself (draw the letter tile). Above it "Found on this computer": programs Branchy found, each with a plus.
   Preset: `appadd`.
6. Use the pattern from `REVIEW-common.md` for every "New …" and "Add …": the button, a small pop-up with the
   ways where there are several, then a bigger dialog. No button may say "Not drawn in this look yet" any more.

Run `node t3-one.js T3Market ",kits,kit,kitprompt,newkit,kitnew,skills,menu,skillwrite,skillmodel,skillfrom,conns,connadd,conngithub,connstripe,connblender,apps,appadd,models,modeladd,modelsub,modelkey,modellocal,modelname"`
and look at every state.
