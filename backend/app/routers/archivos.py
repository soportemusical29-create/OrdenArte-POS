import os
import uuid

from fastapi import APIRouter, File, HTTPException, Request, UploadFile

router = APIRouter(prefix="/api", tags=["archivos"])

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "uploads")
GENERICAS_DIR = os.path.join(UPLOAD_DIR, "genericas")
ALLOWED = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp"}

os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(GENERICAS_DIR, exist_ok=True)


@router.post("/upload")
async def subir_imagen(request: Request, file: UploadFile = File(...)):
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED:
        raise HTTPException(status_code=400, detail="Formato no permitido (jpg, png, gif, webp, bmp)")
    nombre = f"{uuid.uuid4().hex}{ext}"
    ruta = os.path.join(UPLOAD_DIR, nombre)
    contenido = await file.read()
    if len(contenido) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Imagen demasiado grande (máx 10 MB)")
    with open(ruta, "wb") as f:
        f.write(contenido)

    base = f"http://{request.headers.get('host', '127.0.0.1:8000')}"
    url = f"{base}/uploads/{nombre}"
    return {"url": url, "nombre": nombre}


@router.get("/imagenes-genericas")
async def imagenes_genericas(request: Request):
    """Banco de imágenes genéricas (SVG) para asignar a productos sin subir archivo."""
    base = f"http://{request.headers.get('host', '127.0.0.1:8000')}"
    items = []
    for nombre in sorted(os.listdir(GENERICAS_DIR)):
        if nombre.lower().endswith(".svg"):
            nombre_clean = os.path.splitext(nombre)[0]
            items.append({
                "url": f"{base}/uploads/genericas/{nombre}",
                "nombre": nombre_clean,
                "etiqueta": nombre_clean.capitalize(),
            })
    return items
