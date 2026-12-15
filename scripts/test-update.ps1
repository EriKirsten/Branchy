# Tries whether an installed Branchy takes a newer version by itself (see test-update.mjs for what
# it tries), without touching the installed Branchy: "Branchy Setup.exe" is installed into
# %LOCALAPPDATA%\BranchyNext-test\update, with data of its own, and that copy is given newer
# versions: first into its own folder, the way scripts\release.ps1 gives one out on this computer,
# then through a hub that runs alone, the way another computer gets one.
#
# The newer versions are the same program under another name and a later moment, signed with the
# maker's key: so this runs only on the maker's computer, after scripts\build-setup.ps1, and best
# after scripts\test-setup.ps1 (the antivirus has seen the programs then, and the copy's first
# start is a real one). A window opens on the screen for about two minutes.
#
# Not tried here: two real computers, and an open Branchy whose agents work while a newer version
# starts (the copy is Branchy, which has no made-up agent).
param(
    [string]$Repo = (Split-Path -Parent $PSScriptRoot),
    [string]$Setup = (Join-Path $env:USERPROFILE 'Downloads\Branchy Setup.exe'),
    [int]$Port = 9337
)
$ErrorActionPreference = 'Stop'
$built = Join-Path $env:LOCALAPPDATA 'BranchyNext-pack\release'
$key = Join-Path $env:LOCALAPPDATA 'BranchyNext-key\release.pem'
if (-not (Test-Path $Setup)) { throw "There is no $Setup. Build it with scripts\build-setup.ps1." }
if (-not (Test-Path $key)) { throw "The maker's key is not on this computer ($key): no newer version can be made for the check." }
if (-not ((Test-Path "$built\release.json") -and (Test-Path "$built\payload.zip"))) { throw "There is no release in $built. Build it with scripts\build-setup.ps1." }

$sandbox = Join-Path $env:LOCALAPPDATA 'BranchyNext-test\update'
$root = Join-Path $sandbox 'root'
$data = Join-Path $sandbox 'data'
function Stop-Copy {
    # The copy's programs, the browser parts of its window, and the hub that was started for the check.
    Get-CimInstance Win32_Process | Where-Object {
        ($_.ExecutablePath -and $_.ExecutablePath.StartsWith($sandbox, [StringComparison]::OrdinalIgnoreCase)) -or
        ($_.Name -in 'msedgewebview2.exe', 'dotnet.exe' -and $_.CommandLine -and $_.CommandLine.Contains($sandbox))
    } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -Confirm:$false -ErrorAction SilentlyContinue }
}
function Tool {
    # The build tools write notes to the error stream; only their exit codes decide.
    $ErrorActionPreference = 'Continue'
    dotnet (Join-Path $sandbox 'tool\BranchyRelease.dll') @args | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "The maker's tool did not do: $args" }
}

Stop-Copy
if (Test-Path $sandbox) { Remove-Item $sandbox -Recurse -Force }
New-Item -ItemType Directory -Force $sandbox | Out-Null
$code = 1
try {
    Write-Host 'Preparing: the tool, a hub for the check, the copy, two newer versions'
    $ErrorActionPreference = 'Continue'
    dotnet build (Join-Path $Repo 'desktop\Branchy.Release\Branchy.Release.csproj') -c Release -o (Join-Path $sandbox 'tool') --nologo -v q | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "The maker's tool did not build." }
    # The hub runs inside dotnet.exe, as in the hub's own check: no freshly built program is started for it.
    dotnet publish (Join-Path $Repo 'service\Branchy.Server\Branchy.Server.csproj') -c Release -o (Join-Path $sandbox 'program') --nologo -v q | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'The service program did not build.' }
    $ErrorActionPreference = 'Stop'

    $run = Start-Process $Setup -ArgumentList '--quiet', '--root', "`"$root`"" -PassThru -Wait -WindowStyle Hidden
    if ($run.ExitCode -ne 0) { throw 'The setup program did not install the copy.' }
    $a = (Get-Content "$root\current.txt" -Raw).Trim()
    $note = Get-Content "$built\release.json" -Raw | ConvertFrom-Json
    if ($note.version -ne $a) { throw "The setup program carries version $a, the release in $built is $($note.version). Build both again with scripts\build-setup.ps1." }
    $made = [long](Get-Content "$root\versions\$a\built.json" -Raw | ConvertFrom-Json).made
    if ($made -le 0) { throw 'The installed copy does not say when it was made.' }

    # Two newer versions: the same program under another name, each made a second later.
    $name = -join ((1..7) | ForEach-Object { '{0:x}' -f (Get-Random -Maximum 16) })
    $b = "check$name" + 'b'
    $c = "check$name" + 'c'
    Tool again $key "$built\payload.zip" $b ($made + 1) (Join-Path $sandbox 'b')
    Tool again $key "$built\payload.zip" $c ($made + 2) (Join-Path $sandbox 'c')
    # A note for the first of them that somebody else signed.
    Tool key (Join-Path $sandbox 'other.pem') (Join-Path $sandbox 'other.txt')
    Tool sign (Join-Path $sandbox 'other.pem') (Join-Path $sandbox 'b\payload.zip') $b ($made + 1) (Join-Path $sandbox 'unsigned.json')
    # And its package with one byte changed on the way.
    Copy-Item (Join-Path $sandbox 'b\payload.zip') (Join-Path $sandbox 'broken.zip')
    $file = [IO.File]::Open((Join-Path $sandbox 'broken.zip'), 'Open', 'ReadWrite')
    try {
        $file.Position = [long]($file.Length / 2)
        $byte = $file.ReadByte()
        $file.Position = [long]($file.Length / 2)
        $file.WriteByte(($byte + 1) % 256)
    } finally { $file.Dispose() }

    $env:BRANCHY_DATA_FOLDER = $data
    $env:BRANCHY_DOWNLOADS = Join-Path $sandbox 'downloads'
    # No sound: the copy has nobody to tell.
    $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=$Port --mute-audio"
    node (Join-Path $PSScriptRoot 'test-update.mjs') $Port $sandbox $a $b $c
    $code = $LASTEXITCODE
} catch {
    Write-Output "FAIL the check ran to its end $($_.Exception.Message)"
    Write-Output "`n0 passed, 1 failed"
} finally {
    Stop-Copy
    $env:BRANCHY_DATA_FOLDER = $null
    $env:BRANCHY_DOWNLOADS = $null
    $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = $null
    Start-Sleep -Seconds 2
    Remove-Item $sandbox -Recurse -Force -ErrorAction SilentlyContinue
    if (Test-Path $sandbox) { Write-Output "Left behind: $sandbox" }
}
exit $code
