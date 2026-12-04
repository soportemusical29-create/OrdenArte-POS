from sqlalchemy import Boolean, Column, DateTime, Integer, Numeric, String, ForeignKey, func, Text
from sqlalchemy.orm import relationship

from app.database.session import Base


class Categoria(Base):
    __tablename__ = "categorias"

    id = Column(Integer, primary_key=True, index=True)
    nombre = Column(String(100), nullable=False)
    destino = Column(String(20), default="cocina")  # cocina | bar | repo
    activo = Column(Boolean, default=True)
    creado_en = Column(DateTime, server_default=func.now())

    productos = relationship("Producto", back_populates="categoria")


class Producto(Base):
    __tablename__ = "productos"

    id = Column(Integer, primary_key=True, index=True)
    codigo = Column(String(50), unique=True, index=True, nullable=False)
    nombre = Column(String(200), nullable=False)
    descripcion = Column(String(500), nullable=True)
    precio = Column(Numeric(10, 2), nullable=False, default=0)
    costo = Column(Numeric(10, 2), nullable=False, default=0)
    categoria_id = Column(Integer, ForeignKey("categorias.id"), nullable=True)
    comanda = Column(Boolean, default=True)
    imagen = Column(Text, nullable=True)
    activo = Column(Boolean, default=True)
    creado_en = Column(DateTime, server_default=func.now())

    categoria = relationship("Categoria", back_populates="productos")
    detalle_orden = relationship("OrdenDetalle", back_populates="producto")


class FormaPago(Base):
    __tablename__ = "formas_pago"

    id = Column(Integer, primary_key=True, index=True)
    nombre = Column(String(50), nullable=False, unique=True)
    activo = Column(Boolean, default=True)
