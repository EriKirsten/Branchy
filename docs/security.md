# Security: what was checked, what was closed, what is open

Three reviews of the code on 2 December 2026: the hub,
the node with the window, and the setup file. Each was a reading of the code
by a reviewer that changed nothing; what could be tried was then tried by the
checks in `scripts/`. A reading is not a proof: something a reviewer did not
think of is not on this page.

Where the data is kept is in `docs/data.md`.

## Who can do what today

| Who | Can | Cannot |
|---|---|---|
| A page in a browser on your computer | Nothing: the node answers only its own window (a secret made anew at every start, the page's own address, the computer's own name) | Talk to the node, read a file, start an agent |
| Another computer, switch "Other computers may use it" off | Nothing: nothing listens for it | |
| Another computer, switch on | Make an account on the hub, write to people there, send files | Reach the node: agents, terminals, conversations with agents, files of this computer, settings. They are not behind that door |
| Someone with an account on the hub | Read and write the conversations they are in; remove their own messages; delete their own account | Read a conversation they are not in, a file of one, another account's e-mail or sign-ins |
| Someone who holds "Branchy Setup.exe" | Use Branchy; read how the program is made | Reach your data, your accounts or the hub's data |
| Any program running as your Windows account, an agent in WSL included | Read `<data>` (the node's secret, `node.db`, the hub's files) | Nothing stops it. That is what an agent with "Bypass permissions" is |

**The owner of a hub** (built on 3 December 2026): one account owns it. A hub
has no owner until somebody at its own machine takes it: in Branchy on the
computer that hosts it (Settings, About, "Become the owner", with the
password), or, for a hub that runs alone, with the code it shows where it was
started. An account on the hub is not enough, and from another computer it is
refused. From then on a new account needs an invitation (one account each,
good for 7 days, kept as a hash only); the owner sees everyone on the hub and
removes an account with their own password. When the owner deletes their
account the hub has none again and stays closed to strangers.

**In a group** (built on 3 December 2026): the hub decides by the role, not
the screen.

| Role | Can | Cannot |
|---|---|---|
| Owner | Everything an admin can; delete the group, with its name typed | Leave it (they delete it), be given another role or be taken out |
| Admin | Invite (by tag, or a person they talk to) as any role but owner, see the code to join, take an invitation back, give roles, take people out, change the set-up; make a task, move any task, delete any task with its name typed | Touch the owner; delete the group |
| Manager | Read and write the chat, send files, pin, leave; make a task and put people on it, move the tasks they are on, delete a task they made | Invite, give roles, change the set-up; move a task they are not on, delete somebody else's |
| Contributor | Read and write the chat, send files, pin, leave; see every task, move the tasks they are on | Make a task; delete one; invite, give roles, change the set-up |
| Viewer | Read the chat and its files, see the tasks, leave | Write, react, pin, send a file; be put on a task, move or delete one (not even one they made before they became a viewer) |
| Someone invited | See the group's name, sign, what it is for, who is in it and which makers are allowed; join or let it be | Read the chat, its files or its tasks before joining |
| Anyone else on the hub | Nothing: a group they are not in or invited to does not exist for them | |

An invitation is a card in the conversation of the two. Someone who takes
messages only from people in their groups cannot be invited by a stranger.
Manager and Contributor differ in tasks only: a manager makes them.

**The code to join** (built on 8 December 2026). A group has one code of
eight signs (31 of them, no 0, O, 1, I or L). The hub gives it only to the
owner and the admins; a manager, a contributor and a viewer never get it.
Who types it under Groups comes in as a viewer, the role that can read and
write nothing; who was invited besides gets the role of the invitation.
The limits of a group hold (50 people, 30 groups an account). An account
has ten wrong tries an hour. The code does not run out, so who
has it can come back after leaving: for that the group gets a new code
whenever somebody is taken out, and the old one opens nothing. Left open:
who runs the group cannot ask for a new code or switch the code off
without taking somebody out.

**Several accounts on one computer** (built on 8 December 2026). The start
screen and "Switch" keep, in the window's own storage, one entry per account
that was signed in here (`docs/data.md`, section 3).

- An account opens without its password only while its sign-in is kept
  here: after "Go to the start" or "Switch". After "Sign out" its session is
  ended on the hub and the secret is gone from the storage; its square asks
  for the password, and for the six digits where the account wants them.
- So "Go to the start" does not lock anything: whoever sits at this
  computer goes back in with one click. Only "Sign out" does. The screens do
  not say so; it is the same as leaving Branchy open.
- The e-mail of a signed-out account stays in the storage, so that its
  square needs the password only. "Remove from this computer" takes it away.
- The page is told of each entry only whether a sign-in is kept, never the
  secret (`hubClient.ts`, `keepAll`).
- "Edit profile" on the start screen changes an account through that
  account's own sign-in; a new e-mail asks for the password, as in Settings.
- Left open: the conversations with agents belong to the computer, not to
  an account. Every account that is opened on this computer sees the same
  terminals at the left. For one person's own accounts that is what they
  have; two people sharing one computer would read each other's agents.
- A phone number is kept plain with the account and given to nobody else;
  nothing uses it yet. A bio is text a person wrote: the screens put it on
  the page as text.

**Tasks** (built on 3 December 2026, without agents): a task moves only to
paused, done or archived, and an archived one back to where it stood; nothing
a screen sends puts it anywhere else. Only members of the group can be put on
a task. Deleting asks for its name, and the hub compares it too. A task's
title, tag and what it is about are text people wrote: the screens put them on
the page as text, and the hub's log holds none of them.

**Your own agent on a task** (built on 4 December 2026). Reviewed with it:

- Only somebody who is on a task and is not a viewer puts an agent on it, only
  their own, at most nine (three until 8 December 2026), and only of a maker
  the group allows (a model on their own computer needs no allowing: nothing
  of the group goes to a maker through it). The hub checks all of it again;
  the screen's own check is a convenience. A task goes to "at work" only on
  the word of somebody who has an agent on it.
- What the hub is told of an agent is its outside (see `docs/data.md`). The
  word for what it does is cut to letters by the hub, so no path, command or
  secret can ride in it; the model's name is cut to 40 characters and shown as
  text.
- The task's title and what it is about go to the agent as the beginning of
  the first message, through the tool's standard input like any message,
  never on a command line. They are text other people of the group wrote: a
  manager can so put words before your agent. The agent still asks before it
  changes a file or runs a command, as the mode you chose says; the group's
  text cannot change the mode. Left open: nothing marks that text for you as
  "written by somebody else" beyond its standing on the task's screen.
