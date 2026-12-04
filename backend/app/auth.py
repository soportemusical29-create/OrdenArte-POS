"""Sesiones en memoria y validación central del token de API.

La tabla de sesiones vive aquí (no en un router) para que el middleware de
`main.py` y los routers puedan compartirla sin importaciones circulares.
"""
from typing import Dict, Optional

# token -> usuario_id. Se reinicia al reiniciar el backend (igual que antes).
sesiones: Dict[str, int] = {}
# token -> rol. Se guarda junto a la sesion para no consultar la BD cada vez.
roles: Dict[str, str] = {}


def rol_de_token(token: Optional[str]) -> Optional[str]:
    if not token:
        return None
    return roles.get(token)


def token_de_header(authorization: Optional[str]) -> Optional[str]:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    return authorization.split(" ", 1)[1].strip() or None


def usuario_id_de_token(token: Optional[str]) -> Optional[int]:
    if not token:
        return None
    return sesiones.get(token)
