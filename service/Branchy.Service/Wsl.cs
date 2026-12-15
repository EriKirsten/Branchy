using System.Diagnostics;
using System.Runtime.Versioning;
using System.Text;
using System.Text.RegularExpressions;

namespace Branchy.Service;

/// <summary>
/// The Linux side (WSL), where the agent tools and the project folders live. Checks every path and
/// word before it goes onto a command line, and keeps a small helper script there that starts the tools.
/// </summary>
[SupportedOSPlatform("windows")]
public sealed partial class WslHost : ILinuxSide
{
    /// <summary>The agent tools Branchy knows how to start.</summary>
    public static readonly string[] Tools = ["claude", "codex", "gemini", "grok", "opencode"];

    private readonly ServiceOptions _options;
    private readonly Lazy<string> _home;
    private readonly Lazy<string> _script;

    public WslHost(ServiceOptions options)
    {
        _options = options;
        _home = new(() => Ask("printenv HOME"));
        _script = new(WriteScript);
    }

    public string Distro => _options.Distro;

    /// <summary>The Linux path of the helper script, written the first time it is needed.</summary>
    public string Script => _script.Value;

    /// <summary>Turns "~/Projects/x" into "/home/name/Projects/x" and refuses anything that is not a plain path.</summary>
    public string LinuxPath(string folder) => LinuxPaths.Whole(folder, () => _home.Value);

    /// <summary>A folder as he wrote it, kept in that form (with its ~) once it is known to be a plain path.</summary>
    public string Kept(string folder)
    {
        LinuxPath(folder);
        var clean = folder.Trim().TrimEnd('/');
        return clean.Length == 0 ? "~" : clean;
    }

    /// <summary>The same, for a path that becomes a bare word on a command line: no spaces either. "-" when there is none.</summary>
    public string Word(string? folder)
    {
        if (string.IsNullOrWhiteSpace(folder)) return "-";
        var path = LinuxPath(folder);
        if (path.Contains(' ')) throw new ArgumentException("That folder name cannot be used: " + folder);
        return path;
    }

    /// <summary>A tool's own id for a conversation, as a bare word. "-" when there is none.</summary>
    public static string Session(string? id)
    {
        if (string.IsNullOrWhiteSpace(id)) return "-";
        if (!SessionId().IsMatch(id)) throw new ArgumentException("That session cannot be continued.");
        return id;
    }

    /// <summary>How Windows reaches a Linux folder.</summary>
    public string WindowsPath(string linuxPath) => @"\\wsl.localhost\" + _options.Distro + linuxPath.Replace('/', '\\');

    /// <summary>Where this program finds the files of a Linux path: from Windows, through WSL's own share.</summary>
    public string Local(string linuxPath) => WindowsPath(linuxPath);

    /// <summary>Makes sure a folder exists, so a new conversation gets its folder the first time it is used.</summary>
    public void EnsureFolder(string linuxPath) => Directory.CreateDirectory(WindowsPath(linuxPath));

    /// <summary>
    /// The command line that runs the helper script in a folder. Every word must already be checked:
    /// a tool from the list, a path from <see cref="Word"/>, or letters, digits, dots and dashes.
    /// </summary>
    public string CommandLine(string linuxFolder, params string[] words)
    {
        foreach (var word in words)
            if (!SafeWord().IsMatch(word)) throw new ArgumentException("That cannot be used here: " + word);
        return $"wsl.exe -d {_options.Distro} --cd \"{linuxFolder}\" -- bash -lic \"bash {Script} {string.Join(' ', words)}\"";
    }

