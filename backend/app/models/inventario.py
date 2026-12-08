from sqlalchemy import Boolean, Column, DateTime, Integer, Numeric, String, ForeignKey, func, Text
from sqlalchemy.orm import relationship

from app.database.session import Base


class Almacen(Base):
    __tablename__ = "almacenes"

    id = Column(Integer, primary_key=True, index=True)
    nombre = Column(String(100), nullable=False)
    activo = Column(Boolean, default=True)

    movimientos = relationship("MovimientoInventario", back_populates="almacen")


class Insumo(Base):
    __tablename__ = "insumos"

    id = Column(Integer, primary_key=True, index=True)
    codigo = Column(String(50), index=True, nullable=False)
    nombre = Column(String(200), nullable=False)
    unidad = Column(String(20), default="pza")
    costo = Column(Numeric(10, 2), default=0)
    stock_minimo = Column(Numeric(10, 2), default=0)
    activo = Column(Boolean, default=True)

    stock = relationship("StockInsumo", back_populates="insumo", lazy="joined")


class StockInsumo(Base):
    __tablename__ = "stock_insumos"

    id = Column(Integer, primary_key=True, index=True)
    insumo_id = Column(Integer, ForeignKey("insumos.id"), nullable=False)
    almacen_id = Column(Integer, ForeignKey("almacenes.id"), nullable=False)
    cantidad = Column(Numeric(10, 2), default=0)

    insumo = relationship("Insumo", back_populates="stock")


class MovimientoInventario(Base):
    __tablename__ = "movimientos_inventario"

    id = Column(Integer, primary_key=True, index=True)
    insumo_id = Column(Integer, ForeignKey("insumos.id"), nullable=False)
    almacen_id = Column(Integer, ForeignKey("almacenes.id"), nullable=False)
    tipo = Column(String(20), nullable=False)  # entrada | salida | ajuste | traspaso
    cantidad = Column(Numeric(10, 2), nullable=False)
    referencia = Column(String(100), nullable=True)
    usuario_id = Column(Integer, ForeignKey("usuarios.id"), nullable=True)
    creado_en = Column(DateTime, server_default=func.now())

    almacen = relationship("Almacen", back_populates="movimientos")


class RecetaIngrediente(Base):
    __tablename__ = "recetas_ingredientes"

    id = Column(Integer, primary_key=True, index=True)
    producto_id = Column(Integer, ForeignKey("productos.id"), nullable=False)
    insumo_id = Column(Integer, ForeignKey("insumos.id"), nullable=False)
    cantidad = Column(Numeric(12, 4), nullable=False)
    unidad = Column(String(20), nullable=True)
    activo = Column(Boolean, default=True)

    producto = relationship("Producto")
    insumo = relationship("Insumo")
