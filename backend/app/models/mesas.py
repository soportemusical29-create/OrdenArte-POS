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
    ancho = Column(Integer, default=60)
    alto = Column(Integer, default=40)
    tipo = Column(String(30), default="cuadrada")
    imagen = Column(Text, nullable=True)
    activo = Column(Boolean, default=True)
    creado_en = Column(DateTime, server_default=func.now())

    ordenes = relationship("Orden", back_populates="mesa")
    reservaciones = relationship("Reservacion", back_populates="mesa")


class Orden(Base):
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
    # Obligatorio para nuevas cancelaciones. Las cuentas antiguas pueden no
    # tenerlo porque fueron canceladas antes de habilitar esta auditoría.
    motivo_cancelacion = Column(String(500), nullable=True)
    abierto_en = Column(DateTime, server_default=func.now())
    cerrado_en = Column(DateTime, nullable=True)
    # Folio del tiquete impreso al cobrar la cuenta. Se asigna una sola vez al
    # cerrar y no cambia en reimpresiones. Comparte serie con las facturas.
    tiquete_folio = Column(String(50), nullable=True)

    mesa = relationship("Mesa", back_populates="ordenes")
    usuario = relationship("Usuario")
    detalle = relationship(
        "OrdenDetalle", back_populates="orden",
        cascade="all, delete-orphan",
    )
    pagos = relationship("OrdenPago", back_populates="orden")


class OrdenDetalle(Base):
    __tablename__ = "cheques_detalle"

    id = Column(Integer, primary_key=True, index=True)
    orden_id = Column("cheque_id", Integer, ForeignKey("cheques.id"), nullable=False)
    producto_id = Column(Integer, ForeignKey("productos.id"), nullable=False)
    cantidad = Column(Numeric(10, 2), default=1)
    precio = Column(Numeric(10, 2), default=0)
    importe = Column(Numeric(10, 2), default=0)
    enviado_comanda = Column(Boolean, default=False)
    inventario_descontado = Column(Boolean, default=False)
    inventario_reintegrado = Column(Boolean, default=False)
    creado_en = Column(DateTime, server_default=func.now())

    orden = relationship("Orden", back_populates="detalle")
    producto = relationship("Producto", back_populates="detalle_orden")


class OrdenPago(Base):
    __tablename__ = "cheques_pagos"

    id = Column(Integer, primary_key=True, index=True)
    orden_id = Column("cheque_id", Integer, ForeignKey("cheques.id"), nullable=False)
    forma_pago_id = Column(Integer, ForeignKey("formas_pago.id"), nullable=True)
    monto = Column(Numeric(10, 2), default=0)
    creado_en = Column(DateTime, server_default=func.now())

    orden = relationship("Orden", back_populates="pagos")
    forma_pago = relationship("FormaPago")


class Zona(Base):
    __tablename__ = "zonas"

    id = Column(Integer, primary_key=True, index=True)
    nombre = Column(String(60), nullable=False)
    color = Column(String(20), nullable=False, default="e8f0fb")
    posicion_x = Column(Integer, default=0)
    posicion_y = Column(Integer, default=0)
    ancho = Column(Integer, default=200)
    alto = Column(Integer, default=120)
    activo = Column(Boolean, default=True)
    creado_en = Column(DateTime, server_default=func.now())
