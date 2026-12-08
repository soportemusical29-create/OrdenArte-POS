from contextlib import asynccontextmanager
from decimal import Decimal
import difflib
import json
import os
import re
import unicodedata

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.auth import rol_de_token, token_de_header, usuario_id_de_token
from app.database.session import Base, engine, SessionLocal
from app.models.admin import Usuario, Config
from app.models.catalogo import Producto
from app.models.inventario import Insumo, RecetaIngrediente
from app.models.auditoria import Auditoria
from app.routers import (
    productos, mesas, comandas, inventario,
    reservaciones, auth, admin, facturacion, archivos, configuracion, importar, explorador,
    solicitudes,
)
import app.models  # noqa: F401  registra todos los modelos

# Migraciones idempotentes (ALTER TABLE ADD COLUMN) para tablas ya existentes.
_MIGRACIONES = [
    "IF COL_LENGTH('turnos','egresos') IS NULL ALTER TABLE turnos ADD egresos numeric(10,2) NOT NULL DEFAULT 0",
    "IF COL_LENGTH('turnos','retiro') IS NULL ALTER TABLE turnos ADD retiro numeric(10,2) NOT NULL DEFAULT 0",
    "IF COL_LENGTH('turnos','notas') IS NULL ALTER TABLE turnos ADD notas nvarchar(max) NULL",
    # Índices compuestos para acelerar consultas de turno/día y detalle:
    # evita escaneos completos sobre cheques (67k+) y cheques_detalle (472k+)
    # cuando se filtra por estado + rango de fechas.
    "IF COL_LENGTH('facturas','email') IS NULL ALTER TABLE facturas ADD email nvarchar(200) NULL",
    "IF COL_LENGTH('facturas','direccion') IS NULL ALTER TABLE facturas ADD direccion nvarchar(300) NULL",
    "IF COL_LENGTH('facturas','telefono') IS NULL ALTER TABLE facturas ADD telefono nvarchar(50) NULL",
    "IF COL_LENGTH('facturas','metodo_pago') IS NOT NULL AND COL_LENGTH('facturas','metodo_pago') < 60 "
    "ALTER TABLE facturas ALTER COLUMN metodo_pago nvarchar(60) NULL",
    # La propina debe ir antes del recalculo de totales para incluirla.
    "IF COL_LENGTH('facturas','propina') IS NULL ALTER TABLE facturas ADD propina numeric(12,2) NOT NULL DEFAULT 0",
    "UPDATE facturas SET total = COALESCE(subtotal, 0) + COALESCE(iva, 0) + COALESCE(propina, 0) "
    "WHERE total <> COALESCE(subtotal, 0) + COALESCE(iva, 0) + COALESCE(propina, 0)",
    "IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_cheques_estado_cerrado_en') "
    "CREATE INDEX ix_cheques_estado_cerrado_en ON cheques (estado, cerrado_en) "
    "INCLUDE (total, propina, descuento)",
    "IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_cheques_estado_abierto_en') "
    "CREATE INDEX ix_cheques_estado_abierto_en ON cheques (estado, abierto_en) "
    "INCLUDE (subtotal, iva, total)",
    "IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_cheques_detalle_orden_enviado') "
    "CREATE INDEX ix_cheques_detalle_orden_enviado ON cheques_detalle (cheque_id, enviado_comanda) "
    "INCLUDE (importe)",
    # Folio del tiquete impreso al cobrar la cuenta (serie compartida con facturas):
    "IF COL_LENGTH('cheques','tiquete_folio') IS NULL ALTER TABLE cheques ADD tiquete_folio varchar(50) NULL",
    # Auditoría: toda nueva cancelación debe conservar el motivo.
    "IF COL_LENGTH('cheques','motivo_cancelacion') IS NULL ALTER TABLE cheques ADD motivo_cancelacion nvarchar(500) NULL",
    "IF COL_LENGTH('cheques_detalle','inventario_descontado') IS NULL ALTER TABLE cheques_detalle ADD inventario_descontado bit NOT NULL DEFAULT 0",
    "IF COL_LENGTH('cheques_detalle','inventario_reintegrado') IS NULL ALTER TABLE cheques_detalle ADD inventario_reintegrado bit NOT NULL DEFAULT 0",
    # Índices de facturación (sin ellos cada factura consultaba la tabla completa):
    "IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_facturas_cheque_id') "
    "CREATE INDEX ix_facturas_cheque_id ON facturas (cheque_id)",
    "IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_facturas_folio') "
    "CREATE INDEX ix_facturas_folio ON facturas (folio)",
    "IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_facturas_creado_en') "
    "CREATE INDEX ix_facturas_creado_en ON facturas (creado_en)",
    "IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_facturas_detalle_factura_id') "
    "CREATE INDEX ix_facturas_detalle_factura_id ON facturas_detalle (factura_id)",
    # Unicidad de la serie compartida: evita duplicados por cobros simultaneos
    # o por restaurar el contador a un numero ya usado.
    "IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ux_facturas_folio') "
    "CREATE UNIQUE INDEX ux_facturas_folio ON facturas (folio) WHERE folio IS NOT NULL",
    "IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ux_cheques_tiquete_folio') "
    "CREATE UNIQUE INDEX ux_cheques_tiquete_folio ON cheques (tiquete_folio) WHERE tiquete_folio IS NOT NULL",
]


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    with engine.begin() as conn:
        for sql in _MIGRACIONES:
            conn.execute(text(sql))
    with SessionLocal() as db:
        _importar_recetas_iniciales(db)
    yield


