param(
  [Parameter(Mandatory=$true)][string]$Tool,
  [string]$ArgsJson = '{}',
  [Parameter(Mandatory=$true)][string]$Out
)
$ErrorActionPreference = 'Stop'
$sid = 'd9c4c40b-13e5-48d1-b9b5-190230aa34e8'
$body = @{
  jsonrpc = '2.0'
  id = 1000
  method = 'tools/call'
  params = @{ name = $Tool; arguments = ($ArgsJson | ConvertFrom-Json) }
} | ConvertTo-Json -Depth 12 -Compress
$r = Invoke-WebRequest -Uri 'http://127.0.0.1:8090/mcp' -Method Post `
  -Headers @{ 'Content-Type'='application/json'; 'Accept'='application/json, text/event-stream'; 'Mcp-Session-Id'=$sid } `
  -Body $body -TimeoutSec 300 -UseBasicParsing
$j = $r.Content | ConvertFrom-Json
if ($j.error) { throw ($j.error | ConvertTo-Json -Compress) }
$text = $j.result.content[0].text
[System.IO.File]::WriteAllText($Out, $text, [System.Text.Encoding]::UTF8)
"OK $Tool -> $Out ($($text.Length) chars)"
