@echo off
:: Script de nettoyage Doctolib Import
:: Double-cliquez sur ce fichier pour lancer le nettoyage

title Nettoyage Import Doctolib

:: Lancer le script PowerShell
powershell -ExecutionPolicy Bypass -File "%~dp0cleanup-doctolib-import.ps1"

:: Si PowerShell n'est pas disponible, afficher un message
if errorlevel 1 (
    echo.
    echo ERREUR: PowerShell n'est pas disponible.
    echo Veuillez contacter le support technique.
    echo.
    pause
)