app = FastAPI(
    title="Soft Restaurant POS API",
    description="Sistema POS para restaurante - Backend",
    version="0.2.0",
    lifespan=lifespan,
)

# Rutas que solo puede usar un administrador.
_SOLO_ADMIN = ("/api/usuarios", "/api/configuracion/db", "/api/explorador")

# Rutas públicas del portal de facturación (el cliente no tiene sesión).
_PUBLICAS = {
    ("/api/factura-portal", "GET"),
    ("/api/factura-solicitudes", "POST"),
}

_ROL_PERMISOS = {
    "contadora": {
        "GET": ("/api/ordenes", "/api/mesas", "/api/zonas", "/api/productos", "/api/categorias", "/api/formas-pago", "/api/comandas", "/api/turnos", "/api/gastos", "/api/configuracion", "/api/facturas", "/api/auditoria", "/api/insumos", "/api/almacenes", "/api/inventario"),
        "POST": ("/api/ordenes/", "/api/comandas/", "/api/turnos", "/api/gastos", "/api/facturas", "/api/inventario"),
        "PUT": ("/api/ordenes/", "/api/gastos/", "/api/inventario"),
        "DELETE": ("/api/ordenes/", "/api/gastos/", "/api/inventario"),
    },
    "cocina": {
        "GET": ("/api/comandas", "/api/productos", "/api/categorias", "/api/configuracion"),
        "POST": ("/api/comandas/",),
    },
    "mesero": {
        "GET": ("/api/ordenes", "/api/mesas", "/api/zonas", "/api/productos", "/api/categorias", "/api/formas-pago", "/api/comandas", "/api/configuracion"),
        "POST": ("/api/ordenes", "/api/ordenes/", "/api/comandas/"),
        "PUT": ("/api/ordenes/",),
        "DELETE": ("/api/ordenes/",),
    },
    "cajero": {
        "GET": ("/api/ordenes", "/api/mesas", "/api/zonas", "/api/productos", "/api/categorias", "/api/formas-pago", "/api/comandas", "/api/turnos", "/api/gastos", "/api/configuracion", "/api/facturas"),
        "POST": ("/api/ordenes", "/api/ordenes/", "/api/comandas/", "/api/turnos", "/api/gastos", "/api/facturas"),
        "PUT": ("/api/ordenes/", "/api/gastos/"),
        "DELETE": ("/api/ordenes/", "/api/gastos/"),
    },
}


