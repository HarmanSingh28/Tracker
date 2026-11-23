# BrainPal capture helper - screenshot + UI hierarchy (retry-aware for Flutter)
param([Parameter(Mandatory=$true)][string]$Name, [int]$Tries = 8)
$root = 'C:\AppReverseEngineering\brainpal'
$dev  = 'emulator-5554'
$shot = Join-Path $root "screenshots\$Name.png"
$xml  = Join-Path $root "screenshots\$Name.xml"

adb -s $dev shell screencap -p /sdcard/bp_cap.png 2>$null | Out-Null
adb -s $dev pull /sdcard/bp_cap.png $shot 2>$null | Out-Null

$ok = $false
for ($i = 0; $i -lt $Tries; $i++) {
  $r = adb -s $dev shell uiautomator dump /sdcard/bp.xml 2>&1 | Out-String
  if ($r -match 'dumped to') { $ok = $true; break }
  Start-Sleep -Milliseconds 700
}
if ($ok) { adb -s $dev pull /sdcard/bp.xml $xml 2>$null | Out-Null }

$b = [System.IO.File]::ReadAllBytes($shot)
Write-Output "PNG : $Name.png $($b.Length) bytes"
if ($ok -and (Test-Path $xml)) {
  $x = Get-Content $xml -Raw
  Write-Output "XML : $Name.xml $($x.Length) chars (try $($i+1))"
  $fg = adb -s $dev shell "dumpsys window windows" 2>$null | Select-String "mCurrentFocus" | Select-Object -First 1
  Write-Output "FOREGROUND: $fg"
  Write-Output '--- controls ---'
  foreach ($m in [regex]::Matches($x,'<node [^>]*>')) {
    $n=$m.Value
    $t=[regex]::Match($n,'text="([^"]*)"'); $d=[regex]::Match($n,'content-desc="([^"]*)"')
    $id=[regex]::Match($n,'resource-id="([^"]*)"'); $c=[regex]::Match($n,'clickable="([^"]*)"')
    $k=[regex]::Match($n,'checkable="([^"]*)"'); $bd=[regex]::Match($n,'bounds="(\[[^\]]+\]\[[^\]]+\])"')
    $tv=if($t.Success){$t.Groups[1].Value}else{''}; $dv=if($d.Success){$d.Groups[1].Value}else{''}
    $iv=if($id.Success){$id.Groups[1].Value}else{''}; $cv=if($c.Success){$c.Groups[1].Value}else{''}
    $kv=if($k.Success){$k.Groups[1].Value}else{''}; $bv=if($bd.Success){$bd.Groups[1].Value}else{''}
    if($tv -or $dv -or $cv -eq 'true' -or $kv -eq 'true'){
      Write-Output ("t='{0}' d='{1}' id='{2}' clk={3} chk={4} {5}" -f $tv,$dv,$iv,$cv,$kv,$bv)
    }
  }
} else {
  Write-Output "XML : FAILED after $Tries tries (Flutter never idle) - use screenshot + dumpsys activity top"
}