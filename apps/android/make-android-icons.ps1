# Writes the Android launcher icons and splash screens from public/icons (run scripts/make-icons.ps1 first).
# Run from apps/android:  powershell -ExecutionPolicy Bypass -File make-android-icons.ps1
Add-Type -AssemblyName System.Drawing
$here = $PSScriptRoot
$icons = Join-Path $here "..\..\public\icons"
$res = Join-Path $here "android\app\src\main\res"
$browser = @(
  "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
  "C:\Program Files\Microsoft\Edge\Application\msedge.exe",
  "C:\Program Files\Google\Chrome\Application\chrome.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
$tmp = Join-Path $env:TEMP "cod-android-icons"
New-Item -ItemType Directory -Force $tmp | Out-Null
Remove-Item "$tmp\*.png" -ErrorAction SilentlyContinue

$fg = "$tmp\foreground.png"
$uri = ([System.Uri](Resolve-Path (Join-Path $icons "icon-foreground.svg")).Path).AbsoluteUri
& $browser --headless=new --disable-gpu --hide-scrollbars --default-background-color=00000000 "--user-data-dir=$tmp\profile" --window-size=512,512 "--screenshot=$fg" $uri | Out-Null
$deadline = (Get-Date).AddSeconds(20); while (-not (Test-Path $fg) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 200 }

function New-Png([string]$src, [int]$w, [int]$h, [string]$out, [string]$bg = $null, [double]$fraction = 1, [bool]$circle = $false) {
  $img = [System.Drawing.Image]::FromFile($src)
  $bmp = New-Object System.Drawing.Bitmap $w, $h
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  if ($bg) { $g.Clear([System.Drawing.ColorTranslator]::FromHtml($bg)) }
  $size = [Math]::Min($w, $h) * $fraction
  $x = ($w - $size) / 2; $y = ($h - $size) / 2
  if ($circle) {
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $path.AddEllipse([single]$x, [single]$y, [single]$size, [single]$size)
    $g.SetClip($path)
  }
  $g.DrawImage($img, [single]$x, [single]$y, [single]$size, [single]$size)
  $bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose(); $img.Dispose()
}

$densities = @{ mdpi = 1; hdpi = 1.5; xhdpi = 2; xxhdpi = 3; xxxhdpi = 4 }
foreach ($d in $densities.Keys) {
  $s = $densities[$d]
  $dir = Join-Path $res "mipmap-$d"
  New-Png (Join-Path $icons "icon-512.png") ([int](48 * $s)) ([int](48 * $s)) (Join-Path $dir "ic_launcher.png")
  New-Png (Join-Path $icons "icon-maskable-512.png") ([int](48 * $s)) ([int](48 * $s)) (Join-Path $dir "ic_launcher_round.png") $null 1 $true
  New-Png $fg ([int](108 * $s)) ([int](108 * $s)) (Join-Path $dir "ic_launcher_foreground.png")
}

# Splash screens keep their existing sizes: navy background with the app icon in the middle.
Get-ChildItem $res -Recurse -Filter splash.png | ForEach-Object {
  $old = [System.Drawing.Image]::FromFile($_.FullName); $w = $old.Width; $h = $old.Height; $old.Dispose()
  New-Png (Join-Path $icons "icon-512.png") $w $h $_.FullName "#132544" 0.28
}
Write-Output "Android icons and splash screens updated"
