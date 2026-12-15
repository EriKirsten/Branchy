# Builds the service program into a folder of its own and checks the hub through its addresses:
# once inside Branchy's service, once alone as on another machine. Made-up people only; no data of
# an installed Branchy is touched.
param(
    [string]$Repo = (Split-Path -Parent $PSScriptRoot)
)
$ErrorActionPreference = 'Stop'
$sandbox = Join-Path $env:LOCALAPPDATA 'BranchyNext-test\hub'
$program = Join-Path $sandbox 'program'
$data = Join-Path $sandbox 'data'
if (Test-Path $sandbox) { Remove-Item $sandbox -Recurse -Force }
New-Item -ItemType Directory -Force $data | Out-Null

$ErrorActionPreference = 'Continue'
dotnet publish (Join-Path $Repo 'service\Branchy.Server\Branchy.Server.csproj') -c Release -o $program --nologo -v q | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'The service program did not build.' }
node (Join-Path $PSScriptRoot 'test-hub.mjs') $program $data
exit $LASTEXITCODE
