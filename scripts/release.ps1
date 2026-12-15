# Gives out the version scripts\build-setup.ps1 made last. This computer's Branchy then takes it by
# itself (within ten minutes while it is open, or at its next start), and passes it on through its
# hub to every computer that is signed in there: no setup program is run again on any of them.
#
# Run scripts\test-setup.ps1 and scripts\test-update.ps1 on that version first: what is given out
# is what he and the others run next. Nothing is started or stopped here; the version goes into
# %LOCALAPPDATA%\BranchyNext\release, and a Branchy that is open goes on until it is restarted.
param(
    [string]$Repo = (Split-Path -Parent $PSScriptRoot),
    [string]$To = (Join-Path $env:LOCALAPPDATA 'BranchyNext')
)
$ErrorActionPreference = 'Stop'
$from = Join-Path $env:LOCALAPPDATA 'BranchyNext-pack\release'
$note = Join-Path $from 'release.json'
$pack = Join-Path $from 'payload.zip'
if (-not ((Test-Path $note) -and (Test-Path $pack))) { throw "There is no release in $from. Build it with scripts\build-setup.ps1 (it needs the maker's key on this computer)." }
if (-not (Test-Path (Join-Path $To 'versions'))) { throw "Branchy is not installed in $To." }

# Read the way a copy reads it: signed with the key the project names, and the package whole.
$ErrorActionPreference = 'Continue'
$said = dotnet run --project (Join-Path $Repo 'desktop\Branchy.Release') -- check (Join-Path $Repo 'desktop\release-key.txt') $note $pack
if ($LASTEXITCODE -ne 0) { throw 'The release is not signed with the key the project names, or its package is not whole. Nothing was given out.' }
$ErrorActionPreference = 'Stop'
$version = ("$said" -split ' ')[0]

$there = Join-Path $To 'release'
New-Item -ItemType Directory -Force $there | Out-Null
# The old note goes first and the new one comes last: in between the folder names no version, so a
# version that is half copied is never taken and never passed on.
Remove-Item (Join-Path $there 'release.json') -Force -ErrorAction SilentlyContinue
Copy-Item $pack (Join-Path $there 'payload.zip.part') -Force
Move-Item (Join-Path $there 'payload.zip.part') (Join-Path $there 'payload.zip') -Force
Copy-Item $note (Join-Path $there 'release.json.new') -Force
Move-Item (Join-Path $there 'release.json.new') (Join-Path $there 'release.json') -Force
Write-Host "Version $version is given out: $there"
exit 0
