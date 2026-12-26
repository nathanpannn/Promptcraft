# Run in PowerShell on 64-bit Windows. No sign-in or publishing is performed.
param([string]$Version)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$nodeVersion = 'v26.13.1'
$binaryHash = 'F5109DC868EC38703AD8F305E0ACEECE717CB60D4889873F434017AF4E96CCCB'
$licenseHash = '8E603AA87C70D36E497004F0DEC63111511CB61B7D65ACE12E10EA791599286C'
Push-Location -LiteralPath $root
try {
    if (!$Version) {
        $Version = & node release/plan.cjs --local
        if ($LASTEXITCODE) {throw 'Fetch the release tags or specify -Version X.Y.Z'}
    }
    if ($Version -cnotmatch '\A(?:0|[1-9]\d{0,4})(?:\.(?:0|[1-9]\d{0,4})){2}\z' -or
        ($Version.Split('.') | Where-Object {[int]$_ -gt 65534})) {throw 'Invalid release version'}
    $tag = "v$Version"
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
    # Stamp only the temporary build. A release never needs a version-bump commit.
    $versionFile = Join-Path $stage.FullName 'Version.cs'
    Set-Content -LiteralPath $versionFile -Value ('[assembly: System.Reflection.AssemblyVersion("' + $Version + '.0")]') -Encoding ASCII
    & $compiler /nologo /target:winexe /platform:x64 /optimize+ /win32icon:Promptcraft.ico "/out:$launcher" /reference:System.Security.dll,System.IO.Compression.dll,System.Web.Extensions.dll Launcher.cs Updates.cs UpdateWindow.cs $versionFile
    if ($LASTEXITCODE) {throw 'Launcher build failed'}
    $assemblyVersion = [Reflection.AssemblyName]::GetAssemblyName($launcher).Version.ToString(3)
    $serverFile = Join-Path $app.FullName 'server.cjs'
    $source = Get-Content -LiteralPath 'server.cjs' -Raw -Encoding utf8
    $stamped = $source -replace "const version='\d+\.\d+\.\d+';", "const version='$Version';"
    [IO.File]::WriteAllText($serverFile,$stamped)
    Copy-Item -LiteralPath 'Start Promptcraft.cmd' -Destination $app.FullName
    $guide = (Get-Content -LiteralPath 'release\START HERE.txt' -Raw -Encoding utf8).Replace('{version}',$Version)
    [IO.File]::WriteAllText((Join-Path $app.FullName 'START HERE.txt'),$guide)
    foreach ($file in @('api.js','app.js','brief.js','comparison.js','dawn.png','evidence.js','folder-profile.js','folder.js',
        'icons.js','index.html','Inter-LICENSE.txt','inter.woff2','mark.svg','planner.js','profiles.js','style.css','techniques.js')) {
        Copy-Item -LiteralPath (Join-Path 'public' $file) -Destination $public.FullName
    }
    $serverVersion = & $node -p "require(process.argv[1]).version" $serverFile
    if ($LASTEXITCODE -or $assemblyVersion -ne $Version -or $serverVersion -ne $Version) {
        throw 'Launcher, server and release versions disagree'
    }
    $check = Start-Process -FilePath $launcher -ArgumentList '--check' -WindowStyle Hidden -Wait -PassThru
    if ($check.ExitCode) {throw 'Packaged launcher failed its startup check'}
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $name = "Promptcraft-$tag-Windows-x64.zip"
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
