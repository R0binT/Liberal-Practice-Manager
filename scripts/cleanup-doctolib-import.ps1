<#
.SYNOPSIS
    Script de nettoyage pour corriger une erreur d'import Doctolib.
    
.DESCRIPTION
    Supprime sélectivement les données de la base de données
    pour permettre un nouvel import propre.
    
    Ce qui peut être supprimé (au choix):
    - Patients
    - Rendez-vous (billing_sessions)
    - Factures
    - Devis
    
    Ce qui est toujours conservé:
    - Paramètres du praticien
    - Configuration email
    - Règles de rappels
    - Paramètres de sécurité
#>

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "   Script de nettoyage - Erreur d'import Doctolib" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "IMPORTANT: Fermez l'application avant de continuer!" -ForegroundColor Yellow
Write-Host ""
Read-Host "Appuyez sur Entree pour continuer"

# Rechercher la base de données
Write-Host ""
Write-Host "Recherche de la base de donnees..." -ForegroundColor White

$possiblePaths = @(
    "$env:APPDATA\Liberal Practice Manager\facturation.db",
    "$env:APPDATA\practice-manager\facturation.db",
    "$env:LOCALAPPDATA\Liberal Practice Manager\facturation.db",
    "$env:LOCALAPPDATA\practice-manager\facturation.db"
)

$dbPath = $null
foreach ($path in $possiblePaths) {
    if (Test-Path $path) {
        $dbPath = $path
        break
    }
}

if (-not $dbPath) {
    Write-Host ""
    Write-Host "ERREUR: Base de donnees non trouvee." -ForegroundColor Red
    Write-Host "Verifiez que l'application a ete lancee au moins une fois." -ForegroundColor Yellow
    Write-Host ""
    Write-Host "Chemins verifies:" -ForegroundColor Gray
    foreach ($path in $possiblePaths) {
        Write-Host "  - $path" -ForegroundColor Gray
    }
    Write-Host ""
    Read-Host "Appuyez sur Entree pour fermer"
    exit 1
}

Write-Host "Base de donnees trouvee:" -ForegroundColor Green
Write-Host "  $dbPath" -ForegroundColor White
Write-Host ""

# Vérifier si la base est chiffrée
$header = [byte[]]::new(16)
$stream = [System.IO.File]::OpenRead($dbPath)
$stream.Read($header, 0, 16) | Out-Null
$stream.Close()

$headerText = [System.Text.Encoding]::ASCII.GetString($header)
$isEncrypted = -not $headerText.StartsWith("SQLite format 3")

if ($isEncrypted) {
    Write-Host "============================================================" -ForegroundColor Red
    Write-Host "   BASE DE DONNEES CHIFFREE" -ForegroundColor Red
    Write-Host "============================================================" -ForegroundColor Red
    Write-Host ""
    Write-Host "Ce script ne peut pas acceder aux bases chiffrees." -ForegroundColor Yellow
    Write-Host ""
    Write-Host "SOLUTION:" -ForegroundColor White
    Write-Host "  1. Lancez l'application" -ForegroundColor White
    Write-Host "  2. Allez dans Parametres > Sauvegarde et Restauration" -ForegroundColor White
    Write-Host "  3. Utilisez l'option 'Nettoyer les donnees...'" -ForegroundColor White
    Write-Host ""
    Write-Host "Si l'application ne fonctionne pas, contactez le support." -ForegroundColor Gray
    Write-Host ""
    Read-Host "Appuyez sur Entree pour fermer"
    exit 1
}

Write-Host "Base de donnees non chiffree - acces direct possible" -ForegroundColor Green
Write-Host ""

# Télécharger sqlite3 si nécessaire
$sqlite3Path = Join-Path $env:TEMP "sqlite3.exe"
$sqliteZipPath = Join-Path $env:TEMP "sqlite-tools.zip"

