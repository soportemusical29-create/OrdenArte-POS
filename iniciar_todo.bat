@echo off
title OrdenArte - Arranque completo
echo ============================================
echo   OrdenArte - Sistema de Restaurante
echo   Iniciando backend y frontend...
echo ============================================
echo.

start "OrdenArte Backend" cmd /k "cd /d "%~dp0backend" && call .venv\Scripts\activate.bat && python -m uvicorn app.main:app --host 0.0.0.0 --port 8000"

timeout /t 3 /nobreak > nul

start "OrdenArte Frontend" cmd /k "cd /d "%~dp0frontend" && call npm.cmd run dev"

echo.
echo Backend:   http://192.168.3.107:8000
echo Frontend:  http://192.168.3.107:5173
echo.
echo Las ventanas se abriran. No las cierres mientras uses el sistema.
echo Para acceder desde otros dispositivos usa la IP: http://192.168.3.107:5173
pause
