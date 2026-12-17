@echo off
setlocal EnableExtensions
chcp 65001 >nul
title Firebase Cloud-Mail Backend deployen (europe-west3)
set "FN_DIR=%~dp0"
set "PROJECT_ID=fitnessapp-c2e81"
set "NODE_URL=https://nodejs.org/de/download"

echo.
echo ============================================================================
echo   Cloud-Mail-Backend (Firebase Cloud Functions · %PROJECT_ID%)
echo ============================================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [FEHLER] Node.js ist nicht installiert! Download: %NODE_URL%
  pause
  exit /b 2
)

for /f "delims=" %%V in ('node -v 2^>nul') do set "NODE_VER=%%V"
echo [OK] Node.js %NODE_VER% gefunden.
echo.
echo Hinweis: Fuer ausgehende IMAP/SMTP-Verbindungen von WEB.DE, GMX, Outlook,
echo iCloud & Co. benoetigt das Firebase-Projekt "%PROJECT_ID%" einmalig den
echo Blaze-Tarif ^(mit kostenlosem Freikontingent^).
echo.

cd /d "%FN_DIR%"
echo [1/3] Installiere Functions-Pakete ^(imapflow, mailparser, nodemailer^)...
call npm.cmd install
if errorlevel 1 (
  echo [FEHLER] npm install fehlgeschlagen.
  pause
  exit /b 1
)

echo.
echo [2/3] Pruefe Firebase-Anmeldung fuer Projekt %PROJECT_ID%...
cd /d "%FN_DIR%.."
call npx.cmd -y firebase-tools@latest projects:list --non-interactive >nul 2>&1
if errorlevel 1 (
  echo Bitte jetzt einmal im Browser bei Firebase anmelden...
  call npx.cmd -y firebase-tools@latest login
  if errorlevel 1 (
    echo [FEHLER] Firebase-Anmeldung abgebrochen.
    pause
    exit /b 1
  )
)

echo.
echo [3/3] Deploye mailGateway & onEmailOutboxCreated nach europe-west3...
call npx.cmd -y firebase-tools@latest deploy --only functions --project %PROJECT_ID%
if errorlevel 1 (
  echo.
  echo [HINWEIS] Deploy fehlgeschlagen. Pruefe in der Firebase Console unter
  echo           Nutzung ^& Abrechnung ^(Projekt %PROJECT_ID%^), ob Blaze aktiv ist.
  pause
  exit /b 1
)

echo.
echo ============================================================================
echo   [ERFOLG] Cloud-Mail-Funktionen laufen unter:
echo   https://europe-west3-%PROJECT_ID%.cloudfunctions.net/mailGateway
echo ============================================================================
pause
