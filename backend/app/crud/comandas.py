from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.comandas import Comanda, ComandaDetalle
from app.models.catalogo import Producto
from app.schemas.comandas import ComandaCreate


def crear_comanda(db: Session, data: ComandaCreate) -> Comanda:
    conteo = (db.query(func.count(Comanda.id)).scalar() or 0) + 1
    folio = f"C-{conteo:04d}"
    comanda = Comanda(
        folio=folio,
        cheque_id=data.cheque_id,
        mesa_id=data.mesa_id,
        destino=data.destino,
        estado="pendiente",
    )
    db.add(comanda)
    db.flush()
    for item in data.items:
        db.add(ComandaDetalle(
            comanda_id=comanda.id,
            producto_id=item.producto_id,
            cantidad=item.cantidad,
            observacion=item.observacion,
        ))
    db.commit()
    db.refresh(comanda)
    return comanda


def listar_comandas(db: Session, estado: str | None = None):
    q = db.query(Comanda)
    if estado:
        q = q.filter(Comanda.estado == estado)
    return q.order_by(Comanda.creado_en.desc()).all()


def marcar_comanda(db: Session, comanda_id: int, estado: str) -> Comanda | None:
    comanda = db.query(Comanda).filter(Comanda.id == comanda_id).first()
    if comanda is None:
        return None
    comanda.estado = estado
    db.commit()
    db.refresh(comanda)
    return comanda
