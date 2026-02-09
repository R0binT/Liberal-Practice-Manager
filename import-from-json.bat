@echo off
REM Import data from legacy facturation.json into the SQLite database
REM Usage: import-from-json.bat [path\to\facturation.json]
REM If no path is given, uses: %%APPDATA%%\Gestionnaire Cabinet Liberal\facturation.json

setlocal enabledelayedexpansion

set "JSON_PATH=%~1"

echo.
echo ========================================
echo   Import from JSON
echo   Gestionnaire Cabinet Liberal
echo ========================================
echo.

if defined JSON_PATH (
    echo JSON file: %JSON_PATH%
) else (
    set "DB_DIR=%APPDATA%\Gestionnaire Cabinet Liberal"
    set "DEFAULT_JSON=%DB_DIR%\facturation.json"
    echo Using default JSON: %DEFAULT_JSON%
    echo.
    if not exist "%DEFAULT_JSON%" (
        echo ERROR: Default JSON file not found.
        echo Place facturation.json in: %DB_DIR%
        echo Or run: import-from-json.bat "path\to\facturation.json"
        echo.
        pause
        exit /b 1
    )
)

echo.
echo This will REPLACE all data in the database with the contents of the JSON file.
echo Make sure the application is closed.
echo.
set /p CONFIRM="Continue? (yes/no): "
if /i not "!CONFIRM!"=="yes" (
    echo Cancelled.
    pause
    exit /b 0
)

echo.
if defined JSON_PATH (
    npm run import-from-json -- "!JSON_PATH!"
) else (
    npm run import-from-json
)

if errorlevel 1 (
    echo.
    echo Import failed. Check the messages above.
    pause
    exit /b 1
)

echo.
echo Done. You can restart the application.
echo.
pause
