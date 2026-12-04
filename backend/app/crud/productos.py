from sqlalchemy.orm import Session

from app.models.catalogo import Categoria, Producto
from app.schemas.catalogo import CategoriaCreate, CategoriaUpdate, ProductoCreate, ProductoUpdate


def crear_categoria(db: Session, data: CategoriaCreate) -> Categoria:
    obj = Categoria(**data.model_dump())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def listar_categorias(db: Session, incluir_inactivas: bool = False):
    q = db.query(Categoria)
    if not incluir_inactivas:
        q = q.filter(Categoria.activo == True)  # noqa: E712
    return q.order_by(Categoria.nombre).all()


def actualizar_categoria(db: Session, categoria_id: int, data: CategoriaUpdate) -> Categoria | None:
    obj = db.query(Categoria).filter(Categoria.id == categoria_id).first()
    if obj is None:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(obj, key, value)
    db.commit()
    db.refresh(obj)
    return obj


def crear_producto(db: Session, data: ProductoCreate) -> Producto:
    obj = Producto(**data.model_dump())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def listar_productos(db: Session, incluir_inactivas: bool = False):
    q = db.query(Producto)
    if not incluir_inactivas:
        q = q.filter(Producto.activo == True)  # noqa: E712
    return q.order_by(Producto.nombre).all()


def obtener_producto(db: Session, producto_id: int) -> Producto | None:
    return db.query(Producto).filter(Producto.id == producto_id).first()


def actualizar_producto(db: Session, producto_id: int, data: ProductoUpdate) -> Producto | None:
    obj = obtener_producto(db, producto_id)
    if obj is None:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(obj, key, value)
    db.commit()
    db.refresh(obj)
    return obj
