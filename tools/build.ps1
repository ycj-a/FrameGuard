# Build a local, self-contained Windows x64 copy. Does not upload anything.
param([switch]$Archive,[string]$Runtime,[string]$Bin)
$ErrorActionPreference='Stop'
$root=(Resolve-Path -LiteralPath "$PSScriptRoot\..").Path
$dest=Join-Path $root 'dist\FrameGuard'
$resources=Join-Path $dest 'resources\app'
if (!$Runtime) {
  $Runtime=Join-Path $root 'vendor\electron'
  if (!(Test-Path -LiteralPath "$Runtime\electron.exe")) { $Runtime=Join-Path $root 'node_modules\electron\dist' }
}
if (!(Test-Path -LiteralPath "$Runtime\electron.exe")){throw 'Supply an unpacked Electron x64 directory with -Runtime.'}
$bins=@{}
foreach($exe in 'ffmpeg','ffprobe'){
  if ($Bin) { $bins[$exe]=(Resolve-Path -LiteralPath (Join-Path $Bin "$exe.exe")).Path }
  else { $bins[$exe]=(Get-Command "$exe.exe" -CommandType Application -ErrorAction Stop |Select-Object -First 1).Source }
}
if ((Test-Path -LiteralPath $dest) -and !(Test-Path -LiteralPath "$dest\.frameguard-build")) {throw "Destination exists and is not a FrameGuard build."}
foreach ($d in $dest,$resources,"$resources\bin","$root\work") { [void][IO.Directory]::CreateDirectory($d) }
'FrameGuard local build' | Set-Content -LiteralPath "$dest\.frameguard-build" -Encoding ASCII
foreach ($f in Get-ChildItem -LiteralPath $Runtime){
  if ($f.Name -eq 'electron.exe') {Copy-Item -LiteralPath $f.FullName -Destination "$dest\FrameGuard.exe" -Force}
  elseif ($f.Name -ne 'resources'){Copy-Item -LiteralPath $f.FullName -Destination $dest -Recurse -Force}
}
foreach ($name in 'ui','assets','src','package.json'){
  Copy-Item -LiteralPath (Join-Path $root $name) -Destination $resources -Recurse -Force
}
foreach ($name in 'docs','README.md','README.en.md','THIRD_PARTY.md'){
  if(Test-Path -LiteralPath (Join-Path $root $name)){Copy-Item -LiteralPath (Join-Path $root $name) -Destination $dest -Recurse -Force}
}
foreach($exe in 'ffmpeg','ffprobe'){
  Copy-Item -LiteralPath $bins[$exe] -Destination "$resources\bin\$exe.exe" -Force
  & $bins[$exe] -L 2>$null | Set-Content -LiteralPath "$resources\bin\$exe-LICENSE.txt" -Encoding UTF8
}
$wsh=New-Object -ComObject WScript.Shell
$link=$wsh.CreateShortcut("$root\帧卫士.lnk")
$link.TargetPath="$dest\FrameGuard.exe"
$link.Description='FrameGuard · 帧卫士'
$link.WorkingDirectory=$dest
$link.IconLocation="$resources\assets\mark.ico,0"
$link.Save()
Write-Host "$dest\FrameGuard.exe"
if($Archive){
  $out=Join-Path $root 'dist\FrameGuard-0.1.0-win-x64.zip'
  if(Test-Path -LiteralPath $out){ throw "Archive already exists. Keep or rename the previous local release first." }
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [IO.Compression.ZipFile]::CreateFromDirectory($dest,$out,[IO.Compression.CompressionLevel]::Fastest,$true)
  Get-FileHash -LiteralPath $out | Format-List Path,Hash
}
