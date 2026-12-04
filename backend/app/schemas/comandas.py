from datetime import datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, ConfigDict


class ComandaDetalleItem(BaseModel):
    producto_id: int
    cantidad: Decimal = Decimal("1")
    observacion: Optional[str] = None


class ComandaCreate(BaseModel):
    orden_id: Optional[int] = None
    mesa_id: Optional[int] = None
    destino: str = "cocina"
    items: List[ComandaDetalleItem]


class ProductoResumen(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    nombre: str
    imagen: Optional[str] = None
    precio: Decimal


class ComandaDetalleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    producto_id: int
    cantidad: Decimal
    observacion: Optional[str]
    producto: Optional[ProductoResumen] = None


class ComandaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    folio: str
    destino: str
    estado: str
    mesa_id: Optional[int] = None
    mesa_nombre: Optional[str] = None
    creado_en: datetime
    detalle: Optional[List[ComandaDetalleOut]] = []


ComandaOut.model_rebuild()