- A task that is paused by anybody who may move it stops your working agent
  on it. That is wanted (it is what pausing means), and it is the one way
  another person reaches into your computer through a task: it can stop work,
  never start it.
- Left open: an agent whose conversation you deleted while the hub was away
  stays on the task as a line until you are taken off the task or it is
  deleted.

**Sharing an answer, and files in an answer** (built on 4 December 2026).
Reviewed with it:

- An answer goes to the hub only when its owner presses Share on it, and only
  its last message. The hub takes it only in a group, only from somebody who
  is on the task it names, the same answer once, up to 20000 characters, and
  with a model's name of up to 40. The text is what an agent wrote: the chat
  shows it through the same reader as an answer, which makes text, lists,
  code and links of the web and nothing that runs. A link opens in the normal
  browser when it is pressed, never by itself.
- An answer may name files on its owner's computer ("![preview](out/a.png)",
  "[the model](out/a.glb)"). In your own conversation the picture is shown
  and the link opens the file in the viewer, read through the node like any
  file of a conversation. In a group's chat such a path stays words: nobody
  else reads a file of your computer through a shared answer.
- A picture from the web in an answer is never fetched; it stays a link. So
  text an agent was fed (a web page, a file) cannot make the program call an
  address by itself and so tell somebody that, and when, you read it.
- Left open: the node reads any path of this computer for the screens (it did
  before); an answer can now point the viewer at one. It is still you who
  press it, and the file goes nowhere but your own screen.

**The chat of a task, and the effort said to the agent** (built on 5 December
2026). Reviewed with it:

- The chat of a task is a conversation of the hub with the task's id. Only
  who is on the task (who made it, who was put on it) and is still in the
  group opens, reads and writes it; the hub answers everybody else as if it
  were not there. A viewer of the group reads it and writes nothing. Who
  leaves the group or is taken out of it is taken out of these chats in the
  same step. It cannot be left, and nobody is added to it by hand. A deleted
  task and a deleted group take the chat, its messages and its files along.
- An answer goes into the chat of the task it worked on, never of another.
- Files sent there are read by its members only, as in any conversation.
- Claude Code is told its effort in one fixed sentence on its command line.
  The word in it is one of four the service chose (low, medium, high, max),
  never text somebody typed. Codex is not told: it has no such switch.
- Left open: no mark for unread messages of a task's chat; a notice comes,
  nothing counts them.

**A picture of oneself** (built on 5 December 2026). Reviewed with it:

- The hub takes only what begins as a PNG, a JPEG or a WebP, up to 512 KB. An
  SVG is refused: it can carry a script. What it is served as is read off the
  bytes again, never off a name or a header somebody sent.
- It is served like a file people sent: `nosniff` and a policy that lets a
  page made of it do nothing.
- Who gets it: the account itself, and whoever shares or shared a
  conversation with it (the people the hub already tells its name and tag
  to). Everybody else is answered as if there were none.
- The path on the disk is made from the account the hub knows, never from
  the address that was asked for.
- Its address carries the sign-in's secret, as a file's does (a picture in a
  page cannot carry a header). That stays open as it is for files.
- Left open: a picture cannot be taken away again, only replaced; it goes
  with the account. The owner of a hub has no way to remove somebody's
  picture short of removing the account.

**A group's own picture** (built on 8 December 2026). It is taken, kept and
served by the same code as a picture of oneself, so what stands above holds
for it. Reviewed with it:

- Only who runs the group (owner, admin) sets it; a member who does not is
  refused, and somebody outside the group is answered as if there were no
  such group.
- Who gets it: the members, and whoever is asked into the group (they see
  its name and what it is for before joining already). Nobody else: a
  taken-back invitation ends it.
- The path on the disk is made from the group the hub found for that
  person, never from the address that was asked for.
- A group cannot be shown by a picture it does not have: the sign "pic"
  is refused while there is none.
- Left open: when a sign is chosen again the file stays on the hub's disk
  until another picture replaces it or the group is deleted.

**One conversation reading another** (built on 5 December 2026). Reviewed
with it:

- You connect them yourself, one by one. A card asks first; "Don't ask
  again" switches the question off for every conversation, and Settings,
  Agents, brings it back.
- Only your own conversations with an agent on this computer can be read:
  never itself, never a plain shell, never an id the node does not know, up
  to ten. The node decides that, not the screen.
- The reading agent gets what was said there (your messages and the agent's
  answers), not the commands, their output or the files. The node writes it
  as a file into the reading conversation's own folder (`.branchy/reads/`)
  before each turn and names the files after your message, on the tool's
  standard input. Nothing of it goes onto a command line; a title loses its
  quotation marks and anything that breaks a line.
