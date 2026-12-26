param([switch]$Live,[string]$Version)
$ErrorActionPreference='Stop'
Push-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
try {
    $compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
    New-Item -Path '.work' -ItemType Directory -Force | Out-Null
    & $compiler /nologo /platform:x64 /optimize+ /out:.work\updates-test.exe /reference:System.Security.dll,System.IO.Compression.dll,System.Web.Extensions.dll Updates.cs UpdateWindow.cs tests\Updates.test.cs
    if ($LASTEXITCODE) {throw 'Test compilation failed'}
    if ($Live) {
        & .\.work\updates-test.exe --live
    } else {
        $line = Get-Content -LiteralPath 'dist\SHA256SUMS.txt' -TotalCount 1
        if ($line -cnotmatch '^[0-9a-f]{64}  Promptcraft-(v\d+\.\d+\.\d+)-Windows-x64\.zip$') {throw 'Missing release checksum'}
        $tag = $Matches[1]
        if ($Version -and $tag -ne "v$Version") {throw 'Unexpected Windows version'}
        & .\.work\updates-test.exe $tag "dist\Promptcraft-$tag-Windows-x64.zip"
    }
    if ($LASTEXITCODE) {throw 'Update checks failed'}
} finally {
    Pop-Location
}
