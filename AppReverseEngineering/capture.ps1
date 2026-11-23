# capture.ps1 - capture screenshot + UI hierarchy for one screen
# usage: .\capture.ps1 <name>
param([Parameter(Mandatory=$true)][string]$Name)

$root = 'C:\AppReverseEngineering'
$shot = Join-Path $root "screenshots\$Name.png"
$xml  = Join-Path $root "screenshots\$Name.xml"

# binary-safe capture (cmd redirect avoids PowerShell UTF-16 mangling)
cmd /c "adb -s emulator-5554 exec-out screencap -p > `"$shot`"" 2>$null

# ui hierarchy
adb -s emulator-5554 shell uiautomator dump /sdcard/d.xml 2>$null | Out-Null
adb -s emulator-5554 pull /sdcard/d.xml $xml 2>$null | Out-Null

$png = Get-Item $shot
Write-Output "PNG : $($png.Name)  $($png.Length) bytes"

if (Test-Path $xml) {
    $x = Get-Content $xml -Raw
    Write-Output "XML : $(Split-Path $xml -Leaf)  $($x.Length) chars"

    Write-Output "`n--- FOREGROUND ---"
    adb -s emulator-5554 shell "dumpsys window | grep -E 'mCurrentFocus'"

    Write-Output "--- TEXT / DESC / ID NODES ---"
    $idx = 0
    foreach ($m in [regex]::Matches($x, '<node [^>]*>')) {
        $n = $m.Value
        function A($k) { $r = [regex]::Match($n, "$k=`"([^`"]*)`""); if ($r.Success) { $r.Groups[1].Value } else { '' } }
        $t = A 'text'; $d = A 'content-desc'; $id = A 'resource-id'; $cls = A 'class'
        $b = A 'bounds'; $clk = A 'clickable'; $chk = A 'checkable'; $scr = A 'scrollable'
        if ($t -or $d -or $id) {
            $short = $cls -replace '^android\.widget\.','' -replace '^android\.view\.',''
            Write-Output ("[{0,2}] {1,-22} text='{2}' desc='{3}' id='{4}' click={5} chk={6} scroll={7} {8}" -f $idx,$short,$t,$d,$id,$clk,$chk,$scr,$b)
        }
        $idx++
    }
    Write-Output "`n--- TOTAL NODES: $idx ---"
}