- Since 9 December 2026 your agents on one task read each other the same
  way without your connecting them: only your own agents on that task
  (the same person's part), read only, what was said and nothing else.
  Before every turn the files of conversations it reads no longer are
  removed from that folder (an agent that left the task or was deleted).
  Nothing of it reaches the hub or another person's agents.
- That text then goes where the reading agent's model lives: a conversation
  with Claude that Codex reads goes to OpenAI. That is what connecting is;
  the card names the model that will read.
- Disconnecting from "Reads" on top asks as connecting does, and one switch
  in Settings turns both questions off. A conversation that stands in the
  box and was not sent yet is taken out by its cross without a question.
- Read only: Branchy never reads such a file back. An agent that changes it
  changes its own copy, which the next turn overwrites.
- What the other conversation says is trusted no more than a page from the
  web: what the reading agent may do stays what its mode allows.
- A model on this computer has no folder: it is given up to 12,000
  characters of each conversation with the message.
- Left open: when the reading conversation is given another folder, the
  files in the old one stay there. The card says "and its Studio" as the
  canvas draws it; the Studio is not built, nothing of one is read.

**A lead and its agents** (built on 8 December 2026). Reviewed with it:

- A lead is one of your conversations on a task. What it wants is read from
  its answer: a block it writes at the end, which names a model and a job,
  or a question for you. That is text a model wrote, and a page or a file
  the model read can have put it there, so the node decides everything:
  - It can bring in only a model you ticked under "May use" when you made
    it a lead, one agent per model, and the hub's nine per person on a
    task hold. A model you did not tick is refused, and the lead's turn
    says "Not given".
  - With "Ask me each time" (the usual, Settings, Agents) every agent
    waits for your yes on a card. "Add without asking" is your choice per
    lead.
  - An agent it brings in works in the lead's folder with the lead's mode
    and effort, never with more: in Manual it still asks you before a
    command or an edit, and that question shows on the card above the
    lead's box.
  - A lead goes on by itself when an agent reports, at most 20 turns
    since your last message; then it stops and waits for Continue. Stop on
    the lead stops its agents.
- A job, a report and your answer travel on the tools' standard input, as
  your own messages do. Nothing of them goes onto a command line; a model's
  name is taken from the node's own list, never from the block.
- The block is cut out of the answer you read; what it did stands as steps
  ("Gave", "Got", "Not given").
- What an agent reports is trusted by its lead as much as a model trusts
  what it reads: an agent that read something hostile can pass it on. What
  each may do stays what its mode allows.
- The hub is told of an agent a lead brought in what it is told of every
  agent of yours on a task (the model, one word for where it stands, tokens
  and time): not the job, not the report, not that there is a lead.
- Not tried with Claude Code or Codex: only the made-up agent played a
  lead. Whether a real model keeps to the block as it is told is not known
  until `scripts/test-agents.ps1` is run (it uses real subscriptions).

**Your skills** (built on 8 December 2026). Reviewed with it:

- A skill is a name and one text, kept by the node on your computer
  (`node.db`). The hub is told nothing of it; skills of other people do
  not exist yet, so no text of somebody else reaches your agents this way.
- A skill goes to an agent only when your own message begins with its name
  after a slash (or with `/skill` and the name), three at most. It is
  added after your words on the tool's standard input, as files and read
  conversations are; nothing goes onto a command line, and nothing is
  written into a tool's own folder of skills. What stands in the
  conversation is what you wrote, not the skill's text.
- The name is small letters and dashes, checked by the node, and never one
  of Branchy's own commands.
- A draft is text a model wrote, from your sentence or from a conversation
  that may hold what an agent read somewhere. It is shown to you to read
  and change, and nothing is kept until you press Save. A skill is an
  instruction your agents will follow: a draft made from a conversation in
  which an agent read something hostile can carry that on, so it is yours to
  read before you save it. The agent's mode still decides what it may do.
- Your agents' conversations on the tasks of a group are offered for a
  draft only when that group's switch for skills from its tasks is on. The
  hub keeps the switch and the node does not know it, so it is the screen
  that keeps to it; what is read is your own agent's conversation in any
  case, never another member's.
- The model that writes a draft is asked once, apart from every
  conversation, the way a title is asked for; it can run nothing.
- Not tried with Claude Code or Codex: only the made-up agent wrote a
  draft and was given a skill.

**Your kits** (built on 8 December 2026). Reviewed with it:

- A kit is a set-up kept by the node on your computer (`node.db`): models,
  what each agent is told first, who leads, the names of your skills, a
  few lines of tasks. The hub is told nothing of a kit. A task made from
  one tells the hub what any task tells it: its title, what it is about
  (the kit's "what it is for" and its lines of tasks, which you see and
  can change in the dialog before you create it) and the outside of each
  agent. The prompts never go to the hub.
- Using a kit starts nothing. The agents are made as any agent on a task
  is, only with models you have and the group allows, and each prompt is put
  into the agent's box as text you have not sent. You read it and press
  Send; from there it is an ordinary message, with the kit's skills named
  at its beginning.
- A file beside a prompt of a kit (9 December 2026) is kept by the node
  in a folder of its own (`kit-files`), under an id the node makes: the
  name you gave it is never part of a path there, and an id that is not
  twelve of the node's own characters is refused, so no path reaches that
  folder or leaves it. One file is 100 MB at most, an agent takes ten. A
  file is put into a conversation's folder only while one of your kits
  holds it, under a cleaned name, as a file you give yourself would be;
  nothing is sent with it. The hub is told nothing of these files.
- Which file a request for a conversation's files reaches is decided in
  one place since 11 December 2026 (`service/Branchy.Service/Folder.cs`):
  a path from the conversation's folder, or a whole Linux path from the
  root or from your home; none that is not a plain path, none with `..` in
  it. It is the rule as it was, written once instead of four times, and
  `service/Branchy.Checks/` tries it in a folder made for the check. It is
  not narrower than before: such an address still reads any plain Linux
  path of yours, and rests on the guard (only your own window asks).
- A kit with a lead makes that agent a lead that may bring in only the
  kit's other models, and hangs those agents under it. What the node
  decides for a lead (your yes for a new agent unless you said otherwise,
  twenty turns of its own at most) is unchanged.
- "From a task" reads, on your computer, the first message of yours in each
  of your own agents' conversations on that task, and nothing an agent
  answered, ran or read. Nothing is kept until you save the kit.
- A kit names skills; it does not hold their text. A skill that is renamed
  or deleted is renamed or dropped in your kits by the node.
- Not built, so nothing to review yet: files beside a prompt, connections
  in a kit, kits of other people.
- Not tried with Claude Code or Codex: only the made-up agents were put on
  a task from a kit.

**The studio of a conversation** (built on 12 December 2026). Reviewed
with it:

- A studio is kept by the node on your computer (`node.db`): which
  conversation it belongs to, and for each thing a path and a place. The
  hub is told nothing of it.
- Its four addresses (make, look, place, delete) take a conversation's id
  and, for a place, a path and two numbers. No path of a request reaches
  the disk: a place is taken only for a path that already lies on that
  studio, and the node compares it with what it keeps. The things
  themselves come from the conversation's record (the files you gave and
  the files a step wrote), and whether each is there is asked through
  `Folder.cs`, by its rule for a path. Nothing typed goes onto a command
  line.
- A picture on the studio is read through the address the "Files" view
  already uses for a conversation's file; the studio adds no way to read a
  file.
- A file an agent only says it wrote does not lie on a studio: a thing is
  shown only while its file is in the folder.
- Not built, so nothing to review yet: the pen, the studio of a task.

**The studio as the folder, and a file dropped onto it** (13 December
2026). Reviewed with it:

- A level of a studio is a folder inside the conversation's folder. The
  level a request names goes through `ConversationFolder` like every
  path: it must be a plain path, lie inside the conversation's folder,
  and be a folder that is shown (no hidden name, no `node_modules`). A
  level that is none of that is refused with a sentence, and nothing is
  read.
- One address writes: a dropped file (`POST
  /conversations/{id}/studio/files`). The file gets a safe name
  (`FileNames.Safe`), a number when that name is taken, and is written
  into the level you look at and nowhere else; the two numbers are its
  place. Nothing overwrites a file that is there. The size is limited as
  for a file you give a conversation.
- A file is on a studio only when its name passes the rule for a plain
  path. Names with brackets, accents or other signs are left out rather
  than letting that rule grow: it is the rule that keeps typed text off a
  command line.
