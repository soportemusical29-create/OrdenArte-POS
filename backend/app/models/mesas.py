from sqlalchemy import Boolean, Column, DateTime, Integer, Numeric, String, ForeignKey, func, Text
from sqlalchemy.orm import relationship

from app.database.session import Base


class Mesa(Base):
    __tablename__ = "mesas"

    id = Column(Integer, primary_key=True, index=True)
    nombre = Column(String(50), nullable=False)
    capacidad = Column(Integer, default=4)
    posicion_x = Column(Integer, default=0)
    posicion_y = Column(Integer, default=0)
    tipo = Column(String(30), default="cuadrada")
    activo = Column(Boolean, default=True)
    creado_en = Column(DateTime, server_default=func.now())

    cheques = relationship("Cheque", back_populates="mesa")
    reservaciones = relationship("Reservacion", back_populates="mesa")


class Cheque(Base):
    __tablename__ = "cheques"

    id = Column(Integer, primary_key=True, index=True)
    folio = Column(Integer, index=True, nullable=False)
    mesa_id = Column(Integer, ForeignKey("mesas.id"), nullable=True)
    usuario_id = Column(Integer, ForeignKey("usuarios.id"), nullable=True)
    estado = Column(String(20), default="abierto")  # abierto | cerrado | cancelado
    subtotal = Column(Numeric(10, 2), default=0)
    descuento = Column(Numeric(10, 2), default=0)
    iva = Column(Numeric(10, 2), default=0)
    propina = Column(Numeric(10, 2), default=0)
    total = Column(Numeric(10, 2), default=0)
    comentario = Column(Text, nullable=True)
    abierto_en = Column(DateTime, server_default=func.now())
    cerrado_en = Column(DateTime, nullable=True)

    mesa = relationship("Mesa", back_populates="cheques")
    usuario = relationship("Usuario")
    detalle = relationship(
        "ChequeDetalle", back_populates="cheque",
        cascade="all, delete-orphan",
    )
    pagos = relationship("ChequePago", back_populates="cheque")


class ChequeDetalle(Base):
    __tablename__ = "cheques_detalle"

    id = Column(Integer, primary_key=True, index=True)
    cheque_id = Column(Integer, ForeignKey("cheques.id"), nullable=False)
    producto_id = Column(Integer, ForeignKey("productos.id"), nullable=False)
    cantidad = Column(Numeric(10, 2), default=1)
    precio = Column(Numeric(10, 2), default=0)
    importe = Column(Numeric(10, 2), default=0)
    enviado_comanda = Column(Boolean, default=False)
    creado_en = Column(DateTime, server_default=func.now())

    cheque = relationship("Cheque", back_populates="detalle")
    producto = relationship("Producto", back_populates="detalle_cheque")


class ChequePago(Base):
    __tablename__ = "cheques_pagos"

    id = Column(Integer, primary_key=True, index=True)
    cheque_id = Column(Integer, ForeignKey("cheques.id"), nullable=False)
    forma_pago_id = Column(Integer, ForeignKey("formas_pago.id"), nullable=True)
    monto = Column(Numeric(10, 2), default=0)
    creado_en = Column(DateTime, server_default=func.now())

    cheque = relationship("Cheque", back_populates="pagos")
    forma_pago = relationship("FormaPago")
