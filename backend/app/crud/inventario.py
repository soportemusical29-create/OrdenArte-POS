from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.inventario import Almacen, Insumo, MovimientoInventario, StockInsumo, RecetaIngrediente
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
    mov = _registrar_movimiento(db, data.insumo_id, data.almacen_id, data.tipo, data.cantidad, data.referencia)
    db.commit()
    db.refresh(mov)
    return mov


def _registrar_movimiento(db: Session, insumo_id: int, almacen_id: int, tipo: str, cantidad, referencia: str):
    mov = MovimientoInventario(
        insumo_id=insumo_id,
        almacen_id=almacen_id,
        tipo=tipo,
        cantidad=cantidad,
        referencia=referencia,
    )
    delta = cantidad
    if tipo == "salida":
        delta = -abs(cantidad)
    _ajustar_stock(db, insumo_id, almacen_id, delta)
    db.add(mov)
    return mov


def almacen_principal(db: Session) -> Almacen:
    almacen = db.query(Almacen).filter(Almacen.activo == True).order_by(Almacen.id).first()  # noqa: E712
    if almacen is None:
        almacen = Almacen(nombre="Principal", activo=True)
        db.add(almacen)
        db.flush()
    return almacen


def descontar_receta(db: Session, producto_id: int, cantidad, referencia: str):
    """Descuenta los ingredientes de un producto una sola vez por comanda."""
    almacen = almacen_principal(db)
    recetas = db.query(RecetaIngrediente).filter(
        RecetaIngrediente.producto_id == producto_id,
        RecetaIngrediente.activo == True,  # noqa: E712
    ).all()
    for receta in recetas:
        _registrar_movimiento(
            db, receta.insumo_id, almacen.id, "salida",
            receta.cantidad * cantidad, referencia,
        )


def reintegrar_receta(db: Session, producto_id: int, cantidad, referencia: str):
    """Devuelve ingredientes de una línea cancelada que ya fue enviada."""
    almacen = almacen_principal(db)
    recetas = db.query(RecetaIngrediente).filter(
        RecetaIngrediente.producto_id == producto_id,
        RecetaIngrediente.activo == True,  # noqa: E712
    ).all()
    for receta in recetas:
        _registrar_movimiento(
            db, receta.insumo_id, almacen.id, "entrada",
            receta.cantidad * cantidad, referencia,
        )


def listar_movimientos(db: Session, insumo_id: int | None = None):
    q = db.query(MovimientoInventario)
    if insumo_id:
        q = q.filter(MovimientoInventario.insumo_id == insumo_id)
    return q.order_by(MovimientoInventario.creado_en.desc()).limit(200).all()
