param(
    [Parameter(Mandatory)] [string] $JavaHome,
    [Parameter(Mandatory)] [string] $AndroidJar,
    [Parameter(Mandatory)] [string] $BuildTools,
    [switch] $PhotoLauncher,
    [switch] $Public
)

$ErrorActionPreference = 'Stop'
if ($Public -and $PhotoLauncher) { throw 'A public build must use the suitcase launcher.' }
$JavaHome = (Resolve-Path -LiteralPath $JavaHome).Path
$AndroidJar = (Resolve-Path -LiteralPath $AndroidJar).Path
$BuildTools = (Resolve-Path -LiteralPath $BuildTools).Path
$root = Split-Path $PSScriptRoot
$output = Join-Path $root 'dist'
$work = Join-Path $output "android-work/$([Guid]::NewGuid())"
$classes = Join-Path $work 'classes'
$unsigned = Join-Path $work 'unsigned.apk'
$aligned = Join-Path $work 'aligned.apk'
$apk = Join-Path $output 'Little-Luggage.apk'
if ($Public) { $apk = Join-Path $output 'Little-Luggage-Public.apk' }
$key = Join-Path $root 'android/little-luggage-debug.keystore'
New-Item -ItemType Directory -Force $classes | Out-Null

function Invoke-Tool([string] $Executable, [string[]] $Arguments) {
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Executable failed with exit code $LASTEXITCODE." }
}

$resourceZip = Join-Path $work 'resources.zip'
$resources = Join-Path $PSScriptRoot 'res'
$assets = Join-Path $root 'app'
if ($Public) {
    $publicAssets = Join-Path $work 'public-assets'
    New-Item -ItemType Directory -Path $publicAssets | Out-Null
    foreach ($file in @('index.html', 'style.css', 'loading.js', 'suitcase-friends.jpg', 'guides.js', 'packing.js', 'quick-add.js', 'cloud.js', 'tasks.js', 'trip-options.js', 'meals.js', 'suitcase.webp')) {
        Copy-Item -LiteralPath (Join-Path $assets $file) -Destination $publicAssets
    }
    $assets = $publicAssets
}
if ($PhotoLauncher) {
    $photo = Join-Path $PSScriptRoot 'photo-launcher/drawable-nodpi/launcher_photo.png'
    if (!(Test-Path -LiteralPath $photo -PathType Leaf)) { throw 'The local photo launcher artwork is missing.' }
    $stagedResources = Join-Path $work 'res'
    Copy-Item -LiteralPath $resources -Destination $stagedResources -Recurse
    New-Item -ItemType Directory -Path (Join-Path $stagedResources 'drawable-nodpi') | Out-Null
    Copy-Item -LiteralPath $photo -Destination (Join-Path $stagedResources 'drawable-nodpi/launcher_photo.png')
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'photo-launcher/ic_launcher.xml') -Destination (Join-Path $stagedResources 'mipmap-anydpi-v26/ic_launcher.xml') -Force
    $resources = $stagedResources
}
Invoke-Tool (Join-Path $BuildTools 'aapt2.exe') @(
    'compile', '--dir', $resources, '-o', $resourceZip
)
Invoke-Tool (Join-Path $BuildTools 'aapt2.exe') @(
    'link', '--manifest', (Join-Path $PSScriptRoot 'AndroidManifest.xml'), '-I', $AndroidJar,
    '--java', $work, '-A', $assets, '-o', $unsigned, $resourceZip
)
Invoke-Tool (Join-Path $JavaHome 'bin/javac.exe') @(
    '--release', '8', '-encoding', 'UTF-8', '-classpath', $AndroidJar, '-d', $classes,
    (Join-Path $PSScriptRoot 'MainActivity.java'), (Join-Path $PSScriptRoot 'Reminders.java'),
    (Join-Path $work 'com/littleluggage/app/R.java')
)
$classFiles = @(Get-ChildItem -LiteralPath $classes -Recurse -Filter '*.class' | ForEach-Object FullName)
Invoke-Tool (Join-Path $JavaHome 'bin/java.exe') (@(
    '-cp', (Join-Path $BuildTools 'lib/d8.jar'), 'com.android.tools.r8.D8',
    '--lib', $AndroidJar, '--min-api', '26', '--output', $work
) + $classFiles)

Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::Open($unsigned, 'Update')
try {
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
        $zip, (Join-Path $work 'classes.dex'), 'classes.dex'
    ) | Out-Null
} finally {
    $zip.Dispose()
}
Invoke-Tool (Join-Path $BuildTools 'zipalign.exe') @('-f', '4', $unsigned, $aligned)
if (!(Test-Path -LiteralPath $key)) {
    Invoke-Tool (Join-Path $JavaHome 'bin/keytool.exe') @(
        '-genkeypair', '-keystore', $key, '-storetype', 'PKCS12', '-storepass', 'android',
        '-keypass', 'android', '-alias', 'littleluggage', '-keyalg', 'RSA', '-keysize', '2048',
        '-validity', '10000', '-dname', 'CN=Little Luggage Debug'
    )
}
$signer = Join-Path $BuildTools 'lib/apksigner.jar'
$java = Join-Path $JavaHome 'bin/java.exe'
$signed = Join-Path $work 'Little-Luggage.apk'
Invoke-Tool $java @('-jar', $signer, 'sign', '--ks', $key, '--ks-pass', 'pass:android', '--out', $signed, $aligned)
Invoke-Tool $java @('-jar', $signer, 'verify', '--verbose', $signed)
Copy-Item -LiteralPath $signed -Destination $apk -Force
Get-Item -LiteralPath $apk
