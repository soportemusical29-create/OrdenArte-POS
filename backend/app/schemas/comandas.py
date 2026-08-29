from datetime import datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, ConfigDict


class ComandaDetalleItem(BaseModel):
    producto_id: int
    cantidad: Decimal = Decimal("1")
    observacion: Optional[str] = None


class ComandaCreate(BaseModel):
    cheque_id: Optional[int] = None
    mesa_id: Optional[int] = None
    destino: str = "cocina"
    items: List[ComandaDetalleItem]


class ComandaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    folio: str
    destino: str
    estado: str
    creado_en: datetime


class ComandaDetalleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    producto_id: int
    cantidad: Decimal
    observacion: Optional[str]
