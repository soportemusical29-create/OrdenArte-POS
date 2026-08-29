from sqlalchemy import Boolean, Column, DateTime, Integer, Numeric, String, ForeignKey, func
from sqlalchemy.orm import relationship

from app.database.session import Base


class Categoria(Base):
    __tablename__ = "categorias"

    id = Column(Integer, primary_key=True, index=True)
    nombre = Column(String(100), nullable=False)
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
    activo = Column(Boolean, default=True)
    creado_en = Column(DateTime, server_default=func.now())

    categoria = relationship("Categoria", back_populates="productos")


class FormaPago(Base):
    __tablename__ = "formas_pago"

    id = Column(Integer, primary_key=True, index=True)
    nombre = Column(String(50), nullable=False, unique=True)
    activo = Column(Boolean, default=True)


class Mesa(Base):
    __tablename__ = "mesas"

    id = Column(Integer, primary_key=True, index=True)
    nombre = Column(String(50), nullable=False)
    capacidad = Column(Integer, default=4)
    posicion_x = Column(Integer, default=0)
    posicion_y = Column(Integer, default=0)
    activo = Column(Boolean, default=True)


class Usuario(Base):
    __tablename__ = "usuarios"

    id = Column(Integer, primary_key=True, index=True)
    usuario = Column(String(50), unique=True, index=True, nullable=False)
    nombre = Column(String(150), nullable=False)
    password_hash = Column(String(255), nullable=False)
    rol = Column(String(30), default="mesero")
    activo = Column(Boolean, default=True)
