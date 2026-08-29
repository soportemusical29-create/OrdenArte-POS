from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database.session import Base, engine
from app.routers import (
    productos, mesas, comandas, inventario,
    reservaciones, auth, admin, facturacion,
)
import app.models  # noqa: F401  registra todos los modelos


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="Soft Restaurant POS API",
    description="Sistema POS para restaurante - Backend",
    version="0.2.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(productos.router)
app.include_router(mesas.router)
app.include_router(comandas.router)
app.include_router(inventario.router)
app.include_router(reservaciones.router)
app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(facturacion.router)


@app.get("/")
def root():
    return {"mensaje": "API Soft Restaurant POS", "version": "0.2.0", "modulos": 8}
