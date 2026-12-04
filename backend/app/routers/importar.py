import io
from decimal import Decimal, InvalidOperation

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.imagenes_genericas import imagen_por_categoria, match
from app.models.catalogo import Categoria, Producto
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font

router = APIRouter(prefix="/api", tags=["importar"])

# Columnas esperadas en la hoja (se detectan por encabezado, sin importar orden).
_ENC_CODIGO = {"codigo", "código", "code", "clave", "sku"}
_ENC_NOMBRE = {"nombre", "name", "producto"}
_ENC_COSTO = {"costo", "cost", "coste", "precio de costo", "costo x"}
_ENC_PRECIO = {"precio", "price", "precio venta", "precio publico", "venta"}
_ENC_CATEGORIA = {"categoria", "category", "categoría", "grupo"}
_ENC_DESCRIPCION = {"descripcion", "descripción", "detalle"}
_ENC_ACTIVO = {"activo", "active", "estatus", "status"}


def _normalizar(texto: str) -> str:
    return "".join(c.lower() for c in texto if c.isalnum() or c == " ").strip()


def _indice_encabezados(fila) -> dict:
    """Devuelve {columna_esperada: indice} detectando encabezados por nombre."""
    indices = {}
    for idx, celda in enumerate(fila):
        if celda is None:
            continue
        enc = _normalizar(str(celda))
        if not enc:
            continue
        if enc in _ENC_CODIGO:
            indices.setdefault("codigo", idx)
        elif enc in _ENC_NOMBRE:
            indices.setdefault("nombre", idx)
        elif enc in _ENC_COSTO:
            indices.setdefault("costo", idx)
        elif enc in _ENC_PRECIO:
            indices.setdefault("precio", idx)
        elif enc in _ENC_CATEGORIA:
            indices.setdefault("categoria", idx)
        elif enc in _ENC_DESCRIPCION:
            indices.setdefault("descripcion", idx)
        elif enc in _ENC_ACTIVO:
            indices.setdefault("activo", idx)
    return indices


def _a_decimal(valor) -> Decimal | None:
    if valor is None or str(valor).strip() == "":
        return None
    try:
        return Decimal(str(valor).replace(",", ".").replace("$", "").strip())
    except (InvalidOperation, ValueError):
        return None


@router.get("/productos/exportar")
async def exportar_productos(db: Session = Depends(get_db)):
    """Genera un Excel con el catálogo (Código, Nombre, Categoría, Precio, Costo...)
    para llenar o modificar los datos y después reimportarlos."""
    wb = Workbook()
    ws = wb.active
    ws.title = "Productos"
    encabezados = ["Codigo", "Nombre", "Categoria", "Precio", "Costo", "Descripcion", "Activo"]
    ws.append(encabezados)
    for celda in ws[1]:
        celda.font = Font(bold=True)

    productos = db.query(Producto).order_by(Producto.nombre).all()
    for p in productos:
        ws.append([
            p.codigo,
            p.nombre,
            p.categoria.nombre if p.categoria else "",
            float(p.precio) if p.precio is not None else 0,
            float(p.costo) if p.costo is not None else 0,
            p.descripcion or "",
            "sí" if p.activo else "no",
        ])

    for col, ancho in zip("ABCDEFG", [14, 40, 18, 12, 12, 50, 8]):
        ws.column_dimensions[col].width = ancho

    nombre = "productos_catalogo.xlsx"
    buffer = io.BytesIO()
    wb.save(buffer)
    buffer.seek(0)
    return StreamingResponse(
        buffer,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{nombre}"'},
    )


