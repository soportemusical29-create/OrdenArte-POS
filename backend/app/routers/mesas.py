from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.crud import mesas as crud
from app.database.session import get_db
from app.models.catalogo import FormaPago
from app.schemas.comandas import ComandaOut
from app.schemas.mesas import (
    AjustarOrden, CancelarOrden, CombinarCuentas, MoverDetalle, OrdenCerrar, OrdenCreate,
    OrdenListaOut, OrdenOut,
    MesaCreate, MesaOut, MesaUpdate,
    ZonaCreate, ZonaOut, ZonaUpdate,
)

router = APIRouter(prefix="/api", tags=["mesas"])


@router.get("/formas-pago")
def listar_formas_pago(db: Session = Depends(get_db)):
    return db.query(FormaPago).order_by(FormaPago.nombre).all()


@router.get("/mesas", response_model=List[MesaOut])
def listar_mesas(db: Session = Depends(get_db)):
    return crud.listar_mesas(db)


# --- Zonas (espacios del local) ---
@router.get("/zonas", response_model=List[ZonaOut])
def listar_zonas(db: Session = Depends(get_db)):
    return crud.listar_zonas(db)


@router.post("/zonas", response_model=ZonaOut, status_code=status.HTTP_201_CREATED)
def crear_zona(data: ZonaCreate, db: Session = Depends(get_db)):
    return crud.crear_zona(db, data)


@router.put("/zonas/{zona_id}", response_model=ZonaOut)
def actualizar_zona(zona_id: int, data: ZonaUpdate, db: Session = Depends(get_db)):
    obj = crud.actualizar_zona(db, zona_id, data)
    if obj is None:
        raise HTTPException(status_code=404, detail="Zona no encontrada")
    return obj


@router.delete("/zonas/{zona_id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar_zona(zona_id: int, db: Session = Depends(get_db)):
    if not crud.eliminar_zona(db, zona_id):
        raise HTTPException(status_code=404, detail="Zona no encontrada")


@router.post("/mesas", response_model=MesaOut, status_code=status.HTTP_201_CREATED)
def crear_mesa(data: MesaCreate, db: Session = Depends(get_db)):
    return crud.crear_mesa(db, data)


@router.put("/mesas/{mesa_id}", response_model=MesaOut)
def actualizar_mesa(mesa_id: int, data: MesaUpdate, db: Session = Depends(get_db)):
    obj = crud.actualizar_mesa(db, mesa_id, data)
    if obj is None:
        raise HTTPException(status_code=404, detail="Mesa no encontrada")
    return obj


# --- Ordens / venta ---
@router.get("/ordenes", response_model=List[OrdenListaOut])
def listar_ordenes(estado: Optional[str] = None,
                   desde: Optional[datetime] = None,
                   hasta: Optional[datetime] = None,
                   db: Session = Depends(get_db)):
    return crud.listar_ordenes(db, estado, desde, hasta)


@router.post("/ordenes", response_model=OrdenOut, status_code=status.HTTP_201_CREATED)
def abrir_orden(data: OrdenCreate, db: Session = Depends(get_db)):
    try:
        return crud.abrir_orden(db, data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/ordenes/{orden_id}", response_model=OrdenOut)
def obtener_orden(orden_id: int, db: Session = Depends(get_db)):
    obj = crud.obtener_orden_detalle(db, orden_id)
    if obj is None:
        raise HTTPException(status_code=404, detail="Orden no encontrado")
    return obj


@router.post("/ordenes/{orden_id}/agregar", response_model=OrdenOut)
def agregar_producto(orden_id: int, producto_id: int, cantidad: float = 1,
                     db: Session = Depends(get_db)):
    try:
        return crud.agregar_producto(db, orden_id, producto_id, cantidad)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/ordenes/{orden_id}/enviar-comanda", response_model=List[ComandaOut])
def enviar_comanda(orden_id: int, db: Session = Depends(get_db)):
    try:
        return crud.enviar_comanda(db, orden_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/ordenes/{orden_id}/ajustar", response_model=OrdenOut)
def ajustar_orden(orden_id: int, data: AjustarOrden, db: Session = Depends(get_db)):
    try:
        return crud.ajustar_orden(db, orden_id, data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/ordenes/{orden_id}/detalle/{detalle_id}", response_model=OrdenOut)
def quitar_producto(orden_id: int, detalle_id: int, db: Session = Depends(get_db)):
    try:
        return crud.quitar_producto(db, orden_id, detalle_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/ordenes/{orden_id}/cancelar", response_model=OrdenOut)
def cancelar_orden(orden_id: int, data: CancelarOrden, db: Session = Depends(get_db)):
    try:
        return crud.cancelar_orden(db, orden_id, data.motivo)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/ordenes/{orden_id}/reabrir", response_model=OrdenOut)
def reabrir_orden(orden_id: int, db: Session = Depends(get_db)):
    try:
        return crud.reabrir_orden(db, orden_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/ordenes/{orden_id}/cerrar", response_model=OrdenOut)
def cerrar_orden(orden_id: int, data: OrdenCerrar, db: Session = Depends(get_db)):
    try:
        return crud.cerrar_orden(db, orden_id, data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/ordenes/{orden_id}/combinar", response_model=OrdenOut)
def combinar_cuentas(orden_id: int, data: CombinarCuentas,
                     db: Session = Depends(get_db)):
    """Une la cuenta `origen_id` dentro de la cuenta `orden_id` (misma mesa)."""
    try:
        return crud.combinar_cuentas(db, orden_id, data.origen_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/ordenes/{orden_id}/mover-detalle/{detalle_id}", response_model=OrdenOut)
def mover_detalle(orden_id: int, detalle_id: int, data: MoverDetalle,
                  db: Session = Depends(get_db)):
    """Pasa un producto de la cuenta `orden_id` a otra cuenta (misma mesa)."""
    try:
        return crud.mover_detalle(db, orden_id, detalle_id, data.destino_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
