# Branchy

A desktop workspace for Windows: you, your team and your AI agents in one
program. You talk to agents, code with them in terminals, put people and
their agents on one task, and look at a conversation's folder as a board.
The maker started it from an empty folder on 13 November 2026 and did not
type the code: AI agents wrote it, under the rules in this file.

This file is that rule book. It is written for an agent that works on
anyone's copy: how to work with the person, the rules, the checks, and a
map of the code that says why each part is its own part.

**This is a copy given away as it is.** It is not finished and it has bugs.
Nobody maintains it in the open. Whoever takes it fixes their own things and
takes it where they want. The licence is MIT (`LICENSE`).

Two words are used throughout. "The maker" is the person who started
Branchy. "The user" is whoever owns the copy you work on, and in the map
whoever sits in front of a Branchy.

The program's icon is the Y: one stem, two branches. `scripts/make-icon.ps1`
draws it.

## Re-entry

On a new session read `README.md`, this file and `docs/boards.md`, then the
files for the task. A copy may keep its own `STATE.md` for handoffs (none is
shipped): when there is one, read it too. When context could be stale,
restate in a few lines: the goal, why it matters, where things stand and the
next action, before changing anything.

## How agents work with the user

The maker worked this way with the agents that wrote Branchy. The rules
hold for anyone's copy until its user says otherwise.

- Do not assume the user writes code by hand. Explain choices in plain
  words; show working screens rather than describing them.
- The design was agreed screen by screen through a clickable prototype, the
  canvas (`design/canvas/`). Change it only when the user asks; do not
  "improve" the layout unasked.
- Minimal, dark grey, tight spacing. No pop-ups at launch, no floating
  bubbles, no feature that asks for the microphone before a button is
  pressed.
- Every time something is finished, tell the user three things, short and in
  this order: what was done just now, what is missing or not built, and the
  steps that are theirs to take. A list of what exists does not tell a
  person what they have to do.
- "Push to main" from the user is the acceptance: push and answer briefly.
  Without such words, do not push.
- After every change to the code, do a health check before answering, and
  say what it showed: the checks below, that the built program starts
  (`scripts/test-setup.ps1`), and that the user's own Branchy still runs if
  it ran before. Nothing may be broken in the program after the code was
  touched.
- A thing that is plainly broken and stands in the way (a dead line in a
  start file, a leftover of a test) is taken out without asking first, and
  the user is told afterwards. This is not a go-ahead for deleting the
  user's work, pushing, or stopping a running agent.

## Rules

- Do not push, deploy, publish, change a repository's visibility or spend
  money without the user's explicit go-ahead.
- An installed Branchy takes a new version by itself once one is given out
  (`scripts\release.ps1`, see "How a fix reaches computers"). What is given
  out is what the user runs next, and everyone who is signed in to their
  hub: give out only a version on which `scripts\test-setup.ps1` and
  `scripts\test-update.ps1` passed, and tell the user which one.
