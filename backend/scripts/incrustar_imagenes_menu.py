"""Guarda las fotos del menú dentro del catálogo como data URI.

Esto evita rutas rotas tanto en Electron (file://) como en la web local.
"""
import base64
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.database.session import SessionLocal
from app.models.catalogo import Producto

ROOT = Path(__file__).resolve().parents[2]
IMAGES = ROOT / "frontend" / "public" / "menu-productos"


def main():
    db = SessionLocal()
    try:
        products = db.query(Producto).filter(
            Producto.activo == True,  # noqa: E712
            Producto.codigo.like("MENU-JUL25-%"),
        ).all()
        count = 0
        for product in products:
            image = IMAGES / f"{product.codigo}.jpg"
            if not image.exists():
                raise FileNotFoundError(f"Falta imagen para {product.codigo}: {image}")
            encoded = base64.b64encode(image.read_bytes()).decode("ascii")
            product.imagen = f"data:image/jpeg;base64,{encoded}"
            count += 1
        db.commit()
        print(f"{count} imágenes incrustadas en el catálogo.")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
