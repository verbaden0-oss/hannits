# Генерация иконок приложения (public/icons/*.png) — задача 58, находка аудита B02.
# Запуск из корня проекта:  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\make-icons.ps1
# Рисует то же, что public/icons/icon.svg: три концентрических кольца на тёмном фоне,
# полный квадрат без скруглений (iOS/Android скругляют сами), всё в безопасной зоне 80 % (maskable).
param([string]$OutDir = (Join-Path $PSScriptRoot '..\public\icons'))
Add-Type -AssemblyName System.Drawing

function New-Icon([int]$S, [string]$Path) {
  $bmp = New-Object System.Drawing.Bitmap $S, $S
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

  $rect = New-Object System.Drawing.Rectangle 0, 0, $S, $S
  $bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, ([System.Drawing.Color]::FromArgb(255, 28, 28, 30)), ([System.Drawing.Color]::FromArgb(255, 0, 0, 0)), 90
  $g.FillRectangle($bg, $rect)

  $stroke = 0.062 * $S
  $gap = 0.016 * $S
  $outer = 0.31 * $S   # радиус по середине линии внешнего кольца; край = 0.341·S < 0.4·S
  $c = $S / 2.0
  $rings = @(
    @{ Color = @(255, 55, 95);  Sweep = 300 },  # привычки
    @{ Color = @(48, 209, 88);  Sweep = 250 },  # практика
    @{ Color = @(100, 210, 255); Sweep = 320 }  # рефлексия
  )
  for ($i = 0; $i -lt 3; $i++) {
    $r = $outer - $i * ($stroke + $gap)
    $col = $rings[$i].Color
    $box = New-Object System.Drawing.RectangleF ([single]($c - $r)), ([single]($c - $r)), ([single](2 * $r)), ([single](2 * $r))
    $track = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(70, $col[0], $col[1], $col[2])), ([single]$stroke)
    $g.DrawEllipse($track, $box)
    $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255, $col[0], $col[1], $col[2])), ([single]$stroke)
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $g.DrawArc($pen, $box, -90, $rings[$i].Sweep)
    $track.Dispose(); $pen.Dispose()
  }
  $g.Dispose()
  $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

New-Icon 180 (Join-Path $OutDir 'icon-180.png')
New-Icon 192 (Join-Path $OutDir 'icon-192.png')
New-Icon 512 (Join-Path $OutDir 'icon-512.png')
New-Icon 512 (Join-Path $OutDir 'icon-maskable-512.png')
'ok'
