# One-time migration: split context.md's ever-growing session log.
# - Entries dated >= 2026-11-05 stay in context.md (rolling window).
# - Older entries move to Market Research/context-log.md (archive; also stored in Hindsight).
# - Two entries pasted inside section 0.2 (2026-11-09, 2026-11-01) are relocated:
#   the 11-09 entry back into section 9, the 11-01 entry into the archive.
# Run once from odyssey/:  powershell -File scripts\split-context.ps1
# ASCII ONLY in this file: Windows PowerShell 5.1 reads BOM-less .ps1 as ANSI.
$ErrorActionPreference = 'Stop'

$root     = Split-Path -Parent $PSScriptRoot
$ctxPath  = Join-Path $root 'Market Research\context.md'
$logPath  = Join-Path $root 'Market Research\context-log.md'
$utf8     = New-Object System.Text.UTF8Encoding($false)

$lines = [System.IO.File]::ReadAllLines($ctxPath)
$total = $lines.Count

# --- 1. Remove the entries mistakenly pasted inside 0.2 ---
$h09Top = $null
for ($i = 0; $i -lt $total; $i++) {
  if ($lines[$i] -match '^### 2026-11-09 - B series closed') { $h09Top = $i; break }
}
if (-not $h09Top) { throw 'top 2026-11-09 entry not found' }
# Entry runs until the "Working tree state" table row that closes the 0.2 table.
$h01Top = $null
$endTop = $null
for ($i = $h09Top; $i -lt $total; $i++) {
  if ($lines[$i] -match '^### 2026-11-01 - C2 ') { $h01Top = $i }
  if ($lines[$i] -match '^\|\s*Working tree state') { $endTop = $i; break }
}
if (-not $endTop -or -not $h01Top) { throw '0.2 paste boundaries not found' }

$top09 = $lines[$h09Top..($h01Top - 2)]           # 2026-11-09 entry (incl. heading)
$top01 = $lines[($h01Top)..($endTop - 2)]         # 2026-11-01 entry (incl. heading)

$keep = New-Object System.Collections.Generic.List[string]
for ($i = 0; $i -lt $h09Top; $i++) { $keep.Add($lines[$i]) }
for ($i = ($endTop - 1); $i -lt $total; $i++) { $keep.Add($lines[$i]) }
$work = $keep.ToArray()
$total = $work.Count

# --- 2. Split the session log (section 9) by entry date ---
$h9 = $null; $h10 = $null
for ($i = 0; $i -lt $total; $i++) {
  if ($work[$i] -match '^## 9\. SESSION LOG') { $h9 = $i }
  if ($work[$i] -match '^## .*10\.?\s+Git') { $h10 = $i; break }
}
if (-not $h9 -or -not $h10) { throw "section 9/10 not found ($h9, $h10)" }

$header   = $work[0..$h9]                        # everything up to and incl. the '## 9' heading
$tail     = $work[$h10..($total - 1)]            # section 10 + 11 onwards
$logBody  = $work[($h9 + 1)..($h10 - 1)]         # entries

# Entry boundaries: '### YYYY-MM-DD ...' or '**SESSION YYYY-MM-DD ...'
$starts = New-Object System.Collections.Generic.List[int]
for ($i = 0; $i -lt $logBody.Count; $i++) {
  if ($logBody[$i] -match '^(### \d{4}-\d{2}-\d{2}|\*\*SESSION \d{4}-\d{2}-\d{2})') { $starts.Add($i) }
}
$entries = New-Object System.Collections.Generic.List[object]
for ($k = 0; $k -lt $starts.Count; $k++) {
  $from = $starts[$k]
  $to   = if ($k -lt $starts.Count - 1) { $starts[$k + 1] - 1 } else { $logBody.Count - 1 }
  $head = $logBody[$from]
  $date = $head -replace '^.*?(\d{4}-\d{2}-\d{2}).*$', '$1'
  $entries.Add([pscustomobject]@{ date = $date; lines = $logBody[$from..$to] })
}

$cutoff = [datetime]'2026-11-05'
$recent = @($entries | Where-Object { [datetime]($_.date) -ge $cutoff })
$old    = @($entries | Where-Object { [datetime]($_.date) -lt  $cutoff })

# --- 3. Rebuild context.md: header + kept entries (newest first) + the relocated
#        2026-11-09 entry on top + tail ---
$newLog = New-Object System.Collections.Generic.List[string]
$newLog.Add('')
$newLog.Add('> **Rolling window: the newest entries live here.** Older entries are archived in')
$newLog.Add('> `context-log.md` (same folder) and stored in Hindsight memory -- recall them with')
$newLog.Add('> the REST API (docs/HINDSIGHT.md) instead of re-reading this file. Trim this window')
$newLog.Add('> whenever it passes ~8 entries; the archive absorbs everything older.')
$newLog.Add('')
$top09Clean = @($top09 | Where-Object { $_.Trim() -ne '' })
foreach ($l in $top09Clean) { $newLog.Add($l) }
$newLog.Add('')
foreach ($e in $recent) { foreach ($l in $e.lines) { $newLog.Add($l) } }

$out = New-Object System.Collections.Generic.List[string]
foreach ($l in $header) { $out.Add($l) }
foreach ($l in $newLog) { $out.Add($l) }
$out.Add('')
foreach ($l in $tail) { $out.Add($l) }
[System.IO.File]::WriteAllLines($ctxPath, $out, $utf8)

# --- 4. Write the archive ---
$preamble = @(
  '# CONTEXT-LOG.md -- archived session-log entries (odyssey)',
  '',
  '> **Archive of `Market Research/context.md` section 9**, split off 2026-11-09 to keep the',
  '> mandatory session read small. Entries below are dated ' + ($old | Select-Object -Last 1).date + ' to ' + ($old | Select-Object -First 1).date + '.',
  '> The durable facts among them are also stored in Hindsight memory (docs/HINDSIGHT.md);',
  '> prefer recall over re-reading this file. New entries never go here -- append them to',
  '> context.md section 9, and move the oldest ones HERE when the window overflows.',
  ''
)
$logOut = New-Object System.Collections.Generic.List[string]
foreach ($l in $preamble) { $logOut.Add($l) }
foreach ($e in $old) { foreach ($l in $e.lines) { $logOut.Add($l) } }
[System.IO.File]::WriteAllLines($logPath, $logOut, $utf8)

Write-Host ("context.md: kept {0} recent entries, archived {1}" -f $recent.Count, $old.Count)
Write-Host ("context.md now {0} lines (was {1}); context-log.md {2} lines" -f $out.Count, $lines.Count, $logOut.Count)
