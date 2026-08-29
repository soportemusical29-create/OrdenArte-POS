from datetime import datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, ConfigDict


class MesaBase(BaseModel):
    nombre: str
    capacidad: int = 4
    posicion_x: int = 0
    posicion_y: int = 0
    tipo: str = "cuadrada"
    activo: bool = True


class MesaCreate(MesaBase):
    pass


class MesaOut(MesaBase):
    model_config = ConfigDict(from_attributes=True)
    id: int



class ChequeDetalleItem(BaseModel):
    producto_id: int
    cantidad: Decimal = Decimal("1")


class ChequeCreate(BaseModel):
    mesa_id: Optional[int] = None
    usuario_id: Optional[int] = None
    items: List[ChequeDetalleItem] = []


class ChequeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    folio: int
    mesa_id: Optional[int]
    estado: str
    subtotal: Decimal
    descuento: Decimal
    iva: Decimal
    propina: Decimal
    total: Decimal
    abierto_en: Optional[datetime]
    cerrado_en: Optional[datetime]
    detalle: Optional[List["ChequeDetalleOut"]] = []


class ChequeDetalleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    producto_id: int
    cantidad: Decimal
    precio: Decimal
    importe: Decimal
    enviado_comanda: bool


class ChequePagoItem(BaseModel):
    forma_pago_id: int
    monto: Decimal


class ChequeCerrar(BaseModel):
    forma_pago_id: int
    monto: Decimal
    propina: Decimal = Decimal("0")
    descuento: Decimal = Decimal("0")


ChequeOut.model_rebuild()
