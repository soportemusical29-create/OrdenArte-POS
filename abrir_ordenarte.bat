@echo off
setlocal
rem --- Ocultar la consola: relanzar este mismo script sin ventana ---
if "%OA_OCULTO%"=="1" goto :PRINCIPAL
set OA_OCULTO=1
start "" "%WINDIR%\System32\wscript.exe" "%~dp0ejecutar_oculto.vbs" "%~f0"
exit /b

:PRINCIPAL
rem --- Backend oculto (pythonw.exe no abre consola) si no esta arriba ---
powershell -NoProfile -Command "if (-not (Get-NetTCPConnection -State Listen -LocalPort 8000 -ErrorAction SilentlyContinue)) { exit 1 }" >nul 2>&1
if errorlevel 1 (
  start "" /D "%~dp0backend" "%~dp0backend\.venv\Scripts\pythonw.exe" -m uvicorn app.main:app --host 0.0.0.0 --port 8000
)

set /a INTENTOS=0
:ESPERAR
set /a INTENTOS+=1
if %INTENTOS% gtr 40 goto :ABRE
powershell -NoProfile -Command "Test-NetConnection -ComputerName 127.0.0.1 -Port 8000 -InformationLevel Quiet" >"%TEMP%\opc_puerto.txt" 2>nul
set /p PUERTOOK=<"%TEMP%\opc_puerto.txt"
if not "%PUERTOOK%"=="True" (
  timeout /t 1 /nobreak >nul
  goto ESPERAR
)

:ABRE
start "" "%~dp0electron\dist\win-unpacked\OrdenArte.exe"
endlocal
exit /b
