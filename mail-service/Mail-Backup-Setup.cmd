@echo off
setlocal EnableExtensions
chcp 65001 >nul
title E-Mail-Backup-Assistent (Setup ^& Start)
set "SCRIPT_DIR=%~dp0"
set "NODE_URL=https://nodejs.org/de/download"
set "NODE_FALLBACK_URL=https://nodejs.org/"

:check_node
set "NODE_VER="
where node >nul 2>&1
if errorlevel 1 goto :node_missing

for /f "delims=" %%V in ('node -v 2^>nul') do set "NODE_VER=%%V"
node -e "const v=parseInt((process.versions.node||'0').split('.')[0],10); process.exit(v>=18?0:1);" >nul 2>&1
if errorlevel 1 goto :node_too_old

if /i "%~1"=="--check" goto :run_wizard
echo [OK] Node.js %NODE_VER% gefunden ^(Mindestanforderung v18+ erfuellt^).
echo.

:run_wizard
node "%SCRIPT_DIR%setup-wizard.js" %*
set "WIZARD_EXIT=%ERRORLEVEL%"
if /i "%~1"=="--check" exit /b %WIZARD_EXIT%
if not "%WIZARD_EXIT%"=="0" (
  echo.
  echo [!] Assistent mit Code %WIZARD_EXIT% beendet.
  pause
)
exit /b %WIZARD_EXIT%

:node_missing
echo.
echo ============================================================================
echo   FEHLER: Node.js ist auf diesem Computer noch nicht installiert!
echo ============================================================================
echo.
echo Fuer das lokale E-Mail-Backup-Programm wird Node.js ^(ab Version 18 LTS^)
echo einmalig benoetigt.
echo.
echo Offizieller Direkt-Download-Link:
echo   %NODE_URL%
echo   Alternativ: %NODE_FALLBACK_URL%
echo.
if /i "%~1"=="--check" exit /b 2
goto :node_menu

:node_too_old
echo.
echo ============================================================================
echo   HINWEIS: Node.js %NODE_VER% ist veraltet ^(mindestens v18+ erforderlich^).
echo ============================================================================
echo.
echo Offizieller Direkt-Download-Link fuer die aktuelle LTS-Version:
echo   %NODE_URL%
echo.
if /i "%~1"=="--check" exit /b 2

:node_menu
echo Was moechtest du jetzt tun?
echo   [1] Offizielle Node.js Download-Seite direkt im Browser oeffnen
echo   [2] Node.js LTS automatisch per Windows winget installieren
echo   [3] Node.js jetzt erneut pruefen
echo   [0] Beenden
echo.
set "NODE_CHOICE="
set /p "NODE_CHOICE=Auswahl eingeben [1/2/3/0]: "
if "%NODE_CHOICE%"=="1" (
  start "" "%NODE_URL%"
  echo.
  echo Nach der Installation bitte dieses CMD-Fenster einmal neu starten
  echo ^(oder [3] druecken, falls PATH bereits aktualisiert wurde^).
  echo.
  goto :node_menu
)
if "%NODE_CHOICE%"=="2" (
  where winget >nul 2>&1
  if errorlevel 1 (
    echo [!] winget ist auf diesem System nicht verfuegbar. Oeffne stattdessen den Browser...
    start "" "%NODE_URL%"
    goto :node_menu
  )
  echo Starte winget-Installation von OpenJS.NodeJS.LTS...
  winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
  echo.
  echo Hinweis: Falls Node.js frisch installiert wurde, bitte dieses CMD-Fenster
  echo einmal schliessen und neu oeffnen, damit der neue PATH geladen wird.
  pause
  goto :check_node
)
if "%NODE_CHOICE%"=="3" goto :check_node
if "%NODE_CHOICE%"=="0" exit /b 1
goto :node_menu