def _normalizar_nombre(valor: str) -> str:
    texto = unicodedata.normalize("NFKD", str(valor or "")).encode("ascii", "ignore").decode().lower()
    texto = re.sub(r"\([^)]*\)", " ", texto)
    texto = re.sub(r"\b(por\s+kg|por\s+kilo|kg|kgs|gr)\b", " ", texto)
    return re.sub(r"[^a-z0-9]+", " ", texto).strip()


def _unidad_base(unidad: str) -> str:
    u = _normalizar_nombre(unidad)
    if u in ("g", "gr", "gramo", "gramos"):
        return "kg"
    if u in ("ml", "mililitro", "mililitros"):
        return "l"
    if u in ("lt", "lts", "litro", "litros"):
        return "l"
    if u in ("oz", "onza", "onzas"):
        return "l"
    return u or "pza"


def _cantidad_base(cantidad, unidad: str):
    valor = Decimal(str(cantidad or 0))
    u = _normalizar_nombre(unidad)
    if u in ("g", "gr", "gramo", "gramos"):
        return valor / Decimal("1000")
    if u in ("ml", "mililitro", "mililitros"):
        return valor / Decimal("1000")
    if u in ("oz", "onza", "onzas"):
        return valor * Decimal("0.0295735")
    return valor


def _importar_recetas_iniciales(db):
    """Carga la relación producto -> insumos sin tocar existencias."""
    if db.query(Config).filter(Config.clave == "recetas_balboa_importadas").first():
        return
    ruta = os.path.join(os.path.dirname(__file__), "data", "recetas_balboa.json")
    if not os.path.exists(ruta):
        return
    with open(ruta, "r", encoding="utf-8") as f:
        filas = json.load(f)

    productos = db.query(Producto).all()
    por_nombre = {_normalizar_nombre(p.nombre): p for p in productos}
    insumos = {_normalizar_nombre(i.nombre): i for i in db.query(Insumo).all()}
    creadas = 0
    for fila in filas:
        receta_nombre = _normalizar_nombre(fila.get("producto"))
        producto = por_nombre.get(receta_nombre)
        if producto is None:
            candidatos = [
                (nombre, obj) for nombre, obj in por_nombre.items()
                if nombre in receta_nombre or receta_nombre in nombre
            ]
            if len(candidatos) == 1:
                producto = candidatos[0][1]
            else:
                similares = difflib.get_close_matches(
                    receta_nombre, list(por_nombre), n=1, cutoff=0.9
                )
                producto = por_nombre.get(similares[0]) if similares else None
        if producto is None:
            continue

        insumo_nombre = _normalizar_nombre(fila.get("insumo"))
        insumo = insumos.get(insumo_nombre)
        unidad = _unidad_base(fila.get("unidad"))
        cantidad = _cantidad_base(fila.get("cantidad"), fila.get("unidad"))
        if insumo is None:
            insumo = Insumo(
                codigo=f"REC-{len(insumos) + 1:04d}",
                nombre=str(fila.get("insumo") or "").strip(),
                unidad=unidad,
                costo=0,
                stock_minimo=0,
                activo=True,
            )
            db.add(insumo)
            db.flush()
            insumos[insumo_nombre] = insumo

        existe = db.query(RecetaIngrediente).filter(
            RecetaIngrediente.producto_id == producto.id,
            RecetaIngrediente.insumo_id == insumo.id,
        ).first()
        if existe is None:
            db.add(RecetaIngrediente(
                producto_id=producto.id,
                insumo_id=insumo.id,
                cantidad=cantidad,
                unidad=unidad,
                activo=True,
            ))
            creadas += 1
    db.add(Config(clave="recetas_balboa_importadas", valor=str(creadas)))
    db.commit()


