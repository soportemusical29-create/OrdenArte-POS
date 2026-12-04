import hashlib
import hmac
import os

from sqlalchemy.orm import Session

from app.models.admin import Usuario
from app.schemas.admin import UsuarioCreate, UsuarioUpdate


def hash_password(password: str, salt: str | None = None) -> str:
    salt = salt or os.urandom(16).hex()
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode(), bytes.fromhex(salt), 100_000
    ).hex()
    return f"{salt}${digest}"


def verificar_password(password: str, almacenado: str) -> bool:
    try:
        salt, digest = almacenado.split("$")
    except ValueError:
        return False
    calculado = hashlib.pbkdf2_hmac(
        "sha256", password.encode(), bytes.fromhex(salt), 100_000
    ).hex()
    return hmac.compare_digest(calculado, digest)


def crear_usuario(db: Session, data: UsuarioCreate) -> Usuario:
    obj = Usuario(
        usuario=data.usuario,
        nombre=data.nombre,
        password_hash=hash_password(data.password),
        rol=data.rol,
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def autenticar(db: Session, usuario: str, password: str) -> Usuario | None:
    obj = db.query(Usuario).filter(Usuario.usuario == usuario).first()
    if obj is None or not obj.activo:
        return None
    if verificar_password(password, obj.password_hash):
        return obj
    return None


def listar_usuarios(db: Session):
    return db.query(Usuario).order_by(Usuario.nombre).all()


def obtener_usuario(db: Session, user_id: int):
    return db.query(Usuario).filter(Usuario.id == user_id).first()


def actualizar_usuario(db: Session, user_id: int, data: UsuarioUpdate) -> Usuario | None:
    obj = db.query(Usuario).filter(Usuario.id == user_id).first()
    if obj is None:
        return None
    if data.usuario is not None:
        obj.usuario = data.usuario
    if data.nombre is not None:
        obj.nombre = data.nombre
    if data.rol is not None:
        obj.rol = data.rol
    if data.activo is not None:
        if not data.activo and obj.activo:
            activos = db.query(Usuario).filter(Usuario.activo == True).count()
            if activos <= 1:
                raise ValueError("No se puede desactivar el último usuario activo")
        obj.activo = data.activo
    if data.password:
        obj.password_hash = hash_password(data.password)
    db.commit()
    db.refresh(obj)
    return obj


def eliminar_usuario(db: Session, user_id: int) -> bool:
    obj = db.query(Usuario).filter(Usuario.id == user_id).first()
    if obj is None:
        return False
    if obj.activo:
        activos = db.query(Usuario).filter(Usuario.activo == True).count()
        if activos <= 1:
            raise ValueError("No se puede eliminar el último usuario activo")
    db.delete(obj)
    db.commit()
    return True
