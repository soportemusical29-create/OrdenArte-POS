import re

from sqlalchemy.orm import Session, selectinload

from app.models.comandas import Comanda, ComandaDetalle
from app.models.mesas import Mesa
from app.schemas.comandas import ComandaCreate


def _siguiente_folio_comanda(db: Session, base: str = "C") -> int:
    prefijo = base + "-"
    filas = db.query(Comanda.folio).filter(Comanda.folio.like(prefijo + "%")).all()
    numeros = []
    for (folio,) in filas:
        parte = folio[len(prefijo):]
        # Las comandas mixtas usan C-0018-1 / C-0018-2.
        # El contador debe tomar el folio base y no volver a generar
        # una combinación ya existente.
        match = re.match(r"^(\d+)(?:-\d+)?$", parte)
        if match:
            numeros.append(int(match.group(1)))
    return (max(numeros) + 1) if numeros else 1


def crear_comanda(db: Session, data: ComandaCreate) -> Comanda:
    folio = f"C-{_siguiente_folio_comanda(db):04d}"
    comanda = Comanda(
        folio=folio,
        orden_id=data.orden_id,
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
    q = db.query(Comanda).options(
        selectinload(Comanda.detalle).selectinload(ComandaDetalle.producto),
    )
    if estado:
        q = q.filter(Comanda.estado == estado)
    return _rellenar_nombres(db, q.order_by(Comanda.creado_en.desc()).all())


def _rellenar_nombres(db, comandas):
    ids = {c.mesa_id for c in comandas if c.mesa_id is not None}
    mapa = dict(db.query(Mesa.id, Mesa.nombre).filter(Mesa.id.in_(ids)).all()) if ids else {}
    for c in comandas:
        c.mesa_nombre = mapa.get(c.mesa_id)
    return comandas


def marcar_comanda(db: Session, comanda_id: int, estado: str) -> Comanda | None:
    comanda = db.query(Comanda).options(
        selectinload(Comanda.detalle).selectinload(ComandaDetalle.producto),
    ).filter(Comanda.id == comanda_id).first()
    if comanda is None:
        return None
    comanda.estado = estado
    db.commit()
    db.refresh(comanda)
    return _rellenar_nombres(db, [comanda])[0]
