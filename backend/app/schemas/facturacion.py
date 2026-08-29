from datetime import datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict


class FacturaCreate(BaseModel):
    cheque_id: int
    rfc: str
    razon_social: str
    uso_cfdi: str = "G03"
    metodo_pago: str = "PUE"


class FacturaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    folio: Optional[str]
    uuid: Optional[str]
    subtotal: Decimal
    iva: Decimal
    total: Decimal
    rfc: Optional[str]
    razon_social: Optional[str]
    estado: str
    creado_en: datetime
