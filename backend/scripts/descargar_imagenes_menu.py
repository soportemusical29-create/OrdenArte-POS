"""Descarga una miniatura individual por producto del menú.

Cada archivo se guarda con el código del producto, registra su fuente y actualiza
el catálogo sólo cuando la imagen se pudo validar como una fotografía.
"""
import csv
import html
import io
import re
import sys
from pathlib import Path
from urllib.parse import quote_plus
from urllib.request import Request, urlopen

from PIL import Image, ImageOps

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.database.session import SessionLocal
from app.models.catalogo import Producto

ROOT = Path(__file__).resolve().parents[2]
DESTINATION = ROOT / "frontend" / "public" / "menu-productos"
SOURCES = DESTINATION / "fuentes.csv"
HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36"}


def search_image(query: str):
    url = f"https://www.bing.com/images/search?q={quote_plus(query)}"
    page = urlopen(Request(url, headers=HEADERS), timeout=25).read().decode("utf-8", "ignore")
    # Bing exposes the source and a cached thumbnail for each image result.
    matches = re.findall(
        r'murl&quot;:&quot;(.*?)&quot;.*?turl&quot;:&quot;(.*?)&quot;.*?t&quot;:&quot;(.*?)&quot;',
        page,
        flags=re.DOTALL,
    )
    return [(html.unescape(source), html.unescape(thumb), html.unescape(title)) for source, thumb, title in matches]


def download_square(url: str, file: Path) -> bool:
    try:
        raw = urlopen(Request(url, headers=HEADERS), timeout=30).read()
        image = Image.open(io.BytesIO(raw)).convert("RGB")
        image = ImageOps.fit(image, (480, 480), method=Image.Resampling.LANCZOS, centering=(0.5, 0.5))
        image.save(file, "JPEG", quality=88, optimize=True)
        return True
    except Exception:
        return False


def query_for(product: Producto) -> str:
    name = product.nombre.replace("·", " ")
    category = product.categoria.nombre if product.categoria else ""
    if "Destilados" in category or category in {"Mezcal", "Vino de mesa", "Cervezas"}:
        return f"{name} bottle drink product"
    if category in {"Coctelería", "Digestivos", "Micheladas", "Bebidas"}:
        return f"{name} drink product"
    return f"{name} restaurant dish"


def main():
    DESTINATION.mkdir(parents=True, exist_ok=True)
    db = SessionLocal()
    records = []
    failed = []
    try:
        products = db.query(Producto).filter(
            Producto.activo == True,  # noqa: E712
            Producto.codigo.like("MENU-JUL25-%"),
        ).order_by(Producto.codigo).all()
        for position, product in enumerate(products, start=1):
            destination = DESTINATION / f"{product.codigo}.jpg"
            source_info = None
            if destination.exists() and destination.stat().st_size > 3000:
                source_info = ("ya descargada", "", "")
            else:
                candidates = search_image(query_for(product))
                for source, thumbnail, title in candidates[:6]:
                    if download_square(thumbnail, destination):
                        source_info = (source, thumbnail, title)
                        break
            if source_info:
                product.imagen = f"./menu-productos/{product.codigo}.jpg"
                records.append([product.codigo, product.nombre, *source_info])
                print(f"[{position}/{len(products)}] OK {product.nombre}")
            else:
                failed.append([product.codigo, product.nombre, query_for(product)])
                print(f"[{position}/{len(products)}] SIN IMAGEN {product.nombre}")
            # Persisten por producto: un fallo de red no pierde las ya obtenidas.
            db.commit()
        with SOURCES.open("w", newline="", encoding="utf-8-sig") as output:
            writer = csv.writer(output)
            writer.writerow(["codigo", "producto", "fuente", "miniatura_bing", "titulo_resultado"])
            writer.writerows(records)
        if failed:
            failed_file = DESTINATION / "pendientes.csv"
            with failed_file.open("w", newline="", encoding="utf-8-sig") as output:
                writer = csv.writer(output)
                writer.writerow(["codigo", "producto", "consulta"])
                writer.writerows(failed)
        print(f"Finalizado: {len(records)} con imagen; {len(failed)} pendientes.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
