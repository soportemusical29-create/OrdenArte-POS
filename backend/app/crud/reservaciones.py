from sqlalchemy.orm import Session

from app.models.reservaciones import Cliente, Reservacion
from app.schemas.reservaciones import ClienteCreate, ReservacionCreate


def crear_cliente(db: Session, data: ClienteCreate) -> Cliente:
    obj = Cliente(**data.model_dump())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def obtener_o_crear_cliente(db: Session, campo, valor) -> Cliente:
    if campo == "telefono":
        cliente = db.query(Cliente).filter(Cliente.telefono == valor).first()
    else:
        cliente = db.query(Cliente).filter(Cliente.nombre == valor).first()
    if cliente is None:
        cliente = Cliente(nombre=valor, telefono=valor if campo == "telefono" else None)
        db.add(cliente)
        db.flush()
    return cliente


def crear_reservacion(db: Session, data: ReservacionCreate) -> Reservacion:
    cliente_id = data.cliente_id
    if cliente_id is None:
        nombre = data.nombre or "Cliente"
        telefono = data.telefono
        cliente = obtener_o_crear_cliente(db, "nombre", nombre)
        if telefono:
            cliente.telefono = telefono
        cliente_id = cliente.id
    obj = Reservacion(
        cliente_id=cliente_id,
        mesa_id=data.mesa_id,
        personas=data.personas,
        fecha=data.fecha,
        estado=data.estado,
        notas=data.notas,
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def listar_reservaciones(db: Session, estado: str | None = None):
    q = db.query(Reservacion)
    if estado:
        q = q.filter(Reservacion.estado == estado)
    return q.order_by(Reservacion.fecha.asc()).all()


def cambiar_estado(db: Session, reservacion_id: int, estado: str) -> Reservacion | None:
    obj = db.query(Reservacion).filter(Reservacion.id == reservacion_id).first()
    if obj is None:
        return None
    obj.estado = estado
    db.commit()
    db.refresh(obj)
    return obj


def listar_clientes(db: Session):
    return db.query(Cliente).order_by(Cliente.nombre).all()
