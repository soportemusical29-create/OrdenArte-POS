from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.crud import inventario as crud
from app.database.session import get_db
from app.schemas.inventario import (
    AlmacenCreate, AlmacenOut,
    InsumoCreate, InsumoOut,
    MovimientoCreate, MovimientoOut,
    RecetaOut,
)
from app.models.inventario import RecetaIngrediente

router = APIRouter(prefix="/api", tags=["inventario"])


@router.get("/almacenes", response_model=List[AlmacenOut])
def listar_almacenes(db: Session = Depends(get_db)):
    return crud.listar_almacenes(db)


@router.post("/almacenes", response_model=AlmacenOut, status_code=status.HTTP_201_CREATED)
def crear_almacen(data: AlmacenCreate, db: Session = Depends(get_db)):
    return crud.crear_almacen(db, data)


@router.get("/insumos", response_model=List[InsumoOut])
def listar_insumos(db: Session = Depends(get_db)):
    return crud.listar_insumos(db)


@router.post("/insumos", response_model=InsumoOut, status_code=status.HTTP_201_CREATED)
def crear_insumo(data: InsumoCreate, db: Session = Depends(get_db)):
    return crud.crear_insumo(db, data)


@router.get("/inventario/movimientos", response_model=List[MovimientoOut])
def listar_movimientos(insumo_id: Optional[int] = None, db: Session = Depends(get_db)):
    return crud.listar_movimientos(db, insumo_id)


@router.post("/inventario/movimientos", response_model=MovimientoOut, status_code=status.HTTP_201_CREATED)
def registrar_movimiento(data: MovimientoCreate, db: Session = Depends(get_db)):
    return crud.registrar_movimiento(db, data)


@router.get("/recetas", response_model=List[RecetaOut])
def listar_recetas(producto_id: Optional[int] = None, db: Session = Depends(get_db)):
    q = db.query(RecetaIngrediente)
    if producto_id:
        q = q.filter(RecetaIngrediente.producto_id == producto_id)
    return q.filter(RecetaIngrediente.activo == True).all()  # noqa: E712
