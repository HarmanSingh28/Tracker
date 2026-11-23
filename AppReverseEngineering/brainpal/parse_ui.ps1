param([Parameter(Mandatory=$true)][string]$Path, [int]$Skip = 0)
$x = Get-Content $Path -Raw
$out = @()
foreach ($m in [regex]::Matches($x,'<node [^>]*>')) {
  $n = $m.Value
  $t=[regex]::Match($n,'text="([^"]*)"'); $d=[regex]::Match($n,'content-desc="([^"]*)"')
  $c=[regex]::Match($n,'clickable="([^"]*)"'); $k=[regex]::Match($n,'checkable="([^"]*)"')
  $ck=[regex]::Match($n,'checked="([^"]*)"'); $bd=[regex]::Match($n,'bounds="(\[[^\]]+\]\[[^\]]+\])"')
  $tv=if($t.Success){$t.Groups[1].Value}else{''}; $dv=if($d.Success){$d.Groups[1].Value}else{''}
  $cv=if($c.Success){$c.Groups[1].Value}else{''}; $kv=if($k.Success){$k.Groups[1].Value}else{''}
  $ckv=if($ck.Success){$ck.Groups[1].Value}else{''}; $bv=if($bd.Success){$bd.Groups[1].Value}else{''}
  if ($tv -or $dv -or $cv -eq 'true' -or $kv -eq 'true') {
    $out += "t='$tv' d='$dv' clk=$cv chk=$kv checked=$ckv $bv"
  }
}
$out | Select-Object -Skip $Skip