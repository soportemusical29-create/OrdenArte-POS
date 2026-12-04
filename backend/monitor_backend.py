# -*- coding: utf-8 -*-
"""Watchdog del backend de OrdenArte.

- Mantiene el backend encendido (lo arranca si no esta escuchando en el puerto 8000).
- Si la memoria total del backend supera LIMIT_MB, lo mata y lo reinicia.
- Unica instancia a la vez (lock por PID).
"""
import atexit
import datetime
import os
import socket
import subprocess
import sys
import time

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(BACKEND_DIR)
PORT = 8000
LIMIT_MB = int(os.environ.get("ORDENARTE_MONITOR_LIMIT_MB", "500"))
CHECK_SECS = 10
COOLDOWN_SECS = 90          # espera minima entre reinicios
STARTUP_GRACE_SECS = 30     # no medir durante el arranque
LOG = os.path.join(PROJECT_DIR, "monitor_backend.log")
LOCK = os.path.join(os.environ.get("TEMP", PROJECT_DIR), "ordenarte_watchdog.lck")

CREATE_NO_WINDOW = 0x08000000
DETACHED_PROCESS = 0x00000008


def sin_ventana(**kwargs):
    """Opciones para subprocess: ejecuta sin consola (evita la ventana azul).

    Al correr bajo pythonw.exe no hay consola padre, asi que Windows crea una
    consola nueva para cada powershell/taskkill. CREATE_NO_WINDOW la suprime.
    """
    si = subprocess.STARTUPINFO()
    si.dwFlags |= subprocess.STARTF_USESHOWWINDOW
    si.wShowWindow = 0
    kwargs.setdefault("creationflags", CREATE_NO_WINDOW)
    kwargs.setdefault("startupinfo", si)
    return kwargs

PS_BACKEND_INFO = r"""
$r = Get-CimInstance Win32_Process -Filter "Name LIKE 'python%'" -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '^pythonw?\.exe$' -and $_.CommandLine -match 'uvicorn' -and $_.CommandLine -match 'app.main' }
foreach ($p in $r) {
  $m = Get-Process -Id $p.ProcessId -ErrorAction SilentlyContinue
  if ($m) { Write-Output ($p.ProcessId.ToString() + ' ' + $m.WorkingSet64.ToString()) }
}
"""


def log(msg: str) -> None:
    line = "[%s] %s" % (datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"), msg)
    try:
        print(line, flush=True)
    except Exception:
        pass
    try:
        with open(LOG, "a", encoding="utf-8") as f:
            f.write(line + "\n")
    except Exception:
        pass


def backend_up() -> bool:
    s = socket.socket()
    s.settimeout(2)
    try:
        s.connect(("127.0.0.1", PORT))
        return True
    except Exception:
        return False
    finally:
        s.close()


def backend_info() -> dict[int, float]:
    """Devuelve {pid: memoria_mb} de los procesos python del backend."""
    out: dict[int, float] = {}
    try:
        r = subprocess.run(
            ["powershell", "-NoProfile", "-Command", PS_BACKEND_INFO],
            **sin_ventana(capture_output=True, text=True, timeout=30),
        )
        for linea in (r.stdout or "").splitlines():
            linea = linea.strip()
            if not linea:
                continue
            pid, sep, mem = linea.partition(" ")
            if sep and pid.isdigit() and mem.isdigit():
                out[int(pid)] = int(mem) / (1024.0 * 1024.0)
    except Exception as e:
        log("backend_info error: %s" % e)
    return out


def is_monitor(pid: int) -> bool:
    ps = ("$x = Get-CimInstance Win32_Process -Filter 'ProcessId={0}' -ErrorAction SilentlyContinue; "
          "if ($x -and ($x.CommandLine -match 'monitor_backend.py')) {{ exit 0 }} else {{ exit 1 }}").format(pid)
    try:
        r = subprocess.run(["powershell", "-NoProfile", "-Command", ps], **sin_ventana())
        return r.returncode == 0
    except Exception:
        return False


def start_backend() -> None:
    out = os.path.join(BACKEND_DIR, "backend_watchdog_out.log")
    err = os.path.join(BACKEND_DIR, "backend_watchdog_err.log")
    si = subprocess.STARTUPINFO()
    si.dwFlags |= subprocess.STARTF_USESHOWWINDOW
    si.wShowWindow = 0
    with open(out, "ab") as fo, open(err, "ab") as fe:
        subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "app.main:app",
             "--host", "0.0.0.0", "--port", str(PORT)],
            cwd=BACKEND_DIR,
            stdout=fo,
            stderr=fe,
            creationflags=CREATE_NO_WINDOW | DETACHED_PROCESS,
            startupinfo=si,
        )
    log("Backend iniciado con %s" % sys.executable)


def kill_backend() -> None:
    for pid in backend_info():
        try:
            subprocess.run(["taskkill", "/F", "/T", "/PID", str(pid)],
                           **sin_ventana(capture_output=True, timeout=30))
        except Exception:
            pass


def acquire_lock() -> bool:
    """Lock atomico: dos monitores iniciados a la vez no pueden tomarlo.

    Antes se leia y luego se escribia el archivo; si dos procesos llegaban
    juntos, ambos creian que no habia monitor y cada uno arrancaba su backend.
    """
    for intento in range(5):
        try:
            fd = os.open(LOCK, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                f.write(str(os.getpid()))
            atexit.register(release_lock)
            return True
        except FileExistsError:
            try:
                with open(LOCK, "r", encoding="utf-8") as f:
                    prev = int((f.read().strip() or "0"))
            except Exception:
                prev = 0
            if prev and prev != os.getpid() and is_monitor(prev):
                return False
            # Lock huerfano: se borra y se reintenta.
            try:
                os.remove(LOCK)
            except Exception:
                pass
            time.sleep(0.2)
        except Exception:
            return True
    return True


def release_lock() -> None:
    try:
        if os.path.exists(LOCK):
            with open(LOCK, "r", encoding="utf-8") as f:
                if f.read().strip() == str(os.getpid()):
                    os.remove(LOCK)
    except Exception:
        pass


def main() -> None:
    if not acquire_lock():
        log("Ya hay otro monitor corriendo; este proceso se detiene.")
        return
    log("Watchdog iniciado (limite %d MB, chequeo cada %ds)." % (LIMIT_MB, CHECK_SECS))
    last_restart = 0.0
    while True:
        time.sleep(CHECK_SECS)
        try:
            be = backend_info()
            up = backend_up()
            if not up:
                elapsed = time.time() - last_restart
                # Si el proceso ya murio, reiniciar sin esperar el cooldown
                # (el cooldown solo aplica si aun sigue vivo pero no responde).
                if (not be and elapsed > 20) or elapsed > COOLDOWN_SECS:
                    log("Backend caido -> reiniciando")
                    start_backend()
                    last_restart = time.time()
                continue
            if time.time() - last_restart < STARTUP_GRACE_SECS:
                continue
            total = sum(be.values())
            if total > LIMIT_MB:
                log("Memoria del backend %.0f MB supera el limite %d MB -> reinicio"
                    % (total, LIMIT_MB))
                kill_backend()
                start_backend()
                last_restart = time.time()
            else:
                log("OK backend %d proceso(s), memoria total %.0f MB" % (len(be), total))
        except Exception as e:
            log("Error en ciclo: %s" % e)


if __name__ == "__main__":
    main()