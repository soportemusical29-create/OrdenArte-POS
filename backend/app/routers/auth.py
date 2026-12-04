import secrets
from typing import Dict, List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import roles, sesiones
from app.crud import usuarios as user_crud
from app.database.session import get_db
from app.schemas.admin import LoginRequest, UsuarioCreate, UsuarioOut, UsuarioUpdate

router = APIRouter(prefix="/api", tags=["auth"])

# Token de sesión simple (en producción usar JWT en BD)


def crear_token(usuario_id: int, rol: str = "") -> str:
    token = secrets.token_hex(32)
    sesiones[token] = usuario_id
    roles[token] = rol
    return token


@router.post("/usuarios", response_model=UsuarioOut, status_code=status.HTTP_201_CREATED)
def crear_usuario(data: UsuarioCreate, db: Session = Depends(get_db)):
    existente = user_crud.listar_usuarios(db)
    if any(u.usuario == data.usuario for u in existente):
        raise HTTPException(status_code=400, detail="Usuario ya existe")
    return user_crud.crear_usuario(db, data)


@router.get("/usuarios", response_model=List[UsuarioOut])
def listar_usuarios(db: Session = Depends(get_db)):
    return user_crud.listar_usuarios(db)


@router.put("/usuarios/{usuario_id}", response_model=UsuarioOut)
def actualizar_usuario(usuario_id: int, data: UsuarioUpdate, db: Session = Depends(get_db)):
    if user_crud.obtener_usuario(db, usuario_id) is None:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    try:
        return user_crud.actualizar_usuario(db, usuario_id, data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/usuarios/{usuario_id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar_usuario(usuario_id: int, db: Session = Depends(get_db)):
    try:
        ok = user_crud.eliminar_usuario(db, usuario_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if not ok:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")


@router.post("/login")
def login(data: LoginRequest, db: Session = Depends(get_db)):
    usuario = user_crud.autenticar(db, data.usuario, data.password)
    if usuario is None:
        raise HTTPException(status_code=401, detail="Credenciales inválidas")
    return {"token": crear_token(usuario.id, usuario.rol), "usuario": usuario.usuario,
            "rol": usuario.rol, "nombre": usuario.nombre}