- A folder is read one level at a time, up to 1,000 things, and a studio
  keeps up to 5,000 places: a folder of any size cannot fill the node's
  memory or its data.
- "Add a folder…" in the "+" menu reads the files in the page (the
  browser's own chooser, after your press) and gives up to 100 of them one
  by one through the address a single file takes. Hidden names,
  `node_modules` and `__pycache__` are left out, so a `.env` or a `.git`
  folder is not handed to an agent by choosing the folder above it.
- The agent's pointer is drawn from the turn's steps the window already
  has. Nothing new is read for it.

**Notes, taking a thing off, and a message from the Studio** (12 December
2026). Reviewed with it:

- Three addresses more: a new note (text, place, size), writing in a note
  (by the note's id), and taking things off (paths and notes' ids). Each
  takes a conversation's id and acts only on its studio. A note is known
  by an id the node made; a path is taken off, or placed, only when it
  already lies on that studio, and when one of several does not, nothing
  is taken off. No path of a request reaches the disk: taking a file off
  sets a mark in `node.db` and touches no file.
- A note's text is typed text. It is kept in `node.db`, plain, and is
  shown as text by the screens (React writes it; no HTML is made of it).
  It is limited (2,000 characters, 200 notes on a studio, its size
  between 40 and 1,200), and one without words is not made. It never goes
  onto a command line.
- A message from the Studio goes through the node's ordinary address for
  a message: the picked files as the message's files, which the node
  checks as it does for the Terminal screen, a picked note as its text
  before your words. Branchy adds no sentence of its own there, and the
  Studio has no second way to reach an agent.
- "Open", "Open in Blender" and "Open in the PDF reader" use the address
  the "Files" view already has for opening a conversation's file with the
  program Windows has for it; "Copy" and "Download" read the file through
  the address for a conversation's file. The studio adds no way to read,
  open or write a file.
- A file you took off stays off when the studio is looked at again. It
  lies there again only when the conversation's record names it after
  that: when you give it again, or a step writes it. An agent can so
  bring a file back by writing it, which is its work showing, not a way
  around you.
- Not tried: a note of the full 2,000 characters on the screen; "Open in
  Blender" and "Open in the PDF reader" (they would start a program on
  the computer); "Copy" in the Windows program (the browser pane used for
  the check refuses the clipboard, and the screen then says so).

**The skills that come with Branchy, and `/make-skill`** (9 December 2026).
Reviewed with it:

- Since the same day sixteen more come with Branchy that other people
  wrote (`service/Branchy.Service/OurSkills/`, one text a file; sources,
  versions and licences in `THIRD-PARTY-NOTICES.md`, which goes out beside
  the program). They are text an agent is told to follow, so they were
  looked at before they were taken: six of them and Impeccable,
  better-interface and its review format were read whole; the seven
  `better-*` field skills and `emil-design-eng` were searched for commands,
  downloads, addresses and anything that is not about interfaces, and their
  headings read (one line names two websites for easing curves; nothing
  else). Nothing of them is run by Branchy. Impeccable is a program with a
  launcher that fetches a file of its own on first use: only its text is
  carried, with the lines that ran its scripts taken out.
  `improve-codebase-architecture` has an agent write an HTML report that
  loads two scripts from the web when you open it (Tailwind, Mermaid).
