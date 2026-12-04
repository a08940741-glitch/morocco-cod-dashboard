@echo off
chcp 65001 >nul
title Morocco COD - Server
cd /d "%~dp0"
echo.
echo  Morocco COD server is starting for the phone app (Wi-Fi)...
echo  Keep this window open. Close it to stop the server.
echo.
set HOST=0.0.0.0
node --env-file=.env dist/server.js
pause
