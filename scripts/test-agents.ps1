# A small piece of real work through the node, with the real Claude Code and the real Codex.
#
# IT USES THE OWNER'S SUBSCRIPTIONS: seven short turns. Run it only when he says so.
#
# The service program is built into a folder of its own with its own data, so an installed Branchy
# is never touched. The agents work in ~/Branchy/zz-proof inside WSL, which is removed again at the
# end. The short conversations stay in Claude Code's and Codex's own history.
param(
    [string]$Repo = (Split-Path -Parent $PSScriptRoot),
    [string]$Distro = 'Ubuntu'
)
$ErrorActionPreference = 'Stop'
$sandbox = Join-Path $env:LOCALAPPDATA 'BranchyNext-test\agents'
$program = Join-Path $sandbox 'program'
$data = Join-Path $sandbox 'data'

$exists = wsl.exe -d $Distro -- bash -c 'test -e ~/Branchy/zz-proof && echo yes || echo no'
if ($exists -eq 'yes') { throw 'The folder ~/Branchy/zz-proof already exists. The check uses that name; move it away first.' }
$linuxHome = (wsl.exe -d $Distro -- printenv HOME).Trim()
$work = "\\wsl.localhost\$Distro" + ($linuxHome -replace '/', '\') + '\Branchy\zz-proof'

if (Test-Path $sandbox) { Remove-Item $sandbox -Recurse -Force }
New-Item -ItemType Directory -Force $data | Out-Null
$ErrorActionPreference = 'Continue'
dotnet publish (Join-Path $Repo 'service\Branchy.Server\Branchy.Server.csproj') -c Release -o $program --nologo -v q | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'The service program did not build.' }
try {
    node (Join-Path $PSScriptRoot 'test-agents.mjs') $program $data $work
    $code = $LASTEXITCODE
} finally {
    wsl.exe -d $Distro -- bash -c 'rm -rf ~/Branchy/zz-proof' | Out-Null
}
exit $code
