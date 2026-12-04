import json
import os
import subprocess
import urllib.parse
import urllib.request
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import settings
from app.database.session import get_db
from app.models.admin import Config
from app.models.catalogo import FormaPago

from app.schemas.configuracion import (
    TiqueteDatos, ImpresoraConfig, FormaPagoCreate, FormaPagoUpdate, DBConexion,
)

router = APIRouter(prefix="/api", tags=["configuracion"])

TIQUETE_DEFAULT = {
    "nombre": "OrdenArte",
    "direccion": "",
    "telefono": "",
    "rfc": "",
    "pie": "¡Gracias por su visita!",
}


def _leer_config(db: Session, clave: str, default: str = "") -> str:
    fila = db.get(Config, clave)
    return fila.valor if fila and fila.valor is not None else default


def _guardar_config(db: Session, clave: str, valor: str, commit: bool = True) -> None:
    fila = db.get(Config, clave)
    if fila is None:
        db.add(Config(clave=clave, valor=valor))
    else:
        fila.valor = valor
    if commit:
        db.commit()


# ------------------------------------------------ verificacion web (pro)
@router.get("/salud")
def salud_bd(db: Session = Depends(get_db)):
    """Verificacion rapida de la BD, visible en el navegador (pro web).

    GET http://127.0.0.1:8000/api/salud  -> JSON {"ok": true, "conteos": {...}}.
    """
    from sqlalchemy import text as _text

    conteos = {}
    for t in ("usuarios", "formas_pago", "mesas", "turnos",
              "cheques", "cheques_detalle", "cheques_pagos",
              "productos", "categorias", "reservaciones", "gastos"):
        try:
            conteos[t] = db.execute(_text(f"SELECT COUNT(*) FROM dbo.{t}")).scalar()
        except Exception as e:
            conteos[t] = f"ERROR: {str(e)[:50]}"

    abiertas = 0
    try:
        abiertas = db.execute(_text(
            "SELECT COUNT(*) FROM dbo.cheques WHERE estado = 'abierto'"
        )).scalar()
    except Exception:
        pass

    return {
        "ok": True,
        "sistema": "Soft Restaurant POS - SOFT_RESTAURANT_POS",
        "bd": "conectada",
        "version": "0.2.0",
        "cheques_abiertos": abiertas,
        "conteos": conteos,
    }


# (la re-asignacion de `router` que existia aqui se elimino: descartaba /api/salud)

TIQUETE_DEFAULT = {
    "nombre": "OrdenArte",
    "direccion": "",
    "telefono": "",
    "rfc": "",
    "pie": "¡Gracias por su visita!",
}


FACTURACION_DEFAULT = {
    "codigo_fact": "",
    "factura_en": "",
    "portal_url": "",
    "dias_vigencia": "72",
    "folio_consecutivo_desde": "1",
}

FACTURACION_CLAVES = (
    "email_restaurante", "email_password", "smtp_host", "smtp_puerto", "usos_cfdi",
) + tuple(FACTURACION_DEFAULT.keys())


@router.get("/configuracion")
def obtener_config(db: Session = Depends(get_db)):
    tiquete = {
        k: _leer_config(db, f"tiquete.{k}", v) for k, v in TIQUETE_DEFAULT.items()
    }
    impresora = {
        "recibos": _leer_config(db, "impresora.recibos"),
        "cocina": _leer_config(
            db, "impresora.cocina", _leer_config(db, "impresora.adicional")
        ),
        "barra": _leer_config(db, "impresora.barra"),
    }
    facturacion = {
        "email_restaurante": _leer_config(db, "facturacion.email_restaurante"),
        # Nunca devolver el secreto en claro: el frontend no lo necesita.
        "email_password": (
            "********" if _leer_config(db, "facturacion.email_password") else ""
        ),
        "smtp_host": _leer_config(db, "facturacion.smtp_host"),
        "smtp_puerto": _leer_config(db, "facturacion.smtp_puerto"),
        "usos_cfdi": _leer_config(db, "facturacion.usos_cfdi", "G03,S01"),
    }
    for k, v in FACTURACION_DEFAULT.items():
        facturacion[k] = _leer_config(db, f"facturacion.{k}", v)
    return {"tiquete": tiquete, "impresora": impresora, "facturacion": facturacion}


