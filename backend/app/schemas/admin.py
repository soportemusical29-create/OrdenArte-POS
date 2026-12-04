from datetime import datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict


class UsuarioCreate(BaseModel):
    usuario: str
    nombre: str
    password: str
    rol: str = "mesero"


class UsuarioUpdate(BaseModel):
    usuario: Optional[str] = None
    nombre: Optional[str] = None
    password: Optional[str] = None
    rol: Optional[str] = None
    activo: Optional[bool] = None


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
    usuario: Optional[str] = None
    usuario_id: Optional[int] = None
    fondo_inicial: Decimal = Decimal("0")


class TurnoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    usuario_id: Optional[int]
    usuario_nombre: Optional[str] = None
    inicio: datetime
    fin: Optional[datetime] = None
    fondo_inicial: Decimal
    ventas: Decimal
    egresos: Decimal
    retiro: Decimal
    notas: Optional[str] = None
    esperado: Decimal
    diferencia: Decimal
    estado: str


class TurnoCerrar(BaseModel):
    retiro: Decimal = Decimal("0")
    notas: Optional[str] = None


class GastoCreate(BaseModel):
    concepto: str
    categoria: str = "Compras"
    monto: Decimal = Decimal("0")
    metodo: Optional[str] = None
    fecha: Optional[datetime] = None
    comentario: Optional[str] = None


class GastoUpdate(BaseModel):
    concepto: Optional[str] = None
    categoria: Optional[str] = None
    monto: Optional[Decimal] = None
    metodo: Optional[str] = None
    fecha: Optional[datetime] = None
    comentario: Optional[str] = None


class GastoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    concepto: str
    categoria: str
    monto: Decimal
    metodo: Optional[str]
    fecha: Optional[datetime]
    comentario: Optional[str]
    usuario_id: Optional[int]
