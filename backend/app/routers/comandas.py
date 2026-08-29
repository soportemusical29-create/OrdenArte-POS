from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.crud import comandas as crud
from app.database.session import get_db
from app.schemas.comandas import ComandaCreate, ComandaOut

router = APIRouter(prefix="/api", tags=["comandas"])


@router.get("/comandas", response_model=List[ComandaOut])
def listar_comandas(estado: Optional[str] = None, db: Session = Depends(get_db)):
    return crud.listar_comandas(db, estado)


@router.post("/comandas", response_model=ComandaOut, status_code=status.HTTP_201_CREATED)
def crear_comanda(data: ComandaCreate, db: Session = Depends(get_db)):
    return crud.crear_comanda(db, data)


@router.post("/comandas/{comanda_id}/estado", response_model=ComandaOut)
def marcar_comanda(comanda_id: int, estado: str, db: Session = Depends(get_db)):
    obj = crud.marcar_comanda(db, comanda_id, estado)
    if obj is None:
        raise HTTPException(status_code=404, detail="Comanda no encontrada")
    return obj
