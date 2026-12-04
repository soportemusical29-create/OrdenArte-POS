@echo off
setlocal enabledelayedexpansion
chcp 65001 >nul
title Restaurar BD OrdenArte (SOFT_RESTAURANT_POS)
color 0B

echo ============================================================
echo   RESTAURAR BASE DE DATOS - OrdenArte (SOFT_RESTAURANT_POS)
echo   IMPORTANTE: ejecutar ESTE archivo COMO ADMINISTRADOR
echo   (boton derecho sobre el archivo - "Ejecutar como administrador")
echo.
echo   Este script REEMPLAZA la BD actual por la del archivo .bak.
echo   NO toca la carpeta de la app ni el codigo.
echo ============================================================
echo.

:: ---------- ubicar sqlcmd ----------
set "SQLCMD="
if exist "%ProgramFiles%\Microsoft SQL Server\Client SDK\ODBC\170\Tools\Binn\SQLCMD.EXE" set "SQLCMD=%ProgramFiles%\Microsoft SQL Server\Client SDK\ODBC\170\Tools\Binn\SQLCMD.EXE"
if not defined SQLCMD if exist "%ProgramFiles%\Microsoft SQL Server\Client SDK\ODBC\130\Tools\Binn\SQLCMD.EXE" set "SQLCMD=%ProgramFiles%\Microsoft SQL Server\Client SDK\ODBC\130\Tools\Binn\SQLCMD.EXE"
if not defined SQLCMD if exist "%ProgramFiles%\Microsoft SQL Server\Client SDK\ODBC\110\Tools\Binn\SQLCMD.EXE" set "SQLCMD=%ProgramFiles%\Microsoft SQL Server\Client SDK\ODBC\110\Tools\Binn\SQLCMD.EXE"
if not defined SQLCMD if exist "%ProgramFiles(x86)%\Microsoft SQL Server\Client SDK\ODBC\110\Tools\Binn\SQLCMD.EXE" set "SQLCMD=%ProgramFiles(x86)%\Microsoft SQL Server\Client SDK\ODBC\110\Tools\Binn\SQLCMD.EXE"
if not defined SQLCMD if exist "C:\Program Files\Microsoft SQL Server\Client SDK\ODBC\110\Tools\Binn\SQLCMD.EXE" set "SQLCMD=C:\Program Files\Microsoft SQL Server\Client SDK\ODBC\110\Tools\Binn\SQLCMD.EXE"
if not defined SQLCMD (
    echo [ERROR] No se encontro sqlcmd. Instala "Microsoft SQL Server Management Studio" o
    echo         los "Feature Pack SQL Server" con la herramienta de linea de comandos.
    pause
    exit /b 1
)
echo [OK] sqlcmd: %SQLCMD%
echo.

:: ---------- servidor ----------
set "SRV=localhost\SQLEXPRESS"
set /p "SRV=Servidor SQL [%SRV%]: "
echo.

:: ---------- archivo .bak ----------
echo Vamos a pedirte 2 rutas y se unira la carpeta del restore.
echo (Ej: c:\respaldo\ordenarte\soft_restaurant_pos.bak  -- el archivo que
echo  generaste en el otro equipo con respaldar.bat)
echo.
set "BAK="
set /p "BAK=Ruta completa del archivo .bak : "
if not exist "%BAK%" (
    echo.
    echo [ERROR] No existe: "%BAK%"
    echo         Revisa que la ruta y el nombre sean correctos.
    pause
    exit /b 1
)

:: ---------- confirmar reemplazo ----------
echo.
echo  VAS A REEMPLAZAR la base SOFT_RESTAURANT_POS de %SRV%
echo  por la que contiene  "%BAK%"
echo.
set /p "SI= Confirmas?  Escribe SI y Enter para continuar : "
if /i not "%SI%"=="SI" ( echo. & echo Cancelado. & pause & exit /b 0 )

echo.
echo Restaurando... (puede tardar 1-3 minutos)
echo.

"%SQLCMD%" -S "%SRV%" -E -b -Q "ALTER DATABASE [SOFT_RESTAURANT_POS] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; RESTORE DATABASE [SOFT_RESTAURANT_POS] FROM DISK=N'%BAK:\=\\%' WITH REPLACE; ALTER DATABASE [SOFT_RESTAURANT_POS] SET MULTI_USER;"
if errorlevel 1 goto :error

echo.
echo ============================================================
echo  [OK] BASE RESTAURADA.
echo       Datos: cheques, productos, mesas, usuarios... listos.
echo  Cierra y vuelve a abrir OrdenArte para usarla.
echo ============================================================
pause
exit /b 0

:error
echo.
echo [ERROR] No se pudo restaurar.
echo   Causas comunes:
echo    - No se ejecuto COMO ADMINISTRADOR.
echo    - El archivo .bak proviene de otra version de SQL Server.
echo    - La BD esta en uso (cierra OrdenArte/backend antes).
title OrdenArte
pause
exit /b 1
