# Draws Branchy's icon: the mark from the top of the left side (one stem with two branches to the
# right) in white on a dark tile. Writes desktop\branchy.ico (what the window, the Desktop icon and
# the taskbar show) and public\branchy-icon.png (the page's own small icon).
#
# The mark is the same path the screens draw: M8 4v16 M8 13c0-4 8-3 8-8 M8 17c0-3 6-2.5 6-6 in a box of 24.
param(
    [string]$Repo = (Split-Path -Parent $PSScriptRoot)
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

function New-Mark([int]$size) {
    $bitmap = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bitmap)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.Clear([System.Drawing.Color]::Transparent)

    # the tile: a rounded square that fills the picture
    $r = [single]($size * 0.225)
    $d = $r * 2
    $edge = [single]($size - 0.01)
    $tile = New-Object System.Drawing.Drawing2D.GraphicsPath
    $tile.AddArc(0, 0, $d, $d, 180, 90)
    $tile.AddArc($edge - $d, 0, $d, $d, 270, 90)
    $tile.AddArc($edge - $d, $edge - $d, $d, $d, 0, 90)
    $tile.AddArc(0, $edge - $d, $d, $d, 90, 90)
    $tile.CloseFigure()
    $ground = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 19, 20, 22))
    $g.FillPath($ground, $tile)

    # the mark: 16 units high in its box of 24, its middle at 12,12. Small pictures get a larger, thicker mark.
    $part = if ($size -le 24) { 0.72 } elseif ($size -le 48) { 0.66 } else { 0.60 }
    $s = [single]($size * $part / 16)
    $ox = [single]($size / 2 - 12 * $s)
    $oy = [single]($size / 2 - 12 * $s)
    $width = [single]([Math]::Max(2.0 * $s, $(if ($size -le 24) { 1.6 } else { 2.0 })))
    $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 247, 248, 248), $width)
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    function P([double]$x, [double]$y) { New-Object System.Drawing.PointF([single]($ox + $x * $s), [single]($oy + $y * $s)) }
    $g.DrawLine($pen, (P 8 4), (P 8 20))
    $g.DrawBezier($pen, (P 8 13), (P 8 9), (P 16 10), (P 16 5))
    $g.DrawBezier($pen, (P 8 17), (P 8 14), (P 14 14.5), (P 14 11))
    $g.Dispose()
    return $bitmap
}

function Get-Png([int]$size) {
    $stream = New-Object System.IO.MemoryStream
    (New-Mark $size).Save($stream, [System.Drawing.Imaging.ImageFormat]::Png)
    return , $stream.ToArray()
}

# A picture the way an .ico keeps its small sizes: a header, the points from the bottom row up, and an empty mask.
function Get-Dib([int]$size) {
    $bitmap = New-Mark $size
    $area = New-Object System.Drawing.Rectangle(0, 0, $size, $size)
    $data = $bitmap.LockBits($area, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $points = New-Object byte[] ($size * $size * 4)
    for ($y = 0; $y -lt $size; $y++) {
        $from = [IntPtr]::Add($data.Scan0, $y * $data.Stride)
        [System.Runtime.InteropServices.Marshal]::Copy($from, $points, ($size - 1 - $y) * $size * 4, $size * 4)
    }
    $bitmap.UnlockBits($data)
    $maskRow = [int]([Math]::Ceiling($size / 32.0) * 4)
    $stream = New-Object System.IO.MemoryStream
    $b = New-Object System.IO.BinaryWriter($stream)
    $b.Write([uint32]40); $b.Write([int32]$size); $b.Write([int32]($size * 2)); $b.Write([uint16]1); $b.Write([uint16]32)
    $b.Write([uint32]0); $b.Write([uint32]($points.Length + $maskRow * $size)); $b.Write([int32]0); $b.Write([int32]0); $b.Write([uint32]0); $b.Write([uint32]0)
    $b.Write($points)
    $b.Write((New-Object byte[] ($maskRow * $size)))
    $b.Flush()
    return , $stream.ToArray()
}

# An .ico file is a small table of sizes followed by one picture per size. The largest is a PNG,
# the smaller ones are kept the old way, which every part of Windows reads.
$sizes = 16, 20, 24, 32, 40, 48, 64, 128, 256
$pngs = New-Object 'System.Collections.Generic.List[byte[]]'
foreach ($size in $sizes) { if ($size -ge 256) { $pngs.Add([byte[]](Get-Png $size)) } else { $pngs.Add([byte[]](Get-Dib $size)) } }
$out = New-Object System.IO.MemoryStream
$w = New-Object System.IO.BinaryWriter($out)
$w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$sizes.Count)
$offset = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
    $side = if ($sizes[$i] -ge 256) { 0 } else { $sizes[$i] }
    $w.Write([byte]$side); $w.Write([byte]$side); $w.Write([byte]0); $w.Write([byte]0)
    $w.Write([uint16]1); $w.Write([uint16]32)
    $w.Write([uint32]$pngs[$i].Length); $w.Write([uint32]$offset)
    $offset += $pngs[$i].Length
}
foreach ($png in $pngs) { $w.Write($png) }
$w.Flush()
[System.IO.File]::WriteAllBytes((Join-Path $Repo 'desktop\branchy.ico'), $out.ToArray())
[System.IO.File]::WriteAllBytes((Join-Path $Repo 'public\branchy-icon.png'), [byte[]](Get-Png 256))
Write-Host "Wrote desktop\branchy.ico ($($sizes -join ', ')) and public\branchy-icon.png"
