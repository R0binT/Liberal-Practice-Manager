@echo off
REM Windows batch script to build WiX installer with proper PATH setup
REM This ensures WiX tools are accessible even if not in system PATH

echo Building WiX installer...
echo.

REM Find WiX installation
set WIX_PATH=
if exist "C:\Program Files (x86)\WiX Toolset v3.14\bin\candle.exe" (
    set "WIX_PATH=C:\Program Files (x86)\WiX Toolset v3.14\bin"
) else if exist "C:\Program Files (x86)\WiX Toolset v3.15\bin\candle.exe" (
    set "WIX_PATH=C:\Program Files (x86)\WiX Toolset v3.15\bin"
) else if exist "C:\Program Files (x86)\WiX Toolset v3.11\bin\candle.exe" (
    set "WIX_PATH=C:\Program Files (x86)\WiX Toolset v3.11\bin"
) else if exist "C:\Program Files (x86)\WiX Toolset v3.13\bin\candle.exe" (
    set "WIX_PATH=C:\Program Files (x86)\WiX Toolset v3.13\bin"
) else if exist "C:\Program Files\WiX Toolset v3.14\bin\candle.exe" (
    set "WIX_PATH=C:\Program Files\WiX Toolset v3.14\bin"
) else if exist "C:\Program Files\WiX Toolset v3.11\bin\candle.exe" (
    set "WIX_PATH=C:\Program Files\WiX Toolset v3.11\bin"
) else (
    echo Searching for WiX installation...
    for /d %%i in ("C:\Program Files (x86)\WiX Toolset*") do (
        if exist "%%i\bin\candle.exe" (
            set "WIX_PATH=%%i\bin"
            goto :found
        )
    )
    for /d %%i in ("C:\Program Files\WiX Toolset*") do (
        if exist "%%i\bin\candle.exe" (
            set "WIX_PATH=%%i\bin"
            goto :found
        )
    )
)

:found
if "%WIX_PATH%"=="" (
    echo ERROR: WiX Toolset not found!
    echo Please install WiX Toolset v3.x from: https://wixtoolset.org/releases/
    echo Make sure "Add WiX to the system PATH" is checked during installation.
    pause
    exit /b 1
)

echo Found WiX at: %WIX_PATH%
echo.

REM Add WiX to PATH for this session
set "PATH=%WIX_PATH%;%PATH%"

REM Verify WiX tools are accessible
candle.exe -? >nul 2>&1
if errorlevel 1 (
    echo ERROR: candle.exe is not accessible
    pause
    exit /b 1
)

light.exe -? >nul 2>&1
if errorlevel 1 (
    echo ERROR: light.exe is not accessible
    pause
    exit /b 1
)

echo WiX tools are accessible.
echo.

REM Run the build
call npm run make:win:skip-wix

if errorlevel 1 (
    echo.
    echo Build failed!
    pause
    exit /b 1
)

echo.
echo Build completed successfully!
echo MSI installer should be at: out\make\wix\x64\Gestionnaire Cabinet Liberal Setup.msi
pause
