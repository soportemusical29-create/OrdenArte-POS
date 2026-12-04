@echo off
setlocal
rem --- Ocultar la consola: relanzar este mismo script sin ventana ---
if "%OA_OCULTO%"=="1" goto :PRINCIPAL
set OA_OCULTO=1
start "" "%WINDIR%\System32\wscript.exe" "%~dp0ejecutar_oculto.vbs" "%~f0"
exit /b

:PRINCIPAL
start "" "%~dp0electron\dist\win-unpacked\OrdenArte.exe"
endlocal
exit /b
