param(
    [Parameter(Mandatory)] [string] $Installer,
    [Parameter(Mandatory)] [string] $Version
)

$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'Programs\Orbit'
$exe = Join-Path $root 'Orbit.exe'
$profile = Join-Path $env:APPDATA 'Orbit'
$shortcut = Join-Path ([Environment]::GetFolderPath('Programs')) 'Orbit.lnk'
$uninstall = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Orbit'
$protocol = 'HKCU:\Software\Classes\orbit\shell\open\command'
if ((Test-Path $root) -or (Test-Path $profile)) { throw 'Use a clean Windows verification profile' }

function Invoke-Setup([string] $Path) {
    $process = Start-Process $Path -ArgumentList '/S' -PassThru
    if (!$process.WaitForExit(120000) -or $process.ExitCode -ne 0) {
        throw "Setup failed for $Path"
    }
}

Invoke-Setup $Installer
if ((Get-Item $exe).VersionInfo.ProductVersion -ne $Version) { throw 'Incorrect installed version' }
if (!(Test-Path "$root\resources\managed-install")) { throw 'Missing installer-managed marker' }
if ((Get-ItemPropertyValue $uninstall 'DisplayVersion') -ne $Version) { throw 'Missing installed-app entry' }
if ((Get-Item $protocol).GetValue('') -ne ('"{0}" "%1"' -f $exe)) { throw 'Invalid orbit:// handler' }
$link = (New-Object -ComObject WScript.Shell).CreateShortcut($shortcut)
if ($link.TargetPath -ne $exe -or !(Test-Path $shortcut)) { throw 'Invalid Start menu shortcut' }
$app = Start-Process $exe -PassThru
try {
    for ($i = 0; $i -lt 60 -and $app.MainWindowHandle -eq 0; $i++) {
        Start-Sleep -Seconds 1
        $app.Refresh()
        if ($app.HasExited) { throw "Orbit exited with code $($app.ExitCode)" }
    }
    if ($app.MainWindowHandle -eq 0) { throw 'No installed Orbit window opened' }
} finally {
    if (!$app.HasExited) { Stop-Process -Id $app.Id -Force }
    $app.WaitForExit()
}
New-Item -ItemType Directory -Force $profile | Out-Null
$sentinel = Join-Path $profile 'orbit-setup-fixture.txt'
Set-Content $sentinel 'keep this profile'
Invoke-Setup $Installer
if (!(Test-Path $sentinel)) { throw 'Reinstall removed the user profile' }
$uninstaller = Join-Path $root 'Uninstall.exe'
# NSIS runs the uninstall from a temporary child so it can remove Uninstall.exe.
$remove = Start-Process $uninstaller -ArgumentList '/S' -Wait -PassThru
if ($remove.ExitCode -ne 0) { throw "Uninstaller launcher exited with code $($remove.ExitCode)" }
if ((Test-Path $root) -or (Test-Path $shortcut) -or (Test-Path $uninstall) -or (Test-Path $protocol)) {
    throw 'Uninstall left Orbit program files or registrations'
}
if ((Get-Content $sentinel) -ne 'keep this profile') { throw 'Uninstall changed the user profile' }
Remove-Item $profile -Recurse -Force
