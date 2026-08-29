from sqlalchemy import Boolean, Column, DateTime, Integer, Numeric, String, ForeignKey, func, Text
from sqlalchemy.orm import relationship

from app.database.session import Base


class Factura(Base):
    __tablename__ = "facturas"

    id = Column(Integer, primary_key=True, index=True)
    cheque_id = Column(Integer, ForeignKey("cheques.id"), nullable=True)
    cliente_id = Column(Integer, ForeignKey("clientes.id"), nullable=True)
    folio = Column(String(50), nullable=True)
    uuid = Column(String(64), nullable=True)
    subtotal = Column(Numeric(12, 2), default=0)
    iva = Column(Numeric(12, 2), default=0)
    total = Column(Numeric(12, 2), default=0)
    rfc = Column(String(20), nullable=True)
    razon_social = Column(String(250), nullable=True)
    uso_cfdi = Column(String(10), default="G03")
    serie_comprobante = Column(String(20), nullable=True)
    metodo_pago = Column(String(5), default="PUE")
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
