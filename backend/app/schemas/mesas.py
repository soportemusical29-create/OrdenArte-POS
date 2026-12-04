from datetime import datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, ConfigDict


class MesaBase(BaseModel):
    nombre: str
    capacidad: int = 4
    posicion_x: int = 0
    posicion_y: int = 0
    ancho: int = 84
    alto: int = 58
    tipo: str = "cuadrada"
    imagen: Optional[str] = None
    activo: bool = True


class MesaCreate(MesaBase):
    pass


class MesaUpdate(BaseModel):
    nombre: Optional[str] = None
    capacidad: Optional[int] = None
    posicion_x: Optional[int] = None
    posicion_y: Optional[int] = None
    ancho: Optional[int] = None
    alto: Optional[int] = None
    tipo: Optional[str] = None
    imagen: Optional[str] = None
    activo: Optional[bool] = None


class MesaOut(MesaBase):
    model_config = ConfigDict(from_attributes=True)
    id: int


class ZonaBase(BaseModel):
    nombre: str
    color: Optional[str] = None
    posicion_x: int = 0
    posicion_y: int = 0
    ancho: int = 200
    alto: int = 120
    activo: bool = True


class ZonaCreate(ZonaBase):
    pass


class ZonaUpdate(BaseModel):
    nombre: Optional[str] = None
    color: Optional[str] = None
    posicion_x: Optional[int] = None
    posicion_y: Optional[int] = None
    ancho: Optional[int] = None
    alto: Optional[int] = None
    activo: Optional[bool] = None


class ZonaOut(ZonaBase):
    model_config = ConfigDict(from_attributes=True)
    id: int



class OrdenDetalleItem(BaseModel):
    producto_id: int
    cantidad: Decimal = Decimal("1")


class ProductoResumen(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    nombre: str
    imagen: Optional[str] = None
    precio: Decimal
    destino: Optional[str] = None


class FormaPagoResumen(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    nombre: str


class OrdenPagoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    forma_pago_id: Optional[int]
    monto: Decimal
    forma_pago: Optional[FormaPagoResumen] = None


class OrdenCreate(BaseModel):
    mesa_id: Optional[int] = None
    usuario_id: Optional[int] = None
    items: List[OrdenDetalleItem] = []
    force_new: bool = False  # permite abrir una nueva cuenta aunque la mesa ya tenga una abierta


class OrdenOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    folio: int
    mesa_id: Optional[int]
    mesa_nombre: Optional[str] = None
    estado: str
    subtotal: Decimal
    descuento: Decimal
    iva: Decimal
    propina: Decimal
    total: Decimal
    abierto_en: Optional[datetime]
    cerrado_en: Optional[datetime]
    tiquete_folio: Optional[str] = None
    detalle: Optional[List["OrdenDetalleOut"]] = []
    pagos: Optional[List[OrdenPagoOut]] = []


class OrdenDetalleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    producto_id: int
    cantidad: Decimal
    precio: Decimal
    importe: Decimal
    enviado_comanda: bool
    producto: Optional[ProductoResumen] = None


class OrdenPagoItem(BaseModel):
    forma_pago_id: int
    monto: Decimal


class PagoItem(BaseModel):
    forma_pago_id: int
    monto: Decimal


class OrdenCerrar(BaseModel):
    propina: Optional[Decimal] = None
    descuento: Optional[Decimal] = None
    # Pago único (compat)
    forma_pago_id: Optional[int] = None
    monto: Optional[Decimal] = None
    # Pagos divididos (nuevo)
    pagos: Optional[List[PagoItem]] = None


class AjustarOrden(BaseModel):
    propina_tipo: str = "valor"  # pct | valor
    propina: Optional[Decimal] = None
    descuento_tipo: str = "valor"  # pct | valor
    descuento: Optional[Decimal] = None


class CancelarOrden(BaseModel):
    motivo: str


class CombinarCuentas(BaseModel):
    origen_id: int  # cuenta que se une a la cuenta destino


class MoverDetalle(BaseModel):
    destino_id: int  # cuenta de la misma mesa a la que pasa el producto


OrdenOut.model_rebuild()


class OrdenListaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    folio: int
    mesa_id: Optional[int]
    mesa_nombre: Optional[str] = None
    estado: str
    subtotal: Decimal
    descuento: Decimal
    iva: Decimal
    propina: Decimal
    total: Decimal
    motivo_cancelacion: Optional[str] = None
    abierto_en: Optional[datetime]
    cerrado_en: Optional[datetime]
    tiquete_folio: Optional[str] = None
    n_items: int = 0
    pendientes_comanda: int = 0
    n_pagos: int = 0
    forma_pago: Optional[str] = None
