# A report of the hub on this computer, for its owner: who has an account, the groups and who is what
# in them, the tasks, how much was written. It reads a copy of the hub's database (inside WSL, where
# Python is) and opens one page in the browser. The hub is not touched and may run meanwhile. The
# report holds people's e-mail addresses: it is written beside Branchy's data, not into Downloads,
# and belongs in no message.
#
#   scripts\hub-report.ps1                 the hub of his Branchy
#   scripts\hub-report.ps1 -Data <folder>  the --data folder of a hub alone, or another Branchy's data\hub
#   scripts\hub-report.ps1 -NoOpen         write the report and do not open it
param([string]$Data = (Join-Path $env:LOCALAPPDATA 'BranchyNext\data\hub'), [switch]$NoOpen)
$ErrorActionPreference = 'Stop'
if (-not (Test-Path (Join-Path $Data 'hub.db'))) { throw "No hub.db in $Data" }
$Data = (Resolve-Path $Data).Path
if ($Data -notmatch '^[A-Za-z]:\\') { throw 'The folder has to be on a drive of this computer.' }
$linux = '/mnt/' + $Data.Substring(0, 1).ToLower() + ($Data.Substring(2) -replace '\\', '/')
$script = Get-Content -Raw (Join-Path $PSScriptRoot 'hub-report.py')
$page = $script | wsl.exe -d Ubuntu -- python3 -I - $linux
if ($LASTEXITCODE -ne 0 -or -not $page) { throw 'The report could not be written.' }
$to = Join-Path $env:LOCALAPPDATA 'BranchyNext-report'
New-Item -ItemType Directory -Force $to | Out-Null
$report = Join-Path $to 'hub-report.html'
Set-Content -Path $report -Value $page -Encoding ascii
Write-Host "Report: $report"
if (-not $NoOpen) { Start-Process $report }
