# Where Branchy keeps what

Read from the code on 2 December 2026, with the daily
copies and the hub's log added on 3 December. The data is what
matters most; this page says where each piece is, whose it is, how it is
protected today, and what removes it. When the code changes one of these
places, change this page with it.

`<data>` below is the data folder: `%LOCALAPPDATA%\BranchyNext\data` for
Branchy, `%LOCALAPPDATA%\BranchyNextDev\data` for Branchy Dev
(`desktop/Branchy.Desktop/App.xaml.cs`). Installing or updating never touches
it.

## The short version

| What | Where | Whose | The one thing to know |
|---|---|---|---|
| Your agents, conversations, settings | `<data>\node.db` | Yours alone | A copy a day beside it, on the same disk |
| Accounts, people, messages | `<data>\hub\hub.db` on the machine that hosts the hub | Everyone with an account there | A copy a day beside it, on the same disk |
| Files people sent | `<data>\hub\files\` on the same machine | Everyone with an account there | Plain files on that disk. The only copy |
| The pictures people chose for themselves, and those of groups | `<data>\hub\pictures\` on the same machine | Everyone with an account there | One small file per account, and one per group that has a picture. The only copy |
| The sign-in of a window | The window's own storage, `<data>\WebView2\` | That computer | Whoever copies it is signed in |
| Logins of Claude, Codex and the others | Inside WSL, in each tool's own folder | Yours alone | Kept by the tools, not by Branchy |
| Keys you typed for a model | `~/.branchy/accounts/<tool>-key-…/branchy-key` in WSL | Yours alone | Plain text, readable only by you |
| The maker's key for new versions | Outside the repository, with whoever makes releases | Whoever makes releases | The private half is never committed. Who has it can make a version every Branchy built with its public half takes; if it is lost, every computer needs the Setup file once more |

**To move the hub to another machine, one folder moves:** `<data>\hub` (with
`hub.db`, its `-wal` and `-shm` files, and `files\`). It becomes the `--data`
folder of the hub alone. Everyone signs in again at the new address.

**To back everything up, two folders:** `<data>` on your computer (it contains
the hub when your computer hosts it) and `~/.branchy` in WSL. Copy `<data>`
while Branchy is closed.

**The daily copies.** Once a day, while it runs, Branchy copies each database
into a folder `backups` beside it: `<data>\backups\node-<day>-<time>.db` and
`<data>\hub\backups\hub-<day>-<time>.db`. The newest 7 are kept. A copy counts
only once it was opened and found whole, and it is one file that needs no
other. They are on the same disk: good against a database that broke, a
version that spoiled it or something removed by mistake; no help when the disk
or the computer is lost. The files people sent are not in them.

**To get a copy back** (nothing in the screens does it): close Branchy; in the
folder of the database remove `hub.db`, `hub.db-wal` and `hub.db-shm` (or the
three of `node.db`); put the copy there under the name `hub.db` (or
`node.db`); start Branchy. Everything since that copy is gone, and a message
that carried a file removed since then shows the file as gone. The hub check
tries exactly this at every run.

## 1. On your computer: the node (your data only)

`<data>\node.db`, a SQLite file, not encrypted
(`service/Branchy.Service/Data.cs`).

| Table | Holds |
|---|---|
| `conversations` (id, json) | Each conversation with an agent: whose it is (`owner`: the id of the account on its hub that made it; see "Several accounts in one Branchy" below), title, tool, model, account, folder, mode, state, whether it goes on by itself when a used-up subscription is back where you said so for it alone, whether you chose to wait for that, what is queued (your messages that wait, each with whether the tool was already given it while it worked), the tool's own session ids, what you allowed, which of your other conversations it reads and which of those a message of yours already carries; and, when it is your work on a task of a group: the hub's ids of the group and the task, the hub account that put it there, the task as the agent was told it (title and what it is about), the tokens its turns took and the time it was at work; and, for a lead on a task: that it leads, which of your models it may bring in (model and subscription), whether it asks you first, what happened since its last turn and waits to be told to it (an agent's report, up to 6000 characters, or that you denied or moved an agent), and how many turns it began by itself since your last message; for an agent under a lead: the lead's id and the job it was last given |
| `items` (conversation, seq, json) | Everything said in it: your messages, the agent's answers in full, each step (commands, up to 4000 characters of their output, up to 400 changed lines per edit, when it began and how much of the answer stood then), where in an answer each message of the agent begins and when it began, the agent's own list of what it is going to do (each line, the number the tool gave it where it gives one, and whether it is done), and on a message of yours the conversations you connected with it (id, title, model); on a job a lead gave, the lead's model; a lead's wish for an agent (model, subscription, the job, why, and your yes or no) and a lead's question to you (the text, for which agent, the choices, your answer) |
| `kv` (key, json) | `settings` (every switch and choice of Settings, among them `sideWay` (side by side: another agent opens to the right or down) and `sideWays` (the same, chosen for a task: the task's id and the way, the last 200), your name and status, and which answers you shared into a group's chat: the ids of the last 300, no text), `subscriptions` (the subscriptions and keys of the accounts of this Branchy: plan, names, models, how full, and the account whose it is (`owner`; none for the models that run on this computer and for a sign-in nobody took yet); of a key only its last four characters), `schedules` (each with the account on the hub that set it up, `owner`), `skills` (the skills of the accounts of this Branchy: for each its name, its whole text, plain, and the account whose it is (`owner`); up to 200 of 20,000 characters each; one an agent wrote for `/make-skill` is among them; the eight that come with Branchy are not kept here, they are part of the program), `kits` (your kits: for each its name, what it is for, its agents (model, the subscription's id, what the agent is told first, effort), which of them leads, the names of your skills it gives them, and the tasks it starts with as lines; up to 100 kits of nine agents), `studios` (the studio of a conversation: the conversation's id, when it was made and last changed, and for each thing on it the path of the file as the conversation names it, where it lies (x and y), whether the file was there when the node last looked, when it was laid there, and, for one you took off the studio, that you did and when (the file itself stays in the folder; it lies there again only when the record names it after that time); and your notes on it: for each an id, its text, plain, where it lies and how large it is (x, y, width, height) and when it was made, up to 200 notes of 2,000 characters each; up to 500 studios; a studio keeps a place for up to 5,000 things and shows 1,000 of one folder; with each thing also the folder it lies in, whether it is a folder itself and how many things that holds, and when the file last changed; a note also keeps the folder it lies in; no file is copied and nothing of a file's content is kept: the things are the files the conversation's record already names, the ones you gave and the ones a step wrote; a note that is removed is deleted, and the notes go with the studio; it goes with its conversation), `apps` (a list of programs kept by the version of 8 December 2026; applications were taken out on 9 December 2026 and nothing reads it any more) |

Beside it in `<data>`:

| File | Holds |
|---|---|
| `service.key` | The secret the window and the service share, made anew at every start. Plain text |
| `service.json` | Where the service listens (this computer only) |
| `branchy.log` | Starts, updates, crashes, and an error of the screens' own program (its words, its file and line; twenty a run at most). No secrets. Never trimmed |
| `ground.txt` | One colour |
| `backups\` | The daily copies of `node.db`, the newest 7 |
| `kit-files\` | The files beside the prompts of your kits, each under an id of the node (its name is in the kit, in `node.db`). One that no kit holds is removed a day after it was given, at the next kit saved or deleted |
| `WebView2\` | The window's own storage (section 3) |
| `hub\` | This computer's hub (section 2) |

Protection: the folder permissions of your Windows account, nothing more.
Deleting a conversation deletes its rows; the files in its folder and the
tool's own record of it stay.

Beside the data, in the program's own folder (`%LOCALAPPDATA%\BranchyNext`),
is the program and nothing of yours:

| What | Holds |
|---|---|
| `versions\<version>\` | One version of the program. `built.json` in it says its name and when it was made |
| `current.txt` | Which version the icon starts |
| `release\` | The newest version this computer was given or fetched, as it travels: `payload.zip` (about 120 MB) and `release.json`, the maker's note (version, when made, size, fingerprint, signature). An open Branchy takes its next version from here, and the hub of this computer hands it on. Replaced by the next one |

On the computer that builds Branchy, and nowhere else:
`%LOCALAPPDATA%\BranchyNext-pack\`, what `scripts\build-setup.ps1` made
last. The private half of the maker's key is kept outside the repository by
whoever makes releases and is never committed.

### Several accounts in one Branchy

One Branchy can hold several accounts (the squares of the start screen).
Each account has its own conversations, with their studios, its own
schedules, its own skills and kits, and its own subscriptions and keys:
the node keeps with each the id of the account on its hub (`owner`), and
the window shows an account only its own (`src/real/owned.ts`, applied
in `src/real/node.ts`). One conversation cannot be connected to one of
another account (`Reads.cs`), is made on and moved to a subscription of
its own account only, takes a skill of its own account with a message,
and starts nothing while it stands on a subscription of another account
(`Engine.cs`, `Catalogue.cs`, `Skills.cs`).

Every account's: the skills that come with Branchy, the models that run
on this computer, and in Branchy Dev the made-up agents. The names you
give those models and which of them are ticked are therefore shared.
Not divided: Settings. They are this computer's, the same for every
account that uses it.

A sign-in of Claude or Codex that Branchy finds on the computer (the one
the tool has in WSL) names no account. Like everything from before, it
goes to the account that takes those. An account that signs in itself
gets a settings folder of its own for that tool (`~/.branchy/accounts/`),
also when another account of this Branchy has the same subscription:
neither sees the other's.

"Branchy Test" (`Branchy.exe --second`, `scripts\second-branchy.ps1`)
is a second Branchy of the same Windows user with everything of its own
in `%LOCALAPPDATA%\BranchyNext-second\data`: its own `node.db`,
`service.key`, sign-ins and browser data. It shares with the first
Branchy what lies in WSL: the tools' own sign-ins, `~/.branchy` and the
folders of conversations (`~/Branchy/<id>`, each id made once).

Conversations, schedules, skills, kits and sign-ins from before 13
December 2026 name no account. They become the account's that takes
them (`Engine.TakeOld`, `Skills.TakeOld`, `Kits.TakeOld`,
`Catalogue.TakeOld`, all through `POST /api/owned/take`), once: on this
computer's own hub that is the hub's owner, or whoever is signed in while
nobody took the hub; signed in to a hub on another machine, it is the
account that opens Branchy first.

This is order, not a lock: see `docs/security.md`, 13 December 2026.

## 2. On the machine that hosts the hub (data of everyone with an account)

`<data>\hub\` inside Branchy, or the `--data` folder of a hub alone
(`service/Branchy.Hub/HubStore.cs`, `Hub.cs`).

`hub.db`, SQLite, not encrypted:

| Kind | Fields | Protection |
|---|---|---|
| account | id, name, the four digits of the tag, e-mail, password, two-step secret, status, who may write, a bio (up to 190 characters; given to everybody who is told of the account: the people it shares a conversation or a group with), a phone number if one was given (given to nobody but the account itself) | Password: never kept, only PBKDF2-SHA256 with 600,000 rounds and its own salt. E-mail: plain, never verified. **Two-step secret: plain** |
| hub (one row, "rules") | which account owns the hub, whether new accounts need an invitation | Plain |
| invitation | id, hash of its code, when made, good until | Only the hash of the code is kept. Gone when used, removed, or after 7 days |
| session | id, account, hash of its secret, device word, last used | Only the hash of the secret is kept. Over after 30 days unused, at sign-out, or when the password changes |
| chat | id, kind, name, members, who left, last line, who read how far | Plain |
| group (a chat of the kind "group") | as a chat, and: its sign (one of the eight, or its own picture), when its picture was chosen, what it is for, each member's role, who is invited (by whom, when, as which role, and where the invitation stands), its code to join (eight signs; given only to its owner and admins; a new one whenever somebody is taken out), which makers of models may work there, whether skills may be made from its tasks, whether skills may be used in its tasks (yes, until who runs the group says no), who pinned it | Plain |
| task | id, its group, title (up to 80 characters), what it is about (up to 2000), tag (up to 20), where it stands (not started, at work, paused, done, archived), where it stood before it was archived (and when and by whom it was put there), who made it, who else is on it, when it was made, when it was last moved and by whom; and the agents the people on it put there, of each only its outside: the id its owner's computer gave it, its owner, the model's name, the maker of the model (or "local"), where it stands (not started, working, asks, finished, stopped, used up, did not finish), one word for what it does ("Reading…"), which face goes with that, tokens, seconds at work, when that was last said | Plain |
| file | id, name, size, owner, the conversations it was sent in | Plain |
| picture (a file in `pictures\`, named by the account's id; the account keeps when it was chosen) | one image per account, PNG, JPEG or WebP, up to 512 KB; the screen makes it a square of 256 points before it is sent. Given to the account itself and to whoever shares or shared a conversation with it, nobody else. A new one replaces the old one; it goes with the account | Plain |
| picture of a group (a file in `pictures\`, named `group-` and the group's id; the group keeps when it was chosen) | one image per group, PNG, JPEG or WebP, up to 512 KB; the screen makes it a square of 256 points before it is sent. Set by whoever runs the group (owner, admin). Given to its members and to whoever is asked into it, nobody else. A new one replaces the old one. Choosing a sign again leaves the file where it is, unseen; it goes with the group | Plain |
| the chat of a task (a chat of the kind "task", with the task's id) | as a chat: who is on the task and still in the group, and what they said and sent there. Made when one of them first opens it; it stands in no list, is given to nobody else in the group, and goes with the task | Plain |
| message (own table) | id, chat, sender, time, text (up to 8000 characters), files, reply, reactions, pinned; in a group's chat also an answer of an agent that its owner shared (the task's id and its title then, the model's name, the text of that one message up to 20000 characters, and the id its owner's computer gave the answer); or an invitation to a group (the group's id, name, sign and what it is for as they were when it was sent, and whether it is open, joined, taken back or the group is gone) | Plain |

`files\<32 characters>`: each file as it was sent, up to 50 MB, at most 2 GB
per account. The hub takes no more files when its disk has less than 2 GB
free.

`backups\`: the daily copies of `hub.db`, the newest 7.

`hub.log`: what was done on the hub that matters afterwards, one line each:
the moment, the deed (an account made, deleted or removed by the owner, who
took the hub, an invitation made or removed, a password or e-mail changed,
two-step sign-in switched, tries that were slowed, a daily copy made or
failed; a group made, set up or deleted, somebody invited to one, joined,
given a role, taken out or gone; a task made, moved (with the fixed word of
where to: todo, pause, done or arch) or deleted) and the ids of who did it and
to whom or in which group. Never a name, an e-mail, an address of a computer
or a word anybody wrote: of a task neither its title nor its tag. Only added
to; at 4 MB it is kept once as `hub.log.old` and begun anew. Nothing in the
screens shows it.

Addresses of the computers that connect are never written down; they are
counted in memory only, to slow down guessing.

**Calls** (`service/Branchy.Hub/Calls.cs`) are held in the hub's memory and
nowhere else: of a call its id, the conversation of two it belongs to, who
calls whom, whether it rings or is on and since when, and the name each of
the two windows gave itself (32 random characters, made anew at every start
of a window; it says nothing about the person). Nothing of a call is in
`hub.db`, in a backup or in `hub.log`, and a hub that starts again knows of
none. What the two windows say to each other to find one another (an offer,
an answer, the ways each can be reached, which name the addresses of that
computer on its network) is passed on to the one window of the other person
that is in the call and is neither kept nor written down; one such piece has
up to 64 KB, and a person can send 150 of them in ten seconds. Sound, the
camera's picture and a shared screen never come to the hub. Everybody who is
told that a person is online is also told whether they are in a call that is
on (`inCall`); not with whom. A call leaves no message in the conversation.

**A new version of Branchy** (`service/Branchy.Hub/Releases.cs`). The hub
hands on the two files of `release\` in the program's folder of the computer
it runs on (a hub alone: the folder given with `--release`) to whoever is
signed in: the note to read, the package against a ticket. In its memory
only: the tickets (each good for 20 minutes) and how often a person asked
for one in the last hour (six at most). It writes nothing about it into
`hub.db` or `hub.log`, does not learn which version anybody runs, and checks
no signature: the window that fetches does.

**Reading another person's agents on a task**
(`service/Branchy.Hub/TaskReads.cs`) is held in the hub's memory and nowhere
else, for ten seconds at most: of one ask its id, the group and the task,
who asked and from which window (the same 32 random characters), and whose
agents are asked for. The hub tells every connected window of that person
that somebody asks about that task (not who), takes the first answer and
hands it to the one window that asked. It does not look into the answer
beyond its size (up to 512 KB; a larger one is refused, never cut), keeps
none of it and writes none of it down: nothing of a read is in `hub.db`, in
a backup or in `hub.log`, and its log has no line for one, not even for an
ask that was slowed. When no window of that person is connected the hub
says so at once; when none answers within the ten seconds it says the same
and forgets the ask. An ask also goes when the window that made it does.

What removes what:

| You | Goes | Stays |
|---|---|---|
| Remove a message | The message and its files (unless another message of the conversation carries the same file) | |
| Take a conversation of two off your list | Nothing, until the other person does the same; then all of it, files included | |
| Leave a circle | Your membership | Your messages there |
| Leave a group, or are taken out of it | Your membership, your role, your pin, your place on the tasks others made | Your messages there, and the tasks you made. The owner cannot leave: they delete the group |
| Delete a task (who made it, an admin or the owner, with its name typed) | The task, for everyone | |
| Withdraw an invitation to a group, or remove its card | The invitation | |
| Delete a group (its owner, with its name typed) | The group, its picture, every task, every message and every file in it, for everyone. An invitation still open says the group is gone | |
| Add a file and never send it | | The file, for a day; then it is thrown away |
| Delete your account | The account, its picture, its sign-ins, every conversation of two with all messages of both, every file you sent, and a group in which nobody else is left | Your messages in circles and groups, and the notes with your name ("X left"). A group you owned passes to its first admin, or else to who has been in it longest |

Deleted rows are not overwritten on the disk: what was removed may be
recoverable from `hub.db` with tools until SQLite reuses the space. And what
was removed is still in the daily copies until they are 7 days old.

Only the newest 500 messages of a conversation can be read by a screen; older
ones are kept and not shown.

A group has at most 50 people, the invited counted; an account is in at most
30 groups and pins at most 20. A group has at most 500 tasks, the archived
counted; one account makes at most 120 an hour. A person has at most nine
agents on one task. Each of them is a conversation of its own on its
owner's computer, with its own folder; the hub is told the outside of each
and keeps nothing else of it (what it passes on without keeping is said
below).

**What the hub gets of an agent's work, and what it never gets.** An agent on
a task runs on its owner's computer, with that person's own subscription, in
that person's own folder. The hub is told its outside only (the line "task"
above), at most every two seconds while it changes. It keeps no message, no
answer, no step, no file name, no command, no folder and nothing of a
subscription: the one word is checked by the hub to be letters only. The
answer of the agent (its report) stays in the conversation on its owner's
computer, with two exceptions.

The first its owner decides each time: "Share" under a finished answer puts
the last message of that answer, as text, into the group's chat or into the
chat of its task (the line "message" above), and there the hub keeps it like
any message.

The second was decided once for the program, on 12 December 2026: the
other people on a task read the agents somebody has on it. Their window asks
the hub, the hub asks the owner's windows, and one of them answers from its
own computer; the hub passes that answer on and keeps none of it (the
paragraph above this one). Only somebody who is on that task can ask (who
made it, or was put on it: the people its chat is for), and only for a
person who has agents on it. What passes is decided on the owner's computer,
in one place (`src/real/passed.ts`, with `passed.test.ts`), and it is this
and nothing else, for each agent of that person on that task: the model's
name; the text of the owner's messages to it (and, on a job a lead gave,
the lead's model); the text of the agent's messages, with when each began
and when the turn began and ended and how it ended (working, done, stopped,
did not finish); and each step as its one line: its word ("Reading…",
"Running…"), the command as it was typed (its first line, up to 300
characters) or the file, named as it lies in the agent's folder (a file
outside that folder by the path the step named), how many lines an edit
added and removed, and whether the step is over. The newest 30
turns of an agent, and never more than 480 KB in all: older turns are left
out first. What never passes: what a step brought (a command's output, the
changed lines of an edit, a file's content), the files the owner gave, a
wish for a go-ahead and its answer, a lead's offers and questions, a note of
the node, what went wrong in a turn, the agent's own list of steps, which
conversations it reads, its folder, its account and its subscription. The
window that reads takes the fields named here and drops anything else, holds
what it read in memory while Branchy is open and writes it nowhere; it
shows a link in an answer as a link and opens no file through it. It asks
again only when the hub says that something of those agents changed, and
not more often than every four seconds. Nobody is told who read them.

What the agent's files hold stays where it is; a file reaches the
group only when its owner sends it. The Files tab of a task lists, besides
what was sent in its chat, the files you gave your agent there and the files
it wrote: those two are read from your own computer and shown to you only,
and the hub is told nothing of them. The owner takes a shared answer out of
the chat like any message of theirs. Tokens are what the tool
says a turn took (input without what was read from its cache, plus what was
written to the cache, plus output); a tool that says none counts as none.
When an agent is taken off a task, the task is deleted, its owner leaves the
group or becomes a viewer, or the group stops allowing the model's maker, the
hub forgets the agent; the conversation stays on its owner's computer as an
ordinary one, with everything in it.

### The owner's report of a hub

`scripts\hub-report.ps1` (13 December 2026) copies `hub.db` into a folder
of its own inside WSL, reads the copy, removes it, and writes one page:
`%LOCALAPPDATA%\BranchyNext-report\hub-report.html`. In it: how many
accounts, how many used Branchy in the last 7 and 30 days (a sign-in of
theirs was used), and of each account its name, e-mail, id, when it was
made, when last used, on how many devices it is signed in, whether it has
two-step sign-in, and its groups with its role in each; of each group its
members with role, e-mail and id, and its tasks by where they stand; how
many messages were written (never what). Not in it: passwords, two-step
secrets, the hashes of sign-ins and invitations, phone numbers, and
anything an agent said (the hub has none of it). The page lies plain on
the disk of the computer that made it and goes nowhere by itself.

## 3. In the window's own storage

`<data>\WebView2\`, the window's browser profile.

| Key | Holds |
|---|---|
| `branchy.hub` | The hub's address ("" is this computer) and **the secret of your sign-in there, in plain text** |
| `branchy.accounts` | The accounts that were signed in on this computer, for the start screen and "Switch": of each its id, name, tag, when its picture was chosen, **its e-mail**, its hub's address, and **the secret of its sign-in, in plain text**, for as long as that sign-in is kept. "Sign out" ends the sign-in on the hub and empties the secret here; the rest stays, so the square can ask for the password. "Remove from this computer" on the start screen takes the whole entry away and ends its sign-in. "Go to the start" and "Switch" leave the secrets where they are: that is what lets an account open without its password |
| `branchy.invited` | The addresses of the hubs this window came to through an invitation (the last 20): their address is not shown on its screens |
| `branchy.look` | The chosen appearance |
| `branchy.unsent` | What you wrote and did not send, by the place you wrote it: the words, and of the files beside them the ones that were already given (their name, size and where they lie). A conversation is `conv:<id>`, your agent on a task `work:<id>`, Home `home`; a chat with people carries your account's id first (`<account>:group:<id>`, `<account>:person:<id>`, `<account>:talk:<task>`). A place goes when you send, empty the box or delete the conversation; at most 200 places are kept. A file that was only chosen (the box on a task) is held while Branchy is open and never written here. In plain text, like everything else in this storage |
| `branchy.mode` | Branchy Dev only: example screens or real |
| `branchy.calls` | The devices you chose for calls on this computer (Settings, Calls): of the microphone, the headset and the camera the name the computer gives it and the id the window's browser gives it, and whether noise is taken out of your microphone. Nothing until you choose one; the same for every account on this computer |

## 4. Inside WSL

| Where | Holds |
|---|---|
| `~/.branchy/bin/` | Two helper scripts Branchy writes |
| `~/.branchy/accounts/<tool>-…/` | The settings folder of a second sign-in of Claude or Codex; the tool keeps its login and its own records there |
| `~/.branchy/accounts/<tool>-key-…/branchy-key` | A key you typed, plain text, readable by you only |
| `~/Branchy/<conversation>/` | The folder of a conversation that has no project folder |
| `<conversation folder>/.branchy/files/` | Files you gave to an agent, up to 1 GB each |
| `<conversation folder>/.branchy/removed/` | What you removed on the Studio: each file or folder moved here whole, under the time and its name (`20261213-162503 voice.wav`). Nothing empties it; a `.gitignore` there keeps it out of a repository. A hidden folder, so the Studio does not show it |
| `<conversation folder>/.branchy/reads/` | What was said in the conversations this one reads (the ones you connected, and since 9 December 2026 your other agents on the same task): one file each (your messages and the agent's answers, no commands, no files), written anew before each turn of its agent, gone when you disconnect it. A `.gitignore` beside them keeps them out of Git |
| `~/.claude`, `~/.codex`, `~/.gemini` | The tools' own logins and full records. Branchy reads a little (is it signed in, how full), writes nothing |

How full a subscription is, is kept with the subscription in `node.db`
(`kv`, `subscriptions`): the one number, when it resets, and since 14
December 2026 each window with its length, its number and its end
(`windows`). It comes from the tool's own lines and records on this
computer and goes nowhere else.

Nothing in the screens removes a subscription or a key yet; a key file stays
until removed by hand.

## 5. Windows itself (for your Windows account only)

- "Start Branchy when the computer starts": one value under
  `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`.
- "Open with": `HKCU\Software\Classes\Branchy.File`,
  `…\Applications\Branchy.exe`, and one value for each of 31 kinds of file.
- Shortcuts on the Desktop and in the Start menu.
- A file you download in the viewer: a copy in your folder of downloads,
  under its own name, marked as a file that came from outside. Branchy
  keeps no list of them.
- There is no uninstall: nothing removes these, the program folder or the
  data.

## 6. What leaves the computer

- **To the hub**, when it is on another machine: e-mail, password and the six
  digits at sign-in, the sign-in's secret with every request, names,
  messages, files. **In plain http** unless the address typed is https.
- **To the makers of the models**: what you give an agent, through the tool
  itself (Claude Code, Codex). Branchy adds up to the last 30 messages when
  the tool has no record of its own, and asks once for a title with the
  first 800 characters of your message and of the answer. A message that
  begins with a skill's name carries that skill's whole text. A skill you
  have a model write sends that model your sentence, or what was said in the
  conversation you picked (your messages and the agent's answers, up to
  60,000 characters, no commands, no files); the tool keeps no record of
  that question.
- **In a call, to the other person's computer, straight**: the sound of your
  microphone, the picture of your camera when you switch it on, your screen
  or window when you share it, and which of the four you have switched on.
  They go from one computer to the other, encrypted between the two
  (WebRTC), through no server: not through the hub and not through anybody
  else's. To lay that line each computer tells the other, through the hub,
  the addresses it has on its network; so **the person you are in a call
  with learns your computer's address on the network**, and you theirs. No
  server of a third party is asked to help the two find each other (no STUN,
  no TURN), which is why a call comes about only between computers that
  reach each other directly.
- **With "Other computers may use it" on**: the hub of this computer answers
  on every network card at port 5330. Only the hub, nothing of the node.
- **Asking for a new version**: signed in to a hub on another machine, the
  screens ask it every half hour, at sign-in and on "Check for updates"
  whether it has a version of Branchy to give. The question carries the
  sign-in's secret like every other and nothing about this computer, not
  even which version runs here. When there is a newer one the window fetches
  the package from that hub (plain http unless the hub's address is https;
  what arrives is checked against the maker's signature before a byte of it
  is used). Nothing is asked of GitHub or of any other server.
- **Nothing else**: no statistics, no telemetry, no fonts or scripts from
  outside. Branchy Dev fetches its own updates from its repository (the
  `origin` of its project folder).

## What is not protected yet

1. Plain http between a computer and a hub elsewhere.
2. The two-step secret and all messages and files are readable by whoever
   can read the hub's folder.
3. The daily copies are on the same disk, and the files people sent are in
   none: a lost disk is still a lost hub, for everyone on it.
4. The sign-in's secret is plain in the window's storage.
5. No "forgot my password" and no e-mail check. The hub's owner can remove
   an account, not a single file or message of someone else.
6. The private half of the maker's key is kept outside the repository by
   whoever makes releases: keeping it safe is theirs, and nothing in the
   program does it for them.

`docs/security.md` says what was reviewed, what was closed and what is open.
