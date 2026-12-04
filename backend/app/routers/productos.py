from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.crud import productos as crud
from app.database.session import get_db
from app.schemas.catalogo import (
    CategoriaCreate,
    CategoriaOut,
    CategoriaUpdate,
    ProductoCreate,
    ProductoOut,
    ProductoUpdate,
)

router = APIRouter(prefix="/api", tags=["productos"])


# --- Categorías ---
@router.get("/categorias", response_model=List[CategoriaOut])
def listar_categorias(db: Session = Depends(get_db)):
    return crud.listar_categorias(db)


@router.post("/categorias", response_model=CategoriaOut, status_code=status.HTTP_201_CREATED)
def crear_categoria(data: CategoriaCreate, db: Session = Depends(get_db)):
    return crud.crear_categoria(db, data)


@router.put("/categorias/{categoria_id}", response_model=CategoriaOut)
def actualizar_categoria(categoria_id: int, data: CategoriaUpdate, db: Session = Depends(get_db)):
    obj = crud.actualizar_categoria(db, categoria_id, data)
    if obj is None:
        raise HTTPException(status_code=404, detail="Categoría no encontrada")
    return obj


# --- Productos ---
@router.get("/productos", response_model=List[ProductoOut])
def listar_productos(db: Session = Depends(get_db)):
    return crud.listar_productos(db)


@router.post("/productos", response_model=ProductoOut, status_code=status.HTTP_201_CREATED)
def crear_producto(data: ProductoCreate, db: Session = Depends(get_db)):
    return crud.crear_producto(db, data)


@router.get("/productos/{producto_id}", response_model=ProductoOut)
def obtener_producto(producto_id: int, db: Session = Depends(get_db)):
    obj = crud.obtener_producto(db, producto_id)
    if obj is None:
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    return obj


@router.put("/productos/{producto_id}", response_model=ProductoOut)
def actualizar_producto(producto_id: int, data: ProductoUpdate, db: Session = Depends(get_db)):
    obj = crud.actualizar_producto(db, producto_id, data)
    if obj is None:
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    return obj
