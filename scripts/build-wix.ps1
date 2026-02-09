# PowerShell script to build WiX installer with proper PATH setup
# This ensures WiX tools are accessible even if not in system PATH

Write-Host "Building WiX installer..." -ForegroundColor Cyan
Write-Host ""

# Find WiX installation
$wixPath = $null

# Common installation paths
$possiblePaths = @(
    "C:\Program Files (x86)\WiX Toolset v3.14\bin",
    "C:\Program Files (x86)\WiX Toolset v3.15\bin",
    "C:\Program Files (x86)\WiX Toolset v3.13\bin",
    "C:\Program Files (x86)\WiX Toolset v3.12\bin",
    "C:\Program Files (x86)\WiX Toolset v3.11\bin",
    "C:\Program Files\WiX Toolset v3.14\bin",
    "C:\Program Files\WiX Toolset v3.15\bin",
    "C:\Program Files\WiX Toolset v3.11\bin"
)

# Try common paths first
foreach ($path in $possiblePaths) {
    if (Test-Path "$path\candle.exe" -PathType Leaf) {
        $wixPath = $path
        break
    }
}

# If not found, search Program Files
if (-not $wixPath) {
    $searchDirs = @("C:\Program Files (x86)", "C:\Program Files")
    foreach ($dir in $searchDirs) {
        if (Test-Path $dir -PathType Container) {
            $wixDirs = Get-ChildItem -Path $dir -Directory -Filter "WiX Toolset*" -ErrorAction SilentlyContinue
            foreach ($wixDir in $wixDirs) {
                $binPath = Join-Path $wixDir.FullName "bin"
                if (Test-Path "$binPath\candle.exe" -PathType Leaf) {
                    $wixPath = $binPath
                    break
                }
            }
            if ($wixPath) { break }
        }
    }
}

if (-not $wixPath) {
    Write-Host "ERROR: WiX Toolset not found!" -ForegroundColor Red
    Write-Host "Please install WiX Toolset v3.x from: https://wixtoolset.org/releases/" -ForegroundColor Yellow
    Write-Host "Make sure 'Add WiX to the system PATH' is checked during installation." -ForegroundColor Yellow
    Read-Host "Press Enter to exit"
    exit 1
}

Write-Host "Found WiX at: $wixPath" -ForegroundColor Green
Write-Host ""

# Add WiX to PATH for this session
$env:PATH = "$wixPath;$env:PATH"

# Verify WiX tools are accessible
try {
    $null = & "$wixPath\candle.exe" -? 2>&1
    $null = & "$wixPath\light.exe" -? 2>&1
    Write-Host "WiX tools are accessible." -ForegroundColor Green
    Write-Host ""
} catch {
    Write-Host "ERROR: WiX tools are not accessible" -ForegroundColor Red
    Read-Host "Press Enter to exit"
    exit 1
}

# Run the build
Write-Host "Starting build process..." -ForegroundColor Cyan
npm run make:win:skip-wix

if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Host "Build failed!" -ForegroundColor Red
    Read-Host "Press Enter to exit"
    exit 1
}

Write-Host ""
Write-Host "Build completed successfully!" -ForegroundColor Green
Write-Host "MSI installer should be at: out\make\wix\x64\Gestionnaire Cabinet Liberal Setup.msi" -ForegroundColor Cyan
Read-Host "Press Enter to exit"
