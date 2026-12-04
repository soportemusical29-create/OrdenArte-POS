@echo off
setlocal enabledelayedexpansion
chcp 65001 >nul
title Respaldar BD OrdenArte (SOFT_RESTAURANT_POS)
color 0A

echo ============================================================
echo   RESPALDAR BASE DE DATOS - OrdenArte (SOFT_RESTAURANT_POS)
echo   IMPORTANTE: ejecutar ESTE archivo COMO ADMINISTRADOR
echo   (boton derecho sobre el archivo - "Ejecutar como administrador")
echo ============================================================
echo.

:: ---------- ubicar sqlcmd (dos versiones de herramientas) ----------
set "SQLCMD="
if exist "%ProgramFiles%\Microsoft SQL Server\Client SDK\ODBC\170\Tools\Binn\SQLCMD.EXE" set "SQLCMD=%ProgramFiles%\Microsoft SQL Server\Client SDK\ODBC\170\Tools\Binn\SQLCMD.EXE"
if not defined SQLCMD if exist "%ProgramFiles%\Microsoft SQL Server\Client SDK\ODBC\130\Tools\Binn\SQLCMD.EXE" set "SQLCMD=%ProgramFiles%\Microsoft SQL Server\Client SDK\ODBC\130\Tools\Binn\SQLCMD.EXE"
if not defined SQLCMD if exist "%ProgramFiles%\Microsoft SQL Server\Client SDK\ODBC\110\Tools\Binn\SQLCMD.EXE" set "SQLCMD=%ProgramFiles%\Microsoft SQL Server\Client SDK\ODBC\110\Tools\Binn\SQLCMD.EXE"
if not defined SQLCMD if exist "%ProgramFiles(x86)%\Microsoft SQL Server\Client SDK\ODBC\110\Tools\Binn\SQLCMD.EXE" set "SQLCMD=%ProgramFiles(x86)%\Microsoft SQL Server\Client SDK\ODBC\110\Tools\Binn\SQLCMD.EXE"
if not defined SQLCMD if exist "C:\Program Files\Microsoft SQL Server\Client SDK\ODBC\110\Tools\Binn\SQLCMD.EXE" set "SQLCMD=C:\Program Files\Microsoft SQL Server\Client SDK\ODBC\110\Tools\Binn\SQLCMD.EXE"
if not defined SQLCMD (
    echo [ERROR] No se encontro sqlcmd. Instala "Microsoft ODBC Driver for SQL Server" o SSMS.
    echo         Tambien puedes buscarlo a mano: where sqlcmd
    pause
    exit /b 1
)
echo [OK] sqlcmd: %SQLCMD%
echo.

:: ---------- servidor (usa SQLEXPRESS si no se escribe nada) ----------
set "SRV=localhost\SQLEXPRESS"
set /p "SRV=Servidor SQL [%SRV%]: "
echo.

:: ---------- carpeta destino ----------
if not exist "c:\respaldo" mkdir "c:\respaldo" 2>nul
if not exist "c:\respaldo\ordenarte" mkdir "c:\respaldo\ordenarte" 2>nul
for /f "tokens=1-3 delims=/ " %%a in ("%date%") do set "FECHA=%%a-%%b-%%c"
set "BAK=c:\respaldo\ordenarte\soft_restaurant_pos_%FECHA%.bak"
echo Destino: %BAK%
echo.
echo Generando respaldo (puede tardar 1-3 minutos)...
echo.

"%SQLCMD%" -S "%SRV%" -E -b -Q "BACKUP DATABASE [SOFT_RESTAURANT_POS] TO DISK=N'%BAK:\=\\%' WITH INIT, COMPRESSION, NAME=N'OrdenArte respaldo';"
if errorlevel 1 goto :error

echo.
echo ============================================================
if exist "%BAK%" (
    echo  [OK] RESPALDO CREADO:  %BAK%
    for %%F in ("%BAK%") do echo  Tamano: %%~zF bytes
    echo.
    echo  Lleva este archivo .bak al otro equipo
    echo  y ahi ejecuta  restaurar.bat  (como administrador).
) else (
    echo  [ERROR] No aparece el archivo en %BAK%
    echo  Revisa permisos de la carpeta c:\respaldo (debe ser elevado).
)
echo ============================================================
pause
exit /b 0

:error
echo.
echo [ERROR] El respaldo fallo.
echo   Causas comunes:
echo    - No se ejecuto COMO ADMINISTRADOR (permiso de backup).
echo    - La BD no se llama SOFT_RESTAURANT_POS, o
echo    - El servidor/instancia no es correcto.
pause
exit /b 1
