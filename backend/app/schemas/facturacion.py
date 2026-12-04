from datetime import datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict


class FacturaCreate(BaseModel):
    orden_id: int
    rfc: str
    razon_social: str
    email: Optional[str] = None
    direccion: Optional[str] = None
    telefono: Optional[str] = None
    uso_cfdi: str = "G03"
    metodo_pago: str = "PUE"


class FacturaUpdate(BaseModel):
    rfc: Optional[str] = None
    razon_social: Optional[str] = None
    email: Optional[str] = None
    direccion: Optional[str] = None
    telefono: Optional[str] = None
    uso_cfdi: Optional[str] = None
    metodo_pago: Optional[str] = None


class FacturaMasiva(BaseModel):
    desde: str
    hasta: str
    rfc: str
    razon_social: str
    email: Optional[str] = None
    direccion: Optional[str] = None
    telefono: Optional[str] = None
    uso_cfdi: str = "G03"
    metodo_pago: str = "PUE"


class FacturaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    folio: Optional[str]
    uuid: Optional[str]
    subtotal: Decimal
    iva: Decimal
    propina: Optional[Decimal] = Decimal("0")
    total: Decimal
    rfc: Optional[str]
    razon_social: Optional[str]
    email: Optional[str]
    direccion: Optional[str]
    telefono: Optional[str]
    uso_cfdi: Optional[str]
    metodo_pago: Optional[str]
    estado: str
    creado_en: datetime


class FacturaDetalleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    descripcion: str
    cantidad: Decimal
    precio: Decimal
    importe: Decimal


class SolicitudCreate(BaseModel):
    folio: str
    rfc: str
    razon_social: str
    email: str
    codigo_postal: Optional[str] = None
    regimen_fiscal: Optional[str] = None
    uso_cfdi: str = "G03"


class SolicitudUpdate(BaseModel):
    estado: Optional[str] = None
    uuid: Optional[str] = None
    xml: Optional[str] = None
    pdf_base64: Optional[str] = None


class SolicitudOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    tiquete_folio: str
    orden_id: Optional[int]
    rfc: str
    razon_social: str
    email: str
    codigo_postal: Optional[str]
    regimen_fiscal: Optional[str]
    uso_cfdi: Optional[str]
    estado: str
    uuid: Optional[str]
    creado_en: datetime
    actualizado_en: Optional[datetime] = None