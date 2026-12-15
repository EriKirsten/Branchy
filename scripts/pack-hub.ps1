# Packs the hub alone for another machine (a notebook, a server): one folder that needs nothing installed
# there, and for Windows a zip of it with a file to double-click. Nothing of this computer's Branchy
# goes in: no account, no data, no sign-in.
#
#   scripts\pack-hub.ps1                       Windows: "Branchy hub.zip" in Downloads
#   scripts\pack-hub.ps1 -Runtime linux-x64    Linux: a folder, named at the end
param(
    [string]$Repo = (Split-Path -Parent $PSScriptRoot),
    [ValidateSet('win-x64', 'linux-x64')][string]$Runtime = 'win-x64',
    [string]$Out = (Join-Path $env:USERPROFILE 'Downloads')
)
$ErrorActionPreference = 'Stop'
$name = if ($Runtime -eq 'win-x64') { 'Branchy hub' } else { 'branchy-hub' }
$staging = Join-Path $env:LOCALAPPDATA "BranchyNext-pack\$Runtime"
$folder = Join-Path $staging $name
if (Test-Path $staging) { Remove-Item $staging -Recurse -Force }
New-Item -ItemType Directory -Force $folder | Out-Null

$ErrorActionPreference = 'Continue'
dotnet publish (Join-Path $Repo 'service\Branchy.Server\Branchy.Server.csproj') -c Release -r $Runtime --self-contained true -p:DebugType=none -o (Join-Path $folder 'program') --nologo -v q | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'The hub did not build.' }
$ErrorActionPreference = 'Stop'

if ($Runtime -eq 'win-x64') {
    $start = @(
        '@echo off',
        'title Branchy hub',
        'echo Leave this window open: the hub runs as long as it is open.',
        'echo.',
        '"%~dp0program\Branchy.Server.exe" --hub',
        'echo.',
        'echo The hub has stopped.',
        'pause'
    )
    Set-Content (Join-Path $folder 'Start Branchy hub.cmd') -Value $start -Encoding ascii
    $zip = Join-Path $Out "$name.zip"
    if (Test-Path $zip) { Remove-Item $zip -Force }
    Compress-Archive -Path $folder -DestinationPath $zip
    $size = [math]::Round((Get-Item $zip).Length / 1MB)
    Write-Output "Packed: $zip ($size MB)"
} else {
    [IO.File]::WriteAllText((Join-Path $folder 'start-hub.sh'), "#!/bin/sh`nexec `"`$(dirname `"`$0`")/program/Branchy.Server`" --hub `"`$@`"`n")
    Write-Output "Packed: $folder (on Linux: chmod +x start-hub.sh program/Branchy.Server, then ./start-hub.sh)"
}
