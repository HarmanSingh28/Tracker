# BrainPal capture helper for the licensed physical phone (96261661)
param([Parameter(Mandatory=$true)][string]$Name)
$root='C:\AppReverseEngineering\brainpal'
$dev='96261661'
$shot=Join-Path $root "screenshots\$Name.png"
$xml=Join-Path $root "screenshots\$Name.xml"
cmd /c "adb -s $dev exec-out screencap -p > `"$shot`"" 2>$null
adb -s $dev shell uiautomator dump /sdcard/bp.xml 2>$null | Out-Null
adb -s $dev pull /sdcard/bp.xml $xml 2>$null | Out-Null
$b=[IO.File]::ReadAllBytes($shot)
"PNG : $Name.png $($b.Length) bytes magic $(($b[0..3]|%{$_.ToString('X2')}) -join ' ')"
if(Test-Path $xml){
  $x=Get-Content $xml -Raw
  "XML : $Name.xml $($x.Length) chars"
  "FOREGROUND: $(adb -s $dev shell 'dumpsys window | grep mCurrentFocus')"
  '--- controls ---'
  foreach($m in [regex]::Matches($x,'<node [^>]*>')){
    $n=$m.Value
    function A($k){$r=[regex]::Match($n,"$k=`"([^`"]*)`"");if($r.Success){$r.Groups[1].Value}else{''}}
    $t=A 'text'; $d=A 'content-desc'; $id=A 'resource-id'; $clk=A 'clickable'; $chk=A 'checkable'; $bnds=A 'bounds'
    if($t -or $d -or $clk -eq 'true' -or $chk -eq 'true'){
      "t='$t' d='$d' id='$id' clk=$clk chk=$chk $bnds"
    }
  }
}
