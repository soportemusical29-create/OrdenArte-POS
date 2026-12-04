from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict


class ClienteBase(BaseModel):
    nombre: str
    telefono: Optional[str] = None
    email: Optional[str] = None
    rfc: Optional[str] = None


class ClienteCreate(ClienteBase):
    pass


class ClienteOut(ClienteBase):
    model_config = ConfigDict(from_attributes=True)
    id: int


class ReservacionBase(BaseModel):
    cliente_id: Optional[int] = None
    mesa_id: Optional[int] = None
    personas: int = 1
    fecha: datetime
    estado: str = "pendiente"
    notas: Optional[str] = None


class ReservacionCreate(ReservacionBase):
    nombre: Optional[str] = None
    telefono: Optional[str] = None
    email: Optional[str] = None


class ReservacionUpdate(BaseModel):
    cliente_id: Optional[int] = None
    mesa_id: Optional[int] = None
    personas: Optional[int] = None
    fecha: Optional[datetime] = None
    estado: Optional[str] = None
    notas: Optional[str] = None
    nombre: Optional[str] = None
    telefono: Optional[str] = None
    email: Optional[str] = None


class ReservacionOut(ReservacionBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    creado_en: datetime
