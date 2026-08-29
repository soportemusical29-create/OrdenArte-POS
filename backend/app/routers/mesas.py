from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.crud import mesas as crud
from app.database.session import get_db
from app.models.catalogo import FormaPago
from app.schemas.mesas import (
    ChequeCerrar, ChequeCreate, ChequeOut,
    MesaCreate, MesaOut,
)

router = APIRouter(prefix="/api", tags=["mesas"])


@router.get("/formas-pago")
def listar_formas_pago(db: Session = Depends(get_db)):
    return db.query(FormaPago).order_by(FormaPago.nombre).all()


@router.get("/mesas", response_model=List[MesaOut])
def listar_mesas(db: Session = Depends(get_db)):
    return crud.listar_mesas(db)


@router.post("/mesas", response_model=MesaOut, status_code=status.HTTP_201_CREATED)
def crear_mesa(data: MesaCreate, db: Session = Depends(get_db)):
    return crud.crear_mesa(db, data)


# --- Cheques / venta ---
@router.get("/cheques", response_model=List[ChequeOut])
def listar_cheques(estado: Optional[str] = None, db: Session = Depends(get_db)):
    return crud.listar_cheques(db, estado)


@router.post("/cheques", response_model=ChequeOut, status_code=status.HTTP_201_CREATED)
def abrir_cheque(data: ChequeCreate, db: Session = Depends(get_db)):
    try:
        return crud.abrir_cheque(db, data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/cheques/{cheque_id}", response_model=ChequeOut)
def obtener_cheque(cheque_id: int, db: Session = Depends(get_db)):
    obj = crud.obtener_cheque(db, cheque_id)
    if obj is None:
        raise HTTPException(status_code=404, detail="Cheque no encontrado")
    return obj


@router.post("/cheques/{cheque_id}/agregar", response_model=ChequeOut)
def agregar_producto(cheque_id: int, producto_id: int, cantidad: float = 1,
                     db: Session = Depends(get_db)):
    try:
        return crud.agregar_producto(db, cheque_id, producto_id, cantidad)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/cheques/{cheque_id}/cerrar", response_model=ChequeOut)
def cerrar_cheque(cheque_id: int, data: ChequeCerrar, db: Session = Depends(get_db)):
    try:
        return crud.cerrar_cheque(db, cheque_id, data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
