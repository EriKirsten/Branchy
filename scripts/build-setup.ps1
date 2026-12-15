# Builds "Branchy Setup.exe": one file that installs Branchy on a Windows computer that has nothing
# of it yet (it carries its own .NET; the computer needs Windows 10 or 11 with WebView2, which
# Windows 11 has). Nothing of this computer's Branchy goes in: no account, no data, no sign-in.
#
# It installs Branchy, never Branchy Dev. A copy it installed takes later versions by itself: beside
# the setup program this makes the same version as a release (the package and a note signed with the
# maker's key, in %LOCALAPPDATA%\BranchyNext-pack\release), and scripts\release.ps1 gives that out.
# Without the maker's key on this computer (%LOCALAPPDATA%\BranchyNext-key\release.pem) only the
# setup program is made.
#
#   scripts\build-setup.ps1            "Branchy Setup.exe" in Downloads, and the release beside it
#   scripts\test-setup.ps1             installs it into a test folder and starts that copy
#   scripts\test-update.ps1            an installed copy takes a newer version by itself
#   scripts\release.ps1                gives the release to this computer's Branchy, and through its hub to the others
param(
    [string]$Repo = (Split-Path -Parent $PSScriptRoot),
    [string]$Distro = 'Ubuntu',
    [string]$Out = (Join-Path $env:USERPROFILE 'Downloads')
)
$ErrorActionPreference = 'Stop'

# \\wsl.localhost\Ubuntu\home\name\Projects\branchy  ->  /home/name/Projects/branchy
$linux = ($Repo -replace '^\\\\wsl(\.localhost|\$)\\[^\\]+', '') -replace '\\', '/'
if (-not $linux.StartsWith('/')) { throw "Expected the project inside WSL, got $Repo" }
$version = ((wsl.exe -d $Distro --cd $linux -- bash scripts/source-stamp.sh) -split ' ')[0]
if ($version -notmatch '^[a-z0-9]+(-[a-z0-9]+)?$') { throw "Could not read the source version (got '$version')." }

$work = Join-Path $env:LOCALAPPDATA 'BranchyNext-pack\setup'
if (Test-Path $work) { Remove-Item $work -Recurse -Force }
$payload = Join-Path $work 'payload'
$inside = Join-Path $payload 'version'
New-Item -ItemType Directory -Force $payload | Out-Null
# Each part carries its own .NET, so the other computer needs none.
$alone = '-c', 'Release', '-r', 'win-x64', '--self-contained', 'true', '-p:DebugType=none', '--nologo', '-v', 'q'

# The build tools write notes to the error stream; only their exit codes decide.
$ErrorActionPreference = 'Continue'
Write-Host "1/7 Building the screens ($version)"
wsl.exe -d $Distro --cd $linux -- bash -lic 'npm install --no-audit --no-fund --silent && npm run build' | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'The screens did not build.' }

Write-Host '2/7 Building the window'
dotnet publish (Join-Path $Repo 'desktop\Branchy.Desktop\Branchy.Desktop.csproj') @alone -o $inside | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'The window did not build.' }

Write-Host '3/7 Building the service program'
dotnet publish (Join-Path $Repo 'service\Branchy.Server\Branchy.Server.csproj') @alone -o (Join-Path $inside 'server') | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'The service program did not build.' }

Write-Host '4/7 Building the starter'
$starter = Join-Path $work 'starter'
dotnet publish (Join-Path $Repo 'desktop\Branchy.Launcher\Branchy.Launcher.csproj') @alone -p:PublishSingleFile=true -p:PublishTrimmed=true -p:InvariantGlobalization=true -o $starter | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'The starter did not build.' }
$ErrorActionPreference = 'Stop'

Write-Host '5/7 Packing'
Copy-Item (Join-Path $Repo 'dist') (Join-Path $inside 'ui') -Recurse
if (-not (Test-Path (Join-Path $inside 'ui\index.html'))) { throw 'The built screens were not found.' }
New-Item -ItemType Directory -Force (Join-Path $payload 'launcher') | Out-Null
Copy-Item (Join-Path $starter 'Branchy.exe') (Join-Path $payload 'launcher\Branchy.exe')
@{ version = $version } | ConvertTo-Json | Set-Content (Join-Path $payload 'payload.json') -Encoding ascii
# When this version was made: a copy takes a new version by itself only when it was made after its own.
$made = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
@{ version = $version; made = $made } | ConvertTo-Json | Set-Content (Join-Path $inside 'built.json') -Encoding ascii
$zip = Join-Path $work 'payload.zip'
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::CreateFromDirectory($payload, $zip, [IO.Compression.CompressionLevel]::Optimal, $false)

Write-Host '6/7 Building the setup program'
$ErrorActionPreference = 'Continue'
$built = Join-Path $work 'out'
dotnet publish (Join-Path $Repo 'desktop\Branchy.Setup\Branchy.Setup.csproj') -c Release "-p:Payload=$zip" -o $built --nologo -v q | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'The setup program did not build.' }
$ErrorActionPreference = 'Stop'

$setup = Join-Path $Out 'Branchy Setup.exe'
Copy-Item (Join-Path $built 'BranchySetup.exe') $setup -Force
$size = [math]::Round((Get-Item $setup).Length / 1MB)

# The same version as a release: what installed copies take by themselves. The key that signs it is
# on the maker's computer only; its public half is in the project and in every Branchy built from it.
$release = Join-Path $env:LOCALAPPDATA 'BranchyNext-pack\release'
if (Test-Path $release) { Remove-Item $release -Recurse -Force }
$key = Join-Path $env:LOCALAPPDATA 'BranchyNext-key\release.pem'
if (Test-Path $key) {
    Write-Host '7/7 Signing the release'
    New-Item -ItemType Directory -Force $release | Out-Null
    Copy-Item $zip (Join-Path $release 'payload.zip')
    $tool = Join-Path $Repo 'desktop\Branchy.Release'
    $ErrorActionPreference = 'Continue'
    dotnet run --project $tool -- sign $key (Join-Path $release 'payload.zip') $version $made (Join-Path $release 'release.json') | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'The release was not signed.' }
    # As a copy would read it: with the public half the project names, not with the key itself.
    dotnet run --project $tool -- check (Join-Path $Repo 'desktop\release-key.txt') (Join-Path $release 'release.json') (Join-Path $release 'payload.zip') | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "The key on this computer is not the one the project names (desktop\release-key.txt): no copy would take this version." }
    $ErrorActionPreference = 'Stop'
    Write-Host "Done: $setup ($size MB), version $version, and its release in $release"
} else {
    Write-Host "7/7 No release: the maker's key is not on this computer ($key)"
    Write-Host "Done: $setup ($size MB), version $version"
}
exit 0
