@echo off
cd /d "%~dp0"
set "NODEDIR=C:\Users\1214771\Downloads\node-v26.13.1-win-x64\node-v26.13.1-win-x64"
set "PATH=%NODEDIR%;%PATH%"
start "" cmd /k ""%NODEDIR%\node.exe" "%~dp0server.mjs""
timeout /t 2 /nobreak >nul
start "" "http://localhost:8080/"
