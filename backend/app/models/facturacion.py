from sqlalchemy import Boolean, Column, DateTime, Integer, Numeric, String, ForeignKey, func, Text
from sqlalchemy.orm import relationship

from app.database.session import Base


class Factura(Base):
    __tablename__ = "facturas"

    id = Column(Integer, primary_key=True, index=True)
    orden_id = Column("cheque_id", Integer, ForeignKey("cheques.id"), nullable=True)
    cliente_id = Column(Integer, ForeignKey("clientes.id"), nullable=True)
    folio = Column(String(50), nullable=True)
    uuid = Column(String(64), nullable=True)
    subtotal = Column(Numeric(12, 2), default=0)
    iva = Column(Numeric(12, 2), default=0)
    # La propina si se cobra en cheques_pagos, debe reflejarse en la factura.
    propina = Column(Numeric(12, 2), default=0)
    total = Column(Numeric(12, 2), default=0)
    rfc = Column(String(20), nullable=True)
    razon_social = Column(String(250), nullable=True)
    email = Column(String(200), nullable=True)
    direccion = Column(String(300), nullable=True)
    telefono = Column(String(50), nullable=True)
    uso_cfdi = Column(String(10), default="G03")
    serie_comprobante = Column(String(20), nullable=True)
    metodo_pago = Column(String(60), default="PUE")
    estado = Column(String(20), default="borrador")  # borrador | timbrada | cancelada | error
    cadena = Column(Text, nullable=True)
    xml = Column(Text, nullable=True)
    creado_en = Column(DateTime, server_default=func.now())

    detalle = relationship(
        "FacturaDetalle", back_populates="factura",
        cascade="all, delete-orphan",
    )


class FacturaDetalle(Base):
    __tablename__ = "facturas_detalle"

    id = Column(Integer, primary_key=True, index=True)
    factura_id = Column(Integer, ForeignKey("facturas.id"), nullable=False)
    descripcion = Column(String(300), nullable=False)
    cantidad = Column(Numeric(10, 2), default=1)
    precio = Column(Numeric(12, 2), default=0)
    importe = Column(Numeric(12, 2), default=0)
    clave_prod_serv = Column(String(10), default="84111500")
    clave_unidad = Column(String(10), default="ACT")

    factura = relationship("Factura", back_populates="detalle")


class SolicitudFactura(Base):
    """Solicitud pública de factura: el cliente manda sus datos y el personal
    la timbra gratis en 'Genera tu factura' del SAT con su e.firma/CSD."""

    __tablename__ = "solicitudes_factura"

    id = Column(Integer, primary_key=True, index=True)
    tiquete_folio = Column(String(50), nullable=False, index=True)
    orden_id = Column(Integer, ForeignKey("cheques.id"), nullable=True, index=True)
    rfc = Column(String(20), nullable=False)
    razon_social = Column(String(250), nullable=False)
    email = Column(String(200), nullable=False)
    codigo_postal = Column(String(10), nullable=True)
    regimen_fiscal = Column(String(10), nullable=True)
    uso_cfdi = Column(String(10), default="G03")
    estado = Column(String(20), default="pendiente")  # pendiente | timbrada | cancelada
    uuid = Column(String(64), nullable=True)
    xml = Column(Text, nullable=True)
    pdf_base64 = Column(Text, nullable=True)
    creado_en = Column(DateTime, server_default=func.now())
    actualizado_en = Column(DateTime, server_default=func.now(), onupdate=func.now())
