from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.crud import reservaciones as crud
from app.database.session import get_db
from app.schemas.reservaciones import (
    ClienteCreate, ClienteOut,
    ReservacionCreate, ReservacionOut,
    ReservacionUpdate,
)

router = APIRouter(prefix="/api", tags=["reservaciones"])


@router.get("/clientes", response_model=List[ClienteOut])
def listar_clientes(db: Session = Depends(get_db)):
    return crud.listar_clientes(db)


@router.post("/clientes", response_model=ClienteOut, status_code=status.HTTP_201_CREATED)
def crear_cliente(data: ClienteCreate, db: Session = Depends(get_db)):
    return crud.crear_cliente(db, data)


@router.get("/reservaciones", response_model=List[ReservacionOut])
def listar_reservaciones(estado: Optional[str] = None, db: Session = Depends(get_db)):
    return crud.listar_reservaciones(db, estado)


@router.post("/reservaciones", response_model=ReservacionOut, status_code=status.HTTP_201_CREATED)
def crear_reservacion(data: ReservacionCreate, db: Session = Depends(get_db)):
    return crud.crear_reservacion(db, data)


@router.post("/reservaciones/{reservacion_id}/estado", response_model=ReservacionOut)
def cambiar_estado(reservacion_id: int, estado: str, db: Session = Depends(get_db)):
    obj = crud.cambiar_estado(db, reservacion_id, estado)
    if obj is None:
        raise HTTPException(status_code=404, detail="Reservación no encontrada")
    return obj


@router.put("/reservaciones/{reservacion_id}", response_model=ReservacionOut)
def actualizar_reservacion(reservacion_id: int, data: ReservacionUpdate, db: Session = Depends(get_db)):
    obj = crud.actualizar_reservacion(db, reservacion_id, data)
    if obj is None:
        raise HTTPException(status_code=404, detail="Reservación no encontrada")
    return obj


@router.delete("/reservaciones/{reservacion_id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar_reservacion(reservacion_id: int, db: Session = Depends(get_db)):
    if not crud.eliminar_reservacion(db, reservacion_id):
        raise HTTPException(status_code=404, detail="Reservación no encontrada")
