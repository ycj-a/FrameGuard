$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$assets = [IO.Path]::GetFullPath("$PSScriptRoot\..\assets")
[void][IO.Directory]::CreateDirectory($assets)
$bmp = [Drawing.Bitmap]::new(256,256)
$g = [Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = 'AntiAlias'
$g.Clear([Drawing.Color]::Transparent)
$brush = [Drawing.Drawing2D.LinearGradientBrush]::new([Drawing.Point]::new(38,28),[Drawing.Point]::new(204,212),[Drawing.ColorTranslator]::FromHtml('#89FADF'),[Drawing.ColorTranslator]::FromHtml('#21D8A9'))
$pen = [Drawing.Pen]::new($brush,23)
$pen.LineJoin = 'Round'
$pen.StartCap='Round'
$pen.EndCap='Round'
function Add-GuardStroke([int[]]$xy) {
  $points = for($i=0;$i -lt $xy.Length;$i+=2){ [Drawing.Point]::new($xy[$i],$xy[$i+1]) }
  $g.DrawLines($pen,[Drawing.Point[]]$points)
}
Add-GuardStroke @(83,34,29,34,29,95)
Add-GuardStroke @(173,34,227,34,227,95)
Add-GuardStroke @(227,161,227,222,173,222)
Add-GuardStroke @(29,161,29,222,83,222)
$g.FillPolygon($brush,[Drawing.Point[]]@([Drawing.Point]::new(98,69),[Drawing.Point]::new(187,128),[Drawing.Point]::new(98,187)))
$g.FillEllipse($brush,86,69,23,23)
$g.FillEllipse($brush,86,164,23,23)
$g.FillRectangle($brush,86,80,20,96)
$g.FillPolygon($brush,[Drawing.Point[]]@([Drawing.Point]::new(100,71),[Drawing.Point]::new(187,128),[Drawing.Point]::new(100,185)))
$bmp.Save("$assets\mark.png",[Drawing.Imaging.ImageFormat]::Png)
$bytes = [IO.File]::ReadAllBytes("$assets\mark.png")
$w = [IO.BinaryWriter]::new([IO.File]::Create("$assets\mark.ico"))
$w.Write([byte[]]@(0,0,1,0,1,0,0,0,0,0,1,0,32,0))
$w.Write([int]$bytes.Length)
$w.Write([int]22)
$w.Write($bytes)
$w.Close()
$pen.Dispose()
$brush.Dispose()
$g.Dispose()
$bmp.Dispose()
