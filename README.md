# Branchy

One workspace for you, your team and your AI agents: a desktop program for
Windows.

- **Terminal.** A conversation with an agent that reads, writes and runs code
  in a project folder: Claude Code, Codex, or a model on your own computer
  through Ollama. Every step is one line, and it asks before it runs a command
  unless you said otherwise.
- **Groups.** People, tasks, chat, files and calls. Everyone brings their own
  agents to a task; one agent can lead and hand jobs to other models.
- **Studio.** The folder a conversation works in, as a board: files are
  tiles, folders are levels, and what you circle with the pen goes to the
  agent as a picture.

What an agent reads, writes and runs stays on its owner's computer. The one
shared part is a small hub, and it can run on your own machine.

![A task in Branchy with a lead agent and the agents it brought in](docs/pitch/work.png)

*The program's example screen, with example content.*

**Status.** It works and it is not finished. "What is not built" below says
what is missing; `docs/boards.md` says, picture by picture of the design,
what is built. AI agents wrote the code under written rules (`AGENTS.md`)
and every change runs every check.

## Install

Branchy is built on your own computer from this folder. A ready-made setup
file is not offered yet.

### What you need

| What | Where | Why |
|---|---|---|
| Windows 11 | | The window is a Windows program. WebView2 comes with Windows 11 |
| WSL with a distribution called `Ubuntu` | Windows: `wsl --install -d Ubuntu` | Agents and project folders live in Linux |
| Git and Node.js (tried with Node 24) | inside Ubuntu | They fetch the source and build the screens |
| .NET 10 SDK | Windows: `winget install Microsoft.DotNet.SDK.10` | It builds the window and the service |
| An agent of your own | inside Ubuntu, or Ollama on Windows | Claude Code or Codex, signed in with your own subscription, or a model that Ollama runs. Branchy brings none |

### Steps

1. Inside Ubuntu, put the project into a folder there (not under `/mnt/c`):

   ```bash
   mkdir -p ~/Projects && cd ~/Projects
   git clone https://github.com/EriKirsten/Branchy.git branchy
   ```

2. In Windows PowerShell, go to that folder through its Windows address
   (your Ubuntu user name in place of `you`) and run the installer:

   ```powershell
   cd \\wsl.localhost\Ubuntu\home\you\Projects\branchy
   powershell -ExecutionPolicy Bypass -File scripts\build-desktop.ps1 -Flavor branchy -Run
   ```

   It builds the screens inside Ubuntu, the window and the service on
   Windows, and takes some minutes the first time. Branchy expects the
   distribution to be called `Ubuntu`: with another name, pass
   `-Distro <name>` here and set the variable `BRANCHY_WSL_DISTRO` to that
   name for your Windows user, which is what the running program reads.
   This was not tried with another name.

3. Branchy opens. Make an account (it is kept by the hub inside your own
   Branchy), add a subscription, and write to an agent from Home.

### What the installer does to your computer

- It writes one folder, `%LOCALAPPDATA%\BranchyNext`: the program, and under
  `data` everything it remembers.
- It puts the icon "Branchy" on your Desktop (`-NoShortcut` leaves it out).
- It offers Branchy under "Open with" for pictures, sounds, videos and text
  files, for your Windows user only. Nothing is made to open with Branchy by
  itself.

To remove it: close Branchy from its icon beside the clock, delete that
folder and the Desktop icon. The "Open with" entries stay (they lie under
`HKCU\Software\Classes\Applications\Branchy.exe` and `Branchy.File`); a
remover is not built.

## Two programs

| | Branchy | Branchy Dev |
|---|---|---|
| What it is | Only real things | Example screens with made-up agents that cost nothing, and "Real" to try real things on data of its own |
| Install | `-Flavor branchy` | `-Flavor dev` |
| Where | `%LOCALAPPDATA%\BranchyNext` | `%LOCALAPPDATA%\BranchyNextDev` |
| Updates | Takes a signed release by itself (see below) | Rebuilds itself from the project folder at every start |

**Branchy Dev follows the project folder.** At every start it fetches the
folder's `origin`, moves forward to it and builds what it finds. Install it
only from a folder whose origin you trust.

## Working with a second person

Each person runs Branchy on their own computer. One of them opens the hub
inside their Branchy for other computers (Settings, "Other computers may
use it", port 5330) and hands on the invitation line; the other pastes it at
sign-in. The two computers have to reach each other: the same network, or
the same private network (a VPN). No server stands between them.

The hub speaks plain http today. Open it only on a network you trust, and
never forward its port to the internet.

A hub can also run alone, on Windows or Linux, with nothing else of Branchy:

```powershell
dotnet run --project service\Branchy.Server -c Release -- --hub --url http://0.0.0.0:5330
```

```powershell
dotnet publish service\Branchy.Server -c Release -r linux-x64 --self-contained true -o hub-linux
```

```bash
./Branchy.Server --hub --url http://0.0.0.0:5330 --data ~/branchy-hub
```

## Updates, and whose they are

An installed Branchy takes a new version by itself when one lies in its own
`release` folder or is handed on by the hub it is signed in to, and only
when that version is signed with the maker's key. The public half of that
key is `desktop/release-key.txt` and is built into the window.

A copy you build from this folder therefore trusts the versions of this
project's maker and nobody else's. To give out versions of your own, make
your own key with `desktop/Branchy.Release` and put its public half into
`desktop/release-key.txt` before you build. Without that file a build takes
no release at all.

## Work on the screens in a browser

```bash
npm install
npm run dev        # http://localhost:5310
```

with the service program beside it, started on Windows:

```powershell
dotnet run --project service\Branchy.Server
```

`?as=2` in the address keeps a second sign-in apart, to try two people on one
computer. The dev server answers the whole local network (`host: true` in
`vite.config.ts`).

## Checks

`AGENTS.md`, "Checks", lists them: types, tests, lint and build of the
screens inside WSL; the C# builds, the node's and the hub's rules case by
case, the node and the hub running, the installed program and its updates on
Windows. They use a made-up agent and cost nothing, except
`scripts\test-agents.ps1`, which uses real subscriptions, and
`scripts\release.ps1` and `scripts\test-update.ps1`, which need the maker's
key.

## What is not built

- A window for Linux and macOS. The screens run in any browser; the window
  is Windows only.
- Gemini and other models. Built: Claude Code, Codex, Ollama.
- A hub reachable from outside your network, and https to a hub on another
  machine.
- A setup file signed for Windows, and a remover.
- A pipeline that runs the checks on every push, and monitoring.
- Connections (MCP), routers, a group's Agents tab, the studio of a task.

`docs/security.md` says what was reviewed and what is open;
`docs/data.md` says where every piece of data is kept.

## Where things are

`AGENTS.md`, "Map", names every part and why it is its own part. In short:
`design/canvas/t3-src/` the screens as drawn, `src/real/` the logic behind
each, `service/Branchy.Service/` the node, `service/Branchy.Hub/` the hub,
`desktop/` the window, the setup and the updates, `scripts/` the checks and
the builds, `site/` the website.

## Licence

MIT: see `LICENSE`. This is a copy that is given away as it is. It is not
perfect and it has bugs, it is not developed in the open, and nobody promises
to fix it: take it, fix what you need, and take it wherever you want.