@router.post("/productos/importar")
async def importar_productos(file: UploadFile = File(...), db: Session = Depends(get_db)):
    """Actualiza productos desde un Excel (.xlsx/.xlsm).

    Se empareja por Código. Columnas detectadas por encabezado: Nombre,
    Categoria, Precio, Costo, Descripcion. Solo se actualizan las columnas
    presentes en el archivo y con valor válido; lo vacío se ignora.
    """
    nombre_archivo = (file.filename or "").lower()
    if not (nombre_archivo.endswith(".xlsx") or nombre_archivo.endswith(".xlsm")):
        raise HTTPException(status_code=400, detail="Solo se aceptan archivos .xlsx o .xlsm")

    try:
        contenido = await file.read()
        libro = load_workbook(filename=io.BytesIO(contenido), data_only=True, read_only=True)
    except Exception:
        raise HTTPException(status_code=400, detail="No se pudo leer el archivo Excel")

    hoja = libro.active

    # Índice de códigos y categorías existentes (una sola consulta a la BD).
    productos: dict[str, Producto] = {}
    for p in db.query(Producto).all():
        productos[str(p.codigo).strip().lower()] = p
    categorias: dict[str, Categoria] = {}
    for c in db.query(Categoria).all():
        categorias[_normalizar(c.nombre)] = c

    enc = None
    actualizados = 0
    productos_sin_cambios = 0
    sin_codigo = 0
    no_encontrados: list[str] = []
    invalidos: list[str] = []
    categorias_creadas: list[str] = []

    filas = hoja.iter_rows(values_only=True)
    for fila in filas:
        if enc is None:
            enc = _indice_encabezados(fila)
            if not enc.get("codigo"):
                continue  # primera fila sin encabezados reconocibles
            continue
        if all(c is None for c in fila):
            continue

        if "codigo" in enc and fila[enc["codigo"]] is not None:
            codigo = str(fila[enc["codigo"]]).strip()
        else:
            sin_codigo += 1
            continue

        prod = productos.get(codigo.lower())
        if prod is None:
            no_encontrados.append(codigo)
            continue

        cambios = False
        se_modifico_algo_en_fila = False

        # Categoría: crea la categoría si no existe.
        if "categoria" in enc:
            val = fila[enc["categoria"]]
            if val is not None and str(val).strip():
                cat_key = _normalizar(str(val))
                cat = categorias.get(cat_key)
                if cat is None:
                    cat = Categoria(nombre=str(val).strip())
                    db.add(cat)
                    db.flush()
                    categorias[cat_key] = cat
                    categorias_creadas.append(cat.nombre)
                if prod.categoria_id != cat.id:
                    prod.categoria_id = cat.id
                    cambios = True

        # Precio / Costo: se actualizan si la celda trae número válido.
        for col, attr in (("precio", "precio"), ("costo", "costo")):
            if col in enc:
                dec = _a_decimal(fila[enc[col]])
                if dec is not None:
                    if dec != getattr(prod, attr):
                        setattr(prod, attr, dec)
                        cambios = True
                    se_modifico_algo_en_fila = True

        # Descripción: solo si trae texto.
        if "descripcion" in enc:
            val = fila[enc["descripcion"]]
            if val is not None and str(val).strip():
                nuevo = str(val).strip()
                if prod.descripcion != nuevo:
                    prod.descripcion = nuevo
                    cambios = True

        # Activo: la plantilla exportada escribe "sí"/"no".
        if "activo" in enc:
            val = fila[enc["activo"]]
            if val is not None and str(val).strip():
                txt = _normalizar(str(val))
                if txt in {"sí", "si", "s", "1", "true", "activo"}:
                    activo = True
                elif txt in {"no", "n", "0", "false", "inactivo", "baja"}:
                    activo = False
                else:
                    activo = None
                if activo is not None and bool(prod.activo) != activo:
                    prod.activo = activo
                    cambios = True

        if cambios:
            actualizados += 1
        else:
            productos_sin_cambios += 1

    db.commit()
    libro.close()

    return {
        "actualizados": actualizados,
        "productos_sin_cambios": productos_sin_cambios,
        "sin_codigo": sin_codigo,
        "no_encontrados": no_encontrados[:50],
        "no_encontrados_total": len(no_encontrados),
        "invalidos": invalidos[:50],
        "invalidos_total": len(invalidos),
        "categorias_creadas": categorias_creadas[:50],
        "categorias_creadas_total": len(categorias_creadas),
        "total_filas": actualizados + productos_sin_cambios + sin_codigo + len(no_encontrados) + len(invalidos),
    }


# --- Imágenes genéricas ---

def _sin_imagen(db: Session):
    return db.query(Producto).filter(
        (Producto.imagen.is_(None)) | (Producto.imagen == "")
    ).all()


@router.get("/productos/sin-imagen")
async def productos_sin_imagen(db: Session = Depends(get_db)):
    """Revisa cuántos productos no tienen imagen asignada."""
    productos = _sin_imagen(db)
    return {
        "total": len(productos),
        "productos": [
            {"id": p.id, "codigo": p.codigo, "nombre": p.nombre}
            for p in sorted(productos, key=lambda x: (x.nombre or "").lower())
        ],
    }


@router.post("/productos/asignar-genericas")
async def asignar_genericas(request: Request, db: Session = Depends(get_db)):
    """Asigna la imagen genérica que corresponde por nombre a los productos sin imagen."""
    productos = _sin_imagen(db)
    if not productos:
        return {"asignados": 0, "total_sin_imagen": 0, "por_imagen": {}}

    base = f"http://{request.headers.get('host', '127.0.0.1:8000')}/uploads/genericas/"
    cambios = {}
    for p in productos:
        img = match(p.nombre)
        cambios[img] = cambios.get(img, 0) + 1
        p.imagen = base + img + ".svg"
    db.commit()

    return {
        "asignados": len(productos),
        "total_sin_imagen": len(productos),
        "por_imagen": dict(sorted(cambios.items(), key=lambda x: -x[1])),
    }


@router.post("/productos/reasignar-por-categoria")
async def reasignar_por_categoria(request: Request, db: Session = Depends(get_db)):
    """Reasigna la imagen de TODOS los productos según su categoría."""
    productos = db.query(Producto).all()
    if not productos:
        return {"asignados": 0, "por_imagen": {}}

    base = f"http://{request.headers.get('host', '127.0.0.1:8000')}/uploads/genericas/"
    cambios = {}
    for p in productos:
        img = imagen_por_categoria(p.categoria.nombre if p.categoria else "", p.nombre)
        cambios[img] = cambios.get(img, 0) + 1
        p.imagen = base + img + ".svg"
    db.commit()

    return {
        "asignados": len(productos),
        "por_imagen": dict(sorted(cambios.items(), key=lambda x: -x[1])),
    }