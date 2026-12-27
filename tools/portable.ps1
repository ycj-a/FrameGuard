# Build the public portable ZIP from a clean, allowlisted staging folder.
param([string]$Runtime)
$ErrorActionPreference='Stop'
$root=(Resolve-Path "$PSScriptRoot\..").Path
if(!$Runtime){$Runtime="$root\vendor\electron"; if(!(Test-Path "$Runtime\electron.exe")){$Runtime="$root\node_modules\electron\dist"}}
if((Get-Content "$Runtime\version" -Raw).Trim() -ne '43.3.0'){throw 'Expected Electron 43.3.0 x64'}
$folder="$root\dist\portable\FrameGuard"
$app="$folder\resources\app"
$zip="$root\dist\portable\FrameGuard-0.1.0-win-x64.zip"
if(Test-Path $folder){throw 'Use a fresh output directory. Move dist/portable before rebuilding.'}
[void][IO.Directory]::CreateDirectory($app)
foreach($file in Get-ChildItem $Runtime){
 if($file.Name -eq 'resources'){continue}
 $name=switch($file.Name){'electron.exe'{'FrameGuard.exe'} 'LICENSE'{'LICENSE.electron.txt'} default{$file.Name}}
 Copy-Item -LiteralPath $file.FullName -Destination "$folder\$name" -Recurse
}
foreach($name in 'src','ui','assets','package.json'){Copy-Item -LiteralPath "$root\$name" -Destination $app -Recurse}
foreach($name in 'docs','LICENSE','README.md','README.en.md','THIRD_PARTY.md'){Copy-Item -LiteralPath "$root\$name" -Destination $folder -Recurse}
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::CreateFromDirectory($folder,$zip,[IO.Compression.CompressionLevel]::Optimal,$true)
$hash=(Get-FileHash -LiteralPath $zip).Hash.ToLowerInvariant()
"$hash  $(Split-Path -Leaf $zip)"|Set-Content -Encoding ASCII -LiteralPath "$zip.sha256"
$hash
