param(
    [Parameter(Mandatory)] [string] $Tag,
    [Parameter(Mandatory)] [string] $InputDirectory,
    [Parameter(Mandatory)] [string] $OutputDirectory
)

$ErrorActionPreference = 'Stop'
$archive = 'Orbit-Windows-x64.zip'
$inputPath = (Resolve-Path $InputDirectory).Path
$outputPath = (New-Item -ItemType Directory -Force $OutputDirectory).FullName
node "$PSScriptRoot/../linux/verify-inputs.cjs" $Tag $inputPath $archive
if ($LASTEXITCODE -ne 0) { throw 'Windows archive verification failed' }
$work = New-Item -ItemType Directory ([IO.Path]::Combine([IO.Path]::GetTempPath(), "orbit-setup-" + [Guid]::NewGuid()))
try {
    Expand-Archive (Join-Path $inputPath $archive) $work.FullName
    $payload = Join-Path $work.FullName 'Orbit-win32-x64'
    $version = $Tag.Substring(1)
    $app = Get-Item (Join-Path $payload 'Orbit.exe')
    if ($app.VersionInfo.ProductVersion -ne $version) { throw 'Windows archive version differs from release tag' }
    $installer = Join-Path $work.FullName 'Orbit-Windows-x64-Setup.exe'
    $makensis = Join-Path ${env:ProgramFiles(x86)} 'NSIS\makensis.exe'
    & $makensis /WX "/DVERSION=$version" "/DPAYLOAD=$payload" "/DOUTPUT=$installer" "$PSScriptRoot/orbit.nsi"
    if ($LASTEXITCODE -ne 0) { throw 'NSIS build failed' }
    if ($env:GITHUB_ACTIONS -eq 'true') {
        & "$PSScriptRoot/verify-windows.ps1" -Installer $installer -Version $version
    }
    Move-Item $installer $outputPath -Force
} finally {
    Remove-Item $work.FullName -Recurse -Force
}
