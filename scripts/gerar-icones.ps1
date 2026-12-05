# Desenha o logo do Learngram (o mesmo de public/logo.svg) em PNG e gera:
#   launcher\learngram.ico     -> ícone do atalho na área de trabalho
#   public\icon-192.png / 512  -> ícones do app (manifest)
#   public\apple-touch-icon.png
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot

function New-LogoBitmap([int]$size) {
    $bmp = New-Object System.Drawing.Bitmap $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.Clear([System.Drawing.Color]::Transparent)

    # O desenho do SVG mede 1060; aqui ele ocupa o ícone com uma margem pequena.
    $margin = $size * 2 / 48
    $k = ($size - 2 * $margin) / 1060
    $g.TranslateTransform([single]$margin, [single]$margin)
    $g.ScaleTransform([single]$k, [single]$k)

    # quadrado arredondado azul
    $r = 230; $d = 2 * $r; $w = 1060
    $bg = New-Object System.Drawing.Drawing2D.GraphicsPath
    $bg.AddArc(0, 0, $d, $d, 180, 90)
    $bg.AddArc($w - $d, 0, $d, $d, 270, 90)
    $bg.AddArc($w - $d, $w - $d, $d, $d, 0, 90)
    $bg.AddArc(0, $w - $d, $d, $d, 90, 90)
    $bg.CloseFigure()
    $g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 0x0C, 0x1B, 0x2A))), $bg)

    # livro (mesmas curvas do SVG, deslocadas em -98)
    $g.TranslateTransform(-98, -98)
    function P($x, $y) { New-Object System.Drawing.PointF ([single]$x), ([single]$y) }
    $book = New-Object System.Drawing.Drawing2D.GraphicsPath ([System.Drawing.Drawing2D.FillMode]::Alternate)
    # página esquerda
    $book.StartFigure()
    $book.AddBezier((P 346 492), (P 440 518), (P 520 550), (P 566 597))
    $book.AddLine((P 566 597), (P 566 835))
    $book.AddBezier((P 566 835), (P 520 783), (P 440 752), (P 346 745))
    $book.CloseFigure()
    # página direita (avião de papel)
    $book.StartFigure()
    $book.AddLine((P 584 835), (P 584 600))
    $book.AddBezier((P 584 600), (P 584 547), (P 614 516), (P 652 497))
    $book.AddLine((P 652 497), (P 929 385))
    $book.AddLine((P 929 385), (P 822 745))
    $book.AddBezier((P 822 745), (P 720 762), (P 640 790), (P 584 835))
    $book.CloseFigure()
    # dobra (recorte)
    $book.StartFigure()
    $book.AddLine((P 893 425), (P 630 611))
    $book.AddBezier((P 630 611), (P 616 624), (P 608 644), (P 605 668))
    $book.AddLine((P 605 668), (P 590 790))
    $book.AddBezier((P 590 790), (P 601 751), (P 614 722), (P 634 699))
    $book.CloseFigure()
    $g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 0xF2, 0xF6, 0xF9))), $book)

    $g.Dispose()
    return $bmp
}

function Get-PngBytes($bmp) {
    $ms = New-Object System.IO.MemoryStream
    $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    return , $ms.ToArray()
}

# PNGs do app
foreach ($pair in @(@(192, 'icon-192.png'), @(512, 'icon-512.png'), @(180, 'apple-touch-icon.png'))) {
    $b = New-LogoBitmap $pair[0]
    $b.Save((Join-Path $root "public\$($pair[1])"), [System.Drawing.Imaging.ImageFormat]::Png)
    $b.Dispose()
}

# ICO com várias resoluções (entradas PNG)
$sizes = 16, 24, 32, 48, 64, 128, 256
$images = foreach ($sz in $sizes) { $b = New-LogoBitmap $sz; , (Get-PngBytes $b); $b.Dispose() }
$out = New-Object System.IO.MemoryStream
$bw = New-Object System.IO.BinaryWriter $out
$bw.Write([UInt16]0); $bw.Write([UInt16]1); $bw.Write([UInt16]$sizes.Count)
$offset = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
    $sz = $sizes[$i]; $data = $images[$i]
    $dim = if ($sz -ge 256) { 0 } else { $sz }
    $bw.Write([byte]$dim); $bw.Write([byte]$dim); $bw.Write([byte]0); $bw.Write([byte]0)
    $bw.Write([UInt16]1); $bw.Write([UInt16]32)
    $bw.Write([UInt32]$data.Length); $bw.Write([UInt32]$offset)
    $offset += $data.Length
}
foreach ($data in $images) { $bw.Write($data) }
$bw.Flush()
[System.IO.File]::WriteAllBytes((Join-Path $root 'launcher\learngram.ico'), $out.ToArray())
"ok"
