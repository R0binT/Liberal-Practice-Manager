# Script pour lancer le build Android avec JAVA_HOME
$jbrPath = "C:\Program Files\Android\Android Studio\jbr"
if (-not (Test-Path $jbrPath)) {
    $jbrPath = "C:\Program Files\Android\Android Studio\jre"
}
if (-not (Test-Path $jbrPath)) {
    Write-Error "JDK non trouvé. Installez Android Studio ou un JDK 17."
    exit 1
}

$env:JAVA_HOME = $jbrPath
$env:PATH = "$jbrPath\bin;$env:PATH"
# Gradle 8.5 évite le bug "Could not move temporary workspace" sur Windows
$env:GRADLE_OPTS = "-Dorg.gradle.daemon=true"
Write-Host "JAVA_HOME = $env:JAVA_HOME"
npx expo run:android @args
