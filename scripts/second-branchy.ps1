# A second Branchy on this computer, beside his own: the installed program once more, with a data
# folder of its own (its own service, its own sign-ins, its own window), as if it were another
# computer. For trying what takes two people on one computer: a message, a call, a group, a kit
# given to the other, a task of a group read by the other. Its window is called "Branchy Test".
#
#   scripts\second-branchy.ps1          starts it
#   scripts\second-branchy.ps1 -Icon    puts "Branchy Test" on the Desktop, beside his own "Branchy"
#   scripts\second-branchy.ps1 -Remove  closes it, removes its data and its icon
#
# In it: "Add account", then "Change..." in the line that says where the hub runs, and the address of
# his own Branchy's hub (http://127.0.0.1:5330 while "Other computers may use it" is on there), then
# the other account's e-mail and password. Both windows share this computer's microphone and
# loudspeakers: a call between them is heard twice unless one of them uses a headset.
#
# It is the same program as his Branchy (started with --second) and takes new versions with it;
# nothing of it is in his data. Setup does not make this icon: it is for this computer alone.
param([switch]$Remove, [switch]$Icon)

$root = Join-Path $env:LOCALAPPDATA 'BranchyNext'
$second = Join-Path $env:LOCALAPPDATA 'BranchyNext-second'
$data = Join-Path $second 'data'
$launcher = Join-Path $root 'Branchy.exe'
$link = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Branchy Test.lnk'

function Running {
    Get-CimInstance Win32_Process -Filter "Name = 'Branchy.Server.exe'" |
        Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($data, [StringComparison]::OrdinalIgnoreCase) -ge 0 }
}

if ($Remove) {
    foreach ($service in Running) {
        # The window is the service's parent: both end, and only the second Branchy's.
        Stop-Process -Id $service.ParentProcessId -Force -ErrorAction SilentlyContinue
        Stop-Process -Id $service.ProcessId -Force -ErrorAction SilentlyContinue
    }
    Start-Sleep -Seconds 2
    if (Test-Path $second) { Remove-Item $second -Recurse -Force }
    if (Test-Path $link) { Remove-Item $link -Force }
    'The second Branchy is closed, and its data and its icon are removed.'
    return
}

if (-not (Test-Path $launcher)) { throw 'Branchy is not installed on this computer.' }

if ($Icon) {
    # The icon starts the program his own icon starts, with one word more.
    $shell = New-Object -ComObject WScript.Shell
    $made = $shell.CreateShortcut($link)
    $made.TargetPath = $launcher
    $made.Arguments = '--second'
    $made.WorkingDirectory = $root
    $made.IconLocation = "$launcher,0"
    $made.Description = 'A second Branchy on this computer, with its own data, for trying what takes two people'
    $made.Save()
    "The icon is on the Desktop: $link"
    return
}

# Started the way his icon starts it: by Windows itself, from Branchy's own folder (never from a folder of WSL).
# A program started from inside a packaged app (the Claude app is one) is given a private copy of every folder
# it makes new in AppData\Local. A Branchy Test started that way kept its accounts where no icon of his finds
# them, and he signed in again and again (14 December 2026). So nothing is made here, and Explorer starts it.
$start = Join-Path $env:TEMP 'Branchy Test.lnk'
$shell = New-Object -ComObject WScript.Shell
$made = $shell.CreateShortcut($start)
$made.TargetPath = $launcher
$made.Arguments = '--second'
$made.WorkingDirectory = $root
$made.Save()
Start-Process explorer.exe -ArgumentList ('"' + $start + '"')
"The second Branchy is starting. Its data: $data"
