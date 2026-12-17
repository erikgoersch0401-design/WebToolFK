@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"
set "NODE_URL=https://nodejs.org/de/download"

where node >nul 2>&1
if errorlevel 1 (
  echo.
  echo [FEHLER] Node.js ist nicht installiert!
  echo Offizieller Direkt-Download: %NODE_URL%
  echo Bitte installiere Node.js ^(v18+ LTS^) oder starte Mail-Backup-Setup.cmd.
  echo.
  set "OPEN_DL="
  set /p "OPEN_DL=Download-Seite jetzt im Browser oeffnen? [J/N]: "
  if /i "%OPEN_DL%"=="J" start "" "%NODE_URL%"
  pause
  exit /b 2
)

node -e "const v=parseInt((process.versions.node||'0').split('.')[0],10); process.exit(v>=18?0:1);" >nul 2>&1
if errorlevel 1 (
  echo.
  echo [HINWEIS] Deine Node.js-Version ist zu alt ^(mindestens v18+ erforderlich^).
  echo Offizieller Direkt-Download: %NODE_URL%
  echo.
  pause
  exit /b 2
)

if not exist ".mail-config.json" (
  echo.
  echo [HINWEIS] Noch keine .mail-config.json gefunden.
  set "RUN_SETUP="
  set /p "RUN_SETUP=Gefuehrten E-Mail-Setup-Assistenten jetzt starten? [J/N]: "
  if /i "%RUN_SETUP%"=="J" (
    call "%~dp0Mail-Backup-Setup.cmd"
    exit /b %ERRORLEVEL%
  )
)

echo Starte Mail-Backup-Dienst auf http://localhost:8765 ...
node server.js
pause
