# Which pictures of the canvas are built

The canvas "Branchy version 2", page "Third look", numbers its pictures by row
and letter: 2 is Home, 2A its first picture, 2B the next, and so on
(`design/canvas/t3-src/_rows.json` holds the list; after Z the letters go on
as `[ \ ] ^ _ `` ` `` a`). The pictures are built in that order, and this
page says which are in the program.

This list was made on 5 December 2026 by reading the real logic
(`src/real/*.dc.ts`), not by pressing every picture in the program. "Built"
means the real program reaches that picture and does real work there; it does
not mean it was tried inside the Windows program. Change this file with the
code.

Counted on 15 December 2026 from the rows below: 152 built, 15 partly, 19 not
built, of 186. (The count of 12 December, "140, 16, 30", did not agree with
its own rows.)

## 1 The standard
Reference pictures (where things came from, the movements, the six
appearances). Nothing to build.

## 2 Home and the left side — 19 built, 1 partly
- Built: 2A–2P, 2R, 2S (your own pop-up: the picture can be chosen; the
  people who share a conversation with you see it wherever your circle
  stands), 2T (12 December: your call stands in its person's line with its
  clock since the two computers found each other and, under the pointer,
  mute, stop sharing and hang up; the circle moves only while sound
  really comes from the other's microphone. A person who is in a call
  shows the phone; one who calls you shows it with "… calls you. Press to
  open").
- Partly: 2Q the three points of a person ("Call" opens the conversation
  and calls; no Profile entry).

## 3 Terminal, the list — 4 built
- Built: 3A–3D.

## 4 A conversation with one agent — 26 built, 1 partly
- Built: 4A–4S, 4U–4Z, 4[. (4Y, 7 December: Download puts a copy
  into your folder of downloads under its own name; the line beside the
  button says where it lies, with "Show in folder". 4I–4K: the @ lists your
  other conversations, Connect asks once, "Reads 1" lists what it reads; the
  agent then finds the other conversation as a file in its folder. After
  your next message the conversation stands on that message, not in the
  box; the cross in "Reads" asks before it disconnects.)
  4L the slash (8 December): Branchy's commands, then "Your skills"; a
  press writes the skill's name into the box with the cursor behind it,
  "/skill" lists them as its choices, "More in Market" opens the Market's
  skills. A message that begins with a skill's name takes the skill to the
  agent. Not there: "/kit" (kits are built since 8 December; the list does
  not name them).
  4U no studio yet (12 December): "No studio yet" and "Create studio",
  which makes it. The node keeps it (`Studios.cs`). The question before a
  conversation is deleted says "The conversation and its studio go." when
  it has one.
- Partly: 4T the studio of this conversation (12 December): the line says
  how many things lie on it, your notes among them, and when it last
  changed ("6 things · changed 11:47", or "Nothing in it yet"), "Open
  studio" leads to it, and the three points hold "Delete studio…", which
  asks first ("The 5 files on it stay in the folder. Your note on it
  goes."). Not there: the small drawing of what is in it (the
  canvas draws three example things there, so the pop-up shows the line
  alone), and "/studio" in the slash list.

## 5 A group — 22 built, 2 partly, 4 not
- Built: 5A, 5B, 5C, 5D, 5E, 5G, 5H, 5I–5P, 5S, 5T, 5U, 5V, 5W, 5X, 5Y. (5A
  and 5B, 7 December: the chat's right side has "Agents at work" with its
  number (your own agents as this computer knows them, everyone else's as
  the hub knows them: the model, the task, what the face does), "Waiting for
  you" (an agent of yours that asks or answered and was not opened) and,
  folded at the bottom, "Seen" (your agents whose answer you opened). A row
  of yours opens your agent; a row of somebody else opens the task. 5G,
  7 December: a person opened from the chat has their agents on the open
  tasks of the group under them, each with the word for what it does. 5H,
  7 December: a new task takes agents of yours as you make it, up to nine,
  from your own models that the group allows; none stands there before you
  add one, and "Any model" for an owner is not offered, since the hub
  takes no agent of a maker the group does not allow. 5V, 8 December:
  a new group can have a picture of its own, "Upload a picture"; it
  then stands wherever the group's tile does: the left side, the list of
  groups, the group itself, a task of it, and what somebody who was
  asked in sees before joining. The card of an invitation keeps its
  letter: it is the group as it was when the invitation was sent.
  5T Set up, 8 December: the eight signs, a picture of its own, and the
  code to join with "Copy". Only who runs the group is told the code.
  Whoever comes in by the code gets the least a member can have: a viewer
  (who was invited besides gets the role of the invitation). Decided while
  building: the canvas has nowhere to type a code, so it is typed under
  Groups, "Join with a code"; the code does not run out; the group gets a
  new one whenever somebody is taken out.)
- Partly: 5F a person opened from the chat (the agents and, by the rules
  below, the tasks and the groups you share with them and "Add person";
  not their subscriptions: the hub is not told what a person has).
  5Q Invite (by Branchy name, with the role the person gets, since
  8 December; the same choice stands in the question "Invite … to …?"
  of a person's conversation. Not by e-mail: that is not built).
- Not built: 5R Agents first version, 5Z People second
  version, 5[ People third version, 5\ Agents second version.

## 6 A task of a group — 23 built, 6 partly, 2 not
- Built: 6D Share (the task's chat and the group's chat), 6N taking an agent
  off asks first, 6O the line above the box (every agent of yours that
  works), 6S an edit opened (since 6 December on a screen of its own, see
  below, not inside the conversation or the card), 6Z the task's
  chat, 6\ a file in the viewer, 6_ a file dragged over the task. 6H, 6I,
  6J, 6K a used-up subscription (7 December): the card stays until you
  choose; "Wait" leaves only "Switch" on it, "Resume by itself when it
  is back" is kept for that agent alone, "Switch" shows one row per
  paused agent of yours with the model it goes on with (the first of your
  models the group allows that is not used up, until you pick another),
  and the agents go on with it.
  A lead (8 December): 6T before the first message the box has model, mode
  and "Lead"; 6U with Lead on, "May use" names the models the lead may bring
  in (every model of yours the group allows is ticked until you untick one)
  and whether it asks first; 6B the lead asks for an agent and you accept or
  deny on the card above the box, an accepted one hangs on the lead's line
  with the job it was given; 6A "Ask the lead" on such an agent puts its
  name above your next message to the lead; 6E, 6F, 6G a question through
  the lead with two buttons, a list to tick, or your own text (your next
  message answers it too); 6C an agent of your own on the task answers
  and its card says Replied while you read the lead; 6L a lead with its
  agents and agents on their own in one task; 6M the three points (Open
  big, Resume, "Take from the lead" or "Put under …", Take off; the lead
  itself has no Take off, as drawn); 6Y side by side with the lead and
  its agents in one frame, the others outside. An agent under a lead has
  no box of its own: you write to the lead. Stop on the lead stops its
  agents, Continue lets the stopped ones go on.
  6R reading somebody else's conversation (12 December): a press on a
  person's head at the right opens their one conversation with all their
  agents in the order it happened, with the line "To …" where the agent
  changes, their mark in the head and beside their messages, no box, and
  the line "Lena's agents. You can read." (or "agent") with the person's
  real name. Only who is on the task reads.
  It is asked from their Branchy through the hub, which keeps none of it
  (`docs/data.md` says what passes), and follows along while their
  agent works. When no Branchy of theirs answers, one sentence stands in
  the conversation's place: "Lena's Branchy is not open." A step is its
  one line: nothing opens behind it, and there is no Share.
- Partly: 6P several of your agents (up to nine since 8 December: "+ Agent"
  at the top right adds one, each has its card and its row on the left;
  with more than three at work the line above the box says "+2").
  6Q one agent of yours, and below it each other person who has agents
  on the task: their head with the count, their agents as the task shows
  them (model, where each stands, its word while it works; the last
  three steps once their conversation was read in this window). Not the
  name and the meter of their subscription: subscriptions of other
  people are not built. 6[ the files of the task (what was sent
  in its chat, what you gave the agent in front and what that agent wrote,
  since 8 December: with another agent of yours in front they are that
  agent's; not the files of other people's agents). 6V side by side
  (8 December: each agent of yours a narrow conversation with its own box,
  its word, Stop, Continue, Send, Share, the three points, and the arrow
  that opens it big; two agents to a column until you move them, as the
  canvas puts them; what you wrote and did not send goes along when you
  open one big.
  Each other person who has agents on the task is a column after your
  own, since 12 December: their head with the count, their one
  conversation, the arrow that opens it big, no box, the line that you
  can read; without their subscription's name.
  An agent that asks for a go-ahead says "Asks"; the go-ahead is given
  in its conversation, opened big). 6W a card held (the others make
  room, a place at the end of each column and one for a new column; the
  order is kept while Branchy is open, and the right column follows
  it). 6X many agents (the columns keep their width and the row
  scrolls; the hub allows nine per person on a task since 8 December).
- Not built: 6], 6^ the studio of a task.
- Of the lead, not tried or not there: it was tried with the made-up
  agent only, never with Claude or Codex (that uses real subscriptions and
  was not done); a card was not dragged onto the lead or off it in
  the browser (the menu does the same and was tried); in side by side a
  go-ahead an agent wants is given in the conversation view, as for every
  agent; an agent that needs an answer ends its turn and its lead reads
  that as its report, so the steps "Asked" and "Answered" between an
  agent and its lead do not appear.

## 7 A person — 16 built, 2 not
- Built: 7A, 7B, 7C, 7E–7N, 7O, 7P, 7R (12 December: a call between two
  people on two computers. Only a conversation of two can be called, not
  a circle and not a group. The hub connects the two (who calls whom, the
  ring on every screen of the one who is called, the answer); sound and
  picture go straight between the two computers, with no server of
  anybody's between them, so a call comes about between computers on one
  network and otherwise ends after 15 seconds with "The call could not
  connect. Calls work between computers on the same network for now."
  7O the line "In a call · mm:ss" in the head of any person's screen; 7P
  the call filling the screen: Microphone, Camera, Headset, Share screen,
  End, the arrow back; a tile shows the circle or the camera, and moves
  only while that person really speaks; 7R a shared screen with the two
  tiles beside it. Somebody calls: "Answer" stands where "Call" stands,
  "Decline" beside it, the status says "Calls you". Not answered within
  45 seconds or declined: the caller is back in the conversation and one
  line says so. Nothing about a call is written into the conversation.)
- Not built: 7D the @ in the box; 7Q the chooser of what to share as it
  is drawn (its screens and windows, the switch "Share sound"): "Share
  screen" opens the computer's own chooser, and no sound of the computer
  is shared.
- Not tried inside the Windows program (the checks that start it wait
  for a commit): the microphone, the camera and the chooser of what to
  share there. In a browser the call was tried between two windows on one
  computer.

## 8 Market — 20 built, 2 partly, 11 not
- Built: 8A, 8B, 8D, 8E, 8G. 8Q–8W skills (8 December): the list, "New
  skill" with its three ways, a skill written by hand, one a model writes
  from a sentence, one a model writes from one of your conversations or of
  your agents on a task (the ring while it reads, the draft to change
  before it is saved), Open and Delete in the three points, "In 2 kits"
  on a row. Not there, because the things they show are not built:
  skills of other people in your groups, the sign "Paid plan" (the program
  has no paid plan). Of a group only your own agents' conversations are
  read, and only when the group's switch for skills from its tasks is on.
  Tried with the made-up agent only; no real model has written a skill.
  Since 9 December 2026 the skills that come with Branchy stand in the
  list with a lock (`/make-skill` and the canvas's seven examples): they
  open to be read and cannot be changed or deleted. `/make-skill` in a
  conversation has its agent write a skill, which Branchy keeps and names
  in the answer (tried with the made-up agent only).
  8I 8J 8K 8L 8M 8P kits (8 December): your own kits ("Yours"), the three
  points (Open, Make a copy, Delete with its question), "New kit" with
  its three ways (Empty, From a task: your agents on one of your tasks
  with what each was told first, A copy of one of yours), the editor: name,
  what it is for, how they work (each on its own, or one of them leads),
  the agents with model, prompt and effort, your skills, the tasks it
  starts with, Save. "Use in a new task" opens the group's dialog for a
  new task filled from the kit (with several groups you pick the group in
  the list of groups first): the task is made with the kit's agents, the
  lead with the others under it, and what each is told first waits unsent
  in its box after the kit's skills. Nothing is sent by itself. Not there:
  kits of other people in your groups, connections in a kit, "Start a
  conversation" (it says so; what it does with several agents is not
  decided). Tried with the made-up agent only.
  8N, 8O files in a kit (9 December): a file beside a prompt, chosen with
  the plus or dragged onto the kit while the prompt is open (up to 10 for
  an agent, 100 MB each). The node keeps it; in a task made from the kit
  it waits in the agent's box with the prompt and goes into the agent's
  folder when you send. With a lead, the files of the agents under it
  wait in the lead's box, where their jobs are written. Tried with the
  made-up agent, the file dropped by a script (the window's own file
  chooser and a real drag were not tried).
- Partly: 8C Add model (no router). 8F on this computer (Ollama; not LM
  Studio).
- Not built: 8H a router, 8X–8^ connections. 8_, 8a, 8` applications:
  built on 8 December and taken out on 9 December 2026 (a list no agent
  could use); the picture's parts stay in the canvas and show nothing.

## 9 Studio — 10 built, 1 partly, 0 not
The place itself (12 December; as the conversation's folder, 13
December): a studio is the conversation's folder to look at, level by
level. What lies in the folder lies on it: a file is a tile, a folder is
a tile that says how many things it holds, and a double click goes into
it; the line over the board says where you are and leads back. Hidden
names, `node_modules` and `__pycache__` are not shown; a file the
conversation was given that lies elsewhere (`.branchy/files`) lies at
the top. A picture shows itself; a video shows its first picture with a
play sign and plays in the viewer; a document, a 3D file and a text get
the canvas's drawing of their kind; a sound is a bar with a button that
plays it there (one at a time, and only after your press); a folder is
its sign alone with how many things it holds, not a framed tile;
anything else and a picture that cannot be read are an empty tile with
the name. A picture or a video that was read while its file was still
being written is read anew once the file is written anew. A new thing
is laid at the first free place of rows of three in its level. Only what
is in sight is drawn, so a level of hundreds stays quick; a level shows
1,000 things at most. A file dropped onto the board from Windows goes
into the folder you look at and lies where you dropped it, picked. The
board is looked at again when the window comes to the front, and every
four seconds while the agent works, so what the agent or you changed in
the folder shows. V picks and drags (Ctrl picks more, several move
together), Shift held with V is the hand, the wheel moves the studio,
Ctrl + wheel and the buttons make it larger and smaller (30% to 300%),
"Terminal" leads back to the conversation. Without a studio the place
says "No studio yet." Where you look and how large is not kept.

What you do to a thing is done to its file (13 December). A thing
dragged onto a folder's tile goes into that folder, and
the folder shows that it takes it (its ground and a ring, drawn above
what you hold). "Rename" in the menu writes a new name under the tile
(the part before the ending is marked; Enter keeps it, Escape leaves
it), for a file and for a folder; a name takes letters, digits, dots,
underscores, spaces and dashes. "Remove" moves the file, or the folder
with all in it, into `.branchy/removed` of the conversation's folder
under the time and its name: nothing is deleted, and nothing asks
first. A file that lies outside the conversation's folder is only taken
off the studio, and is neither moved nor named. Not built: taking a
thing out of a folder by dragging it onto the path line.

Not shown: a file whose name has other signs than letters, digits, dot,
dash, underscore and space (brackets, accents). The node's rule for a
plain path is not widened for it. A folder dropped onto the board says
"not built yet".

The conversation at the right (12 December): your messages, each on one
line with the names of the files you gave before your words, and under
each the agent's answers, read by `src/real/conversation.ts` as on the
Terminal screen (no steps, no times: the picture draws none). Under an
answer that names a file lying on the studio stands that file's name; a
press picks it there and brings it into sight. A message that waits in
the queue stands as yours. While the agent works the line over the box
shows its face, its word, its step and the clock of the real turn; one
that waits for your go-ahead says "Asks" with what it asks for, and the
go-ahead is given in the conversation. The box grows to ten lines, Enter
sends, Shift + Enter makes a line, "+" opens one menu (Add files, Add a
folder, Skills, Model, What it may do; `src/real/plus.ts`), "Send"
stands there once you wrote or added a file. What is picked stands over
the box as chips; a picked file goes with the message as its file, a
picked folder too (its chip says "<name> folder"; in the conversation
a press on it opens the Studio on that folder), a picked note as its
text before your words. What you wrote and did not send
is held for that studio (`drafts.ts`, the place `studio:<conversation>`).

"Remove" is in the menu, in the small bar over one picked thing, and on
the Delete key; what it does to a file stands above. A note that is
removed is gone. A thing picked while you drag is drawn on a sheet of
its own: at a size that is no whole number of points (70%) a dragged
thing left its edges behind as thin lines (found and closed on 13
December).
- Built: 9B two things picked (both stand over the box and go with the
  message), 9C the box on empty ground, 9D the hand, 9E notes (T: a press
  puts one there, written in place; it grows with its words; a double
  click or "Edit" writes in it again; one never written in does not stay;
  up to 200 of 2,000 characters), 9H the menu of a thing (a right click
  with V or H: its name and kind, "Open" in the viewer or "Open in
  Blender" for a .blend and a .glb or "Open in the PDF reader" for a
  .pdf, both with the program Windows has for the file, "Edit" for a
  note; "Mention in the message", "Copy", "Download", "Remove"), 9I a
  thing opened in the viewer (the viewer every screen shares), 9J and 9K
  the agent at work on the studio (13 December: while the conversation
  works, its pointer stands at the file of the turn's last step that
  names one, with a plus and a tile "is making it" for a file that is not
  there yet, a pencil and a frame for one it changes, and on the folder's
  tile when you look at a level above; a real tool writes a file in an
  instant, so the marks stay three seconds after the step began. The
  pointer is there from the moment the turn begins, at the upper left
  until a step names a file, stays for the whole turn and six seconds
  after it, and goes to a thing a command of the agent made too: a file
  that lies there after a look and did not before).
- Partly: 9A the title's list (your conversations' studios, no count of
  things any more: a studio is a whole folder; no studio of a task).
- Built on 13 December 2026, late: a folder has a small edge again; "Move
  to" in a thing's menu, with one folder up and the folders of the level;
  and while you drag inside a folder a button "Out of this folder" at the
  lower right, which takes what you hold one folder up once you held it
  there for 1.2 seconds, the Studio then showing that level with the thing
  still held, one folder per time over the button. Built on 14 December
  2026: 9F and 9G the pen and its inks (P): a
  loop with its name, its small picture in the box, the picture of the
  part going with the message, Ctrl+Z. Also not there: the studio of a
  task (6], 6^), and the small drawing in the conversation's pop-up (4T).

## 10 Settings — 12 built, 2 partly
- Built: 10A, 10B, 10C, 10D, 10E, 10F, 10K, 10L, 10M. (10D Agents: "A lead
  adds agents", Ask me each time or Without asking, is what a new lead
  starts with. 10K Account, 8 December:
  the phone number is kept with your account on the hub and told to nobody
  else. Nothing uses it yet.)
- Built on 12 December: 10H Notifications ("Someone calls": a notice
  that opens the conversation, and a ring that repeats until the call is
  answered, declined or over). 10I, 10J Calls: Microphone, Headset,
  Camera and Noise reduction, kept by this computer's window and used by
  the next call. Each shows "Default" until you choose; a device is asked
  for only when its row is pressed (the names cannot be read before),
  and the meter beside the microphone runs from that press until you
  leave "Calls".
- Partly: 10G Keys (the Studio's keys). 10N About
  (the log of actions). Built there on 12 December: the row "Version"
  with "Up to date" and "Check for updates", as the canvas draws it, does
  what it says. The canvas draws that one state; the others ("Getting the
  new version…", "A new version is ready" with "Restart now", the reason a
  version was not taken) use the same row.

## What was built that the canvas does not draw
Built from 5 and 6 December 2026 on, after the program was in use; none of
it is a picture of the canvas, so none of it is counted above.
- The "+" of a message box is one menu (13 December), in a conversation
  and on the Studio: "Add files…", "Add a folder…" (up to 100 files of
  it, kept flat), "Connect a conversation" (a conversation only),
  "Skills and commands" ("Skills" on the Studio), "Model" with the model
  and effort it has, "What it may do" with its mode. A row with an arrow
  opens the list the box already had. A skill has no tick box: it goes
  with one message, and a press puts `/name` before your words.
- "Branchy Test" (13 December): a second Branchy on the same computer with
  its own data, as if it were another computer, with an icon of its own on
  the Desktop (`scripts\second-branchy.ps1 -Icon`). Setup makes none.
- Skills, kits and subscriptions are an account's (13 December): two
  accounts in one Branchy each see their own in Market, at Home and in
  every list of models and skills. The skills that come with Branchy,
  the models on this computer and the made-up agents are every
  account's. Settings stay the computer's.
- What an agent changed opens on a screen of its own, "Changes", in a
  conversation and on a task (6 December): one row per file with what was
  added and taken out, the folder the agent works in, "Open file", and
  three points with Open file, Copy relative path and Copy file name. A
  change of more than 300 lines shows its files folded ("Large diff") with
  only the file you pressed opened; a smaller one shows them all opened. It
  opens from a step, from the line under an answer, from a card at the
  right of a task, and from the button "View changes" on the line of a
  message that changed files. Nothing opens inside the conversation any
  more.
- What you wrote and did not send stays where you wrote it, with the files
  beside it, until you send it or delete the conversation: in a
  conversation, on a task (to your agent and in the task's chat), in a
  group's chat, with a person, and on Home (6 December). It is still there
  after Branchy was closed, except a file that was only chosen on a task.
- A turn that ended without a word says "The agent gave no answer. Send
  your message again." (6 December).
- An agent that left a command running in the background is not ended at
  the end of its turn: the line says "Waiting…" with what it waits for, and
  the agent goes on by itself when that is finished (6 December).
- A message sent while the agent works waits above the box of a task too
  ("Queued", with "Send now" and "Take back"), as in a conversation. A
  tool that hears you while it works (Claude Code) is given it at once and
  reads it after its next step: there the message is put into the
  conversation, the agent's answer until then closed above it and what
  follows below it (7 December). A message it reads only as it gives its
  answer gets a turn of its own after that answer. Codex hears nothing
  while it works: its message waits for the end of the turn. "Send now"
  stops the turn of any tool and it goes on with the message.
- A picture you send is seen in your message (other files stay chips).
- Each message of the agent shows the time it began.
- The agent's own list of what it is going to do stands in a box above the
  line of what it does this moment, while it works: a tick for what is
  done, a turning ring for what it does now (Claude Code's TodoWrite and
  its newer TaskCreate and TaskUpdate, Codex's todo list). A list it did
  not finish goes on in its next turn. The agents are asked to keep one
  when the work has three or more steps (7 December; left to themselves
  they kept none).
- A task of a group where an agent of yours answered and you have not
  opened it says "Replied" on its row, and that agent's face says "yours,
  replied"; the group's row at the left says "Replied" too (7 December).
- A notice of Windows goes away after four seconds and when you come back
  to Branchy; the sound for an answer is on unless you switch it off
  (7 December).
- A window that covers the screen comes down when its top strip is dragged,
  and goes along with the mouse, to another screen too (7 December).
- "Bypass permissions" in Settings, Agents; a key is called "API key".
- A task has a third way to look at the work, "Terminal", beside
  "Conversation" and "Side by side" (8 December): the agent in front
  printed line by line, as in a conversation outside a group. The agents
  at the right stay, so another agent is one click, and the way you look
  at the task stays as it is when another agent comes to the front.
- A conversation outside a group has "Files" beside "Chat" and "Terminal"
  (8 December): what you gave the agent and what the agent wrote, the
  newest first.
- Branchy closed under an agent that worked (8 December): at the
  next start nothing goes on by itself. The conversation, and the task
  with that agent in front, show "Interrupted while it worked" above the
  box with "Stop completely" and "Continue". An agent that waited for a
  used-up subscription goes on waiting when that is not back yet; when it
  came back while Branchy was closed, the notice says "Its subscription
  is back" and you choose.
- Branchy never runs unseen (8 December). While it runs, its icon stands
  beside the clock: a click
  opens the window, the right button offers "Open" and "Quit". Quit
  ends the window and the service with its agents and schedules.
  Settings, General, "Closing the window": "Keeps Branchy running" (the
  X takes only the window away; as before, this is how it is first set)
  or "Quits Branchy". One Branchy at a time: the Desktop icon pressed
  again brings the one that runs to the front. Compiled, and written
  into the window check; NOT tried in the Windows program yet. The icon
  and its menu cannot be tried by a check at all: a person has to look at
  them.
- The start screen (8 December): while you are in no account
  the whole window has the ground's colour and shows one square per
  account that was signed in on this computer (its picture, its name, an
  arrow), a square with a plus, and under them the round button "Add
  account". A square whose sign-in is kept opens at once; one that was
  signed out asks for its password. Its three points: "Edit profile"
  (name, picture, phone number, e-mail) and "Remove from this computer"
  (without it a square could never go). "Add account" and
  the plus open signing in and making an account. "Sign out" in Settings
  leads here. Branchy opened again goes straight into the account you were
  in.
- Your profile pop-up at the bottom left (8 December): a bio of up to 190
  characters above "Others see you as", and "Switch" beside "Done".
  "Switch" lists the accounts of this computer with the one you are in on
  top, "Add account" and "Go to the start". The people who see you read
  your bio in your pop-up in a group.
- On Home the models on this computer show their names where a
  subscription has its meter: they have no limit (8 December).
- A video the window cannot play says so and opens in its program.
- Not built: the weekly, the session and the per-model percentage of a
  Claude subscription (Claude Code says them only through its own /usage;
  trying that uses a real sign-in and was not done).

## What comes next in this order
Row 2 is done; row 3 is done. The first
pictures that are not built, in this order: the studio of a task (6] and 6^;
the pen was built on 14 December), then row 5.

## Rules for pictures that are not built yet
The maker set these on 5 December 2026, looking at the canvas. They hold
when the pictures they touch are built; where they differ from the canvas,
they win.

- **The @ in a conversation with a person (7D).** It is not decided whether
  it should be there as drawn (tasks, groups and people to mention). If it
  stays, the rule is: a group can be mentioned only to somebody who is in
  that group, a task only to somebody who is on that task.
- **Mentioning a person is sharing their contact.** Every time, a pop-up
  asks first ("Share this person's contact?"); only after Confirm does the @
  of the person stand in the message. Whoever presses that @ gets Branchy's
  way of adding a person.
- **Adding a person, everywhere.** A person's profile opened in a group or
  on a task has a button, an icon with a plus, "Add person". The ordinary
  way (by their tag) stays. (Built on 7 December in a group's pop-up, for
  somebody you have no conversation with yet; a task has no such pop-up
  yet.)
- **A person's profile (5F, 5G and wherever a person is pressed).** It opens
  as a pop-up to look at them: who they are, and what you share with them,
  the groups and the tasks you are both in. Discord's profile is the model.
  (Built on 7 December in a group: "Tasks" are the open tasks
  of that group both are on, "Groups" every group both are in.)
- **The people in the head of a task (row 6).** When there are many, the row
  ends in a circle with a plus and the number of the rest. A task has a
  limit of people: 15 for now, maybe more; a paid plan may raise it
  later.
