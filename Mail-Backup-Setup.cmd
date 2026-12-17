@echo off
call "%~dp0mail-service\Mail-Backup-Setup.cmd" %*
exit /b %ERRORLEVEL%
