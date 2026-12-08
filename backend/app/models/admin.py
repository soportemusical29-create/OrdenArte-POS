from sqlalchemy import Boolean, Column, DateTime, Integer, Numeric, String, ForeignKey, func, Text
from sqlalchemy.orm import relationship

from app.database.session import Base


class Usuario(Base):
    __tablename__ = "usuarios"

    id = Column(Integer, primary_key=True, index=True)
    usuario = Column(String(50), unique=True, index=True, nullable=False)
    nombre = Column(String(150), nullable=False)
    password_hash = Column(String(255), nullable=False)
    rol = Column(String(30), default="mesero")  # admin | contadora | cajero | mesero | cocina
    activo = Column(Boolean, default=True)

    ordenes = relationship("Orden", back_populates="usuario")


class Turno(Base):
    __tablename__ = "turnos"

    id = Column(Integer, primary_key=True, index=True)
    usuario_id = Column(Integer, ForeignKey("usuarios.id"), nullable=True)
    usuario = relationship("Usuario")
    inicio = Column(DateTime, server_default=func.now())
    fin = Column(DateTime, nullable=True)
    fondo_inicial = Column(Numeric(10, 2), default=0)
    ventas = Column(Numeric(10, 2), default=0)
    egresos = Column(Numeric(10, 2), default=0)
    retiro = Column(Numeric(10, 2), default=0)
    notas = Column(Text, nullable=True)
    estado = Column(String(20), default="abierto")  # abierto | cerrado


class Gasto(Base):
    __tablename__ = "gastos"

    id = Column(Integer, primary_key=True, index=True)
    concepto = Column(String(150), nullable=False)
    categoria = Column(String(50), default="Compras")
    monto = Column(Numeric(10, 2), default=0)
    metodo = Column(String(30), nullable=True)
    fecha = Column(DateTime, server_default=func.now())
    comentario = Column(Text, nullable=True)
    usuario_id = Column(Integer, ForeignKey("usuarios.id"), nullable=True)
    creado_en = Column(DateTime, server_default=func.now())


class Config(Base):
    __tablename__ = "configuracion"

    clave = Column(String(100), primary_key=True)
    valor = Column(Text, nullable=True)
