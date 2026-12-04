' Inicia OrdenArte sin mostrar consola.
' El shortcut de Inicio apunta a este archivo en lugar de cmd.exe, para que
' ni el .bat ni el watchdog (ni el backend) dejen una ventana negra visible.
Set sh = CreateObject("WScript.Shell")
base = Left(WScript.ScriptFullName, InStrRev(WScript.ScriptFullName, "\"))
sh.Run """" & base & "iniciar_ordenarte_inicio.bat""", 0, False
