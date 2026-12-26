param([switch]$Live)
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
        $tag = 'v' + (Get-Content -LiteralPath 'server.cjs' -Raw | Select-String -Pattern "const version='([\d.]+)'").Matches[0].Groups[1].Value
        & .\.work\updates-test.exe $tag "dist\Promptcraft-$tag-Windows-x64.zip"
    }
    if ($LASTEXITCODE) {throw 'Update checks failed'}
} finally {
    Pop-Location
}