if (-not (Test-Path $sqlite3Path)) {
    Write-Host "Telechargement de sqlite3..." -ForegroundColor White
    
    try {
        $sqliteUrl = "https://www.sqlite.org/2024/sqlite-tools-win-x64-3450100.zip"
        # SHA-256 attendu de l'archive officielle (protege contre un telechargement corrompu/altere)
        $sqliteZipSha256 = "40424B3D8012786A2C497E695703A60499C35972A93ECF3DB2CA3876FBAF224F"
        
        # Télécharger le zip
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        Invoke-WebRequest -Uri $sqliteUrl -OutFile $sqliteZipPath -UseBasicParsing
        
        # Vérifier l'intégrité de l'archive
        $actualHash = (Get-FileHash $sqliteZipPath -Algorithm SHA256).Hash
        if ($actualHash -ne $sqliteZipSha256) {
            Remove-Item $sqliteZipPath -Force -ErrorAction SilentlyContinue
            throw "Empreinte SHA-256 inattendue pour sqlite-tools ($actualHash). Telechargement corrompu ou altere."
        }
        
        # Extraire sqlite3.exe
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        $zip = [System.IO.Compression.ZipFile]::OpenRead($sqliteZipPath)
        $sqlite3Entry = $zip.Entries | Where-Object { $_.Name -eq "sqlite3.exe" }
        if ($sqlite3Entry) {
            [System.IO.Compression.ZipFileExtensions]::ExtractToFile($sqlite3Entry, $sqlite3Path, $true)
        }
        $zip.Dispose()
        
        # Nettoyer le zip
        Remove-Item $sqliteZipPath -Force -ErrorAction SilentlyContinue
        
        Write-Host "sqlite3 telecharge avec succes" -ForegroundColor Green
    }
    catch {
        Write-Host ""
        Write-Host "ERREUR: Impossible de telecharger sqlite3" -ForegroundColor Red
        Write-Host "Erreur: $_" -ForegroundColor Red
        Write-Host ""
        Write-Host "Verifiez votre connexion Internet et reessayez." -ForegroundColor Yellow
        Write-Host ""
        Read-Host "Appuyez sur Entree pour fermer"
        exit 1
    }
}

# Compter les enregistrements
Write-Host "Comptage des donnees actuelles..." -ForegroundColor White

$countPatients = & $sqlite3Path $dbPath "SELECT COUNT(*) FROM patients;" 2>$null
$countSessions = & $sqlite3Path $dbPath "SELECT COUNT(*) FROM billing_sessions;" 2>$null
$countInvoices = & $sqlite3Path $dbPath "SELECT COUNT(*) FROM invoices;" 2>$null
$countQuotes = & $sqlite3Path $dbPath "SELECT COUNT(*) FROM quotes;" 2>$null

Write-Host ""
Write-Host "Donnees actuelles:" -ForegroundColor White
Write-Host "  [1] Patients: $countPatients" -ForegroundColor Cyan
Write-Host "  [2] Rendez-vous: $countSessions" -ForegroundColor Cyan
Write-Host "  [3] Factures: $countInvoices" -ForegroundColor Cyan
Write-Host "  [4] Devis: $countQuotes" -ForegroundColor Cyan
Write-Host ""

# Menu de sélection
Write-Host "============================================================" -ForegroundColor Yellow
Write-Host "   SELECTION DES DONNEES A SUPPRIMER" -ForegroundColor Yellow
Write-Host "============================================================" -ForegroundColor Yellow
Write-Host ""
Write-Host "Que souhaitez-vous supprimer?" -ForegroundColor White
Write-Host ""
Write-Host "  [1] Patients uniquement (supprime aussi leurs RDV, factures, devis)" -ForegroundColor White
Write-Host "  [2] Rendez-vous uniquement" -ForegroundColor White
Write-Host "  [3] Factures uniquement" -ForegroundColor White
Write-Host "  [4] Devis uniquement" -ForegroundColor White
Write-Host "  [5] Tout (patients + RDV + factures + devis)" -ForegroundColor White
Write-Host "  [6] Personnalise (choisir plusieurs)" -ForegroundColor White
Write-Host "  [0] Annuler" -ForegroundColor Gray
Write-Host ""

$choice = Read-Host "Votre choix (0-6)"

$deletePatients = $false
$deleteAppointments = $false
$deleteInvoices = $false
$deleteQuotes = $false

