"""Portal público de facturación.

El cliente manda sus datos con el folio del ticket. El personal timbra gratis
en "Genera tu factura" del SAT (e.firma/CSD) y sube el XML/PDF; desde aquí se
envía al cliente. No se usa ningún PAC de paga.
"""
import base64
import re
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.facturacion import SolicitudFactura
from app.models.mesas import Orden
from app.routers.configuracion import _leer_config
from app.routers.facturacion import _config_email
from app.schemas.facturacion import SolicitudCreate, SolicitudOut, SolicitudUpdate
from app.servicios.facturacion import enviar_archivos_email

router = APIRouter(prefix="/api", tags=["facturacion"])

_ESTADOS = {"pendiente", "timbrada", "cancelada"}


def _folio(valor: str) -> str:
    folio = re.sub(r"\s+", "", str(valor or "")).upper()
    if not folio:
        raise HTTPException(status_code=400, detail="Falta el folio del ticket")
    if folio.isdigit():
        folio = f"F-{int(folio):04d}"
    elif not folio.startswith("F-"):
        folio = "F-" + folio
    return folio


def _orden_por_folio(db: Session, folio: str) -> Optional[Orden]:
    numero = re.sub(r"^F-", "", folio, flags=re.I)
    condiciones = [Orden.tiquete_folio == folio]
    if numero.isdigit():
        condiciones += [
            Orden.tiquete_folio == f"F-{int(numero)}",
            Orden.tiquete_folio == f"F-{numero}",
            Orden.folio == int(numero),
        ]
    return db.query(Orden).filter(or_(*condiciones)).first()


@router.get("/factura-portal")
def configuracion_portal(db: Session = Depends(get_db)):
    usos = [
        u.strip() for u in _leer_config(db, "facturacion.usos_cfdi", "G03,S01").split(",")
        if u.strip()
    ]
    return {
        "usos_cfdi": usos or ["G03", "S01"],
        "emisor": {
            "nombre": _leer_config(db, "tiquete.nombre"),
            "rfc": _leer_config(db, "tiquete.rfc"),
            "direccion": _leer_config(db, "tiquete.direccion"),
            "telefono": _leer_config(db, "tiquete.telefono"),
        },
        "portal_url": _leer_config(db, "facturacion.portal_url"),
    }


@router.post("/factura-solicitudes", response_model=SolicitudOut,
             status_code=status.HTTP_201_CREATED)
def crear_solicitud(data: SolicitudCreate, db: Session = Depends(get_db)):
    folio = _folio(data.folio)
    orden = _orden_por_folio(db, folio)
    if orden is None or orden.estado != "cerrado":
        raise HTTPException(status_code=404, detail="No encontramos una venta cerrada con ese folio")

    rfc = re.sub(r"\s+", "", str(data.rfc or "")).upper()
    if len(rfc) not in (12, 13):
        raise HTTPException(status_code=400, detail="El RFC debe tener 12 o 13 caracteres")
    if not str(data.razon_social or "").strip():
        raise HTTPException(status_code=400, detail="Falta la razón social")
    if "@" not in str(data.email or ""):
        raise HTTPException(status_code=400, detail="Captura un correo válido")

    ya = db.query(SolicitudFactura).filter(
        SolicitudFactura.tiquete_folio == folio,
        SolicitudFactura.estado != "cancelada",
    ).first()
    if ya:
        raise HTTPException(status_code=400, detail="Ese folio ya tiene una solicitud de factura")

    solicitud = SolicitudFactura(
        tiquete_folio=folio,
        orden_id=orden.id,
        rfc=rfc,
        razon_social=str(data.razon_social).strip(),
        email=str(data.email).strip(),
        codigo_postal=str(data.codigo_postal or "").strip() or None,
        regimen_fiscal=str(data.regimen_fiscal or "").strip() or None,
        uso_cfdi=str(data.uso_cfdi or "G03").strip(),
        estado="pendiente",
    )
    db.add(solicitud)
    db.commit()
    db.refresh(solicitud)
    return solicitud


@router.get("/factura-solicitudes", response_model=List[SolicitudOut])
def listar_solicitudes(estado: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(SolicitudFactura)
    if estado:
        q = q.filter(SolicitudFactura.estado == estado)
    return q.order_by(SolicitudFactura.creado_en.desc()).all()


@router.get("/factura-solicitudes/{solicitud_id}", response_model=SolicitudOut)
def obtener_solicitud(solicitud_id: int, db: Session = Depends(get_db)):
    s = db.get(SolicitudFactura, solicitud_id)
    if s is None:
        raise HTTPException(status_code=404, detail="Solicitud no encontrada")
    return s


@router.put("/factura-solicitudes/{solicitud_id}", response_model=SolicitudOut)
def actualizar_solicitud(solicitud_id: int, data: SolicitudUpdate, db: Session = Depends(get_db)):
    s = db.get(SolicitudFactura, solicitud_id)
    if s is None:
        raise HTTPException(status_code=404, detail="Solicitud no encontrada")
    cambios = data.model_dump(exclude_unset=True)
    if cambios.get("estado") and cambios["estado"] not in _ESTADOS:
        raise HTTPException(status_code=400, detail="Estado inválido")
    for clave, valor in cambios.items():
        setattr(s, clave, valor)
    db.commit()
    db.refresh(s)
    return s


@router.post("/factura-solicitudes/{solicitud_id}/enviar")
def enviar_solicitud(solicitud_id: int, db: Session = Depends(get_db)):
    s = db.get(SolicitudFactura, solicitud_id)
    if s is None:
        raise HTTPException(status_code=404, detail="Solicitud no encontrada")
    if not s.pdf_base64:
        raise HTTPException(status_code=400, detail="Falta subir el PDF de la factura timbrada")

    try:
        pdf = base64.b64decode(s.pdf_base64, validate=True)
    except Exception:
        raise HTTPException(status_code=400, detail="El PDF no está codificado correctamente")
    xml = None
    if s.xml:
        try:
            xml = base64.b64decode(s.xml, validate=True)
        except Exception:
            xml = s.xml.encode("utf-8")

    ok, msg = enviar_archivos_email(
        destino=s.email,
        asunto=f"Tu factura {s.tiquete_folio}",
        cuerpo=(
            f"Hola {s.razon_social},\n\n"
            f"Adjuntamos tu factura correspondiente al folio {s.tiquete_folio}"
            + (f" con UUID {s.uuid}" if s.uuid else "")
            + ".\n\nGracias por tu preferencia."
        ),
        config=_config_email(db),
        pdf_bytes=pdf,
        xml_bytes=xml,
        nombre_base=f"factura_{s.tiquete_folio}",
    )
    if not ok:
        raise HTTPException(status_code=400, detail=msg)
    return {"ok": True, "mensaje": f"Factura enviada a {s.email}"}
