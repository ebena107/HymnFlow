# Builds the signed app bundle (.aab) that Google Play takes. Run it yourself, from any folder:
#   .\mobile\scripts\release-bundle.ps1 -Keystore C:\keys\hymnflow-upload.jks
# The password is asked for here, handed to Gradle through this process's environment, and
# never written to disk. See ..\store\RELEASE.md for how to create the keystore.
param(
    [Parameter(Mandatory)] [string] $Keystore,
    [string] $Alias = 'upload'
)

$ErrorActionPreference = 'Stop'
$mobile = Split-Path -Parent $PSScriptRoot
$keystorePath = (Resolve-Path -LiteralPath $Keystore).Path

if ($keystorePath.StartsWith((Split-Path -Parent $mobile), [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Keep the keystore outside the repository, so that it cannot be committed by accident.'
}
if (-not $env:JAVA_HOME -or -not (Test-Path (Join-Path $env:JAVA_HOME 'bin\jarsigner.exe'))) {
    throw 'Set JAVA_HOME to JDK 21 first.'
}

$secure = Read-Host -Prompt 'Keystore password' -AsSecureString
Push-Location $mobile
try {
    $env:HYMNFLOW_KEYSTORE = $keystorePath
    $env:HYMNFLOW_KEY_ALIAS = $Alias
    $env:HYMNFLOW_KEYSTORE_PASSWORD = [System.Net.NetworkCredential]::new('', $secure).Password

    npm run sync
    if ($LASTEXITCODE -ne 0) { throw 'Copying the web files failed.' }
    # --no-daemon: no Gradle process stays behind holding the password
    node scripts/gradle.js --no-daemon bundleRelease
    if ($LASTEXITCODE -ne 0) { throw 'The release build failed.' }

    $bundle = Join-Path $mobile 'android\app\build\outputs\bundle\release\app-release.aab'
    $check = & (Join-Path $env:JAVA_HOME 'bin\jarsigner.exe') -verify $bundle
    if (-not ($check -match 'jar verified')) { throw "The bundle is not signed: $bundle" }
    Write-Host "Signed bundle: $bundle"
}
finally {
    Remove-Item Env:HYMNFLOW_KEYSTORE, Env:HYMNFLOW_KEY_ALIAS, Env:HYMNFLOW_KEYSTORE_PASSWORD -ErrorAction SilentlyContinue
    Pop-Location
}
