from datetime import datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, ConfigDict


class AlmacenBase(BaseModel):
    nombre: str
    activo: bool = True


class AlmacenCreate(AlmacenBase):
    pass


class AlmacenOut(AlmacenBase):
    model_config = ConfigDict(from_attributes=True)
    id: int


class InsumoBase(BaseModel):
    codigo: str
    nombre: str
    unidad: str = "pza"
    costo: Decimal = Decimal("0")
    stock_minimo: Decimal = Decimal("0")
    activo: bool = True


class InsumoCreate(InsumoBase):
    pass


class InsumoOut(InsumoBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    stock: List["StockOut"] = []


class StockOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    almacen_id: int
    cantidad: Decimal


class MovimientoCreate(BaseModel):
    insumo_id: int
    almacen_id: int
    tipo: str
    cantidad: Decimal
    referencia: Optional[str] = None
    usuario_id: Optional[int] = None


class MovimientoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    insumo_id: int
    almacen_id: int
    tipo: str
    cantidad: Decimal
    creado_en: datetime


class RecetaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    producto_id: int
    insumo_id: int
    cantidad: Decimal
    unidad: Optional[str] = None
    activo: bool = True


InsumoOut.model_rebuild()
