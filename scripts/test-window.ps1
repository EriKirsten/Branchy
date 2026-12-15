# Tries a test copy of the Branchy window and says what works (see test-window.mjs for what it tries).
#
# The copy is built from this project folder into %LOCALAPPDATA%\BranchyNext-test\window and keeps its
# own data there: the installed Branchy, its window and the owner's data are never touched. It is a
# Branchy Dev, so the agent it talks to is the made-up one and nothing costs anything. A window opens
# on the screen for about a minute and Windows shows one test notice.
#
#   -SkipBuild   use the copy built last time (only when the source has not changed)
param(
    [string]$Repo = (Split-Path -Parent $PSScriptRoot),
    [string]$Distro = 'Ubuntu',
    [int]$Port = 9333,
    [switch]$SkipBuild
)
$ErrorActionPreference = 'Stop'

$linux = ($Repo -replace '^\\\\wsl(\.localhost|\$)\\[^\\]+', '') -replace '\\', '/'
if (-not $linux.StartsWith('/')) { throw "Expected the project inside WSL, got $Repo" }
$sandbox = Join-Path $env:LOCALAPPDATA 'BranchyNext-test\window'
$target = Join-Path $sandbox 'versions\check'
$exe = Join-Path $target 'Branchy.exe'

function Stop-Copy {
    # The service of the copy goes on after its window closes, as Branchy's does; here it must end too.
    Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($sandbox, [StringComparison]::OrdinalIgnoreCase) } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -Confirm:$false -ErrorAction SilentlyContinue }
    # The browser of a window that was ended goes on for a while and holds the copy's data: a check
    # started right after another could not clear its folder (13 December 2026). Only the copy's own.
    Get-CimInstance Win32_Process -Filter "Name = 'msedgewebview2.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($sandbox, [StringComparison]::OrdinalIgnoreCase) -ge 0 } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -Confirm:$false -ErrorAction SilentlyContinue }
}

Stop-Copy
if (-not ($SkipBuild -and (Test-Path $exe))) {
    # A file can stay held for a moment after its program ended.
    for ($try = 0; (Test-Path $sandbox) -and $try -lt 20; $try++) {
        try { Remove-Item $sandbox -Recurse -Force -ErrorAction Stop } catch { if ($try -eq 19) { throw }; Start-Sleep -Milliseconds 500 }
    }
    New-Item -ItemType Directory -Force $sandbox | Out-Null
    Write-Host 'Building a test copy'
    # The build tools write notes to the error stream; only their exit codes decide.
    $ErrorActionPreference = 'Continue'
    wsl.exe -d $Distro --cd $linux -- bash -lic 'npm install --no-audit --no-fund --silent && npm run build' | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'The screens did not build.' }
    dotnet publish (Join-Path $Repo 'desktop\Branchy.Desktop\Branchy.Desktop.csproj') -c Release -o $target --nologo -v q | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'The window did not build.' }
    dotnet publish (Join-Path $Repo 'service\Branchy.Server\Branchy.Server.csproj') -c Release -o (Join-Path $target 'server') --nologo -v q | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'The service program did not build.' }
    $ErrorActionPreference = 'Stop'
    Copy-Item (Join-Path $Repo 'dist') (Join-Path $target 'ui') -Recurse
}
# The same program once more as another version, named as the one to start next: what a version
# is that was put in place while Branchy ran. (One that current.txt does not name is tidied away.)
$other = Join-Path $sandbox 'versions\other'
if (-not (Test-Path (Join-Path $other 'Branchy.exe'))) { Copy-Item $target $other -Recurse }
Set-Content (Join-Path $sandbox 'current.txt') 'other' -Encoding ascii

# A fresh start every time: no account, no conversations, no saved window data.
$data = Join-Path $sandbox 'data'
if (Test-Path $data) { Remove-Item $data -Recurse -Force }
@{ name = 'Branchy Dev'; dev = $true } | ConvertTo-Json | Set-Content (Join-Path $sandbox 'flavor.json') -Encoding ascii
$files = Join-Path $sandbox 'files'
New-Item -ItemType Directory -Force $files | Out-Null
Set-Content (Join-Path $files 'opened.txt') "Opened with Branchy`nsecond line" -Encoding ascii
Copy-Item (Join-Path $Repo 'public\branchy-icon.png') (Join-Path $files 'picture.png') -Force

$env:BRANCHY_DATA_FOLDER = $data
# What the copy downloads lands in its own folder, not among his downloads.
$downloads = Join-Path $sandbox 'downloads'
if (Test-Path $downloads) { Remove-Item $downloads -Recurse -Force }
$env:BRANCHY_DOWNLOADS = $downloads
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=$Port"
# Twice in the same moment: one Branchy comes of it (the check counts them).
Start-Process $exe -WorkingDirectory $target -WindowStyle Normal | Out-Null
Start-Process $exe -WorkingDirectory $target -WindowStyle Normal | Out-Null
try {
    node (Join-Path $PSScriptRoot 'test-window.mjs') $Port $exe $data (Join-Path $files 'opened.txt') (Join-Path $files 'picture.png') $downloads (Join-Path $other 'Branchy.exe')
    $code = $LASTEXITCODE
} finally {
    Stop-Copy
    $env:BRANCHY_DATA_FOLDER = $null
    $env:BRANCHY_DOWNLOADS = $null
    $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = $null
}
exit $code
