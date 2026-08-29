from sqlalchemy import Boolean, Column, DateTime, Integer, String, ForeignKey, func, Text
from sqlalchemy.orm import relationship

from app.database.session import Base


class Cliente(Base):
    __tablename__ = "clientes"

    id = Column(Integer, primary_key=True, index=True)
    nombre = Column(String(200), nullable=False)
    telefono = Column(String(50), nullable=True)
    email = Column(String(150), nullable=True)
    rfc = Column(String(20), nullable=True)
    activo = Column(Boolean, default=True)
    creado_en = Column(DateTime, server_default=func.now())


class Reservacion(Base):
    __tablename__ = "reservaciones"

    id = Column(Integer, primary_key=True, index=True)
    cliente_id = Column(Integer, ForeignKey("clientes.id"), nullable=True)
    mesa_id = Column(Integer, ForeignKey("mesas.id"), nullable=True)
    personas = Column(Integer, default=1)
    fecha = Column(DateTime, nullable=False)
    estado = Column(String(20), default="pendiente")  # pendiente | confirmada | cancelada | cumplida
    notas = Column(Text, nullable=True)
    creado_en = Column(DateTime, server_default=func.now())

    mesa = relationship("Mesa", back_populates="reservaciones")