    /// <summary>Starts the helper script without a terminal; what it prints can be read from the process.</summary>
    public Process Start(string linuxFolder, params string[] words)
    {
        var line = CommandLine(linuxFolder, words);
        return Process.Start(new ProcessStartInfo("wsl.exe", line["wsl.exe ".Length..])
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            RedirectStandardInput = true,
            UseShellExecute = false,
            CreateNoWindow = true,
            StandardOutputEncoding = Encoding.UTF8,
            StandardErrorEncoding = Encoding.UTF8,
            StandardInputEncoding = new UTF8Encoding(false),
        }) ?? throw new InvalidOperationException("wsl.exe did not start.");
    }

    private string WriteScript()
    {
        var folder = _home.Value + "/.branchy/bin";
        EnsureFolder(folder);
        File.WriteAllText(WindowsPath(folder + "/agents.sh"), HelperScript.ReplaceLineEndings("\n"), new UTF8Encoding(false));
        return folder + "/agents.sh";
    }

    private string Ask(string command)
    {
        using var process = Process.Start(new ProcessStartInfo("wsl.exe", $"-d {_options.Distro} -- {command}")
        {
            RedirectStandardOutput = true,
            UseShellExecute = false,
            CreateNoWindow = true,
            StandardOutputEncoding = Encoding.UTF8,
        }) ?? throw new InvalidOperationException("wsl.exe did not start.");
        var answer = process.StandardOutput.ReadToEnd().Trim();
        process.WaitForExit();
        if (process.ExitCode != 0 || !answer.StartsWith('/'))
            throw new InvalidOperationException($"WSL ({_options.Distro}) did not answer. Is it installed and running?");
        return answer;
    }

    // A letter or digit first: an id that begins with a dash would be read as an option by the tool.
    [GeneratedRegex(@"^[A-Za-z0-9][A-Za-z0-9\-]{7,63}$")]
    private static partial Regex SessionId();

    [GeneratedRegex(@"^[A-Za-z0-9/._:\-]+$")]
    private static partial Regex SafeWord();

    /// <summary>
    /// Runs inside WSL. It is the only place that knows each tool's own commands: how to ask whether
    /// it is signed in, how to sign in, how to open it in a terminal, how to start a turn of it (`run`)
    /// and how to ask it one question apart from a conversation (`name`).
    /// A second account of one tool gets its own settings folder, which the tool is pointed at.
    /// </summary>
    private const string HelperScript = """
        #!/usr/bin/env bash
        # Written by Branchy every time it starts; changes made here are overwritten.
        set -u
        cmd=${1:-}
        shift || true

        # use_home <tool> <folder or ->: a separate sign-in keeps its files in its own folder.
        use_home() {
          [ "$2" = - ] && return 0
          mkdir -p "$2"
          case "$1" in
            claude) export CLAUDE_CONFIG_DIR="$2" ;;
            codex) export CODEX_HOME="$2" ;;
          esac
        }

        # use_key <tool> <folder or ->: an account that is a key hands the key to its tool.
        use_key() {
          [ "$2" != - ] && [ -f "$2/branchy-key" ] || return 0
          case "$1" in
            claude) export ANTHROPIC_API_KEY="$(cat "$2/branchy-key")" ;;
            codex) export OPENAI_API_KEY="$(cat "$2/branchy-key")"; export CODEX_API_KEY="$OPENAI_API_KEY" ;;
          esac
        }

        # Linux has no browser here. A tool that wants to show a page (its sign-in) is given a small
        # program that opens the address in his browser on Windows. A browser he set himself stays.
        use_browser() {
          [ -n "${BROWSER:-}" ] && return 0
          local opener="$HOME/.branchy/bin/open-url.sh"
          printf '%s\n' '#!/bin/sh' '# Written by Branchy: opens an address in the browser on Windows.' \
            'run=$(command -v rundll32.exe || echo /mnt/c/Windows/System32/rundll32.exe)' \
            'case "$1" in http://*|https://*) exec "$run" url.dll,FileProtocolHandler "$1" ;; esac' > "$opener"
          chmod +x "$opener"
          export BROWSER="$opener"
        }

        # who <tool>: a short mark of the account that is signed in, the same for the same account
        # wherever it is signed in. It says nothing about the account itself. Empty when not known.
        who() {
          local seen=''
          case "$1" in
            codex) seen=$(grep -o '"account_id": *"[^"]*"' "${CODEX_HOME:-$HOME/.codex}/auth.json" 2>/dev/null | head -n1) ;;
            claude) seen=$(echo "$2" | grep -o '"\(email\|orgId\)": *"[^"]*"' | tr -d '\n') ;;
          esac
          [ -n "$seen" ] && printf '%s' "$seen" | sha256sum | cut -c1-16
        }

        case "$cmd" in
          check) # check [id:tool:folder ...]  ->  "tool <name> <1|0> <version>", "acct <id> <1|0|?> <plan>" and "who <id> <mark>"
            for t in claude codex gemini grok opencode; do
              (
                if command -v "$t" >/dev/null 2>&1; then
                  echo "tool $t 1 $(timeout 8 "$t" --version 2>/dev/null | head -n1 | tr -d '\r')"
                else
                  echo "tool $t 0"
                fi
              ) &
            done
            for spec in "$@"; do
              (
                IFS=: read -r id tool home <<< "$spec"
                use_home "$tool" "$home"
                state='?'
                plan=''
                out=''
                if ! command -v "$tool" >/dev/null 2>&1; then
                  state=0
                else
                  case "$tool" in
                    claude)
                      out=$(timeout 15 claude auth status 2>/dev/null)
                      if echo "$out" | grep -q '"loggedIn": *true'; then state=1; else state=0; fi
                      plan=$(echo "$out" | grep -o '"subscriptionType": *"[^"]*"' | sed 's/.*: *"//; s/"$//')
                      ;;
                    codex)
                      out=$(timeout 15 codex login status 2>&1 | grep -i -m1 'logged in')
                      case "$out" in
                        Logged\ in*) state=1; plan=${out#Logged in using } ;;
                        *) state=0 ;;
                      esac
                      ;;
                    gemini)
                      if [ -f "$HOME/.gemini/oauth_creds.json" ] || [ -n "${GEMINI_API_KEY:-}" ]; then state=1; else state=0; fi
                      ;;
                  esac
                fi
                mark=''
                [ "$state" = 1 ] && mark=$(who "$tool" "$out")
                # One write for both lines, so the lines of two accounts never mix.
                if [ -n "$mark" ]; then printf 'acct %s %s %s\nwho %s %s\n' "$id" "$state" "$plan" "$id" "$mark"; else echo "acct $id $state $plan"; fi
              ) &
            done
            wait
            ;;
          open) # open <tool> <folder or -> <session or ->: the tool in a terminal, continuing a session when one is given
            tool=$1
            use_home "$tool" "$2"
            use_browser
            session=${3:--}
            if [ "$session" != - ]; then
              case "$tool" in
                claude) exec claude --resume "$session" ;;
                codex) exec codex resume "$session" ;;
              esac
            fi
            exec "$tool"
            ;;
          login) # login <tool> <folder or ->: the tool's own sign-in, in a terminal
            tool=$1
            use_home "$tool" "$2"
            use_browser
            case "$tool" in
              claude) exec claude auth login ;;
              codex) exec codex login ;;
              grok) exec grok login ;;
              *) exec "$tool" ;;
            esac
            ;;
          run) # run <tool> <folder or -> <model or -> <session or -> <mode> <effort or ->: one turn; JSON lines go both ways
            tool=$1
            use_home "$tool" "$2"
            model=$3
            session=$4
            mode=$5
            effort=$6
            use_key "$tool" "$2"
            case "$tool" in
              claude)
                # --replay-user-messages: it says a message of his again on the line where it reads it, so a
                # message given while it works can stand where it was read.
                args=(-p --input-format stream-json --output-format stream-json --verbose --include-partial-messages --replay-user-messages --permission-prompt-tool stdio --permission-mode "$mode")
                [ "$model" != - ] && args+=(--model "$model")
                # Its own list of what it is going to do. He follows the work on it, so it is asked to keep one
                # (fixed words, never typed text). Left to itself the model kept none: Claude Code offers the
                # tools for it only when asked to (the first setting), and hides them behind a search of its
                # tools unless that search is left to switch itself on (the second).
                note="When the work has three or more steps, keep a short list of them with TaskCreate and TaskUpdate from the start: one line a step, the step you are at in progress, each step completed as soon as it is done. If those tools are not loaded, load them first with ToolSearch. The person follows your work on that list."
                # The tool runs at that effort but does not tell the model: asked, it would guess. One fixed
                # sentence says it (the word is one of four the service chose, never typed text).
                [ "$effort" != - ] && args+=(--effort "$effort") && note="This conversation runs at $effort effort. The person chose that in Branchy; say so when asked. $note"
                args+=(--append-system-prompt "$note")
                [ "$session" != - ] && args+=(--resume "$session")
                export CLAUDE_CODE_ENABLE_TODO_TOOLS=1
                export ENABLE_TOOL_SEARCH=auto
                exec claude "${args[@]}"
                ;;
              codex)
                args=(--json --skip-git-repo-check)
                [ "$model" != - ] && args+=(-m "$model")
                [ "$effort" != - ] && args+=(-c "model_reasoning_effort=\"$effort\"")
                # What it may touch is given as a setting: a conversation that is continued does not
                # take the short form (-s), and neither does it take --approve-for-me.
                case "$mode" in
                  read) args+=(-c 'sandbox_mode="read-only"') ;;
                  write) args+=(-c 'sandbox_mode="workspace-write"') ;;
                  auto) if [ "$session" != - ]; then args+=(-c 'sandbox_mode="workspace-write"'); else args+=(--approve-for-me); fi ;;
                  bypass) args+=(--dangerously-bypass-approvals-and-sandbox) ;;
                esac
                if [ "$session" != - ]; then
                  exec codex exec resume "${args[@]}" "$session" -
                else
                  exec codex exec "${args[@]}" -
                fi
                ;;
              *)
                echo "Branchy cannot ask $tool yet." >&2
                exit 2
                ;;
            esac
            ;;
          name) # name <tool> <folder or -> <model or ->: a short name for a conversation. What it is about comes on the input; the name goes out as plain text. The tool keeps no record of it.
            tool=$1
            use_home "$tool" "$2"
            model=$3
            use_key "$tool" "$2"
            case "$tool" in
              claude)
                args=(-p --output-format text --no-session-persistence)
                [ "$model" != - ] && args+=(--model "$model")
                exec claude "${args[@]}"
                ;;
              codex)
                said=$(mktemp)
                args=(--skip-git-repo-check --ephemeral -c 'model_reasoning_effort="low"' -c 'sandbox_mode="read-only"' -o "$said")
                [ "$model" != - ] && args+=(-m "$model")
                codex exec "${args[@]}" - > /dev/null 2>&1
                cat "$said"
                rm -f "$said"
                ;;
              *)
                exit 2
                ;;
            esac
            ;;
          forget) # forget <folder>: a separate sign-in that is no longer used goes, files and all. Only ever a folder among Branchy's own accounts.
            case "$1" in
              "$HOME/.branchy/accounts/"?*) rm -rf -- "$1" ;;
              *) exit 2 ;;
            esac
            ;;
          lock) # lock <folder>: only he may read a folder that holds a key
            chmod 700 "$1" 2>/dev/null
            [ -f "$1/branchy-key" ] && chmod 600 "$1/branchy-key"
            ;;
          *)
            echo "Unknown command: $cmd" >&2
            exit 2
            ;;
        esac
        """;
}
