# Checks the Branchy service: it refuses strangers and bad input, and a terminal really works.
# Start the service first:  dotnet run --project service\Branchy.Server
$ErrorActionPreference = 'Stop'
$base = 'http://127.0.0.1:5311'
"health: " + (Invoke-RestMethod "$base/api/health" | ConvertTo-Json -Compress)

# A request from a page the service was not told about must be refused.
try { Invoke-WebRequest "$base/api/terminals" -Headers @{ Origin = 'https://evil.example' } -UseBasicParsing | Out-Null; "foreign origin: ALLOWED (wrong)" }
catch { "foreign origin: refused with " + [int]$_.Exception.Response.StatusCode }

# A folder that tries to climb out or carries shell characters must be refused.
foreach ($bad in '~/../etc', '~/x; rm -rf ~', '$(id)') {
  try { Invoke-RestMethod "$base/api/terminals" -Method Post -ContentType 'application/json' -Body (@{ run = 'shell'; folder = $bad; columns = 80; rows = 24 } | ConvertTo-Json) | Out-Null; "bad folder '$bad': ALLOWED (wrong)" }
  catch { "bad folder '$bad': refused with " + [int]$_.Exception.Response.StatusCode }
}
try { Invoke-RestMethod "$base/api/terminals" -Method Post -ContentType 'application/json' -Body (@{ run = 'rm'; folder = '~'; columns = 80; rows = 24 } | ConvertTo-Json) | Out-Null; "unknown program: ALLOWED (wrong)" }
catch { "unknown program: refused with " + [int]$_.Exception.Response.StatusCode }

$body = @{ run = 'shell'; folder = '~/.branchy/selftest/chats/terminal-check'; tag = 'check'; columns = 100; rows = 30 } | ConvertTo-Json
$t = Invoke-RestMethod "$base/api/terminals" -Method Post -ContentType 'application/json' -Body $body
"started: " + ($t | ConvertTo-Json -Compress)

$ws = New-Object System.Net.WebSockets.ClientWebSocket
$ct = [Threading.CancellationToken]::None
$ws.ConnectAsync([Uri]"ws://127.0.0.1:5311/api/terminals/$($t.id)/io", $ct).Wait()
function Send($o) { $bytes = [Text.Encoding]::UTF8.GetBytes(($o | ConvertTo-Json -Compress)); $ws.SendAsync([ArraySegment[byte]]$bytes, 'Text', $true, $ct).Wait() }
$out = New-Object System.Text.StringBuilder
function Drain($ms) {
  $deadline = (Get-Date).AddMilliseconds($ms)
  $buf = New-Object byte[] 16384
  while ((Get-Date) -lt $deadline) {
    $cts = New-Object Threading.CancellationTokenSource 400
    try { $r = $ws.ReceiveAsync([ArraySegment[byte]]$buf, $cts.Token).GetAwaiter().GetResult(); [void]$out.Append([Text.Encoding]::UTF8.GetString($buf, 0, $r.Count)) } catch { if ($ws.State -ne 'Open') { break } }
  }
}
Start-Sleep -Milliseconds 2500
Send @{ type = 'resize'; columns = 120; rows = 40 }
Send @{ type = 'input'; data = "echo branchy-`$((6*7)) && pwd && tput cols`r" }
Start-Sleep -Milliseconds 2500
# A second viewer joining late must receive what was printed before it connected.
$ws2 = New-Object System.Net.WebSockets.ClientWebSocket
$ws2.ConnectAsync([Uri]"ws://127.0.0.1:5311/api/terminals/$($t.id)/io", $ct).Wait()
$buf2 = New-Object byte[] 262144
$r2 = $ws2.ReceiveAsync([ArraySegment[byte]]$buf2, $ct).GetAwaiter().GetResult()
$history = [Text.Encoding]::UTF8.GetString($buf2, 0, $r2.Count)
$plain = [regex]::Replace($history, "`e\[[0-9;?]*[A-Za-z]|`e\][^`a]*`a", '')
"--- what the late viewer received (control codes removed) ---"
($plain -split "`r?`n" | Where-Object { $_.Trim() } | Select-Object -Last 8) -join "`n"
"--- checks ---"
"printed branchy-42: " + $plain.Contains('branchy-42')
"folder is the conversation folder: " + $plain.Contains('/.branchy/selftest/chats/terminal-check')
"resize reached the shell (120 columns): " + ($plain -match '(?m)^120')
"list: " + ((Invoke-RestMethod "$base/api/terminals") | ConvertTo-Json -Compress)
Invoke-RestMethod "$base/api/terminals/$($t.id)" -Method Delete | Out-Null
"terminals left after closing: " + (Invoke-WebRequest "$base/api/terminals" -UseBasicParsing).Content

wsl.exe -d Ubuntu -- bash -lc 'rm -r ~/.branchy/selftest' | Out-Null