switch ($choice) {
    "0" {
        Write-Host ""
        Write-Host "Operation annulee." -ForegroundColor Yellow
        Read-Host "Appuyez sur Entree pour fermer"
        exit 0
    }
    "1" {
        $deletePatients = $true
        $deleteAppointments = $true
        $deleteInvoices = $true
        $deleteQuotes = $true
    }
    "2" {
        $deleteAppointments = $true
    }
    "3" {
        $deleteInvoices = $true
    }
    "4" {
        $deleteQuotes = $true
    }
    "5" {
        $deletePatients = $true
        $deleteAppointments = $true
        $deleteInvoices = $true
        $deleteQuotes = $true
    }
    "6" {
        Write-Host ""
        Write-Host "Selection personnalisee (tapez O pour oui, N pour non):" -ForegroundColor White
        Write-Host ""
        
        $answerPatients = Read-Host "  Supprimer les patients? (O/N)"
        $deletePatients = ($answerPatients -eq "O" -or $answerPatients -eq "o")
        
        if ($deletePatients) {
            Write-Host "    -> Note: Cela supprimera aussi les RDV, factures et devis associes" -ForegroundColor Yellow
            $deleteAppointments = $true
            $deleteInvoices = $true
            $deleteQuotes = $true
        }
        else {
            $answerAppts = Read-Host "  Supprimer les rendez-vous? (O/N)"
            $deleteAppointments = ($answerAppts -eq "O" -or $answerAppts -eq "o")
            
            $answerInvoices = Read-Host "  Supprimer les factures? (O/N)"
            $deleteInvoices = ($answerInvoices -eq "O" -or $answerInvoices -eq "o")
            
            $answerQuotes = Read-Host "  Supprimer les devis? (O/N)"
            $deleteQuotes = ($answerQuotes -eq "O" -or $answerQuotes -eq "o")
        }
    }
    default {
        Write-Host ""
        Write-Host "Choix invalide. Operation annulee." -ForegroundColor Yellow
        Read-Host "Appuyez sur Entree pour fermer"
        exit 0
    }
}

# Vérifier qu'au moins une option est sélectionnée
if (-not $deletePatients -and -not $deleteAppointments -and -not $deleteInvoices -and -not $deleteQuotes) {
    Write-Host ""
    Write-Host "Aucune donnee selectionnee. Operation annulee." -ForegroundColor Yellow
    Read-Host "Appuyez sur Entree pour fermer"
    exit 0
}

# Résumé de la sélection
Write-Host ""
Write-Host "============================================================" -ForegroundColor Yellow
Write-Host "   RESUME DE LA SELECTION" -ForegroundColor Yellow
Write-Host "============================================================" -ForegroundColor Yellow
Write-Host ""
Write-Host "Donnees a supprimer:" -ForegroundColor White
if ($deletePatients) { Write-Host "  - Patients ($countPatients)" -ForegroundColor Red }
if ($deleteAppointments) { Write-Host "  - Rendez-vous ($countSessions)" -ForegroundColor Red }
if ($deleteInvoices) { Write-Host "  - Factures ($countInvoices)" -ForegroundColor Red }
if ($deleteQuotes) { Write-Host "  - Devis ($countQuotes)" -ForegroundColor Red }
Write-Host ""

# Créer une sauvegarde
$backupDir = Join-Path $env:USERPROFILE "Desktop\Sauvegarde_LPM_$(Get-Date -Format 'yyyyMMdd_HHmmss')"
New-Item -ItemType Directory -Path $backupDir -Force | Out-Null

Write-Host "Creation de la sauvegarde..." -ForegroundColor White
Copy-Item $dbPath -Destination $backupDir -Force
if (Test-Path "$dbPath-wal") { Copy-Item "$dbPath-wal" -Destination $backupDir -Force }
if (Test-Path "$dbPath-shm") { Copy-Item "$dbPath-shm" -Destination $backupDir -Force }

Write-Host "Sauvegarde creee: $backupDir" -ForegroundColor Green
Write-Host ""

# Confirmation finale
Write-Host "============================================================" -ForegroundColor Red
Write-Host "   CONFIRMATION FINALE" -ForegroundColor Red
Write-Host "============================================================" -ForegroundColor Red
Write-Host ""
Write-Host "ATTENTION: Cette action est IRREVERSIBLE!" -ForegroundColor Red
Write-Host ""
$finalConfirm = Read-Host "Tapez SUPPRIMER pour confirmer"

if ($finalConfirm -ne "SUPPRIMER") {
    Write-Host ""
    Write-Host "Operation annulee." -ForegroundColor Yellow
    Write-Host "La sauvegarde reste disponible: $backupDir" -ForegroundColor Gray
    Write-Host ""
    Read-Host "Appuyez sur Entree pour fermer"
    exit 0
}