- A group's switch "Skills may be used in this group's tasks" is held by
  the hub and kept by each member's screens: with it off the list of
  skills stays shut in the task's boxes and a message that begins with a
  skill is not sent. The node does not know the switch (it knows no
  group's set-up), so it is a rule among the members, not a lock against
  somebody who changes their own program.
- The eight skills of Branchy itself are text inside the node's program,
  not in `node.db`: nothing you or an agent does changes them.
- `/make-skill` is the one way an agent's answer becomes something Branchy
  keeps: a skill of yours, whose text later goes to other agents. So the
  node takes a `skill:` block only out of the answer to a message of yours
  that began with `/make-skill`. The turn knows it from when it began
  (`Item.MakesSkill`): a review on 9 December 2026 found that the node
  looked at "the last message of the user" when the turn ended, so a job
  from a lead that began with `/make-skill`, and a turn that started by
  itself after such a message, could keep a skill nobody had asked for.
  That is closed. Any other answer keeps nothing, so text
  an agent picked up elsewhere (a page, a file) cannot leave a skill
  behind by itself. The name is cleaned like every skill's name, the text
  is cut at the limit of a skill, and you are told the name in the answer.
  Open: you do not see the text before it is kept; you read or delete
  it in Market, Skills.

**Applications** were built on 8 December 2026 and taken out on
9 December 2026: the node keeps no list of programs, reads no
shortcut of the Start menu and no program file's version information any
more. A list kept by an earlier version stays in `node.db` under its key
and is read by nothing.

## Found in order

- Passwords are never kept, only a salted PBKDF2-SHA256; a sign-in's secret is
  kept as a hash only.
- Every request to the hub is checked against the sign-in and against
  membership of the conversation it names. Queries to the database carry
  their values apart from the text of the query.
- A file's place on the disk is a name the hub made, never a name someone
  sent. Files are answered as downloads a browser will not run.
- The node: the guard on every `/api` request, the list of pages that may
  ask, the building of commands for WSL (typed text never becomes part of a
  command), the relay to a hub elsewhere.
- The screens put text on the page as text, never as markup.
- The setup file unpacks only into its own folder. It contains no sources, no
  history, no data, no secret and no name of who built it.

## Closed on 2 December 2026

The hub (`service/Branchy.Hub/`):

- Passwords: 600,000 rounds, and an older one is hashed again at the next
  sign-in. Checking a password no longer holds the whole hub up.
- Guessing: sign-in, sign-up, the password asked for before a change, new
  conversations and messages are all counted and slowed. Sign-up no longer
  tells whether an e-mail has an account.
- Two-step sign-in: the same six digits are not taken twice.
- Sign-ins end after 30 days unused. The secret in an address is accepted
  only where nothing else is possible (a file, the stream of changes).
- Files: at most 2 GB per account, two at a time, none when the disk is
  nearly full; a file that was never sent is thrown away after a day; a
  removed message, conversation or account takes its files with it.
- A listener that does not read is dropped instead of filling the memory; at
  most 8 screens per sign-in. Requests that are not files are at most 256 KB.
- Names cannot carry letters that are not seen. At most 20 different
  reactions on a message.

The node and the window:

- **Download** in the file viewer handed the browser the file's address, which
  carries the node's secret. It now hands over a copy.
- "Open" no longer starts a file Windows would run (`.exe`, `.cmd`, `.ps1`,
  `.lnk` and the like): it says to use Show in folder.
- The window gives the way to the service to its own page only, compared
  exactly; an address of the service is never opened in the normal browser.
- A file shown by the node cannot run anything (sandbox, no guessing of its
  kind). A path on another machine (`\\machine\…`) is not read.
- The relay does not follow a hub that sends it elsewhere, for the stream too.
- The hub on the node's own port answers the computer's own name only.
- The hub packed for another machine no longer carries debug files (they
  held a folder path with the Windows user name of who built it).

## Closed on 3 December 2026

- A copy of each database once a day, the newest 7 kept, each opened and
  checked; the hub check restores one and signs a person in on it.
- `hub.log` on the hub's machine: who made, deleted or removed an account,
  who took the hub, invitations, changed passwords, slowed tries. Ids only.
- Changes that belong together on the hub (deleting an account, sending or
  removing a message) reach the database all or none.
- Setting up two-step sign-in asks for the password: a sign-in in other
  hands can no longer put a second step of its own on the account.
- The outside .NET packages are fixed to one version each.

Groups, the same day: every request about a group is checked against
membership and role on the hub (`service/Branchy.Hub/Groups.cs`); the hub
check tries the rules from the wrong side too (a viewer writing; a
contributor changing the set-up, inviting, giving a role, taking somebody
out; somebody not invited reading or joining; the owner leaving; deleting
without the name; making somebody an owner).

## Reviewed on 6 December 2026

With what was built that day:

- **An agent's process lives longer than its turn's first closing line.**
  Claude Code that left a command running in the background is no longer
  ended when it closes its turn: the node waits until the tool says nothing
  of it runs any more and the agent has gone on and closed again
  (`Reader.cs`, `Engine.cs`). Stop, deleting the conversation and closing
  Branchy end it as before. Should it say nothing for 45 seconds after its
  background work is over, it is told that no more words come and ends by
  itself. Nothing new can be started through this: it is the same process,
  with the same folder and the same mode.
- The helper sets `CLAUDE_CODE_ENABLE_TODO_TOOLS=1` for Claude Code, a fixed
  word. Typed text still reaches a tool through its standard input only.
- **The screen "Changes"** shows what the node already keeps of your own
  conversation (up to 400 changed lines per edit). "Open file" reads the
  file the same guarded way the viewer does. Copying puts a path or a name
  on your own clipboard. The hub gets none of it.
- **Several agents of yours on a task.** Each is its own conversation and
  folder on your computer. The hub's limit of three per person and task is
  unchanged and is the hub's to check; a conversation the hub refuses is
  removed again on your computer. Agents of yours do not read each other
  unless you connect them.
- After the connection to the node comes back, the conversations that were
  open are fetched again without being marked as seen (`actions.read` in
  `src/real/node.ts`). Before, an answer that was not read yet lost its
  "Replied" there.
- **A closing line of Claude Code that is not the answer to your message.**
  When its session was cut off while commands ran, Claude Code first closes
  a notice of its own, without a word, and answers your message after it.
  The node took that line for the end of the turn and ended the tool five
  seconds later, in the middle of its answer: the message got none. Now a
  closing line before the model was heard, without words and without an
  error, ends nothing (`TurnLife.cs`, `Closes`). Should nothing follow for two
  minutes, the tool is told that no more words come and ends by itself; a
  message you send after that waits for its turn instead of being lost
  (`TurnLife.TakesWords`). A turn that ends without a word and without
  having done anything says "The agent gave no answer" and is not counted
  as an answer.
- **What you wrote and did not send** is kept in the window's own storage
  (`branchy.unsent`, `src/real/drafts.ts`), in plain text, by the place you
  wrote it; `docs/data.md` says what exactly. It never leaves the computer
  and is not given to the node or the hub before you send it. Whoever can
  read the window's storage can read it, as with the sign-in kept there.
  Chats with people are kept under the account that wrote them, so another
  account on the same window does not find them in its box.
- The video in the viewer had no play button: the word "controls" in the
  picture did not reach the page (`src/dc/runtime.tsx`). Nothing else
  changed there: the file is still read through the node's guarded address.

## Reviewed on 7 December 2026

- **A message given to Claude Code while it works.** It is written to the
  tool's standard input, as every message is, with an id the node made
  (`--replay-user-messages`; `ClaudeCode.cs`, `Say`). The tool says the
  message again on the line where it reads it, and the node puts it into
  the conversation there (`Reader.cs`, `Took`; `Engine.cs`, `Taken`).
  "Take back" asks the tool to forget it (`cancel_async_message`); should
  it have read it all the same, it is shown where it was read. Nothing of
  it is put on a command line, and nothing new can be started through it.
- A closing line while a message you gave still waits does not end the
  tool: it reads the message in a turn of its own. Should it say nothing
  for 30 seconds it is told that no more words come, and what it did not
  read goes out as an ordinary message afterwards.
- **The list of steps.** Claude Code is asked for it in fixed words beside
  the sentence about the effort (`--append-system-prompt`, `Wsl.cs`), and
  `ENABLE_TOOL_SEARCH=auto` is set, a fixed word, so the tools for the
  list are offered to the model and not hidden behind a search. Codex is
  told the same in fixed words before each message of yours (`Codex.cs`,
  `Before`), through its standard input.
- **"Replied" in a group** is read from your own conversations on this
  computer. The hub is told nothing new: it still gets only the outside of
  an agent (`docs/data.md`).
- **The window** takes one more word from its own page, "pull": a window
  that covers the screen becomes a window again under the mouse. It moves
  nothing unless it covers the screen, and it tells the page when it comes
  to the front ("branchy-front"), so the page takes its notices away.
- `scripts/test-window.ps1` now takes the real mouse for about two seconds
  to drag the test window by its top, and puts it back. It presses nothing
  when a mouse button is held or when another window lies over the place.
- **Download in the viewer** (7 December). The node writes the copy into
  your folder of downloads itself (`POST /api/downloads`, behind the same
  guard and secret as everything else), so the viewer can say where it
  lies and "Show in folder" can show it. The name keeps its spaces and
  accents; what Windows does not take in a name, any folder in it and the
  names Windows keeps for itself are made harmless (`FileNames.Plain`); a
  name that is taken gets a number, nothing is written over. The file is
  marked as one that came from outside (`Zone.Identifier`), as a browser
  marks its downloads, so Windows asks before it runs one. Up to 1 GB.
  Half a file is removed again. The file's address with the node's secret
  is still never handed to a link.
- `scripts/test-node.ps1` starts the service inside `dotnet.exe` now, not
  as its own freshly built program, so an antivirus program does not take
  it for a program it has never seen.
- Left open: Codex cannot be told anything while it works (`codex exec`
  reads one message and runs). Whether it should be stopped at its next
  step by itself when you write is not decided. Gemini is not built.

## Reviewed on 12 December 2026

Calls between two people (`service/Branchy.Hub/Calls.cs`,
`src/real/calling.ts`, `desktop/Branchy.Desktop/MainWindow.xaml.cs`).

- **Who may call whom.** Only the two people of a conversation of two, and
  only the other one of it: the hub looks the conversation up for the one
  who asks (`Hub.StartCall`, `Mine`), so a conversation that is not theirs
  is "gone" to them like everywhere else. Not a circle, not a group.
  Somebody who shows as offline, or has no screen connected, is not rung
  and the caller learns nothing more than "… is offline."; somebody in a
  call is "… is in a call." A person is in one call at a time. One person
  can start ten calls a minute; a ring ends by itself after 45 seconds.
- **Who may signal whom.** A signal is taken only for a call that was
  answered, only from one of its two people, and only from the window of
  theirs that is in it (each window names itself with 32 random characters
  when it connects; the hub checks that name against the call). It goes to
  the one window of the other person that is in the call: not to their
  other windows, not to anybody else. A signal is a JSON object of up to
  64 KB (the request is cut off above that, also behind the hub's own
  door); 150 in ten seconds per person, counted per call. The hub does not
  look into a signal, keeps none and writes none down: its log has no line
  for a call. `scripts/test-hub.mjs` tries each of these, also through the
  node's relay to a hub on another machine, and reads the hub's database
  and log for a signal's text after a restart.
- **A call ends** when either ends it, when the window in it signs out, when
  that window is gone for ten seconds (a window that lost the hub for a
  moment comes back within that), when one takes the other off their list
  or deletes their account, and when the hub stops. The window tells the
  hub as it closes.
- **The two computers learn each other's address on the network.** That is
  how a direct line is laid; whoever you answer or call can read it out of
  the signals. Only people you share a conversation of two with can ring
  you, and a signal passes only after the call was answered, so somebody
  you do not answer learns nothing. No server of a third party is used
  (`iceServers` is empty): nothing about a call leaves for anybody but the
  hub and the other computer. Sound and picture are encrypted between the
  two computers by the browser (DTLS-SRTP); the hub could, by changing
  signals, put itself between them, as every server that passes signals
  could: the hub is trusted with that as it is with the messages.
- **The window's permission.** The window allows the microphone and the
  camera for Branchy's own page only (`PermissionRequested`, `Own(e.Uri)`),
  as it does for notices; every other page gets what WebView2 does by
  itself, which is to ask. Sharing the screen goes through WebView2's own
  chooser, and a page that is not Branchy's own is refused before the
  chooser opens (`ScreenCaptureStarting`). The page asks for the
  microphone only after "Call" or "Answer" was pressed, for the camera
  after "Camera", and in Settings, Calls only when a row is pressed;
  nothing asks at launch. **Not tried in the Windows program yet**: the
  checks that start a freshly built window wait for a commit.
- **What the other side says of itself** in a call (microphone, sound,
  camera, sharing: four yes or no) comes straight from their computer and
  is read as four booleans and nothing else (`sideFrom`).
- Left open: a call between computers that do not reach each other
  directly needs a server that helps them (STUN) or passes the call on
  (TURN). None is used; until one is, such a call ends after
  15 seconds and says why.

Reading the agents another person has on a task
(`service/Branchy.Hub/TaskReads.cs`, `src/real/passed.ts`,
`src/real/theirs.ts`, `src/real/Work.dc.ts`). Until this day the hub never
got what an agent reads, writes or runs. By the maker's decision of that day
it now passes one thing on, and keeps none of it.

- **Who may ask.** Only somebody who is on that task: who made it, or was
  put on it, the same people its chat is for (`Hub.ReadAgents`, `OnTask`).
  Somebody of the group who is not on the task gets 403, somebody outside
  the group 404, as for every task. Only for a person who has an agent on
  that task, and never for oneself. The window that asks must be connected
  to the hub under the name it gave itself: the answer goes to that window
  alone. The rule is asked a second time when the answer is there
  (`StillReads`): to somebody who left the group, was taken off it, or whose
  task is gone meanwhile, nothing passes; nor when the owner took the agents
  off the task meanwhile.
- **Who answers.** Only the account whose agents are asked for: an answer
  from anybody else, the asker included, is "nobody waits for that any
  more". Every connected window of that account is told that somebody asks
  about that task, and not who. The first answer is the answer; a second one
  is refused. The owner is not asked each time and is not told who read:
  being on a task with somebody is the consent, for everybody who is on it.
  Left open: a switch for one task or one agent ("not this one"), and
  showing the owner who reads.
- **What passes.** Decided on the owner's computer, in one function
  (`passedOf`), which copies field by field: the model, the text of the
  owner's messages, the text of the agent's messages with their times, and
  each step as one line (`docs/data.md` lists it to the last field).
  `passed.test.ts` proves that a command's output, the lines of a diff, a
  file's content, a file the owner gave, a go-ahead with its command, a
  lead's offer and question, a note, an error, the agent's list of steps and
  the folder are not in it, and that a field added to an item or a step
  later does not pass until it is named there. The one line of a step is the
  command as it was typed: a secret typed into a command line (a token in a
  `curl`) is in that line, as it is in the owner's own conversation. A file
  inside the agent's folder is named as it lies there, without the folder; a
  file outside it keeps the path the step named, as on the owner's own
  screen.
- **What the reader does with it.** It is somebody else's text: the reading
  window takes only the fields it knows, as text and numbers of a bounded
  size (`readPassed`), and shows it through the same markdown as every
  answer, which builds elements and never markup. A link in it is a link to
  the web as in any answer; a picture or a file an answer names is not
  fetched (no file of the other person can be opened from here, and none of
  the reader's own is looked up for it). Nothing on that view sends, stops
  or allows anything, and the Stop key does nothing while it is in front.
  What was read is held in the window's memory and written nowhere.
- **Limits.** One answer has up to 512 KB (the hub refuses more with 413 and
  does not cut; it reads at most 2 MB of a request to say so, and Kestrel
  ends anything larger). The owner's window sends at most 480 KB: the
  newest 30 turns of an agent, the oldest left out first. One person asks at
  most 60 times a minute, has at most 12 asks waiting, and 40 can wait for
  one owner; counted in the hub's memory and apart from the limiter that
  writes "slowed" lines, so the log cannot say who reads whom. A reading
  window asks again only on a change the hub tells it, and not more often
  than every four seconds. An ask lives ten seconds
  (`BRANCHY_READ_WAIT_MS` for the check).
- **Nothing stored or logged.** `TaskReads` has no store and no log: it is
  given the connected screens and one question to ask back, nothing else of
  the hub. `scripts/test-hub.mjs` (`reading`) tries each rule above, inside
  the node and through the node's relay to a hub on another machine, and
  after a restart reads `hub.db`, its write-ahead file and `hub.log` for a
  word that was passed on and for any line about a read.
- **What the hub could do.** It carries the text in the clear inside the
  connection, as it carries messages: a hub in other hands could read what
  passes through it, or ask an owner's window in somebody's name. The hub is
  trusted with that as it is with the chats; over plain http to a hub
  elsewhere the network can read it too (first point below).
- Not tried: two real computers (the two sides were two tabs on one), the
  Windows program, a real Claude or Codex conversation (its steps are read
  by the same code, but none was passed).

Branchy taking a new version by itself (`desktop/Branchy.Desktop/Release.cs`,
`Updater.cs`, `desktop/Branchy.Setup/Installer.cs`,
`service/Branchy.Hub/Releases.cs`, `src/real/update.ts`, `updating.ts`).

- **Who can make a version that is taken.** Only who has the maker's key
  (ECDSA P-256, kept outside the repository by whoever makes releases). Its
  public half is compiled into every window (`desktop/release-key.txt`). The
  signature is over the version's name, the moment it was made, the
  package's size and its SHA-256 fingerprint, behind a fixed first line; the
  window checks it before it fetches anything and checks size and
  fingerprint of what arrived before it unpacks a byte. A note with other
  fields, a version that is no plain name, or a size above 600 MB is no
  note.
- **Not backwards, not sideways.** A version is taken only when it was made
  after the one that runs (`built.json`; a version from before this has no
  such file and counts as the oldest). So an older version the maker once
  signed cannot be handed to a computer again to bring back a fault that was
  closed.
- **The hub is not trusted with it.** It hands on two files and vouches for
  nothing. A hub in other hands, or the network on plain http, can keep a
  version back or hand on an old one; it cannot make a computer take
  anything the maker did not sign, or anything older than what runs. The
  page that passes the hub's offer to the window is not trusted either: the
  window judges the note itself, takes the package only from the hub's own
  address under the fixed path, with a ticket of plain letters and digits,
  never more bytes than the signed note names, and gives up after half an
  hour.
- **Who may fetch.** Somebody signed in to that hub, with a ticket the hub
  gave them (20 minutes, six an hour per person): the package is 120 MB,
  and a hub open to a local network should not be made to send it without
  end. The package holds the program, nothing of anybody.
- **Putting it in place.** The same class as the setup program
  (`Installer`): a file whose path leads out of the version's folder is
  refused, a version gets its name only when it is whole, the running
  version is never written over, and the setup program and an open Branchy
  take turns through a lock named after the folder. An open Branchy tidies
  old versions only when it runs the one `current.txt` names: found by the
  window check on the day it was built, when a tidy took away a version
  that waited.
- **Not interrupting the user.** A new version that starts leaves an open
  window alone while an agent works (`/api/health`, `working`). "Restart
  now" asks first when agents work, and says that they stop.
- `service/Branchy.Checks/` tries the rules of a note and of the installer;
  `scripts/test-hub.mjs` (`releasing`) the hub's part;
  `scripts/test-update.ps1` an installed copy: a version signed by somebody
  else, a package changed on the way, a made-up ticket and a note changed
  after signing are not taken; the maker's is, from the folder and from a
  hub; `scripts/test-window.ps1` the guard while an agent works.
- Not tried: two real computers; a download that breaks off in the middle
  (the code leaves a part file and takes nothing); an agent of a real tool
  working while a new version starts.
- Open: the program does not protect the maker's key. The maker's tool
  (`desktop/Branchy.Release`) writes it as a file without a password of its
  own; keeping it safe, and keeping a copy, is up to whoever makes
  releases. Who reads that file can ship a "Branchy" to every computer that
  trusts its public half; if it is lost, no computer takes a version again
  until each ran a Setup file built with a new key. There is no way yet to
  withdraw a key that got out, other than a new Setup on every computer.

## Reviewed on 13 December 2026

Several accounts in one Branchy (`src/real/owned.ts`, `src/real/node.ts`,
`service/Branchy.Service/Engine.cs`).

- **What it is.** Each account of one Branchy sees its own conversations,
  studios and schedules. Before, two accounts on one computer both
  showed the same terminals.
- **What it is not.** It is not a wall between two people. All accounts of
  one Branchy run as the same Windows user, on the same node, with the
  same folders in WSL and the same subscriptions. The node hands the
  window every account's conversations and the window shows one
  account's; the id a conversation is made with is said by the window
  and not checked against the hub. Whoever sits at the computer goes
  into every account whose sign-in is kept, by its square. Two people
  who must not read each other need two Windows users, as before.
- **Reading across accounts.** A conversation is connected only to one of
  the same account (`Reads.cs`, `CleanReads`), so an agent of one account
  is not handed what was said in another's.
- **What from before goes to whom.** Decided in one function
  (`takesOld`, `owned.ts`), and the node gives ownerless things to the id
  it is told, once. A second account cannot take what has an owner.
- **A square that does not open.** A listed account whose hub does not
  answer, or whose sign-in the hub ended, is not gone into: the start
  screen says "The hub cannot be reached: <address>", or asks for the
  password. Before, it opened Branchy without a name, or said nothing.
  The address shown is the one kept for that square on this computer.

Skills, kits and subscriptions per account, and "Branchy Test" (13
December 2026; `Owners.cs`, `Skills.cs`, `Kits.cs`, `Catalogue.cs`,
`Accounts.cs`, `Engine.cs`, `src/real/owned.ts`).

- **What it is.** A skill, a kit, a subscription and a key belong to the
  account that made them. Here the node decides, not only the window: a
  conversation is made on and moved to a subscription of its own account,
  a message takes a skill of the conversation's account, a kit names its
  account's skills, one account cannot change another's skill or kit
  (the id alone is not enough: the account must match), and the list of
  subscriptions an account sends replaces what that account sees and
  never a line of another account, whatever the list says
  (`Catalogue.Put`). A conversation that stands on another account's
  subscription (from before this was kept) starts nothing and says so.
- **What it is not.** Still no wall between two people, as above: the
  account a request names is said by the window. It keeps two accounts
  of one person, or of two people who trust each other, from using each
  other's things by accident. Deleting a skill or a kit takes its id
  alone.
- **Left shared on purpose.** The skills that come with Branchy; the
  models that run on this computer and their ticks and names; Settings.
- **A sign-in found on the computer.** It is nobody's until the account
  that takes what is from before takes it; until then no account sees
  it in a list. The node would let a conversation work on it in that
  time (`Catalogue.Usable`), which keeps a schedule from failing in the
  moment before it is taken; no screen offers it.
- **The same subscription in two accounts.** Allowed: each signs in
  itself and gets its own settings folder. The check that refused "that
  account is already in Branchy" now looks at the same account of
  Branchy only, so it no longer tells one account what another has.
- **Branchy Test.** `--second` chooses a data folder beside the first
  one's and nothing else: no path comes from the command line, the
  environment variable of the checks still wins, and the second window
  has its own key for its service (`service.key`) and its own browser
  data. It is the same Windows user: it reads the same WSL, so it finds
  the same sign-ins of Claude and Codex. It is a way to try two people
  on one computer, not a separation.

The Studio changes files, and an invitation says where the hub is (13
December 2026; `Folder.cs`, `Studios.cs`, `src/real/invitation.ts`,
`src/real/hubClient.ts`).

- **What the Studio may do to a file.** Move it into a folder, give it
  another name, and remove it; each inside the conversation's folder
  only. A path comes from the window, so the node decides: it is taken
  only when it is a plain path (`LinuxPaths.PlainPath`) that lies in the
  conversation's folder (`ConversationFolder.Inside`), no part of it
  hidden; a new name is a single name (letters, digits, dots,
  underscores, spaces, dashes, 120 at most, no leading dot, no dot at
  its end), so a name cannot lead out of its folder; a folder is not put
  into itself; a thing is not put over one of the same name. Nothing is
  typed onto a command line: the node moves with its own file calls.
- **Remove deletes nothing.** The thing is moved into `.branchy/removed`
  of the same folder. A conversation's folder can be a project of yours or
  your home, and a press on Delete must not cost you a folder. The price:
  what is removed still takes its room until you empty that folder
  yourself. Whether "Remove" should delete for good is not decided.
- **A file elsewhere.** A file the record names that lies outside the
  conversation's folder is never moved or named; "Remove" only takes it
  off the studio.
- **What changed.** A thing of the folder that was taken off the
  studio under the earlier rule (the file stayed) lies on the studio
  again: off the studio and still in the folder is no state any more.
- **An invitation with the address.** The line the owner hands on is
  `B1.` and the hub's addresses with the hub's own code, in base64.
  It is not a secret wrapping: whoever holds the line reads the
  addresses out of it, and a Branchy that uses it talks to that computer
  directly, so that computer sees the caller's address and the caller
  the hub's. It keeps an address from being read at a glance and typed
  by hand, nothing more. The reader takes only a machine and a port per
  address (no path, no user, no query), eight at most, and the window
  asks `GET /hub/health` of each through its own node's relay, as it did
  for a typed address. No server of anybody's is between the two: a
  tunnel needs one, and is not built. The hub is
  unchanged: it still keeps the hash of its code alone and learns
  nothing new.
- **The address on the invited side.** A hub reached through an
  invitation is named "another computer, by invitation" on the sign-in
  form and in Settings; the address is still in the window's storage
  (`branchy.hub`, `branchy.invited`).
- **Branchy Test starts at the hub beside it.** A second Branchy that is
  signed in nowhere asks `http://127.0.0.1:5330`, where the first one
  shares its hub. It is given no sign-in and no account: you sign in
  there yourself.

## Open, in the order it matters

1. **Plain http to a hub elsewhere.** Passwords, sign-in secrets, messages
   and files cross the network readable. Fine on a home network you trust;
   not beyond it. Needs: the hub behind https (a certificate), which needs a
   name on the internet or a server.
2. **A hub nobody has taken is open.** Until its owner is made, anyone who
   reaches it makes an account. The owner cannot yet pass the hub on to
   another account, or remove a single file or message of someone else. What
   was done is in `hub.log` on the hub's machine; no screen shows it.
3. **No "forgot my password", e-mail never verified.** A lost password is a
   lost account. Needs a way to send e-mail.
4. **Anyone on a hub can write to anyone** by name and tag: no block list,
   and who is online is seen by all. The same holds for an invitation to a
   group: it can be let be or its card removed, not blocked. A group's owner
   cannot pass it on while staying in it, and nobody can remove another
   member's message.
5. **Two-step sign-in**: switching it off asks for the password and no
   digits, its secret is plain in `hub.db`, and the hub's owner is not made
   to use it.
6. **Behind a proxy all computers look like one address**, so the limits per
   address would count everyone together. To settle when a hub goes behind
   https.
7. **`0.0.0.0` is every network card**, the one of a private network (VPN)
   included.
8. **Nothing is encrypted on the disk**, and the daily copies are on the
   same disk as what they copy. Windows' own disk encryption (BitLocker) and
   a copy of two folders somewhere else (`docs/data.md`) are the answer for
   now.
9. **The page has no content policy** of its own, and the program still
   carries every example board with its example data.
10. **Updates**: Branchy Dev builds itself from the repository (the versions
    of the outside parts are fixed): at every start it fetches the `origin`
    of its project folder and builds what it finds, so whoever can write to
    that origin decides what runs on that computer. Guard the account that
    holds it (two-step sign-in there), and install Branchy Dev only from a
    folder whose origin you trust. An installed Branchy takes versions its
    maker signed (reviewed on 12 December 2026, above; the key itself is
    not protected by the program). The setup file is not signed for
    Windows, so Windows and antivirus programs warn about it. Seen on
    6 December 2026: an antivirus program can run a version it has never
    seen, unpacked by the setup file, in a sandbox of its own the first
    time it starts. The window comes up, and what it wrote during that run
    was not in its data folder afterwards. On a computer with such an
    antivirus program the first start after installing can be such a run.
    Signing the programs is the usual answer; it is not done and not
    tried.
11. **"Always allow"** for a tool that names no command is remembered by its
    description.
12. **Size**: the hub keeps everything in one SQLite file behind one lock and
    reads lists from start to end. Good for hundreds of people; thousands at
    once need Postgres and more than one process.

Not tried by any check: sign-ins ending after 30 days, the 2 GB per account,
the disk floor, a listener being dropped, and all of the hub on a real
network address.
