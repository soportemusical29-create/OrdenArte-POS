from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.inventario import Almacen, Insumo, MovimientoInventario, StockInsumo
from app.models.admin import Usuario
from app.schemas.inventario import AlmacenCreate, InsumoCreate, MovimientoCreate


def crear_almacen(db: Session, data: AlmacenCreate) -> Almacen:
    obj = Almacen(**data.model_dump())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def listar_almacenes(db: Session):
    return db.query(Almacen).order_by(Almacen.nombre).all()


def crear_insumo(db: Session, data: InsumoCreate) -> Insumo:
    obj = Insumo(**data.model_dump())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def listar_insumos(db: Session):
    return db.query(Insumo).order_by(Insumo.nombre).all()


def _ajustar_stock(db: Session, insumo_id: int, almacen_id: int, delta) -> None:
    stock = (
        db.query(StockInsumo)
        .filter(StockInsumo.insumo_id == insumo_id, StockInsumo.almacen_id == almacen_id)
        .first()
    )
    if stock is None:
        stock = StockInsumo(insumo_id=insumo_id, almacen_id=almacen_id, cantidad=0)
        db.add(stock)
    stock.cantidad += delta
    db.flush()
    return stock


def registrar_movimiento(db: Session, data: MovimientoCreate) -> MovimientoInventario:
    mov = MovimientoInventario(**data.model_dump())
    delta = data.cantidad
    if data.tipo in ("salida",):
        delta = -abs(data.cantidad)
    _ajustar_stock(db, data.insumo_id, data.almacen_id, delta)
    db.add(mov)
    db.commit()
    db.refresh(mov)
    return mov


def listar_movimientos(db: Session, insumo_id: int | None = None):
    q = db.query(MovimientoInventario)
    if insumo_id:
        q = q.filter(MovimientoInventario.insumo_id == insumo_id)
    return q.order_by(MovimientoInventario.creado_en.desc()).limit(200).all()
