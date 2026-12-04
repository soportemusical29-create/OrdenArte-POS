from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import Response
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.facturacion import Factura, FacturaDetalle
from app.models.mesas import Orden, OrdenDetalle
from app.routers.configuracion import _guardar_config, _leer_config
from app.schemas.facturacion import (
    FacturaCreate, FacturaOut, FacturaUpdate, FacturaMasiva, FacturaDetalleOut,
)
from app.servicios.facturacion import enviar_factura_email, generar_pdf_factura

router = APIRouter(prefix="/api", tags=["facturacion"])

FOLIO_PREFIJO = "F"


def _siguiente_folio(db: Session, commit: bool = True) -> str:
    """Folio consecutivo: parte del numero configurado y sigue desde ahi.

    Al guardar la configuracion, 'folio_ultimo' se reinicia a (numero - 1),
    asi que el primer folio nuevo es exactamente el numero indicado y los
    siguientes son consecutivos. Si nunca se guardo config, arranca desde el
    folio mas alto ya existente para no repetir numeracion.
    """
    try:
        inicio = int(float(_leer_config(db, "facturacion.folio_consecutivo_desde", "1") or 1))
    except (TypeError, ValueError):
        inicio = 1

    ultimo_txt = _leer_config(db, "facturacion.folio_ultimo", "")
    if ultimo_txt == "":
        # La serie es compartida con los tiquetes, así que se toma el folio más
        # alto de AMBAS tablas para no repetir ninguno ya emitido.
        maxnum = db.execute(
            text(
                "SELECT MAX(v) FROM ("
                "  SELECT TRY_CAST(REPLACE(REPLACE(folio, 'F', ''), '-', '') AS INT) AS v "
                "  FROM dbo.facturas WHERE folio IS NOT NULL "
                "  UNION ALL "
                "  SELECT TRY_CAST(REPLACE(REPLACE(tiquete_folio, 'F', ''), '-', '') AS INT) AS v "
                "  FROM dbo.cheques WHERE tiquete_folio IS NOT NULL"
                ") t"
            )
        ).scalar() or 0
        ultimo = max(int(maxnum), inicio - 1)
    else:
        try:
            ultimo = int(float(ultimo_txt))
        except (TypeError, ValueError):
            ultimo = inicio - 1

    siguiente = max(ultimo, inicio - 1) + 1
    _guardar_config(db, "facturacion.folio_ultimo", str(siguiente), commit=commit)
    return f"{FOLIO_PREFIJO}-{siguiente:04d}"


def _tiquete_para_pdf(db: Session) -> dict:
    from app.routers.configuracion import TIQUETE_DEFAULT
    datos = {k: _leer_config(db, f"tiquete.{k}", v) for k, v in TIQUETE_DEFAULT.items()}
    datos["facturacion"] = {
        "codigo_fact": _leer_config(db, "facturacion.codigo_fact"),
        "email_restaurante": _leer_config(db, "facturacion.email_restaurante"),
        "factura_en": _leer_config(db, "facturacion.factura_en"),
        "portal_url": _leer_config(db, "facturacion.portal_url"),
        "dias_vigencia": _leer_config(db, "facturacion.dias_vigencia", "72"),
        "folio_consecutivo_desde": _leer_config(db, "facturacion.folio_consecutivo_desde", "1"),
    }
    return datos


def _config_email(db: Session) -> dict:
    return {
        "email_restaurante": _leer_config(db, "facturacion.email_restaurante"),
        "email_password": _leer_config(db, "facturacion.email_password"),
        "smtp_host": _leer_config(db, "facturacion.smtp_host"),
        "smtp_puerto": _leer_config(db, "facturacion.smtp_puerto"),
    }


def _forma_pago_venta(orden: Orden, metodo_default: str = "PUE") -> str:
    """Devuelve la forma de pago real registrada en la venta (cheques_pagos -> formas_pago)."""
    nombres = []
    for pago in orden.pagos or []:
        if pago.forma_pago and pago.forma_pago.nombre:
            n = str(pago.forma_pago.nombre).strip()
            if n and n not in nombres:
                nombres.append(n)
    if not nombres:
        return metodo_default
    return " + ".join(nombres)


@router.post("/facturas", response_model=FacturaOut, status_code=status.HTTP_201_CREATED)
def crear_factura(data: FacturaCreate, db: Session = Depends(get_db)):
    orden = db.query(Orden).filter(Orden.id == data.orden_id).first()
    if orden is None:
        raise HTTPException(status_code=404, detail="Orden no encontrado")
    if orden.estado != "cerrado":
        raise HTTPException(status_code=400, detail="La orden debe estar cerrada para facturar")
    if db.query(Factura.id).filter(Factura.orden_id == orden.id).first():
        raise HTTPException(status_code=400, detail="Esta cuenta ya tiene una factura")

    factura = Factura(
        orden_id=orden.id,
        rfc=data.rfc,
        razon_social=data.razon_social,
        email=data.email,
        direccion=data.direccion,
        telefono=data.telefono,
        uso_cfdi=data.uso_cfdi,
        metodo_pago=_forma_pago_venta(orden, data.metodo_pago),
        subtotal=orden.subtotal,
        iva=orden.iva,
        propina=orden.propina or 0,
        total=(orden.subtotal or 0) + (orden.iva or 0) + (orden.propina or 0),
        # commit=False: contador y factura se guardan juntos al final.
        folio=_siguiente_folio(db, commit=False),
        estado="borrador",
    )
    db.add(factura)
    db.flush()
    for det in orden.detalle:
        db.add(FacturaDetalle(
            factura_id=factura.id,
            descripcion=det.producto.nombre if det.producto else "Producto",
            cantidad=det.cantidad,
            precio=det.precio,
            importe=det.importe,
        ))
    db.commit()
    db.refresh(factura)
    return factura


