from decimal import Decimal

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.mesas import Cheque, ChequeDetalle, ChequePago, Mesa
from app.models.catalogo import Producto
from app.schemas.mesas import ChequeCerrar, ChequeCreate, MesaCreate


def crear_mesa(db: Session, data: MesaCreate) -> Mesa:
    obj = Mesa(**data.model_dump())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def listar_mesas(db: Session):
    return db.query(Mesa).order_by(Mesa.nombre).all()


def siguiente_folio(db: Session) -> int:
    return (db.query(func.max(Cheque.folio)).scalar() or 0) + 1


def abrir_cheque(db: Session, data: ChequeCreate) -> Cheque:
    cheque = Cheque(
        folio=siguiente_folio(db),
        mesa_id=data.mesa_id,
        usuario_id=data.usuario_id,
        estado="abierto",
    )
    db.add(cheque)
    db.flush()

    for item in data.items:
        producto = db.query(Producto).get(item.producto_id)
        if producto is None:
            raise ValueError(f"Producto {item.producto_id} no existe")
        importe = producto.precio * item.cantidad
        db.add(ChequeDetalle(
            cheque_id=cheque.id,
            producto_id=producto.id,
            cantidad=item.cantidad,
            precio=producto.precio,
            importe=importe,
        ))
        cheque.subtotal += importe

    cheque.iva = cheque.subtotal * Decimal("0.16")
    cheque.total = cheque.subtotal + cheque.iva
    db.commit()
    db.refresh(cheque)
    return cheque


def listar_cheques(db: Session, estado: str | None = None):
    q = db.query(Cheque)
    if estado:
        q = q.filter(Cheque.estado == estado)
    return q.order_by(Cheque.creado_en.desc()).all()


def obtener_cheque(db: Session, cheque_id: int) -> Cheque | None:
    return db.query(Cheque).filter(Cheque.id == cheque_id).first()


def agregar_producto(db: Session, cheque_id: int, producto_id: int, cantidad: float = 1) -> Cheque:
    cheque = obtener_cheque(db, cheque_id)
    if cheque is None or cheque.estado != "abierto":
        raise ValueError("Cheque no disponible")
    producto = db.query(Producto).get(producto_id)
    if producto is None:
        raise ValueError("Producto no existe")
    cantidad = Decimal(str(cantidad))
    importe = producto.precio * cantidad
    db.add(ChequeDetalle(
        cheque_id=cheque.id,
        producto_id=producto.id,
        cantidad=cantidad,
        precio=producto.precio,
        importe=importe,
    ))
    _recalcular(db, cheque)
    db.commit()
    db.refresh(cheque)
    return cheque


def _recalcular(db: Session, cheque: Cheque) -> None:
    db.flush()
    subtotal = sum(
        (d.importe or 0) for d in
        db.query(ChequeDetalle).filter(ChequeDetalle.cheque_id == cheque.id).all()
    )
    cheque.subtotal = subtotal - cheque.descuento
    cheque.iva = cheque.subtotal * Decimal("0.16")
    cheque.total = cheque.subtotal + cheque.iva + cheque.propina


def cerrar_cheque(db: Session, cheque_id: int, data: ChequeCerrar) -> Cheque:
    cheque = obtener_cheque(db, cheque_id)
    if cheque is None or cheque.estado != "abierto":
        raise ValueError("Cheque no disponible para cierre")
    cheque.descuento = data.descuento
    cheque.propina = data.propina
    _recalcular(db, cheque)
    db.add(ChequePago(
        cheque_id=cheque.id,
        forma_pago_id=data.forma_pago_id,
        monto=data.monto,
    ))
    cheque.pagos = cheque.pagos
    cheque.estado = "cerrado"
    cheque.cerrado_en = func.now()
    db.commit()
    db.refresh(cheque)
    return cheque
