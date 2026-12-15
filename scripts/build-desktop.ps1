# Installs one of the two programs from this project folder and puts its icon on the Desktop.
#
#   -Flavor dev       Branchy Dev: example screens, made-up agents, data of its own. It rebuilds itself
#                     from this project folder every time it starts.
#   -Flavor branchy   Branchy: only real things. An installed Branchy takes signed releases by itself
#                     (scripts\release.ps1); this script installs one from the folder.
#
#   %LOCALAPPDATA%\<root>\Branchy.exe          what the Desktop icon starts
#   %LOCALAPPDATA%\<root>\versions\<version>   each built version: the window, and the service program in "server"
#   %LOCALAPPDATA%\<root>\current.txt          which version to start
#   %LOCALAPPDATA%\<root>\flavor.json          which of the two programs this is
#   %LOCALAPPDATA%\<root>\source.json          where this project folder is (Branchy Dev only)
#   %LOCALAPPDATA%\<root>\data                 everything that program remembers
#
# <root> is BranchyNextDev for Branchy Dev and BranchyNext for Branchy.
# Add -Run to open it afterwards, -NoShortcut to leave the Desktop alone.
param(
    [string]$Repo = (Split-Path -Parent $PSScriptRoot),
    [string]$Distro = 'Ubuntu',
    [ValidateSet('dev', 'branchy')][string]$Flavor = 'dev',
    [string]$Root = '',
    [switch]$Run,
    [switch]$NoShortcut
)
$ErrorActionPreference = 'Stop'

$dev = $Flavor -eq 'dev'
$name = if ($dev) { 'Branchy Dev' } else { 'Branchy' }
if (-not $Root) { $Root = Join-Path $env:LOCALAPPDATA $(if ($dev) { 'BranchyNextDev' } else { 'BranchyNext' }) }
# \\wsl.localhost\Ubuntu\home\name\Projects\branchy  ->  /home/name/Projects/branchy
$linux = ($Repo -replace '^\\\\wsl(\.localhost|\$)\\[^\\]+', '') -replace '\\', '/'
if (-not $linux.StartsWith('/')) { throw "Expected the project inside WSL, got $Repo" }

$version = ((wsl.exe -d $Distro --cd $linux -- bash scripts/source-stamp.sh) -split ' ')[0]
if ($version -notmatch '^[a-z0-9]+(-[a-z0-9]+)?$') { throw "Could not read the source version (got '$version')." }
$target = Join-Path $Root "versions\$version"
New-Item -ItemType Directory -Force $Root | Out-Null

if (Test-Path (Join-Path $target 'Branchy.exe')) {
    Write-Host "Version $version is already built."
} else {
    Write-Host "1/5 Building the screens ($version)"
    $ErrorActionPreference = 'Continue'
    wsl.exe -d $Distro --cd $linux -- bash -lic 'npm install --no-audit --no-fund --silent && npm run build' | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'The screens did not build.' }

    Write-Host '2/5 Building the window'
    $staging = "$target.building"
    if (Test-Path $staging) { Remove-Item $staging -Recurse -Force }
    dotnet publish (Join-Path $Repo 'desktop\Branchy.Desktop\Branchy.Desktop.csproj') -c Release -o $staging --nologo -v q | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'The window did not build.' }

    Write-Host '3/5 Building the service program'
    dotnet publish (Join-Path $Repo 'service\Branchy.Server\Branchy.Server.csproj') -c Release -o (Join-Path $staging 'server') --nologo -v q | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'The service program did not build.' }
    $ErrorActionPreference = 'Stop'

    Write-Host '4/5 Putting the screens next to it'
    Copy-Item (Join-Path $Repo 'dist') (Join-Path $staging 'ui') -Recurse
    Move-Item $staging $target
}

Write-Host '5/5 Installing the starter'
$ErrorActionPreference = 'Continue'
dotnet publish (Join-Path $Repo 'desktop\Branchy.Launcher\Branchy.Launcher.csproj') -c Release -o $Root --nologo -v q | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'The starter did not build.' }
$ErrorActionPreference = 'Stop'
Set-Content (Join-Path $Root 'current.txt') $version -Encoding ascii
@{ name = $name; dev = $dev } | ConvertTo-Json | Set-Content (Join-Path $Root 'flavor.json') -Encoding ascii
$source = Join-Path $Root 'source.json'
if ($dev) {
    @{ repo = $linux; distro = $Distro } | ConvertTo-Json | Set-Content $source -Encoding ascii
} elseif (Test-Path $source) {
    # Branchy must not rebuild itself from a project folder: that is what Branchy Dev is for.
    Remove-Item $source
}

if (-not $NoShortcut) {
    $desktop = [Environment]::GetFolderPath('Desktop')
    $link = Join-Path $desktop "$name.lnk"
    $shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
    $shortcut.TargetPath = Join-Path $Root 'Branchy.exe'
    $shortcut.WorkingDirectory = $Root
    $shortcut.IconLocation = (Join-Path $Root 'Branchy.exe') + ',0'
    $shortcut.Description = $name
    $shortcut.Save()
    Write-Host "Desktop icon: $link"
    # The icon of the build before the new design started the same folder under another name.
    $old = Join-Path $desktop 'Branchy (new).lnk'
    if (-not $dev -and (Test-Path $old)) { Remove-Item $old }
}

if (-not $dev) {
    # Branchy among the programs of Windows' "Open with", for the kinds of file its viewer shows.
    # Only for him (nothing for the whole computer), and nothing is made the program a file opens in by itself.
    $exe = Join-Path $Root 'Branchy.exe'
    $command = '"' + $exe + '" "%1"'
    $classes = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Software\Classes')
    $kind = $classes.CreateSubKey('Branchy.File')
    $kind.SetValue('', 'File')
    $kind.CreateSubKey('shell\open\command').SetValue('', $command)
    $app = $classes.CreateSubKey('Applications\Branchy.exe')
    $app.SetValue('FriendlyAppName', 'Branchy')
    $app.CreateSubKey('shell\open\command').SetValue('', $command)
    $types = $app.CreateSubKey('SupportedTypes')
    $shown = 'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif', 'mp4', 'webm', 'mov', 'mp3', 'wav', 'ogg', 'flac',
        'txt', 'md', 'json', 'csv', 'tsv', 'log', 'xml', 'yml', 'yaml', 'html', 'htm', 'css', 'js', 'ts', 'py', 'cs'
    foreach ($ext in $shown) {
        $types.SetValue(".$ext", '')
        # CreateSubKey opens a key that is there already and leaves what other programs wrote in it.
        $classes.CreateSubKey(".$ext\OpenWithProgids").SetValue('Branchy.File', '')
    }
    Write-Host "Open with: Branchy is offered for $($shown.Count) kinds of file"
}

# Windows keeps pictures of icons and its list of programs; tell it both changed.
Add-Type -Namespace Branchy -Name Shell -MemberDefinition '[DllImport("shell32.dll")] public static extern void SHChangeNotify(int e, uint f, System.IntPtr a, System.IntPtr b);'
[Branchy.Shell]::SHChangeNotify(0x08000000, 0, [IntPtr]::Zero, [IntPtr]::Zero)

Write-Host "Done: $name, version $version"
if ($Run) { Start-Process (Join-Path $Root 'Branchy.exe') -WorkingDirectory $Root -WindowStyle Normal }
exit 0
