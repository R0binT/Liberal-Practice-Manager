# Script pour lancer le build Android avec JAVA_HOME et le SDK Android
$jbrPath = "C:\Program Files\Android\Android Studio\jbr"
if (-not (Test-Path $jbrPath)) {
    $jbrPath = "C:\Program Files\Android\Android Studio\jre"
}
if (-not (Test-Path $jbrPath)) {
    Write-Error "JDK non trouvé. Installez Android Studio ou un JDK 17."
    exit 1
}

$sdkRoot = $null
if ($env:ANDROID_HOME -and (Test-Path $env:ANDROID_HOME)) {
    $sdkRoot = $env:ANDROID_HOME
} elseif ($env:ANDROID_SDK_ROOT -and (Test-Path $env:ANDROID_SDK_ROOT)) {
    $sdkRoot = $env:ANDROID_SDK_ROOT
} else {
    $candidates = @(
        (Join-Path $env:LOCALAPPDATA "Android\Sdk"),
        (Join-Path $env:USERPROFILE "AppData\Local\Android\Sdk")
    )
    foreach ($candidate in $candidates) {
        if ($candidate -and (Test-Path $candidate)) {
            $sdkRoot = $candidate
            break
        }
    }
}
if (-not $sdkRoot) {
    Write-Error "Android SDK introuvable. Installez le SDK (Android Studio > SDK Manager) ou définissez ANDROID_HOME."
    exit 1
}

$env:ANDROID_HOME = $sdkRoot
$env:ANDROID_SDK_ROOT = $sdkRoot
$sdkDirUnix = $sdkRoot.Replace("\", "/")
$localPropsPath = Join-Path $PSScriptRoot "android\local.properties"
$propsLines = @()
if (Test-Path $localPropsPath) {
    $propsLines = @(Get-Content $localPropsPath | Where-Object { $_ -notmatch "^\s*sdk\.dir\s*=" })
}
$propsLines += "sdk.dir=$sdkDirUnix"
Set-Content -Path $localPropsPath -Value $propsLines -Encoding utf8

$env:JAVA_HOME = $jbrPath
$env:PATH = "$jbrPath\bin;$env:PATH"
$env:GRADLE_OPTS = "-Dorg.gradle.daemon=true"
Write-Host "JAVA_HOME = $env:JAVA_HOME"
Write-Host "ANDROID_HOME = $env:ANDROID_HOME"
npx expo run:android @args