- The maker's key signs every version that copies take by themselves. It is
  kept outside the repository and is never printed, copied, sent or
  committed. A copy built from this folder trusts the maker's releases
  unless `desktop/release-key.txt` (the key's public half) is replaced: see
  README, "Updates, and whose they are". A copy built with another key's
  public half takes nothing signed with the maker's.
- A key of your own is treated the same way. The scripts look for it at
  `%LOCALAPPDATA%\BranchyNext-key\release.pem`; without one,
  `scripts\build-setup.ps1` makes only the setup program. No script makes a
  new key by itself: `desktop/Branchy.Release` makes one when the user says
  so.
- Never show sample or invented data as if it were the user's. An unfinished
  part says plainly that it is not built yet.
- Keep `.env`, account logins, tokens and transcripts out of Git.
- While an agent works on Branchy's code, the user's own Branchy is closed:
  the window and its service, of Branchy and of Branchy Dev. The user is
  not working in it then, and is told afterwards what was closed.
- Stored text is English unless the user asks otherwise.
- Use a separate worktree only for truly concurrent work, and never let two
  agents edit the same worktree. Check `git status` before writing; never
  bulk copy a folder over existing work.

## Checks

The screens are built inside WSL; the C# parts are built on Windows, where
the .NET 10 SDK is (README, "What you need"; nothing expects it inside WSL).

```bash
# in WSL
npm install
npm run typecheck
npm test
npm run lint       # Oxlint with @cloudflare/oxlint-config; the rules still off are listed in oxlint.config.ts
npm run build
npm run dev        # http://localhost:5310
```

```powershell
# on Windows, from the project folder
dotnet build desktop\Branchy.Desktop
dotnet run --project service\Branchy.Server    # the service alone, for a browser
dotnet run --project service\Branchy.Checks    # the node's inside, case by case: a moment, costs nothing
scripts\test-node.ps1                          # the node, with the example agent: costs nothing
scripts\test-hub.ps1                           # the hub: accounts, people, circles, messages, files
scripts\test-window.ps1                        # a test copy of the real window, clicked through: costs nothing
scripts\test-agents.ps1                        # real Claude and Codex: USES REAL SUBSCRIPTIONS, only on the user's word
scripts\build-desktop.ps1 -Flavor dev -Run     # Branchy Dev; -Flavor branchy for Branchy
scripts\pack-hub.ps1                           # the hub alone for another machine: a zip in Downloads
scripts\build-setup.ps1                        # "Branchy Setup.exe" for another Windows computer, in Downloads, and the same version as a signed release
scripts\test-setup.ps1                         # that file, installed into a test folder and started
scripts\test-update.ps1                        # an installed test copy takes newer versions by itself: from its folder, and from a hub
scripts\release.ps1                            # gives the release out: to this computer's Branchy, and through its hub to the others
scripts\second-branchy.ps1                     # "Branchy Test": a second Branchy beside the user's own, with its own data, for trying what takes two people; -Icon puts its icon on the Desktop, -Remove takes it away
scripts\hub-report.ps1                         # a page for the hub's owner: accounts, e-mails, groups, roles, tasks, how many use it; reads a copy, changes nothing
```

`scripts\test-update.ps1` and `scripts\release.ps1` need a release key on
the computer (see "Rules").

Report what you actually ran and its real result. A check that was not run
is not a pass. Interface changes are also tried in a browser before they are
called done, and say plainly what was not tried inside the Windows program.

Never start the Windows program from a WSL folder as its working folder, and
never let the service use one as its own folder: watching a WSL folder from
Windows for settings files hung the window at startup once.

## Map

- `design/canvas/t3-src/`: the canvas's sources, one file per screen. The
  program runs them as they are (`build/dc-plugin.ts` compiles them,
  `src/dc/runtime.tsx` runs them), so a picture is changed there and nowhere
  else. A value the real program needs in a picture becomes a hole in the
  source, and the example logic returns what stood there before. The canvas
  is the design: where another description differs from it, the canvas
  wins.
- `src/dc/`: the runtime, the appearances, and the test that every board
  still renders.
- `src/app/`: the frame: Branchy Dev's switch, routing (`Real.tsx`),
  sign-in.
- `src/real/`: the logic behind each picture in the real program
  (`*.dc.ts`), and the two stores: `node.ts` (the service on this computer)
  and `hub.ts` with `hubClient.ts` (people).
- `src/real/conversation.ts`: a conversation as the screens show it: the
  user's message with the turn that answers it, a turn's messages and
  steps, the line for a problem, what it does this moment, the words of a
  go-ahead, the plain terminal, Stop then Continue. The Terminal screen
  (`Term.dc.ts`) and the task screen (`Work.dc.ts`) both use it, and
  `conversation.test.ts` tries it: how a conversation reads is changed
  there, once, with a case in the test.
- `src/real/call.ts`: a call between two people as the screens see it, and
  every decision about it that needs no machine (where a call stands for
  this window, the clock, who gives way, what a button shows, the one line
  when it ends); `call.test.ts` tries them. `src/real/calling.ts` makes it
  go: the line straight between the two computers (WebRTC, no server of
  anybody's: `iceServers` stays empty unless the user says otherwise), the
  microphone, camera and shared screen, the one element the other's sound
  comes out of, the ring. A device is asked for only after a button was
  pressed. The hub's part is `service/Branchy.Hub/Calls.cs`: it connects
  the two and passes their signals on, holds calls in memory only, and
  writes nothing of them down; `scripts/test-hub.mjs` (`calling`) tries
  each of its rules, with short times for the ring and for a screen that
  went away (`BRANCHY_CALL_RING_MS`, `BRANCHY_CALL_GRACE_MS`).
- `src/real/owned.ts`: whose a conversation, a schedule, a studio, a skill,
  a kit or a subscription is. One Branchy can hold several accounts, and
  each sees its own: two accounts on one computer must not show the same
  terminals. The node keeps the account's id on its hub with each
  (`Conversation.Owner`, `Schedule.Owner`) and hands the window all of
  them; `owned.ts` decides what an account sees and who takes what was made
  before (`takesOld`), `node.ts` applies it (`asAccount`, `show`),
  `owned.test.ts` tries each rule, `scripts/test-node.mjs` the node's part.
  A screen reads `node.getState().conversations` as before and gets the
  account's own; what must count every account's (`isThere`, `atWorkHere`)
  says so. Skills, kits and subscriptions are an account's too since 13
  December 2026: nothing of them is shared by the accounts on a computer.
  The node keeps the account with each (`Skill.Owner`, `Kit.Owner`,
  `Subscription.Owner`; the one rule for an account's id is
  `service/Branchy.Service/Owners.cs`), and decides itself where it acts: a
  conversation is made on, and moved to, a subscription of its own account
  only (`Catalogue.For`), a conversation that stands on another account's
  starts nothing and says so (`Engine.Send`, `Catalogue.Usable`), a message
  takes a skill of the conversation's account (`Skills.Of`), a kit names
  its account's skills, and a list of subscriptions an account sends
  replaces what that account sees and nothing else (`Catalogue.Put`). Every
  account's: the skills that come with Branchy, and what is the computer's,
  the models that run on it and the made-up agents (`Catalogue.Shared`). A
  sign-in Branchy finds on the computer is nobody's until the account that
  takes what is from before takes it. `service/Branchy.Checks/` tries each
  rule. Settings stay the computer's: dividing them by account is not
  built.
- `src/real/passed.ts`: what of a person's agents on a task the other
  people on that task may read, and nothing else: the one function that
  decides it (`passedOf`), the strict reader of what arrives
  (`readPassed`), and `passed.test.ts`, which proves that a command's
  output, a diff and a file's content are not in it. A new thing that
  should pass is named there, with a case in the test, and in
  `docs/data.md`. `src/real/theirs.ts` makes it go: the window that reads
  asks the hub and asks again only when the hub says those agents changed;
  a window of the agents' owner answers from its node. The hub's part is
  `service/Branchy.Hub/TaskReads.cs`, a class of its own: it asks the
  owner's screens, hands the first answer to the one screen that asked,
  holds an ask in memory for ten seconds and writes nothing down;
  `scripts/test-hub.mjs` (`reading`) tries each of its rules, with a short
  wait (`BRANCHY_READ_WAIT_MS`). The screen is the task's
  (`src/real/Work.dc.ts`: the other people's parts at the right, their one
  conversation in front, their column side by side).
- `service/Branchy.Service/`: the node (C#): terminals, conversations,
  agents, subscriptions, schedules, and the guard that decides who may talk
  to it. `HubRelay.cs` passes requests for a hub on another machine on.
- `service/Branchy.Service/Tools.cs`: one agent tool as one module, and the
  list of them; `ClaudeCode.cs` and `Codex.cs` are the two real ones.
- `service/Branchy.Service/Told.cs`: what is said between Branchy and an
  agent. The engine, the leads, the reads and the skills hand it their
  pieces (the task, what was said so far, a lead's notes, the user's words
  or a job, files, skills, what may be read, how a lead leads); it writes
  the text, in one order, and every sentence Branchy adds is in that file.
  A model without a record gets the same as messages. It also finds the
  blocks an answer closes with for the node. `service/Branchy.Checks/`
  spells the texts out: change a sentence there too.
- `service/Branchy.Service/Folder.cs`: the folder a conversation works in
  (`ConversationFolder`): which file a path means, keeping a file the user
  gives, the list, another name for a file, the files of what it may read
  (`.branchy/files`, `.branchy/reads`). The node's addresses for files only
  hand a request to it. How Linux is reached is behind `ILinuxSide` there
  (WSL today). `service/Branchy.Checks/` tries it in a folder made for the
  check; tighten the rule for a path there, once, with a case.
- `service/Branchy.Service/Studios.cs`: the studio of a conversation
  (`Studios`): one or none. A studio is the conversation's folder to look
  at, level by level, the files of a folder as things one can touch: what
  lies in a folder lies on that level, a folder is a thing that says how
  many things it holds, and the things have their places and the user's
  notes theirs (text, place, size, level). A class of its own that does not
  know the engine and runs no agent. A level is read from the folder when
  it is looked at (`Look`); hidden names, `node_modules` and `__pycache__`
  are not shown (`Folder.cs`, `Shown`), and a file the record names that
  lies elsewhere (`.branchy/files`) lies at the top. A new thing is laid at
  the first free place of rows of three; a file the user drops is put into
  the level they look at, under a safe name, where it was dropped (`Drop`).
  What the user does to a thing is done to its file: a thing dragged onto a
  folder is moved into it (`Into`), "Rename" gives the file or the folder
  another name (`Name`), "Remove" moves it into `.branchy/removed` of the
  folder (`Remove`; nothing is deleted, because a conversation's folder can
  be a project of the user's). A file that lies outside the conversation's
  folder is only taken off (`Off`) and is neither moved nor named; a thing
  of the folder is never kept off. The moving itself is
  `ConversationFolder`'s (`Put`, `Call`, `Remove`, `Inside`), which takes a
  path only inside the folder and a name only by its rule (`Named`). A name
  outside the rule for a plain path (`LinuxPaths.PlainPath`) is not on a
  studio: that rule is not widened for it. The engine tells it when a
  conversation may have a file more (`Filed`) and when one is gone
  (`Deleted`), tied in `BranchyService.cs`. `service/Branchy.Checks/` tries
  its rules in a folder made for the check.
- The Studio's screens: the pop-up "Studio" of a conversation
  (`src/real/Term.dc.ts`), and the Studio place (`src/real/Board.dc.ts`,
  the canvas's `T3Board.txt`): the level and its path line, a drop, the
  tiles, Shift as the hand, only what is in sight drawn, a folder that
  takes what the user holds, "Move to" in a thing's menu (one folder up, or
  a folder of this level), a button at the lower right that takes what the
  user holds one folder up after it was held there for 1.2 seconds (`OUT`,
  `outNow`; one folder per time over the button), a sound that plays,
  another name written under a tile, and the agent's pointer from the
  moment a turn begins until six seconds after it, at the file of the
  turn's last step that names one. What both screens share is
  `src/real/studios.ts`, with `studios.test.ts`: what lies on a level, how
  many a folder holds, the path line, a note's name, a file's kind and how
  it opens, where the agent's pointer goes, a picked note as the message's
  text, which folder lies under a point (`folderAt`), what came since the
  last look (`cameOn`), a folder's chip. The conversation at the Studio's
  right is read by `conversation.ts` like every other; copying and
  downloading a file is in `src/real/files.ts`, the same for the viewer and
  the Studio. The pen (P) is `src/real/pen.ts` with `pen.test.ts`: the user
  circles what is wrong and it goes straight to the chat. A loop in one of
  three inks stays on its level as a thin line with its name, stands in the
  box as a small picture, and goes with the message as a picture of what
  was circled (`pictureOf`, kept like a file the user gives,
  `part-<n>.png`); no word is added to the message. What the Studio does
  not do yet says so through `notBuilt`; `docs/boards.md`, row 9, lists it.
- `src/real/plus.ts`: the "+" of a message box as one menu, the same in a
  conversation and on the Studio: Add files, Add a folder, Connect a
  conversation, Skills, Model, What it may do. It only names the rows and
  what each says; a row opens the list the box already had. A skill has no
  tick: it goes with one message, and a press puts its name before the
  user's words. `plus.test.ts` tries the rows; "Add a folder" is
  `pickFolder` in `src/real/files.ts` (up to 100 files, hidden names left
  out, kept flat like every file the user gives).
- `desktop/Branchy.Desktop/App.xaml.cs`, `Second`: "Branchy Test". The
  installed program started with `--second` is a second Branchy on the same
  computer, as if it were another computer: one icon for the test Branchy,
  and the normal one opens the user's own. It keeps everything in
  `%LOCALAPPDATA%\BranchyNext-second\data` (its own service, sign-ins and
  window), is called "Branchy Test" on its edge, beside the clock and in
  its screens, and comes back as the second one after "Restart now".
  `scripts\second-branchy.ps1 -Icon` puts its icon on the Desktop; Setup
  makes none, because it is for a computer Branchy is worked on. It finds
  the same sign-ins of Claude and Codex in WSL as the Branchy beside it: it
  is the same Windows user. Signed in nowhere, it starts at the hub of the
  Branchy beside it (`HubBeside`, `http://127.0.0.1:5330`, handed to the
  page as `window.branchyApp.hub`; `src/real/hubClient.ts`, `startHub`). It
  is given no sign-in: the user signs in there themselves.
- `src/real/invitation.ts`: an invitation as the owner of a hub hands it
  on: one line (`B1.` and base64) with the addresses the hub is reached at
  and the hub's own code, so the other person pastes a line and types no
  address. It hides nothing from who holds it, and no server stands between
  the two computers: say so when the user asks for more, because a tunnel
  needs a server and the user's word. `readInvitation` is strict (a machine
  and a port per address, eight at most) and `invitation.test.ts` tries it;
  a new field gets a case there. `hubClient.ts` uses it (`wanted`,
  `firstThere`: the first address that answers) in `look` and `moveTo`,
  keeps which hubs were reached that way (`branchy.invited`) and names such
  a hub without its address (`hubWord`). After `moveTo` the start screen
  opens "Add account" at once (`startAsk`). The hub knows nothing of the
  line: it keeps the hash of its own code, as before.
- `service/Branchy.Service/TurnLife.cs`: whether a turn is over and how it
  ended: every rule about that, and the three silences after which a tool
  is told that no more words come. The reader tells it what a line said,
  the engine what the user did; neither decides it.
  `service/Branchy.Checks/` plays each case that ever broke to it: add a
  case there with every new rule.
- `service/Branchy.Hub/`: the hub (C#): accounts, people, circles,
  messages, files. It runs no agent and keeps nothing an agent said, and
  runs on Linux too.
- `service/Branchy.Server/`: the program that runs both, or the hub alone
  with `--hub`.
- `desktop/Branchy.Desktop/`: the Windows window (C#): shows the screens
  and starts the service program.
- `desktop/Branchy.Launcher/`: what the Desktop icon starts; it opens the
  current built version. `desktop/Branchy.Desktop/Updater.cs` gets newer
  versions while the window is open: Branchy Dev builds them from its
  project folder, an installed Branchy takes a release.
- `desktop/Branchy.Desktop/Release.cs`: what a release is and every rule
  about taking one: the note (version, when made, size, fingerprint,
  signature), the words that are signed, and the verdict (`Judge`: signed
  by the maker, another version, made after the one that runs).
  `service/Branchy.Checks/` tries each; a new rule gets a case there.
  `desktop/Branchy.Release/` is the tool of who gives versions out (make
  the key, sign, check). The hub's part is `service/Branchy.Hub/Releases.cs`:
  it hands on what lies in its computer's `release` folder to who is signed
  in, checks no signature and vouches for nothing; `scripts/test-hub.mjs`
  (`releasing`) tries it. The screens' part is `src/real/update.ts` (the
  row "Version" in Settings, About, and whether a hub's note goes to the
  window; `update.test.ts`) and `src/real/updating.ts`, which makes it go.
- `desktop/Branchy.Setup/`: "Branchy Setup.exe": installs Branchy on a
  computer that has nothing of it. `scripts/test-setup.ps1` cannot try its
  icons and "Open with" (a test copy gets none): after changing
  `Windows.cs` there, also run the built file with `--quiet` on this
  computer. It takes a version that is there only when every file of it
  equals what it carries (`Installer.cs`, `Whole`) and writes each file
  onto the disk before the next: a computer stopped once while a version
  was written, and 32 files lay there blank (12 December 2026). A window
  whose screens did not start says so in the page's place, with Close
  (`desktop/Branchy.Desktop/MainWindow.xaml.cs`, `ScreensFailed`), and the
  page's own error is in `branchy.log`.
- `scripts/`: installing the two programs (`build-desktop.ps1`), reading
  the source version (`source-stamp.sh`), the checks.
- `scripts/hub-report.py` with `scripts/hub-report.ps1`: the report of a
  hub for its owner, a place to open and look at the data and at how many
  people use it. It copies `hub.db`, reads the copy and writes one page to
  `%LOCALAPPDATA%\BranchyNext-report\hub-report.html`. It leaves out
  everything that signs somebody in, and the phone numbers. The page holds
  e-mail addresses: never into Git, a message or Downloads. The hub does
  not know people's subscriptions, so the report says so; a screen for this
  inside Branchy is not built.
- `docs/boards.md`: which pictures of the canvas are built, by their
  numbers (2, 2A, 2B and so on). The canvas is gone through in that order;
  change the list with the code.
- `docs/data.md` and `docs/security.md`: where every piece of data is kept,
  and what was reviewed, closed and left open. Change them with the code.
- `docs/pitch/`: pictures of Branchy Dev's example screens, taken at 1600 x
  870, double density. Example content, nobody's data: say so wherever one
  is shown. The README and the film use them.
- `docs/film/`: the film of the example screens (47 seconds, no sound):
  `film.html` draws it on a canvas from the pictures in `docs/pitch/`,
  `film.mjs` has a headless Edge write it to `docs/film/out/` (run on
  Windows; no program is installed for it). The video file itself is kept
  out of Git.
- `site/`: the website for Branchy: one static page a language
  (`index.html` in English, `de/`, `pt/`), written by `site/build.mjs` from
  `site/src/words.mjs`. A word is changed in `words.mjs` and the page's
  shape in `build.mjs`, never in a written page. One stylesheet whose
  tokens are the appearance "Ink" of `src/dc/looks.ts`, the typefaces as
  files, and pictures of Branchy Dev's example screens. The paragraph a
  visitor hands to their own coding agent points to the README's
  "Install": change the two together. Likes and comments are not
  connected. `site/wrangler.jsonc` is the maker's own hosting set-up:
  putting a site on the web is publishing, and waits for the user's word.

## How a fix reaches computers

An installed Branchy looks for a new version when it starts, every ten
minutes while it is open, and on "Check for updates" (Settings, About,
"Version"). It looks in its own folder (`<root>\release`) and asks the hub
it is signed in to, which hands on what lies in the `release` folder of the
computer it runs on. A version is taken only when the key the copy was built
for signed it (the maker's, unless `desktop/release-key.txt` was replaced),
it is another one than runs, and it was made later (`built.json` in a
version's folder says when). It is put beside the running one and used at
the next start, or at once with "Restart now"; a newer version that starts
while an agent works leaves the open window alone. So, for who gives
versions out with a key of their own:

1. `scripts\build-setup.ps1`: the Setup file and the release of the same
   version (`%LOCALAPPDATA%\BranchyNext-pack\release`).
2. `scripts\test-setup.ps1`, then `scripts\test-update.ps1`.
3. `scripts\release.ps1`: the release goes into this computer's Branchy's
   own folder. This computer takes it, and every computer signed in to its
   hub after it.

A computer needs the Setup file once, for its first version that can do
this (versions made from 12 December 2026 on); a computer that is signed in
to no hub, or to a hub on a machine that holds no release, gets nothing by
itself. Branchy Dev is not part of it: it builds from its project folder.

Branchy Dev rebuilds itself from the folder it was installed from at every
start. So what is in that folder is what its user gets next: do not leave
it in a state that does not build.

## Handoff

A copy may keep its own `STATE.md` (none is shipped). Before a meaningful
handoff write or update it: intent, what changed, what was verified (with
real results), open decisions and the next action.

## Agents and accounts

- The service never puts typed text on a command line. Folders, account
  folders, model names and session ids are checked in
  `service/Branchy.Service/Wsl.cs` and `Agents.cs`; a message for an agent
  is written to the tool's standard input (`Drivers.cs`, `WslRun`;
  `ClaudeCode.cs`, `Codex.cs`). Keep it that way when adding a tool.
- Where every piece of data is kept is in `docs/data.md`; what was reviewed,
  closed and left open is in `docs/security.md`. Change them with the code.
- Each tool's own commands (signed in?, sign in, open in a terminal, a turn
  of it with `run`, one question apart from a conversation with `name`) live
  in one place: the helper script inside `Wsl.cs`, written to
  `~/.branchy/bin/agents.sh` when the service first needs it.
- Everything else Branchy knows about one tool is one module
  (`service/Branchy.Service/Tools.cs`, `AgentTool`): `ClaudeCode.cs`,
  `Codex.cs`, the made-up agent (`Drivers.cs`) and a model on this computer
  (`Local.cs`). It says how a turn starts and with which words for a mode
  and an effort, whether it hears the user while it works, which lines it
  speaks, what stands before the user's message, which model names a
  conversation, and what it keeps about an account. The engine asks the
  tool of a conversation and compares no names: keep it that way.
- A tool's JSON lines are read in the node:
  `service/Branchy.Service/Reader.cs` turns them into the turn the screens
  show (its text, its steps, where each message of the agent begins and
  when, and the agent's own list of what it is going to do). A new tool
  that should answer is one more module (`Tools.cs`), a line in
  `AgentTools`, a case in the helper's `run` and `name`, and a reader there
  when it speaks lines of its own.
- One conversation reading another is in
  `service/Branchy.Service/Reads.cs`: before each turn the node writes what
  was said in the other (never its commands or files) into the reader's
  folder, `.branchy/reads/`, and names the files after the user's message.
  Keep it read only. A person's agents on one task may read each other
  without being connected: before each turn the node also writes the task's
  other agents of that person there and names them, to be read when the
  user refers to one. Each is told the task (its title and what it is
  about) with its first message, and to begin when the user asks. An agent
  taken off a task reads the task's other agents no longer, and they not
  it; what the user connects with @ holds.
- A lead on a task is in `service/Branchy.Service/Leads.cs`. It is told
  after the user's words whom it may bring in and whom it has, and writes
  at the end of its answer blocks fenced with three backticks and the word
  `branchy` (`give:` and `why:` with a job, or `ask:` with `for:`,
  `options:` and `many:`). The node cuts them out and acts: only a model
  the user ticked, one agent per model, the user's yes unless they said
  otherwise, 20 turns of its own at most. Its agents' reports reach it with
  its next turn, which starts by itself. Keep the node the one that
  decides.
- The user's skills are in `service/Branchy.Service/Skills.cs`: a name
  (small letters and dashes) and one text, kept by the node. A message that
  begins with `/name` or `/skill name` takes the skill's text to the agent
  after the user's words, the same for every tool; nothing is written into
  a tool's own folder of skills. A model writes a draft from a sentence of
  the user's or from one of their conversations (`SkillDrafts.cs`, with
  `AgentTool.Once`); nothing is kept until the user saves it. `Skills` is a
  class of its own, not a part of the engine: it keeps, names and limits,
  and runs nothing. The engine asks it which skills a message names and to
  keep one an answer closed with. `service/Branchy.Checks/` tries its rules
  with a data folder made for the check.
- The skills that come with Branchy are in
  `service/Branchy.Service/OurSkills.cs`: `/make-skill` and the seven
  examples of the canvas, and sixteen skills other people wrote, one text a
  file in `service/Branchy.Service/OurSkills/` (sources and licences in
  `THIRD-PARTY-NOTICES.md`; a new one is read before it is taken, and
  `docs/security.md` says how). They stand among the user's own with a lock
  and cannot be changed or deleted; none of the user's is called like one
  of them. A turn asked with `/make-skill` closes with a block fenced by
  three backticks and the word `branchy` whose first line is `skill:` and a
  name: the node cuts it out and keeps it as the user's skill (`Engine.cs`,
  `MadeSkill`: the one place that decides it). The turn knows that it was
  asked that way from when it began (`Item.MakesSkill`). Keep it bound to
  the user's asking: an answer that was not asked that way keeps no skill,
  whatever it says (a page an agent read must not be able to leave a skill
  behind).
- The user's kits are in `service/Branchy.Service/Kits.cs`: a set-up, not
  work (the agents with model, first prompt and effort, who leads, the
  names of the user's skills, lines of tasks), kept by the node. The
  screens make a task of one (`src/real/Group.dc.ts`, `makeTask`): the
  agents are made, the lead gets the others under it, and each prompt waits
  unsent in the agent's box. Keep it that way: using a kit sends nothing by
  itself. `Kits` is a class of its own that does not know the engine, so it
  cannot start or send anything; for a kit made from a task the engine
  names the agents the user has there (`AgentsOn`). Kits follow a skill
  that gets another name through `Skills.Moved`, tied when the node starts
  (`BranchyService.cs`). A kit may hold the same model more than once, each
  with its own prompt. A file beside a prompt is kept by the node
  (`kit-files` in its data, under an id) and waits in the agent's box with
  the prompt; the node puts it into the agent's folder when the user sends
  (`src/real/files.ts`, `keep`).
- A task's boxes open the list of skills on a slash (`src/real/slash.ts`).
  A group says whether skills are used in its tasks (the hub's `skillsUse`,
  on unless who runs the group says no); the screens keep that, the node
  does not know it.
- Applications (a list of programs on this computer) were built on 8
  December 2026 and taken out the next day: a list no agent could use
  served nothing. Do not bring it back unasked.
- Testing sign-in opens the tool's real sign-in page in the user's browser,
  and it can go through with the session they already have there. Do not
  start one unless the user asks; if you must, sign that copy out and
  remove its folder.
- Colours are tokens, one set per appearance in `src/dc/looks.ts`. No
  colour is written anywhere else, except inside terminals, which stay
  dark.

## Checking the window

- A program started from inside a packaged Windows app can get a private
  copy of each folder it makes new in `AppData\Local`
  (`%LOCALAPPDATA%\Packages\<the app's package>\LocalCache\Local\...`). The
  Claude desktop app is such an app, so this holds for a tool call of an
  agent there, a "Run" button in its chat and its terminal. Found on 14
  December 2026: every Branchy Test started that way kept its accounts
  where no icon finds them, and each start asked for a sign-in again. So
  when testing, Branchy and Branchy Test are started by their icons or
  through Explorer (`scripts\second-branchy.ps1` does that), never with
  `Start-Process` from inside such an app. From there a path under
  `%LOCALAPPDATA%` can show the private copy; what is really on the disk
  is read through WSL (`/mnt/c/Users/<user>/AppData/Local/...`). A folder
  that was there before the app first made it is the real one. A key made
  from inside such an app can end up in the private copy too: look where it
  really lies before a release is signed.
- One Branchy per data folder, also when two start in one moment: a start
  holds a mutex for as long as it lives
  (`desktop/Branchy.Desktop/App.xaml.cs`, `OnStartup`; `Opened.OneName`),
  another asks the one that holds it to show itself and ends. Before 14
  December 2026 two starts in the same second both stayed: two services on
  one data folder, and the hub's way in for other computers (port 5330)
  belonged to the one that was then closed, so Branchy Test said "The hub
  cannot be reached". A way in that is taken is also tried again every five
  seconds while the user wants it open
  (`service/Branchy.Service/Sharing.cs`), and the screens are told when it
  opened. `scripts/test-window.ps1` starts its copy twice in one moment and
  counts one; `scripts/test-hub.mjs` and `service/Branchy.Checks/` try the
  way in.
- An antivirus may run a program it has never seen, and that came out of a
  downloaded file, in a sandbox of its own the first time it starts (Norton
  does, and writes "Sandboxing" into its log): the window comes up and
  nothing it writes is kept. `scripts/test-setup.ps1` reads Norton's log
  when it is there and starts its copy a second time when that happened;
  no other antivirus's log is known to it. So run that check on a new setup
  file before installing it on the same computer: the user's own first
  start of a version is then a real one, because the antivirus has seen the
  files.
- `scripts/test-window.ps1` (run from Windows PowerShell) builds a test copy
  of the window with its own data (a Branchy Dev, so the made-up agent) and
  tries it: an account, the colour of the window's edge read off the screen,
  a notice, the Stop button, a file opened with Branchy, the X (Branchy
  stays without its window, a second start brings the window back, and
  with "Quits Branchy" chosen the window and the service end; not the icon
  beside the clock or its menu), the window dragged down by its top while
  it covers the screen (the real mouse is taken for about two seconds and
  put back). A window opens on the user's screen for about a minute. It
  tries only those things: say plainly which screens were not clicked
  through.
- Commit before a check that starts a fresh build (`test-window.ps1`,
  `test-setup.ps1`), and close the user's own Branchy first (see "Rules").
  A computer that stops in that moment can leave built output that was
  being written blank.
- `test-window.ps1` passes its output through plainly; do not add `2>&1` or
  `2>$null` when calling it from Windows PowerShell 5.1.
- Unlike `test-setup.ps1` it does not start its copy a second time when an
  antivirus put the fresh build into its sandbox. It then ends with "The
  Branchy window did not appear" and 0 passed (the antivirus's log then
  names `BranchyNext-test\window\versions\check\Branchy.exe` with
  "Sandboxing"): read the log, and run it again.
- How full a Claude subscription is comes with every turn of Claude Code
  (seen with Claude Code 2.1.314 on 9 December 2026): a line
  `rate_limit_event` whose `unifiedWindows` holds `five_hour` and
  `seven_day`, each with `utilization` and `resetsAt`. `Reader.cs` reads
  both, and `service/Branchy.Service/Meter.cs` keeps each window of a
  subscription with its own end: one that has ended is empty and the other
  stands, and the one number of a subscription is the fuller window that
  still runs (before 14 December 2026 only the fuller was kept, and the
  meter said 0% when it ended while the week was nearly used up). The two
  windows of a Codex subscription are read from its newest session record
  (`Codex.cs`). Home writes both numbers, the shorter window first
  (`src/real/meter.ts`). Nothing says it before the first turn after
  Branchy started, so the meter of Home stays empty until then.
- A tool's lines are read as JSON, never known by how they begin: Claude
  Code changed the order of the fields in its closing line once, and no
  turn ended any more. After a new version of a tool, run
  `scripts/test-agents.ps1` (on the user's word: it uses real
  subscriptions).
- Of how agents divide work and what they share, these are built: tasks
  without agents, a person's own agent on a task, a lead with its agents,
  and reading the agents of the other people on a task. The Agents tab and
  the People tab of a group are not built.
- A pop-up, a menu or a dialog stays in the page for 0.15 s after it
  closed, fading, `inert` and with the class `out` (`src/dc/runtime.tsx`,
  `Leave`). A check that asks whether it is gone waits that long.
- The rules of the canvas's page "New UI concept" hold in the program since
  11 December 2026: no half sizes of type, one set of colours for every
  switch, a confirm button that names what goes ("Delete conversation",
  "Leave group"), "Save" where a button saves. Keep new pictures to them.
- What an agent changed is never opened inside a conversation: it opens on
  the screen "Changes" (`design/canvas/t3-src/T3Changes.txt`,
  `src/real/Changes.dc.ts`), folded when it is more than 300 lines.
- The made-up agent is given the pieces of what it is told
  (`TurnStart.Told`) and takes no text apart: a new piece is one more field
  of `Told`, and it reads that field. It reacts to the user's words alone,
  not to what was said before them.
- The made-up agent plays a case by a word in the message: "limit" (a
  used-up subscription), "meter" (it says how full its two windows are, 24%
  and 31%, the way Claude Code does), "background" (a command left
  running), "large" (a change of 439 lines in two files), "restarted" (the
  tool closes a notice of its own before it answers), "silent" (it ends
  without a word). It writes no file. As a lead it hands its first message
  to the first two models it may bring in, later messages to the first
  agent it has, and asks the user with "question" (two buttons), "question
  list" (ticks) or "question text" (the user's own words). Given a skill it
  ends its answer with "I was given your skill /name with it."; asked for a
  draft of a skill it writes four made-up lines and says that it read
  nothing.
- A closing line of a tool ends a turn only after the model was heard in it
  (`TurnLife.cs`, `Closes`): Claude Code closes a notice of its own first
  when its session was cut off while commands ran. Keep it that way; ending
  the tool there cut it off in the middle of its answer.
- A message for a tool that hears the user while it works (Claude Code, the
  made-up agent) is given to it at once with an id and stays "Queued" until
  the tool says it read it (a line `"type":"user"` with `"isReplay":true`
  and that id). There the node closes the turn so far, puts the message
  after it and goes on in a new turn (`Engine.cs`, `Taken`; `Reader.cs`,
  `GoOn`). A closing line does not end the tool while such a message waits
  (`TurnLife.cs`, `After`). "Send now" stops the turn of every tool. Codex
  hears nothing while it works.
- Claude Code offers the tools for its list of steps to the model only with
  `CLAUDE_CODE_ENABLE_TODO_TOOLS=1` and `ENABLE_TOOL_SEARCH=auto` together,
  and the model keeps a list only when asked: both are in the helper
  (`Wsl.cs`). Codex is asked before each message (`Codex.cs`, `Before`).
- The made-up agent reads what the user writes while it works after each of
  its steps, and once more after its answer (then in a turn of its own).
- Gemini is not built, and nothing of it was tried. Its module
  (`Tools.cs`), a reader in `Reader.cs`, a case in the helper's `run`, its
  list of steps and whether it hears the user while it works are to be
  found out with the real tool.
- What the user writes and does not send is held by the place it was
  written (`src/real/drafts.ts`; a screen names its places in `unsentAt`,
  `src/real/base.ts`). A new box to write in gets a place there.
- A person can have up to nine agents on a task (the hub's limit). Each is
  its own conversation with its own row on the left; `#/conversation/<id>`
  of one opens the task with that agent in front.
- An agent on a task is a conversation of the node that knows its task
  (`src/real/tasks.ts` tells the hub its outside, `src/real/Work.dc.ts` is
  the task's screen). The hub keeps nothing of what an agent reads, writes
  or runs, and gets none of it, with one exception, decided on 12 December
  2026: the people on a task read the agents another person has on it, and
  for that the hub passes the conversation on, from the Branchy of the
  agents' owner to the window that asked, without keeping or logging a word
  of it. What passes is decided in one place, `src/real/passed.ts` (the
  person's words, the agent's words, each step as one line; never a
  command's output, a diff, a file, a go-ahead or the folder), and who may
  ask in `service/Branchy.Hub/TaskReads.cs` (`Hub.ReadAgents`: only who is
  on that task). Keep it that way: nothing else of an agent goes to the
  hub, the hub's class for it has no store and no log, and `docs/data.md`
  says exactly what the hub gets and what passes.
