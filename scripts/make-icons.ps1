# Generates PWA icons from public/brand-logo.jfif (crops the box mark, white background).
# Run from the repo root:  powershell -ExecutionPolicy Bypass -File scripts/make-icons.ps1
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$src = [System.Drawing.Image]::FromFile((Join-Path $root "public\brand-logo.jfif"))
$outDir = Join-Path $root "public\icons"
New-Item -ItemType Directory -Force $outDir | Out-Null

# Square crop around the box mark (source is 1408x768).
$crop = New-Object System.Drawing.Rectangle 520, 150, 350, 290
function Save-Icon([int]$size, [double]$padding, [string]$name) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.Clear([System.Drawing.Color]::White)
  $inner = $size * (1 - 2 * $padding)
  $scale = [Math]::Min($inner / $crop.Width, $inner / $crop.Height)
  $w = $crop.Width * $scale; $h = $crop.Height * $scale
  $dest = New-Object System.Drawing.RectangleF (($size - $w) / 2), (($size - $h) / 2), $w, $h
  $g.DrawImage($src, $dest, $crop, [System.Drawing.GraphicsUnit]::Pixel)
  $bmp.Save((Join-Path $outDir $name), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}
Save-Icon 192 0.06 "icon-192.png"
Save-Icon 512 0.06 "icon-512.png"
Save-Icon 512 0.18 "icon-maskable-512.png"
Save-Icon 180 0.08 "apple-touch-icon.png"
$src.Dispose()