@router.put("/configuracion/facturacion")
def guardar_facturacion(data: dict, db: Session = Depends(get_db)):
    for clave in FACTURACION_CLAVES:
        val = data.get(clave)
        if val is None:
            continue
        val = str(val).strip()
        # La contraseña se envia enmascarada desde GET; vacio/mascara = conservar.
        if clave == "email_password" and val in ("", "********"):
            continue
        anterior = _leer_config(db, f"facturacion.{clave}")
        _guardar_config(db, f"facturacion.{clave}", val)
        if clave == "folio_consecutivo_desde" and val != anterior:
            # Solo se reinicia la serie cuando el usuario CAMBIA el numero
            # inicial. Guardar cualquier otro ajuste no debe retroceder folios.
            try:
                n = int(float(val or 1))
            except (TypeError, ValueError):
                n = 1
            _guardar_config(db, "facturacion.folio_ultimo", str(n - 1))
    return {"ok": True}


@router.put("/configuracion/tiquete")
def guardar_tiquete(data: TiqueteDatos, db: Session = Depends(get_db)):
    for k, v in data.model_dump().items():
        _guardar_config(db, f"tiquete.{k}", (v or "").strip() if isinstance(v, str) else v)
    return {"ok": True, "tiquete": data.model_dump()}


@router.put("/configuracion/impresora")
def guardar_impresora(data: ImpresoraConfig, db: Session = Depends(get_db)):
    _guardar_config(db, "impresora.recibos", (data.recibos or "").strip())
    cocina = (data.cocina or data.adicional or "").strip()
    _guardar_config(db, "impresora.cocina", cocina)
    # Se conserva para que instalaciones anteriores no pierdan su destino.
    _guardar_config(db, "impresora.adicional", cocina)
    _guardar_config(db, "impresora.barra", (data.barra or "").strip())
    return {"ok": True, "impresora": data.model_dump()}


# ------------------------------------------------ impresoras del sistema
@router.get("/configuracion/impresoras")
def listar_impresoras():
    ps = (
        "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8;"
        "Get-Printer | Select-Object Name, DriverName, PortName | ConvertTo-Json -Compress"
    )
    try:
        r = subprocess.run(
            ["powershell", "-NoProfile", "-Command", ps],
            capture_output=True, text=True, timeout=20,
        )
    except Exception:
        return {"ok": False, "impresoras": []}
    if r.returncode != 0 or not r.stdout.strip():
        return {"ok": False, "impresoras": []}
    try:
        data = json.loads(r.stdout)
    except Exception:
        return {"ok": False, "impresoras": []}
    if isinstance(data, dict):
        data = [data]
    data.sort(key=lambda x: x.get("Name") or "")
    return {"ok": True, "impresoras": data}


# ------------------------------------------------ base de datos por IP
def _parse_url(url: str) -> dict:
    cuerpo, _, resto = url.split("://", 1)[1].partition("?")
    hostpart, _, _db = cuerpo.partition("/")
    usuario = None
    if "@" in hostpart:
        cred, _, hostpart = hostpart.rpartition("@")
        usuario, _, _ = cred.partition(":")
    if "\\" in hostpart:
        servidor, _, instancia = hostpart.partition("\\")
    else:
        servidor, instancia = hostpart, None
    auth = "sql" if usuario else "win"
    return {
        "auth": auth,
        "servidor": servidor,
        "instancia": instancia or "",
        "base": _db,
        "usuario": usuario or "",
    }


def _construir_url(data: DBConexion) -> str:
    driver = "ODBC+Driver+11+for+SQL+Server"
    servidor = (data.servidor or "").strip()
    instancia = (data.instancia or "").strip()
    puerto = (data.puerto or "").strip()
    if instancia:
        servidor = f"{servidor}\\{instancia}"
    elif puerto and puerto.isdigit():
        servidor = f"{servidor},{puerto}"
    base = (data.base or "").strip()
    netloc = servidor
    if data.auth == "sql":
        u = urllib.parse.quote(data.usuario or "")
        p = urllib.parse.quote(data.password or "")
        netloc = f"{u}:{p}@{servidor}"
        extra = ""
    else:
        extra = "&trusted_connection=yes"
    return f"mssql+pyodbc://{netloc}/{base}?driver={driver}" + extra


