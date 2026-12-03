# Renders the PNG app icons from public/icons/icon.svg and icon-maskable.svg with headless Edge (or Chrome).
# Run from the repo root:  powershell -ExecutionPolicy Bypass -File scripts/make-icons.ps1
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$icons = Join-Path $root "public\icons"
$browser = @(
  "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
  "C:\Program Files\Microsoft\Edge\Application\msedge.exe",
  "C:\Program Files\Google\Chrome\Application\chrome.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { throw "Edge or Chrome is required to render the icons." }
$tmp = Join-Path $env:TEMP "cod-icons"
New-Item -ItemType Directory -Force $tmp | Out-Null

function Render-Svg([string]$svg, [string]$png) {
  $uri = ([System.Uri](Join-Path $icons $svg)).AbsoluteUri
  & $browser --headless=new --disable-gpu --hide-scrollbars --default-background-color=00000000 `
    "--user-data-dir=$tmp\profile" --window-size=512,512 "--screenshot=$png" $uri | Out-Null
  $deadline = (Get-Date).AddSeconds(20)
  while (-not (Test-Path $png) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 200 }
  if (-not (Test-Path $png)) { throw "Could not render $svg" }
}

function Save-Resized([string]$source, [int]$size, [string]$name) {
  $img = [System.Drawing.Image]::FromFile($source)
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.DrawImage($img, 0, 0, $size, $size)
  $bmp.Save((Join-Path $icons $name), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose(); $img.Dispose()
}

Remove-Item "$tmp\*.png" -ErrorAction SilentlyContinue
Render-Svg "icon.svg" "$tmp\icon.png"
Render-Svg "icon-maskable.svg" "$tmp\maskable.png"
Save-Resized "$tmp\icon.png" 512 "icon-512.png"
Save-Resized "$tmp\icon.png" 192 "icon-192.png"
Save-Resized "$tmp\maskable.png" 512 "icon-maskable-512.png"
Save-Resized "$tmp\maskable.png" 180 "apple-touch-icon.png"
Write-Output "Icons written to public/icons"
