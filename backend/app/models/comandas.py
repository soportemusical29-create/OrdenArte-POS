from sqlalchemy import Boolean, Column, DateTime, Integer, Numeric, String, ForeignKey, func, Text
from sqlalchemy.orm import relationship

from app.database.session import Base


class Comanda(Base):
    __tablename__ = "comandas"

    id = Column(Integer, primary_key=True, index=True)
    folio = Column(String(30), nullable=False, unique=True)
    orden_id = Column("cheque_id", Integer, ForeignKey("cheques.id"), nullable=True)
    mesa_id = Column(Integer, ForeignKey("mesas.id"), nullable=True)
    destino = Column(String(50), default="cocina")  # cocina | bar | ...
    estado = Column(String(20), default="pendiente")  # pendiente | enviado | impreso
    creado_en = Column(DateTime, server_default=func.now())

    detalle = relationship(
        "ComandaDetalle", back_populates="comanda",
        cascade="all, delete-orphan",
    )


class ComandaDetalle(Base):
    __tablename__ = "comandas_detalle"

    id = Column(Integer, primary_key=True, index=True)
    comanda_id = Column(Integer, ForeignKey("comandas.id"), nullable=False)
    producto_id = Column(Integer, ForeignKey("productos.id"), nullable=False)
    cantidad = Column(Numeric(10, 2), default=1)
    observacion = Column(String(300), nullable=True)
    creado_en = Column(DateTime, server_default=func.now())

    comanda = relationship("Comanda", back_populates="detalle")
    producto = relationship("Producto")
