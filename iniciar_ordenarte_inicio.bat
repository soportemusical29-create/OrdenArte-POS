@echo off
setlocal
title OrdenArte - Inicio
cd /d "C:\Users\pc\Documents\Default Project\softrestaurant-pos"

rem --- Watchdog: vigila el backend (lo arranca/reinicia si esta caido o con memoria alta) ---
rem pythonw.exe no abre consola: reemplaza el antiguo "cmd /k" que dejaba una ventana negra.
powershell -NoProfile -Command "if (-not (Get-NetTCPConnection -State Listen -LocalPort 8000 -ErrorAction SilentlyContinue)) { exit 1 }" >nul 2>&1
if errorlevel 1 (
  start "" "%~dp0backend\.venv\Scripts\pythonw.exe" "%~dp0backend\monitor_backend.py"
)

rem --- Esperar a que el puerto este listo (max ~15s) y abrir la app igualmente ---
set /a INTENTOS=0
:ESPERAR
set /a INTENTOS+=1
if %INTENTOS% gtr 15 goto ABRE
powershell -NoProfile -Command "Test-NetConnection -ComputerName 127.0.0.1 -Port 8000 -InformationLevel Quiet" >"%TEMP%\oa_puerto.txt" 2>nul
set /p PUERTOOK=<"%TEMP%\oa_puerto.txt"
if "%PUERTOOK%"=="True" goto ABRE
timeout /t 1 /nobreak >nul
goto ESPERAR

:ABRE
start "" "C:\Users\pc\Documents\Default Project\softrestaurant-pos\electron\dist\win-unpacked\OrdenArte.exe"
endlocal