def _probar(url: str) -> tuple[bool, str]:
    try:
        engine = __import__("sqlalchemy").create_engine(
            url, connect_args={"timeout": 6}, pool_pre_ping=True
        )
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        engine.dispose()
        return True, "Conexión exitosa"
    except Exception as e:
        return False, str(e).splitlines()[0] if str(e) else "Error desconocido"


@router.get("/configuracion/db")
def obtener_db():
    parsed = _parse_url(settings.DATABASE_URL)
    return {
        "ok": True,
        "auth": parsed["auth"],
        "servidor": parsed["servidor"],
        "instancia": parsed["instancia"],
        "base": parsed["base"],
        "usuario": parsed["usuario"],
        "url_mascara": _construir_url(
            DBConexion(**{**parsed, "password": "", "puerto": ""})
        ),
    }


@router.post("/configuracion/db/probar")
def probar_db(data: DBConexion):
    url = _construir_url(data)
    ok, mensaje = _probar(url)
    # La URL real contiene usuario:password; devolver solo una version segura.
    seguro = _construir_url(DBConexion(**{**data.model_dump(), "password": ""}))
    return {"ok": ok, "mensaje": mensaje, "url_mascara": seguro}


@router.post("/configuracion/db/guardar")
def guardar_db(data: DBConexion):
    url = _construir_url(data)
    ok, mensaje = _probar(url)
    if not ok:
        return {"ok": False, "mensaje": f"No se guardó: {mensaje}"}
    env_file = os.path.join(
        os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
        ".env",
    )
    try:
        with open(env_file, "r", encoding="utf-8", errors="replace") as f:
            lineas = f.read().splitlines()
    except FileNotFoundError:
        lineas = []
    nueva = []
    escrita = False
    for linea in lineas:
        if linea.strip().startswith("DATABASE_URL="):
            nueva.append("DATABASE_URL=" + url)
            escrita = True
        else:
            nueva.append(linea)
    if not escrita:
        nueva.append("DATABASE_URL=" + url)
    with open(env_file, "w", encoding="utf-8") as f:
        f.write("\n".join(nueva) + "\n")
    return {
        "ok": True,
        "mensaje": "Guardado en .env. Reinicia el backend y la aplicación para aplicar la nueva conexión.",
    }


# ------------------------------------------------ puntos de pago
@router.post("/formas-pago", status_code=status.HTTP_201_CREATED)
def crear_forma_pago(data: FormaPagoCreate, db: Session = Depends(get_db)):
    nombre = (data.nombre or "").strip()
    if not nombre:
        raise HTTPException(status_code=422, detail="El nombre es obligatorio")
    existe = db.query(FormaPago).filter(FormaPago.nombre == nombre).first()
    if existe:
        raise HTTPException(status_code=409, detail="Ya existe un punto de pago con ese nombre")
    obj = FormaPago(nombre=nombre, activo=data.activo)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.put("/formas-pago/{forma_id}")
def actualizar_forma_pago(forma_id: int, data: FormaPagoUpdate, db: Session = Depends(get_db)):
    obj = db.query(FormaPago).filter(FormaPago.id == forma_id).first()
    if obj is None:
        raise HTTPException(status_code=404, detail="Punto de pago no encontrado")
    cambios = data.model_dump(exclude_unset=True)
    if "nombre" in cambios:
        nombre = (cambios["nombre"] or "").strip()
        if not nombre:
            raise HTTPException(status_code=422, detail="El nombre es obligatorio")
        duplicado = db.query(FormaPago).filter(
            FormaPago.nombre == nombre, FormaPago.id != forma_id
        ).first()
        if duplicado:
            raise HTTPException(status_code=409, detail="Ya existe un punto de pago con ese nombre")
        obj.nombre = nombre
    if "activo" in cambios:
        obj.activo = cambios["activo"]
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/formas-pago/{forma_id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar_forma_pago(forma_id: int, db: Session = Depends(get_db)):
    obj = db.query(FormaPago).filter(FormaPago.id == forma_id).first()
    if obj is None:
        raise HTTPException(status_code=404, detail="Punto de pago no encontrado")
    db.delete(obj)
    db.commit()
    return None
