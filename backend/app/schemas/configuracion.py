from typing import Optional

from pydantic import BaseModel


class TiqueteDatos(BaseModel):
    nombre: str = ""
    direccion: str = ""
    telefono: str = ""
    rfc: str = ""
    pie: str = "¡Gracias por su visita!"


class ImpresoraConfig(BaseModel):
    recibos: str = ""
    cocina: str = ""
    barra: str = ""
    # Compatibilidad con instalaciones previas: antes solo existía una
    # impresora adicional de comandas.
    adicional: str = ""


class FormaPagoCreate(BaseModel):
    nombre: str
    activo: bool = True


class FormaPagoUpdate(BaseModel):
    nombre: Optional[str] = None
    activo: Optional[bool] = None


class DBConexion(BaseModel):
    auth: str = "win"  # win | sql
    servidor: str = ""
    instancia: str = ""
    puerto: str = ""
    base: str = ""
    usuario: str = ""
    password: str = ""