@router.post("/facturas/masiva", response_model=List[FacturaOut], status_code=status.HTTP_201_CREATED)
def facturar_masivo(data: FacturaMasiva, db: Session = Depends(get_db)):
    desde = datetime.fromisoformat(data.desde if "T" in data.desde else f"{data.desde}T00:00:00")
    hasta = datetime.fromisoformat(data.hasta if "T" in data.hasta else f"{data.hasta}T23:59:59")
    if hasta < desde:
        raise HTTPException(status_code=400, detail="El rango de fechas es inválido")

    ordenes = (
        db.query(Orden)
        .filter(Orden.estado == "cerrado", Orden.cerrado_en >= desde, Orden.cerrado_en <= hasta)
        .order_by(Orden.cerrado_en.asc())
        .all()
    )
    ya_facturadas = {f.orden_id for f in db.query(Factura.orden_id).all() if f.orden_id}
    pendientes = [o for o in ordenes if o.id not in ya_facturadas]

    creadas = []
    for o in pendientes:
        factura = Factura(
            orden_id=o.id,
            rfc=data.rfc,
            razon_social=data.razon_social,
            email=data.email,
            direccion=data.direccion,
            telefono=data.telefono,
            uso_cfdi=data.uso_cfdi,
            metodo_pago=_forma_pago_venta(o, data.metodo_pago),
            subtotal=o.subtotal,
            iva=o.iva,
            propina=o.propina or 0,
            total=(o.subtotal or 0) + (o.iva or 0) + (o.propina or 0),
            folio=_siguiente_folio(db, commit=False),
            estado="borrador",
        )
        db.add(factura)
        db.flush()
        for det in o.detalle:
            db.add(FacturaDetalle(
                factura_id=factura.id,
                descripcion=det.producto.nombre if det.producto else "Producto",
                cantidad=det.cantidad,
                precio=det.precio,
                importe=det.importe,
            ))
        creadas.append(factura)
    db.commit()
    for f in creadas:
        db.refresh(f)
    return creadas


@router.get("/facturas", response_model=List[FacturaOut])
def listar_facturas(desde: Optional[str] = None, hasta: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(Factura)
    if desde and hasta:
        d = datetime.fromisoformat(desde if "T" in desde else f"{desde}T00:00:00")
        h = datetime.fromisoformat(hasta if "T" in hasta else f"{hasta}T23:59:59")
        q = q.join(Orden, Factura.orden_id == Orden.id).filter(Orden.cerrado_en >= d, Orden.cerrado_en <= h)
    return q.order_by(Factura.creado_en.desc()).all()


@router.get("/facturas/{factura_id}", response_model=FacturaOut)
def obtener_factura(factura_id: int, db: Session = Depends(get_db)):
    f = db.query(Factura).filter(Factura.id == factura_id).first()
    if f is None:
        raise HTTPException(status_code=404, detail="Factura no encontrada")
    return f


@router.put("/facturas/{factura_id}", response_model=FacturaOut)
def actualizar_factura(factura_id: int, data: FacturaUpdate, db: Session = Depends(get_db)):
    f = db.query(Factura).filter(Factura.id == factura_id).first()
    if f is None:
        raise HTTPException(status_code=404, detail="Factura no encontrada")
    cambios = data.model_dump(exclude_unset=True)
    for k, v in cambios.items():
        setattr(f, k, v)
    db.commit()
    db.refresh(f)
    return f


@router.delete("/facturas/{factura_id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar_factura(factura_id: int, db: Session = Depends(get_db)):
    f = db.query(Factura).filter(Factura.id == factura_id).first()
    if f is None:
        raise HTTPException(status_code=404, detail="Factura no encontrada")
    db.delete(f)
    db.commit()
    return None


@router.get("/facturas/{factura_id}/detalle", response_model=List[FacturaDetalleOut])
def factura_detalle(factura_id: int, db: Session = Depends(get_db)):
    return db.query(FacturaDetalle).filter(FacturaDetalle.factura_id == factura_id).all()


@router.get("/facturas/{factura_id}/pdf")
def factura_pdf(factura_id: int, db: Session = Depends(get_db)):
    f = db.query(Factura).filter(Factura.id == factura_id).first()
    if f is None:
        raise HTTPException(status_code=404, detail="Factura no encontrada")
    detalle = db.query(FacturaDetalle).filter(FacturaDetalle.factura_id == factura_id).all()
    tiquete = _tiquete_para_pdf(db)
    try:
        pdf = generar_pdf_factura(f, detalle, tiquete)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"No se pudo generar el PDF: {str(e)[:120]}")
    return Response(
        content=pdf.getvalue(),
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="datos_para_facturar_{f.folio}.pdf"'},
    )


@router.post("/facturas/{factura_id}/enviar")
def enviar_factura(factura_id: int, db: Session = Depends(get_db)):
    f = db.query(Factura).filter(Factura.id == factura_id).first()
    if f is None:
        raise HTTPException(status_code=404, detail="Factura no encontrada")
    detalle = db.query(FacturaDetalle).filter(FacturaDetalle.factura_id == factura_id).all()
    tiquete = _tiquete_para_pdf(db)
    pdf = generar_pdf_factura(f, detalle, tiquete)
    config = _config_email(db)
    ok, msg = enviar_factura_email(f, pdf, config)
    if not ok:
        raise HTTPException(status_code=400, detail=msg)
    return {"ok": True, "mensaje": "Factura enviada al cliente y copia al restaurante"}
