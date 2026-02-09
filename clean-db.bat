@echo off
REM Script to clean/reset the local database for Gestionnaire Cabinet Liberal
REM This will delete the facturation.db file from the user data directory

setlocal enabledelayedexpansion

REM Get the database path (Windows location)
set "DB_DIR=%APPDATA%\Gestionnaire Cabinet Liberal"
set "DB_FILE=%DB_DIR%\facturation.db"

echo.
echo ========================================
echo   Database Cleanup Script
echo   Gestionnaire Cabinet Liberal
echo ========================================
echo.
echo Database location: %DB_FILE%
echo.

REM Check if database file exists
if exist "%DB_FILE%" (
    echo Database file found!
    echo.
    echo WARNING: This will permanently delete all your data:
    echo   - All patients
    echo   - All appointments
    echo   - All invoices
    echo   - Practitioner information
    echo.
    set /p CONFIRM="Are you sure you want to delete the database? (yes/no): "
    
    if /i "!CONFIRM!"=="yes" (
        echo.
        echo Deleting database...
        del /f /q "%DB_FILE%"
        
        if exist "%DB_FILE%" (
            echo.
            echo ERROR: Failed to delete the database file.
            echo The file may be in use. Please close the application and try again.
            pause
            exit /b 1
        ) else (
            echo.
            echo ========================================
            echo   Database deleted successfully!
            echo ========================================
            echo.
            echo The database has been reset. When you restart the application,
            echo it will create a new empty database.
            echo.
        )
    ) else (
        echo.
        echo Operation cancelled.
    )
) else (
    echo Database file not found at: %DB_FILE%
    echo.
    echo The database may not exist yet, or the application has never been run.
    echo.
)

echo.
pause

