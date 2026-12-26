# Run in PowerShell on 64-bit Windows. No sign-in or publishing is performed.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$version = 'v1.1.0'
$nodeVersion = 'v26.13.1'
$binaryHash = 'F5109DC868EC38703AD8F305E0ACEECE717CB60D4889873F434017AF4E96CCCB'
$licenseHash = '8E603AA87C70D36E497004F0DEC63111511CB61B7D65ACE12E10EA791599286C'
Push-Location -LiteralPath $root
try {
    $dist = New-Item -Path 'dist' -ItemType Directory -Force
    $cache = New-Item -Path '.work' -ItemType Directory -Force
    $stage = New-Item -Path (Join-Path $cache.FullName ([Guid]::NewGuid().ToString('N'))) -ItemType Directory
    $app = New-Item -Path (Join-Path $stage.FullName 'Promptcraft') -ItemType Directory
    $runtime = New-Item -Path (Join-Path $app.FullName 'runtime') -ItemType Directory
    $public = New-Item -Path (Join-Path $app.FullName 'public') -ItemType Directory
    $node = Join-Path $runtime.FullName 'node.exe'
    $local = Get-Command node.exe -ErrorAction SilentlyContinue
    if ($local -and (Get-FileHash -LiteralPath $local.Source).Hash -eq $binaryHash) {
        Copy-Item -LiteralPath $local.Source -Destination $node
    } else {
        Invoke-WebRequest -UseBasicParsing -Uri "https://nodejs.org/dist/$nodeVersion/win-x64/node.exe" -OutFile $node
    }
    if ((Get-FileHash -LiteralPath $node).Hash -ne $binaryHash) { throw 'Unexpected Node.js runtime hash' }
    $license = Join-Path $cache.FullName "node-$nodeVersion-LICENSE.txt"
    if (!(Test-Path -LiteralPath $license)) {
        Invoke-WebRequest -UseBasicParsing -Uri "https://raw.githubusercontent.com/nodejs/node/$nodeVersion/LICENSE" -OutFile $license
    }
    if ((Get-FileHash -LiteralPath $license).Hash -ne $licenseHash) { throw 'Unexpected Node.js license hash' }
    Copy-Item -LiteralPath $license -Destination (Join-Path $runtime.FullName 'LICENSE.txt')
    & $node 'release/browser.cjs'
    if ($LASTEXITCODE) {throw 'Browser build failed'}
    $launcher = Join-Path $app.FullName 'Promptcraft.exe'
    $compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
    & $compiler /nologo /target:winexe /platform:x64 /optimize+ /win32icon:Promptcraft.ico "/out:$launcher" /reference:System.Security.dll,System.IO.Compression.dll,System.Web.Extensions.dll Launcher.cs Updates.cs UpdateWindow.cs
    if ($LASTEXITCODE) {throw 'Launcher build failed'}
    $assemblyVersion = [Reflection.AssemblyName]::GetAssemblyName($launcher).Version.ToString(3)
    if ("v$assemblyVersion" -ne $version -or !(Select-String -LiteralPath 'server.cjs' -SimpleMatch "const version='$assemblyVersion';")) {
        throw 'Launcher, server and release versions disagree'
    }
    foreach ($file in @('Start Promptcraft.cmd','server.cjs','release\START HERE.txt')) {
        Copy-Item -LiteralPath $file -Destination $app.FullName
    }
    foreach ($file in @('app.js','brief.js','comparison.js','dawn.png','evidence.js','folder-profile.js','folder.js',
        'icons.js','index.html','Inter-LICENSE.txt','inter.woff2','mark.svg','planner.js','profiles.js','style.css','techniques.js')) {
        Copy-Item -LiteralPath (Join-Path 'public' $file) -Destination $public.FullName
    }
    $check = Start-Process -FilePath $launcher -ArgumentList '--check' -WindowStyle Hidden -Wait -PassThru
    if ($check.ExitCode) {throw 'Packaged launcher failed its startup check'}
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $name = "Promptcraft-$version-Windows-x64.zip"
    $zip = Join-Path $stage.FullName $name
    [IO.Compression.ZipFile]::CreateFromDirectory($app.FullName,$zip,[IO.Compression.CompressionLevel]::Optimal,$true)
    Move-Item -LiteralPath $zip -Destination (Join-Path $dist.FullName $name) -Force
    $checksums = foreach ($asset in @($name,'Promptcraft.html')) {
        $hash = (Get-FileHash -LiteralPath (Join-Path $dist.FullName $asset)).Hash.ToLowerInvariant()
        "$hash  $asset"
    }
    Set-Content -LiteralPath (Join-Path $dist.FullName 'SHA256SUMS.txt') -Value $checksums -Encoding ASCII
    $checksums
} finally {
    Pop-Location
}
