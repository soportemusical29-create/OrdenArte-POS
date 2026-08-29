from sqlalchemy import Boolean, Column, DateTime, Integer, Numeric, String, ForeignKey, func
from sqlalchemy.orm import relationship

from app.database.session import Base


class Usuario(Base):
    __tablename__ = "usuarios"

    id = Column(Integer, primary_key=True, index=True)
    usuario = Column(String(50), unique=True, index=True, nullable=False)
    nombre = Column(String(150), nullable=False)
    password_hash = Column(String(255), nullable=False)
    rol = Column(String(30), default="mesero")  # admin | cajero | mesero | cocina
    activo = Column(Boolean, default=True)

    cheques = relationship("Cheque", back_populates="usuario")


class Turno(Base):
    __tablename__ = "turnos"

    id = Column(Integer, primary_key=True, index=True)
    usuario_id = Column(Integer, ForeignKey("usuarios.id"), nullable=True)
    inicio = Column(DateTime, server_default=func.now())
    fin = Column(DateTime, nullable=True)
    fondo_inicial = Column(Numeric(10, 2), default=0)
    ventas = Column(Numeric(10, 2), default=0)
    estado = Column(String(20), default="abierto")  # abierto | cerrado
