# Tries "Branchy Setup.exe" (built by build-setup.ps1) without touching the installed Branchy: it
# installs a copy into %LOCALAPPDATA%\BranchyNext-test\setup, without icons and without telling
# Windows anything, starts that copy with data of its own, and looks whether its window and its
# service come up, and presses through the setup program's own window. Windows open on the screen
# for about half a minute.
#
# Not tried here: the icons on the Desktop and in the Start menu, "Open with" (a copy in a folder of
# its own gets none), and a computer without .NET.
param(
    [string]$Setup = (Join-Path $env:USERPROFILE 'Downloads\Branchy Setup.exe'),
    [int]$Port = 9334
)
$ErrorActionPreference = 'Stop'
if (-not (Test-Path $Setup)) { throw "There is no $Setup. Build it with scripts\build-setup.ps1." }

$sandbox = Join-Path $env:LOCALAPPDATA 'BranchyNext-test\setup'
$root = Join-Path $sandbox 'root'
$data = Join-Path $sandbox 'data'
$script:passed = 0
$script:failed = 0
function Check([string]$what, [bool]$ok, [string]$detail = '') {
    if ($ok) { $script:passed++; Write-Output "ok   $what" }
    else { $script:failed++; Write-Output "FAIL $what $detail" }
}
function Stop-Copy {
    # The copy's programs, and the browser parts of its window, which hold its data folder open.
    Get-CimInstance Win32_Process | Where-Object {
        ($_.ExecutablePath -and $_.ExecutablePath.StartsWith($sandbox, [StringComparison]::OrdinalIgnoreCase)) -or
        ($_.Name -eq 'msedgewebview2.exe' -and $_.CommandLine -and $_.CommandLine.Contains($sandbox))
    } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -Confirm:$false -ErrorAction SilentlyContinue }
}
function Copies {
    # The copy's windows. Its starter has the same name, but lies beside "versions", not in it.
    @(Get-Process Branchy -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith("$root\versions\", [StringComparison]::OrdinalIgnoreCase) })
}

# The setup program's own window is Windows' task dialog. It is read through UI Automation, and a
# button is pressed with the message Windows sends itself for it (Install is 100, Close is 8).
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type -Namespace BranchyTest -Name User -MemberDefinition '[DllImport("user32.dll")] public static extern System.IntPtr SendMessageW(System.IntPtr window, uint message, System.IntPtr w, System.IntPtr l);'
function Open-Setup {
    $run = Start-Process $Setup -ArgumentList '--root', "`"$root`"" -PassThru
    for ($i = 0; $i -lt 60 -and $run.MainWindowHandle -eq [IntPtr]::Zero -and -not $run.HasExited; $i++) { Start-Sleep -Milliseconds 250; $run.Refresh() }
    Start-Sleep -Milliseconds 500
    return $run
}
function Words($run) {
    $run.Refresh()
    if ($run.HasExited -or $run.MainWindowHandle -eq [IntPtr]::Zero) { return '' }
    $all = [Windows.Automation.AutomationElement]::FromHandle($run.MainWindowHandle).FindAll([Windows.Automation.TreeScope]::Descendants, [Windows.Automation.Condition]::TrueCondition)
    return ($all | ForEach-Object { $_.Current.Name }) -join ' | '
}
function Press($run, [int]$button) {
    [BranchyTest.User]::SendMessageW($run.MainWindowHandle, 0x400 + 102, [IntPtr]$button, [IntPtr]::Zero) | Out-Null
}
function Wait-Page {
    # The copy's window shows the screens: its browser part answers on the port it was given.
    $page = $null
    for ($i = 0; $i -lt 80 -and -not $page; $i++) {
        Start-Sleep -Milliseconds 500
        try { $page = @(Invoke-RestMethod "http://127.0.0.1:$Port/json" -TimeoutSec 2) | Where-Object { $_.type -eq 'page' -and $_.url -like 'https://app.branchy.example/*' } | Select-Object -First 1 } catch { }
    }
    return $page
}
function Wait-Service {
    # The version the copy's service says it is, or nothing when none answers within 20 seconds.
    $build = ''
    for ($i = 0; $i -lt 40 -and -not $build; $i++) {
        Start-Sleep -Milliseconds 500
        try {
            $at = Get-Content "$data\service.json" -Raw | ConvertFrom-Json
            $key = (Get-Content "$data\service.key" -Raw).Trim()
            $build = (Invoke-RestMethod ($at.url + '/api/health') -Headers @{ 'x-branchy-token' = $key } -TimeoutSec 2).build
        } catch { }
    }
    return $build
}
function Tried-Apart([string]$folder) {
    # True when the antivirus wrote down that it ran the copy's window in its sandbox just now.
    # Only Norton's log is known here; without it the answer is no, and the check fails as before.
    $log = Join-Path $env:ProgramData 'Norton\Antivirus\log\autosandbox.log'
    if (-not (Test-Path $log)) { return $false }
    try {
        $lines = @(Get-Content $log -Tail 400)
        for ($i = 0; $i -lt $lines.Count; $i++) {
            if ($lines[$i].Contains("Autosandbox candidate: $folder\Branchy.exe")) {
                for ($j = $i + 1; $j -lt [Math]::Min($i + 7, $lines.Count); $j++) { if ($lines[$j] -match 'Result: Sandboxing') { return $true } }
            }
        }
    } catch { }
    return $false
}
function Install {
    $run = Start-Process $Setup -ArgumentList '--quiet', '--root', "`"$root`"" -PassThru -Wait -WindowStyle Hidden
    return $run.ExitCode
}

Stop-Copy
if (Test-Path $sandbox) { Remove-Item $sandbox -Recurse -Force }
New-Item -ItemType Directory -Force $sandbox | Out-Null
$desktop = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Branchy.lnk'
$iconBefore = if (Test-Path $desktop) { (Get-Item $desktop).LastWriteTimeUtc } else { $null }

try {
    $clock = [Diagnostics.Stopwatch]::StartNew()
    Check 'the setup program installs without a window' ((Install) -eq 0)
    $took = [math]::Round($clock.Elapsed.TotalSeconds)
    $version = if (Test-Path "$root\current.txt") { (Get-Content "$root\current.txt" -Raw).Trim() } else { '' }
    $there = Join-Path $root "versions\$version"
    Check "it names its version ($version, unpacked in $took s)" ($version -match '^[a-z0-9]+(-[a-z0-9]+)?$')
    Check 'the starter, the window, the service program and the screens are there' ((Test-Path "$root\Branchy.exe") -and (Test-Path "$there\Branchy.exe") -and (Test-Path "$there\server\Branchy.Server.exe") -and (Test-Path "$there\ui\index.html"))
    Check 'window and service carry their own .NET' ((Test-Path "$there\coreclr.dll") -and (Test-Path "$there\server\coreclr.dll") -and (Test-Path "$there\wpfgfx_cor3.dll"))
    Check 'the starter is one file' (@(Get-ChildItem $root -File | Where-Object { $_.Name -like 'Branchy.*' }).Count -eq 1)
    Check 'it is Branchy, not Branchy Dev' ((Get-Content "$root\flavor.json" -Raw | ConvertFrom-Json).dev -eq $false)
    Check 'nothing is left half unpacked' (@(Get-ChildItem "$root\versions" -Directory).Count -eq 1)
    $iconAfter = if (Test-Path $desktop) { (Get-Item $desktop).LastWriteTimeUtc } else { $null }
    Check 'a copy in a folder of its own leaves the Desktop alone' ($iconBefore -eq $iconAfter)

    # An older version beside it, not in use: the next install takes it away. One in use would stay.
    New-Item -ItemType Directory -Force "$root\versions\000000000000" | Out-Null
    Set-Content "$root\versions\000000000000\Branchy.exe" 'not a program' -Encoding ascii
    Check 'installing again over it works' ((Install) -eq 0)
    Check 'and removes a version nobody uses' (-not (Test-Path "$root\versions\000000000000"))

    $env:BRANCHY_DATA_FOLDER = $data
    $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=$Port"
    # An antivirus holds a program it has not seen yet, and Windows then refuses to start it for a
    # while (seen on a notebook with Norton). Here the window's program may not be run for three seconds.
    icacls "$there\Branchy.exe" /deny '*S-1-1-0:(X)' | Out-Null
    $starter = Start-Process "$root\Branchy.exe" -WorkingDirectory $root -PassThru
    Start-Sleep -Seconds 3
    $starter.Refresh()
    Check 'the starter waits while the program is held, and says nothing' ((-not $starter.HasExited) -and $starter.MainWindowHandle -eq [IntPtr]::Zero -and (Copies).Count -eq 0)
    icacls "$there\Branchy.exe" /remove:d '*S-1-1-0' | Out-Null

    $page = Wait-Page
    Check 'once it is let go, the starter opens the window, and the window shows the screens' ($null -ne $page) 'no page of Branchy came up within 40 seconds'

    $build = Wait-Service
    if (-not $build -and (Tried-Apart $there)) {
        # Norton runs a program it has never seen, and that came out of a downloaded file, in a
        # sandbox of its own the first time ("Sandboxing" in its autosandbox.log): the window comes
        # up, and nothing it writes is kept, so its service is nowhere to be found. After that one
        # run it knows the file, and the next start is a real one.
        Write-Output 'note the antivirus ran the new program apart from the computer the first time (its own log says so): the copy is started once more'
        Stop-Copy
        Start-Sleep -Seconds 3
        Start-Process "$root\Branchy.exe" -WorkingDirectory $root | Out-Null
        Check 'started again, the window shows the screens' ($null -ne (Wait-Page)) 'no page of Branchy came up within 40 seconds'
        $build = Wait-Service
    }
    Check 'its service runs, and is the installed version' ($build -eq $version) "it says '$build'"

    $window = Copies | Select-Object -First 1
    for ($i = 0; $i -lt 20 -and $window -and $window.MainWindowTitle -ne 'Branchy'; $i++) { Start-Sleep -Milliseconds 500; $window.Refresh() }
    Check 'the window is called Branchy' ($window -and $window.MainWindowTitle -eq 'Branchy') "it is called '$($window.MainWindowTitle)'"

    Check 'an install while it is open works' ((Install) -eq 0)
    Check 'and leaves the open one running' ($window -and -not (Get-Process -Id $window.Id).HasExited)

    # ---- its own window, as when it is double-clicked ----
    $run = Open-Setup
    $asked = Words $run
    Check 'double-clicked, it asks before it does anything' ($asked -like '*Install Branchy*' -and $asked -like '*Install*Cancel*') $asked
    Press $run 100
    $said = ''
    for ($i = 0; $i -lt 120 -and $said -notlike '*Branchy is installed*' -and -not $run.HasExited; $i++) { Start-Sleep -Milliseconds 500; $said = Words $run }
    Check 'with Branchy open, it says it is installed' ($said -like '*Branchy is installed*next time it starts*') $said
    Check 'and opens no second window' ((Copies).Count -eq 1)
    Press $run 8
    Check 'Close ends it' ($run.WaitForExit(10000) -and $run.ExitCode -eq 0)

    Stop-Copy
    Start-Sleep -Seconds 1
    $run = Open-Setup
    Press $run 100
    Check 'with none open, it closes by itself when it is done' ($run.WaitForExit(120000) -and $run.ExitCode -eq 0)
    for ($i = 0; $i -lt 40 -and (Copies).Count -eq 0; $i++) { Start-Sleep -Milliseconds 500 }
    Check 'and opens Branchy' ((Copies).Count -eq 1)

    # A computer that stopped while a version was written leaves files of the right size and blank
    # inside (a notebook, 12 December 2026). The window says that its screens did not start, and
    # installing again makes the version whole.
    # Tried last: by now the antivirus has seen the copy's programs, and its first start is a real one.
    Stop-Copy
    Start-Sleep -Seconds 2
    $screens = Get-ChildItem "$there\ui\assets" -Filter '*.js' | Sort-Object Length -Descending | Select-Object -First 1
    $whole = (Get-FileHash $screens.FullName).Hash
    [IO.File]::WriteAllBytes($screens.FullName, (New-Object byte[] $screens.Length))
    Start-Process "$root\Branchy.exe" -WorkingDirectory $root | Out-Null
    $said = ''
    for ($i = 0; $i -lt 100 -and $said -notlike '*screens did not start*'; $i++) {
        Start-Sleep -Milliseconds 500
        $shown = Copies | Select-Object -First 1
        if ($shown) { try { $said = Words $shown } catch { } }
    }
    Check 'with its screens blank on the disk, the window says so and can be closed' ($said -like "*Branchy's screens did not start*Branchy Setup*branchy.log*" -and $said -like '*Close*') $said
    $log = if (Test-Path "$data\branchy.log") { Get-Content "$data\branchy.log" -Raw } else { '' }
    Check 'and its log names the error of the page' ($log -like '*Page: *SyntaxError*' -and $log -like '*The screens did not start.*') ($log -split "`n" | Select-Object -Last 4 | Out-String)
    Stop-Copy
    Start-Sleep -Seconds 2
    Check 'installing over the damaged version works' ((Install) -eq 0)
    Check 'and makes the blank file whole again' ((Get-FileHash $screens.FullName).Hash -eq $whole)
} catch {
    Check 'the check ran to its end' $false $_.Exception.Message
} finally {
    # A check failed: what the copy wrote down itself and which of its programs still run say why.
    # (A program nobody has seen yet can be held or ended by the antivirus the first time it runs.)
    if ($script:failed) {
        $log = Join-Path $data 'branchy.log'
        if (Test-Path $log) { Write-Output "`nThe copy's own log:"; Get-Content $log -Tail 30 | ForEach-Object { Write-Output "  $_" } }
        else { Write-Output "`nThe copy wrote no log." }
        Write-Output 'Its programs still running:'
        Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($sandbox, [StringComparison]::OrdinalIgnoreCase) } |
            ForEach-Object { Write-Output ("  " + $_.ProcessId + " " + $_.ExecutablePath.Substring($sandbox.Length) + ", started " + $_.CreationDate.ToString('HH:mm:ss')) }
    }
    Get-Process 'Branchy Setup' -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $Setup } | Stop-Process -Force -Confirm:$false
    Stop-Copy
    $env:BRANCHY_DATA_FOLDER = $null
    $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = $null
    Start-Sleep -Seconds 2
    Remove-Item $sandbox -Recurse -Force -ErrorAction SilentlyContinue
    if (Test-Path $sandbox) { Write-Output "Left behind: $sandbox" }
}
Write-Output "`n$script:passed passed, $script:failed failed"
exit $(if ($script:failed) { 1 } else { 0 })
