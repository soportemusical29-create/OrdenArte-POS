from datetime import date, datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.admin import Turno
from app.models.mesas import Cheque, ChequePago
from app.schemas.admin import TurnoCreate, TurnoOpen

router = APIRouter(prefix="/api", tags=["administracion"])


@router.post("/turnos", response_model=TurnoOpen, status_code=201)
def abrir_turno(data: TurnoCreate, db: Session = Depends(get_db)):
    turno = Turno(
        usuario_id=data.usuario_id,
        fondo_inicial=data.fondo_inicial,
        estado="abierto",
    )
    db.add(turno)
    db.commit()
    db.refresh(turno)
    return turno


@router.get("/turnos", response_model=List[TurnoOpen])
def listar_turnos(db: Session = Depends(get_db)):
    return db.query(Turno).order_by(Turno.inicio.desc()).all()


@router.post("/turnos/{turno_id}/cerrar", response_model=TurnoOpen)
def cerrar_turno(turno_id: int, db: Session = Depends(get_db)):
    turno = db.query(Turno).filter(Turno.id == turno_id).first()
    if turno is None:
        raise HTTPException(status_code=404, detail="Turno no encontrado")
    ventas = (
        db.query(func.coalesce(func.sum(Cheque.total), 0))
        .filter(Cheque.estado == "cerrado")
        .scalar()
    )
    turno.ventas = ventas
    turno.fin = func.now()
    turno.estado = "cerrado"
    db.commit()
    db.refresh(turno)
    return turno


# --- Reportes ---
@router.get("/reportes/ventas")
def reporte_ventas(desde: Optional[date] = None, hasta: Optional[date] = None,
                   db: Session = Depends(get_db)):
    q = db.query(Cheque).filter(Cheque.estado == "cerrado")
    if desde:
        q = q.filter(func.date(Cheque.cerrado_en) >= desde)
    if hasta:
        q = q.filter(func.date(Cheque.cerrado_en) <= hasta)
    cheques = q.all()
    total = sum(c.total for c in cheques)
    return {
        "total_general": total,
        "num_cheques": len(cheques),
        "desde": desde.isoformat() if desde else None,
        "hasta": hasta.isoformat() if hasta else None,
    }