@app.middleware("http")
async def requerir_sesion(request, call_next):
    """Toda la API operativa exige token; /api/login y el portal son públicos."""
    ruta = request.url.path
    # El navegador envia OPTIONS (preflight) antes de las peticiones con
    # Authorization. Debe pasar a CORSMiddleware o respuesta sin cabeceras
    # CORS y el frontend ve "todo en blanco" al no poder consultar la API.
    if request.method == "OPTIONS":
        return await call_next(request)
    if (ruta.startswith("/api/") and ruta != "/api/login"
            and (ruta, request.method) not in _PUBLICAS):
        token = token_de_header(request.headers.get("Authorization"))
        if usuario_id_de_token(token) is None:
            return JSONResponse(
                status_code=401,
                content={"detail": "Se requiere token de sesión"},
            )
        rol = rol_de_token(token)
        if ruta.startswith("/api/ordenes/") and ruta.endswith("/cancelar") and rol not in ("admin", "contadora"):
            return JSONResponse(
                status_code=403,
                content={"detail": "Solo un administrador o contadora puede cancelar cuentas"},
            )
        if ruta.startswith(_SOLO_ADMIN) and rol != "admin":
            return JSONResponse(
                status_code=403,
                content={"detail": "Se requiere rol de administrador"},
            )
        if rol != "admin":
            permitidos = _ROL_PERMISOS.get(rol, {}).get(request.method, ())
            if not ruta.startswith(permitidos):
                return JSONResponse(
                    status_code=403,
                    content={"detail": f"El rol {rol or 'sin rol'} no tiene permiso para esta operación"},
                )
    respuesta = await call_next(request)
    if (ruta.startswith("/api/") and ruta not in ("/api/login", "/api/auditoria")
            and request.method in {"POST", "PUT", "PATCH", "DELETE"}):
        try:
            db = SessionLocal()
            uid = usuario_id_de_token(token)
            usuario = db.query(Usuario).filter(Usuario.id == uid).first() if uid else None
            db.add(Auditoria(
                usuario_id=uid,
                usuario=usuario.usuario if usuario else None,
                rol=rol,
                metodo=request.method,
                ruta=ruta,
                resultado=respuesta.status_code,
                detalle="Operación registrada por API",
            ))
            db.commit()
            db.close()
        except Exception:
            try:
                db.rollback()
                db.close()
            except Exception:
                pass
    return respuesta


# Se agrega DESPUES del middleware de sesion para que sea el mas externo:
# asi sus cabeceras CORS tambien se aplican a los 401/403 que genera el auth.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(importar.router)
app.include_router(explorador.router)
app.include_router(productos.router)
app.include_router(mesas.router)
app.include_router(comandas.router)
app.include_router(inventario.router)
app.include_router(reservaciones.router)
app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(facturacion.router)
app.include_router(solicitudes.router)
app.include_router(archivos.router)
app.include_router(configuracion.router)

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")

UPDATE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "actualizaciones"))
os.makedirs(UPDATE_DIR, exist_ok=True)
app.mount("/actualizaciones", StaticFiles(directory=UPDATE_DIR), name="actualizaciones")


@app.get("/admin/bd", response_class=HTMLResponse)
def explorador_bd():
    html = os.path.join(os.path.dirname(os.path.abspath(__file__)), "explorador.html")
    with open(html, "r", encoding="utf-8") as f:
        return f.read()


@app.get("/health")
def health():
    """Sonda para el monitor/watchdog: responde 200 mientras la API esté viva."""
    return {"estado": "ok"}


@app.get("/")
def root():
    return {"mensaje": "API Soft Restaurant POS", "version": "0.2.0", "modulos": 8}


# Portal público del cliente: se sirve el mismo build del frontend para que
# pueda entrar desde su celular con el link/QR que aparece en el ticket.
FRONTEND_DIST = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "dist")
)


@app.get("/factura", include_in_schema=False)
def portal_factura(request: Request):
    if not os.path.isfile(os.path.join(FRONTEND_DIST, "index.html")):
        raise HTTPException(status_code=404, detail="Portal no disponible")
    destino = "/index.html#/factura"
    if request.url.query:
        destino += "?" + request.url.query
    return RedirectResponse(destino)


# Se monta al final para no opacar las rutas /api, /health, /uploads, etc.
app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="frontend")
