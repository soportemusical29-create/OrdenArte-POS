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
        if data.email:
            cliente.email = data.email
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


def eliminar_reservacion(db: Session, reservacion_id: int) -> bool:
    obj = db.query(Reservacion).filter(Reservacion.id == reservacion_id).first()
    if obj is None:
        return False
    db.delete(obj)
    db.commit()
    return True


def actualizar_reservacion(db: Session, reservacion_id: int, data) -> Reservacion | None:
    cambios = data.model_dump(exclude_unset=True)

    obj = db.query(Reservacion).filter(Reservacion.id == reservacion_id).first()
    if obj is None:
        return None

    cliente_id = cambios.pop("cliente_id", None)
    nombre = cambios.pop("nombre", None)
    telefono = cambios.pop("telefono", None)
    email = cambios.pop("email", None)
    tocar_cliente = (nombre is not None) or (telefono is not None) or (email is not None) or (cliente_id is not None)

    if tocar_cliente:
        if cliente_id is not None:
            cliente = db.query(Cliente).filter(Cliente.id == cliente_id).first()
            if cliente is None:
                cliente = Cliente(nombre=nombre or "Cliente", telefono=telefono, email=email)
                db.add(cliente)
                db.flush()
            if nombre:
                cliente.nombre = nombre
            if telefono:
                cliente.telefono = telefono
            if email:
                cliente.email = email
        else:
            cliente = db.query(Cliente).filter(Cliente.id == obj.cliente_id).first()
            if cliente is None and (nombre or telefono or email):
                from sqlalchemy import or_

                cliente = (
                    db.query(Cliente)
                    .filter(or_(Cliente.nombre == (nombre or None), Cliente.telefono == (telefono or None)))
                    .first()
                )
            if cliente is None and (nombre or telefono or email):
                cliente = Cliente(nombre=nombre or "Cliente", telefono=telefono, email=email)
                db.add(cliente)
                db.flush()
            if cliente is not None:
                cliente_id = cliente.id
                if nombre:
                    cliente.nombre = nombre
                if telefono:
                    cliente.telefono = telefono
                if email:
                    cliente.email = email

    if cliente_id is not None:
        obj.cliente_id = cliente_id
    for campo in ("mesa_id", "personas", "fecha", "estado", "notas"):
        if campo in cambios:
            setattr(obj, campo, cambios[campo])

    db.commit()
    db.refresh(obj)
    return obj


def listar_clientes(db: Session):
    return db.query(Cliente).order_by(Cliente.nombre).all()
