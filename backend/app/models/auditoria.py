from sqlalchemy import Column, DateTime, Integer, String, Text, ForeignKey, func

from app.database.session import Base


class Auditoria(Base):
    __tablename__ = "auditoria"

    id = Column(Integer, primary_key=True, index=True)
    usuario_id = Column(Integer, ForeignKey("usuarios.id"), nullable=True)
    usuario = Column(String(80), nullable=True)
    rol = Column(String(30), nullable=True)
    metodo = Column(String(10), nullable=False)
    ruta = Column(String(300), nullable=False)
    resultado = Column(Integer, nullable=False)
    detalle = Column(Text, nullable=True)
    creado_en = Column(DateTime, server_default=func.now(), index=True)
