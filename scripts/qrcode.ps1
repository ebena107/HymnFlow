# Minimal QR code maker for start-remote.ps1 (no install, no download).
#
# Covers only what a local address needs: byte mode, error correction level L,
# versions 1-5 (up to 106 characters), which are all a single error-correction block.
# Keep this file ASCII: Windows PowerShell 5.1 misreads other characters without a BOM.

# Returns the modules as an array of rows of booleans ($true = dark), or $null if the text is too long.
function New-QrMatrix([string]$Text) {
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($Text)
  $dataSizes = @(19, 34, 55, 80, 108)
  $eccSizes = @(7, 10, 15, 20, 26)
  $version = 0
  for ($v = 1; $v -le 5; $v++) { if ($bytes.Length -le $dataSizes[$v - 1] - 2) { $version = $v; break } }
  if (-not $version) { return $null }
  $dataLen = $dataSizes[$version - 1]
  $eccLen = $eccSizes[$version - 1]

  # -- data codewords: mode, length, bytes, terminator, padding --
  $bits = New-Object System.Collections.Generic.List[int]
  $add = { param($value, $count) for ($i = $count - 1; $i -ge 0; $i--) { $bits.Add(($value -shr $i) -band 1) } }
  & $add 4 4
  & $add $bytes.Length 8
  foreach ($b in $bytes) { & $add $b 8 }
  & $add 0 ([Math]::Min(4, $dataLen * 8 - $bits.Count))
  while ($bits.Count % 8) { $bits.Add(0) }
  $data = New-Object System.Collections.Generic.List[int]
  for ($i = 0; $i -lt $bits.Count; $i += 8) {
    $byte = 0
    for ($j = 0; $j -lt 8; $j++) { $byte = ($byte -shl 1) -bor $bits[$i + $j] }
    $data.Add($byte)
  }
  for ($pad = 0; $data.Count -lt $dataLen; $pad++) { $data.Add(@(236, 17)[$pad % 2]) }

  # -- Reed-Solomon error correction over GF(256), polynomial 0x11D --
  $multiply = {
    param($x, $y)
    $z = 0
    for ($i = 7; $i -ge 0; $i--) {
      $z = (($z -shl 1) -bxor (($z -shr 7) * 0x11D)) -band 0xFF
      if (($y -shr $i) -band 1) { $z = $z -bxor $x }
    }
    $z
  }
  $divisor = New-Object int[] $eccLen
  $divisor[$eccLen - 1] = 1
  $root = 1
  for ($i = 0; $i -lt $eccLen; $i++) {
    for ($j = 0; $j -lt $eccLen; $j++) {
      $divisor[$j] = & $multiply $divisor[$j] $root
      if ($j + 1 -lt $eccLen) { $divisor[$j] = $divisor[$j] -bxor $divisor[$j + 1] }
    }
    $root = & $multiply $root 2
  }
  $ecc = New-Object int[] $eccLen
  foreach ($byte in $data) {
    $factor = $byte -bxor $ecc[0]
    for ($j = 0; $j -lt $eccLen - 1; $j++) { $ecc[$j] = $ecc[$j + 1] }
    $ecc[$eccLen - 1] = 0
    for ($j = 0; $j -lt $eccLen; $j++) { $ecc[$j] = $ecc[$j] -bxor (& $multiply $divisor[$j] $factor) }
  }
  $codewords = @($data) + @($ecc)

  # -- fixed patterns ($used marks modules that data must not overwrite) --
  $size = 17 + 4 * $version
  $dark = New-Object 'bool[,]' $size, $size
  $used = New-Object 'bool[,]' $size, $size
  $set = { param($x, $y, $on) $dark[$y, $x] = [bool]$on; $used[$y, $x] = $true }

  for ($i = 0; $i -lt $size; $i++) { & $set 6 $i ($i % 2 -eq 0); & $set $i 6 ($i % 2 -eq 0) }
  foreach ($c in @(@(3, 3), @(($size - 4), 3), @(3, ($size - 4)))) {
    for ($dy = -4; $dy -le 4; $dy++) {
      for ($dx = -4; $dx -le 4; $dx++) {
        $x = $c[0] + $dx; $y = $c[1] + $dy
        if ($x -ge 0 -and $x -lt $size -and $y -ge 0 -and $y -lt $size) {
          $ring = [Math]::Max([Math]::Abs($dx), [Math]::Abs($dy))
          & $set $x $y ($ring -ne 2 -and $ring -ne 4)
        }
      }
    }
  }
  if ($version -ge 2) {
    $p = $size - 7
    for ($dy = -2; $dy -le 2; $dy++) {
      for ($dx = -2; $dx -le 2; $dx++) { & $set ($p + $dx) ($p + $dy) ([Math]::Max([Math]::Abs($dx), [Math]::Abs($dy)) -ne 1) }
    }
  }

  # -- format information: level L (01) with mask 0 --
  $format = 1 -shl 3
  $rem = $format
  for ($i = 0; $i -lt 10; $i++) { $rem = ($rem -shl 1) -bxor (($rem -shr 9) * 0x537) }
  $format = (($format -shl 10) -bor $rem) -bxor 0x5412
  $bit = { param($i) ($format -shr $i) -band 1 }
  for ($i = 0; $i -le 5; $i++) { & $set 8 $i (& $bit $i) }
  & $set 8 7 (& $bit 6)
  & $set 8 8 (& $bit 7)
  & $set 7 8 (& $bit 8)
  for ($i = 9; $i -lt 15; $i++) { & $set (14 - $i) 8 (& $bit $i) }
  for ($i = 0; $i -lt 8; $i++) { & $set ($size - 1 - $i) 8 (& $bit $i) }
  for ($i = 8; $i -lt 15; $i++) { & $set 8 ($size - 15 + $i) (& $bit $i) }
  & $set 8 ($size - 8) $true

  # -- data in the zig-zag order, mask 0 applied --
  $n = 0
  for ($right = $size - 1; $right -ge 1; $right -= 2) {
    if ($right -eq 6) { $right = 5 }
    for ($vert = 0; $vert -lt $size; $vert++) {
      for ($j = 0; $j -lt 2; $j++) {
        $x = $right - $j
        $upward = (($right + 1) -band 2) -eq 0
        $y = if ($upward) { $size - 1 - $vert } else { $vert }
        if (-not $used[$y, $x]) {
          $on = 0
          if ($n -lt $codewords.Count * 8) { $on = ($codewords[$n -shr 3] -shr (7 - ($n -band 7))) -band 1; $n++ }
          if ((($x + $y) % 2) -eq 0) { $on = $on -bxor 1 }
          $dark[$y, $x] = [bool]$on
        }
      }
    }
  }

  $rows = for ($y = 0; $y -lt $size; $y++) {
    $row = New-Object bool[] $size
    for ($x = 0; $x -lt $size; $x++) { $row[$x] = $dark[$y, $x] }
    , $row
  }
  return , @($rows)
}

# Prints a QR code in the console: two rows of modules per text line, black on white.
function Write-Qr([string]$Text) {
  $rows = New-QrMatrix $Text
  if (-not $rows) { return }
  $quiet = 3
  $size = $rows.Count
  $isDark = { param($x, $y) $x -ge 0 -and $y -ge 0 -and $x -lt $size -and $y -lt $size -and $rows[$y][$x] }
  $both = [char]0x2588; $top = [char]0x2580; $bottom = [char]0x2584
  for ($y = - $quiet; $y -lt $size + $quiet; $y += 2) {
    $line = New-Object System.Text.StringBuilder
    for ($x = - $quiet; $x -lt $size + $quiet; $x++) {
      $a = & $isDark $x $y
      $b = & $isDark $x ($y + 1)
      $ch = if ($a -and $b) { $both } elseif ($a) { $top } elseif ($b) { $bottom } else { ' ' }
      [void]$line.Append($ch)
    }
    Write-Host '   ' -NoNewline
    Write-Host $line.ToString() -ForegroundColor Black -BackgroundColor White
  }
}
