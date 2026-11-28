# HymnFlow phone remote + stage view server (Windows, no install needed).
#
# Serves ONLY the read-only pages in remote/, stage/ and i18n/ on your local network,
# so a phone or a stage monitor can open them. It never serves your hymns, backups
# or any other file. Close this window to stop it.
#
#   Right-click > Run with PowerShell, or double-click start-remote.bat
#   Optional: -Port 8765
param([int]$Port = 8765)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
# Works from the repo (public\remote) and from the release zip (remote beside scripts).
$base = if (Test-Path (Join-Path $root 'public\remote')) { Join-Path $root 'public' } else { $root }
$allowed = @('remote', 'stage', 'i18n')
$types = @{ '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8'; '.json' = 'application/json; charset=utf-8' }

$listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Any, $Port)
try { $listener.Start() } catch { Write-Host "Port $Port is busy. Try: start-remote.ps1 -Port 8780" -ForegroundColor Red; exit 1 }

# Adapters with a gateway (real Wi-Fi / Ethernet) come before virtual ones, so the QR code uses a reachable address.
$ips = @([System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() |
  Where-Object { $_.OperationalStatus -eq 'Up' -and $_.NetworkInterfaceType -ne 'Loopback' } |
  ForEach-Object {
    $props = $_.GetIPProperties()
    $routed = @($props.GatewayAddresses | Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' -and "$($_.Address)" -ne '0.0.0.0' }).Count -gt 0
    $props.UnicastAddresses | Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' } |
      ForEach-Object { [pscustomobject]@{ Ip = $_.Address.IPAddressToString; Routed = $routed } }
  } |
  Where-Object { $_.Ip -notlike '169.254.*' })
$ips = @(@($ips | Where-Object Routed) + @($ips | Where-Object { -not $_.Routed }) | ForEach-Object { $_.Ip })

Write-Host ''
Write-Host 'HymnFlow remote is running. On your phone (same Wi-Fi) open:' -ForegroundColor Green
foreach ($ip in $ips) {
  Write-Host "   Phone remote : http://${ip}:$Port/remote/"
  Write-Host "   Stage view   : http://${ip}:$Port/stage/"
}
$qr = Join-Path $PSScriptRoot 'qrcode.ps1'
if ($ips.Count -and (Test-Path $qr)) {
  try {
    . $qr
    Write-Host ''
    Write-Host "Or scan this with the phone camera to open the remote (http://$($ips[0]):$Port/remote/):"
    Write-Host ''
    Write-Qr "http://$($ips[0]):$Port/remote/"
  } catch { Write-Host '(Could not draw the QR code; type the address above instead.)' }
}
Write-Host ''
Write-Host 'Then enter the OBS WebSocket password (OBS > Tools > WebSocket Server Settings).'
Write-Host "Phone cannot load the page? Windows Firewall may be blocking ports $Port and 4455, even if it never asked."
Write-Host 'See TROUBLESHOOTING.md > "Let the phone through Windows Firewall".'
Write-Host 'Close this window to stop.'

function Send-Reply($stream, [int]$code, [string]$status, [string]$type, [byte[]]$body) {
  $head = "HTTP/1.1 $code $status`r`nContent-Type: $type`r`nContent-Length: $($body.Length)`r`nCache-Control: no-cache`r`nX-Content-Type-Options: nosniff`r`nConnection: close`r`n`r`n"
  $h = [System.Text.Encoding]::ASCII.GetBytes($head)
  $stream.Write($h, 0, $h.Length)
  if ($body.Length) { $stream.Write($body, 0, $body.Length) }
}

while ($true) {
  $client = $listener.AcceptTcpClient()
  try {
    $client.ReceiveTimeout = 3000
    $stream = $client.GetStream()
    $buf = New-Object byte[] 8192
    $n = $stream.Read($buf, 0, $buf.Length)
    $line = ([System.Text.Encoding]::ASCII.GetString($buf, 0, $n) -split "`r?`n")[0]
    $m = [regex]::Match($line, '^GET (\S+) HTTP/1\.[01]$')
    if (-not $m.Success) { Send-Reply $stream 405 'Method Not Allowed' 'text/plain' ([System.Text.Encoding]::UTF8.GetBytes('GET only')); continue }
    $path = [uri]::UnescapeDataString(($m.Groups[1].Value -split '\?')[0])
    if ($path -eq '/') { $path = '/remote/' }
    if ($path.EndsWith('/')) { $path += 'index.html' }
    $parts = $path.TrimStart('/') -split '/'
    $ok = $parts.Count -ge 2 -and ($allowed -contains $parts[0]) -and -not ($parts -contains '..') -and -not ($path -match '[\\:]')
    $file = if ($ok) { Join-Path $base ($parts -join '\') } else { $null }
    if ($file -and (Test-Path $file -PathType Leaf)) {
      $type = $types[[System.IO.Path]::GetExtension($file).ToLower()]
      if (-not $type) { $type = 'application/octet-stream' }
      Send-Reply $stream 200 'OK' $type ([System.IO.File]::ReadAllBytes($file))
    } else {
      Send-Reply $stream 404 'Not Found' 'text/plain' ([System.Text.Encoding]::UTF8.GetBytes('Not found'))
    }
  } catch { } finally { $client.Close() }
}