# Exécuter le nettoyage
Write-Host ""
Write-Host "Nettoyage en cours..." -ForegroundColor White

$sqlCommands = "PRAGMA foreign_keys = OFF;`nBEGIN TRANSACTION;`n"

if ($deleteAppointments -or $deletePatients) {
    $sqlCommands += "DELETE FROM calendar_event_mappings;`n"
    $sqlCommands += "DELETE FROM reminder_delivery_log;`n"
}

if ($deleteInvoices -or $deletePatients) {
    $sqlCommands += "DELETE FROM invoices;`n"
}

if ($deleteQuotes -or $deletePatients) {
    $sqlCommands += "DELETE FROM quotes;`n"
}

if ($deleteAppointments -or $deletePatients) {
    $sqlCommands += "DELETE FROM billing_sessions;`n"
}

if ($deletePatients) {
    $sqlCommands += "DELETE FROM patients;`n"
}

$sqlCommands += "INSERT INTO audit_log (timestamp, action, entity_type, entity_id, details, created_at) VALUES (datetime('now'), 'delete', 'doctolib_cleanup', NULL, 'Script cleanup-doctolib-import.ps1 - selective', datetime('now'));`n"
$sqlCommands += "COMMIT;`nPRAGMA foreign_keys = ON;"

$sqlFile = Join-Path $env:TEMP "cleanup_sql_$(Get-Random).sql"
$sqlCommands | Out-File -FilePath $sqlFile -Encoding UTF8

try {
    $result = & $sqlite3Path $dbPath ".read `"$sqlFile`"" 2>&1
    
    if ($LASTEXITCODE -ne 0) {
        throw "Erreur sqlite3: $result"
    }
    
    if ($deleteAppointments -or $deletePatients) {
        Write-Host "  Mappings calendrier supprimes" -ForegroundColor Green
        Write-Host "  Logs de rappels supprimes" -ForegroundColor Green
    }
    if ($deleteInvoices -or $deletePatients) { Write-Host "  Factures supprimees" -ForegroundColor Green }
    if ($deleteQuotes -or $deletePatients) { Write-Host "  Devis supprimes" -ForegroundColor Green }
    if ($deleteAppointments -or $deletePatients) { Write-Host "  Rendez-vous supprimes" -ForegroundColor Green }
    if ($deletePatients) { Write-Host "  Patients supprimes" -ForegroundColor Green }
}
catch {
    Write-Host ""
    Write-Host "ERREUR: Le nettoyage a echoue" -ForegroundColor Red
    Write-Host "Erreur: $_" -ForegroundColor Red
    Write-Host ""
    Write-Host "Verifiez que l'application est bien fermee." -ForegroundColor Yellow
    Write-Host "La sauvegarde est disponible: $backupDir" -ForegroundColor Gray
    Write-Host ""
    Remove-Item $sqlFile -Force -ErrorAction SilentlyContinue
    Read-Host "Appuyez sur Entree pour fermer"
    exit 1
}

Remove-Item $sqlFile -Force -ErrorAction SilentlyContinue

Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host "   NETTOYAGE TERMINE AVEC SUCCES!" -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host ""
Write-Host "Donnees supprimees:" -ForegroundColor White
if ($deletePatients) { Write-Host "  Patients: $countPatients" -ForegroundColor Cyan }
if ($deleteAppointments) { Write-Host "  Rendez-vous: $countSessions" -ForegroundColor Cyan }
if ($deleteInvoices) { Write-Host "  Factures: $countInvoices" -ForegroundColor Cyan }
if ($deleteQuotes) { Write-Host "  Devis: $countQuotes" -ForegroundColor Cyan }
Write-Host ""
Write-Host "Sauvegarde disponible: $backupDir" -ForegroundColor Gray
Write-Host ""
Write-Host "PROCHAINES ETAPES:" -ForegroundColor Yellow
Write-Host "  1. Relancez l'application" -ForegroundColor White
Write-Host "  2. Importez les PATIENTS en premier" -ForegroundColor White
Write-Host "  3. Puis importez les RENDEZ-VOUS" -ForegroundColor White
Write-Host ""
Write-Host "RAPPEL: Importez toujours les PATIENTS AVANT les RENDEZ-VOUS!" -ForegroundColor Yellow
Write-Host ""
Read-Host "Appuyez sur Entree pour fermer"
