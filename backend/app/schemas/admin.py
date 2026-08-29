from datetime import datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict


class UsuarioCreate(BaseModel):
    usuario: str
    nombre: str
    password: str
    rol: str = "mesero"


class UsuarioOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    usuario: str
    nombre: str
    rol: str
    activo: bool


class LoginRequest(BaseModel):
    usuario: str
    password: str


class TurnoCreate(BaseModel):
    usuario_id: int
    fondo_inicial: Decimal = Decimal("0")


class TurnoOpen(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    usuario_id: Optional[int]
    inicio: datetime
    fondo_inicial: Decimal
    ventas: Decimal
    estado: str


class TurnoCerrar(BaseModel):
    ventas: Decimal = Decimal("0")
