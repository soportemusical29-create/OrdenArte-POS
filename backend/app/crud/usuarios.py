import hashlib
import hmac
import os

from sqlalchemy.orm import Session

from app.models.admin import Usuario
from app.schemas.admin import UsuarioCreate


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
