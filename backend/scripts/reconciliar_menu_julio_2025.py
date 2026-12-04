"""Reemplaza el catálogo activo por el menú oficial Menu Julio 2025.

No elimina productos: los productos previos quedan inactivos para preservar
ventas e historial. Es seguro reejecutarlo: desactiva la versión anterior del
menú y crea/activa exactamente una versión actual por código MENU-JUL25.
"""
from decimal import Decimal
from pathlib import Path
import sys
from urllib.parse import quote

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.database.session import SessionLocal
from app.models.catalogo import Categoria, Producto


# categoría, destino de comanda, producto, precio
MENU = [
    ("Entradas", "cocina", "Tuétanos al grill", 243), ("Entradas", "cocina", "Chistorra", 160),
    ("Entradas", "cocina", "Panela asada al chimichurri", 170), ("Entradas", "cocina", "Orden de guacamole", 175),
    ("Entradas", "cocina", "Elote dulce", 65), ("Entradas", "cocina", "Chorizo argentino", 165),
    ("Entradas", "cocina", "Empanadas humitas 2 pz (opción 1)", 75),
    ("Entradas", "cocina", "Empanadas humitas 2 pz (opción 2)", 95),
    ("Entradas", "cocina", "Empanada con queso y carne 2 pz", 95), ("Entradas", "cocina", "Provoleta", 190),
    ("Entradas", "cocina", "Queso fundido natural", 145), ("Entradas", "cocina", "Queso fundido con chistorra", 175),
    ("Entradas", "cocina", "Papas a la francesa", 85), ("Entradas", "cocina", "Esquites cremosos", 140),
    ("Entradas", "cocina", "Ingrediente extra", 35),
    ("Entradas especiales", "cocina", "Tuétanos con tripas", 330),
    ("Entradas especiales", "cocina", "Orden de tripas 350 g", 325),
    ("Entradas especiales", "cocina", "Chicharrón de rib eye", 275),
    ("Entradas especiales", "cocina", "Guacamole con tripas", 275),
    ("Entradas especiales", "cocina", "Guacamole con mixto", 315),
    ("Entradas especiales", "cocina", "Tuétanos cañón de picaña o rib eye", 357),
    ("Entradas especiales", "cocina", "Tripas en salsa roja tatemada, flameada al tequila 200 g", 382),
    ("Ensaladas", "cocina", "Ensalada de salmón", 220), ("Ensaladas", "cocina", "Ensalada de verano", 200),
    ("Ensaladas", "cocina", "Ensalada César", 210),
    ("Fuertes", "cocina", "Pasta boloñesa", 225), ("Fuertes", "cocina", "Filete mignon", 303),
    ("Fuertes", "cocina", "Pasta alfredo con pollo", 285), ("Fuertes", "cocina", "Milanesa napolitana", 315),
    ("Parrilladas tradicionales", "cocina", "Parrillada premium 1.6 kg", 2280),
    ("Parrilladas tradicionales", "cocina", "Parrillada Balboa 2.5 kg", 2180),
    ("Parrilladas tradicionales", "cocina", "Parrillada Sonora 1.5 kg", 1300),
    ("Parrilladas tradicionales", "cocina", "Parrillada taquera 600 g", 750),
    ("Cortes a la parrilla", "cocina", "Tomahawk (precio por kg)", 1185),
    ("Cortes a la parrilla", "cocina", "Cowboy (precio por kg)", 995),
    ("Cortes a la parrilla", "cocina", "Rib eye 500 g", 620),
    ("Cortes a la parrilla", "cocina", "Vacío 300 g", 380),
    ("Cortes a la parrilla", "cocina", "New York 300 g", 355),
    ("Cortes a la parrilla", "cocina", "Arrachera 300 g", 355),
    ("Calidad alto choice", "cocina", "Vacío alto choice 400 g", 464),
    ("Calidad alto choice", "cocina", "Picaña choice 300 g", 399),
    ("Del mar", "cocina", "Salmón a la meuniere 250 g", 355), ("Del mar", "cocina", "Camarones roca", 355),
    ("Guarniciones", "cocina", "Papa de la casa", 80), ("Guarniciones", "cocina", "Ensalada mixta", 80),
    ("Guarniciones", "cocina", "Puré de papa", 80), ("Guarniciones", "cocina", "Vegetales a la mantequilla", 80),
    ("Guarniciones", "cocina", "Elote dulce (guarnición)", 80), ("Guarniciones", "cocina", "Guarnición extra", 80),
    ("Burgers & shakes", "cocina", "Patata bacon burger", 240), ("Burgers & shakes", "cocina", "La 4 quesos", 240),
    ("Burgers & shakes", "cocina", "Hamburguesa Balboa", 250), ("Burgers & shakes", "cocina", "Queso extra", 45),
    ("Pepitos & más", "cocina", "Pepito vacío 160 g", 235), ("Pepitos & más", "cocina", "Pepito picaña 160 g", 248),
    ("Pepitos & más", "cocina", "Pepito arrachera 160 g", 235), ("Pepitos & más", "cocina", "Choripán", 185),
    ("Menú infantil", "cocina", "Nuggets de pollo y papas a la francesa", 135),
    ("Menú infantil", "cocina", "Malteada de Froot Loops", 95), ("Menú infantil", "cocina", "Malteada de vainilla", 95),
    ("Menú infantil", "cocina", "Malteada de chocolate", 95),
    ("Postres & café", "cocina", "Postre de la casa", 105), ("Postres & café", "cocina", "Café americano 180 ml", 45),
    ("Postres & café", "cocina", "Café expreso 60 ml", 45), ("Postres & café", "cocina", "Café expreso doble 120 ml", 85),
    ("Postres & café", "cocina", "Café capuchino 180 ml", 60), ("Postres & café", "cocina", "Capuchino Baileys", 130),
    ("Digestivos", "bar", "Licor 43", 95), ("Digestivos", "bar", "Baileys", 100),
    ("Digestivos", "bar", "Carajillo Licor del 43", 135), ("Digestivos", "bar", "Carajilla Baileys", 135),
    ("Coctelería", "bar", "Cantarito", 120), ("Coctelería", "bar", "Gin de Caribe 355 ml", 140),
    ("Coctelería", "bar", "Gin maracuyá 355 ml", 140), ("Coctelería", "bar", "Guayaba mezcal", 140),
    ("Coctelería", "bar", "Jamaica mezcal", 140), ("Coctelería", "bar", "Clericot copa 300 ml", 120),
    ("Coctelería", "bar", "Clericot jarra", 325), ("Coctelería", "bar", "Sangría copa 300 ml", 120),
    ("Coctelería", "bar", "Sangría jarra", 325), ("Coctelería", "bar", "Sangría Balboa rosada 300 ml", 130),
    ("Coctelería", "bar", "Mojito 300 ml", 115), ("Coctelería", "bar", "Margarita 300 ml", 115),
    ("Coctelería", "bar", "Piña colada", 115), ("Coctelería", "bar", "Aperol Spritz", 130),
    ("Bebidas", "bar", "Jarra de agua del día 1.7 l", 170), ("Bebidas", "bar", "Agua Perrier", 70),
    ("Bebidas", "bar", "Agua natural embotellada 355 ml", 20), ("Bebidas", "bar", "Topo Chico 750 ml", 117),
    ("Bebidas", "bar", "Jarra maracuyá 1.7 l", 225), ("Bebidas", "bar", "Limonada 355 ml", 48),
    ("Bebidas", "bar", "Naranjada 355 ml", 48), ("Bebidas", "bar", "Refresco 355 ml", 48),
    ("Bebidas", "bar", "Agua maracuyá", 60), ("Bebidas", "bar", "Limonada mango maracuyá", 80),
    ("Bebidas", "bar", "Limonada frutos rojos", 80),
    ("Cervezas", "bar", "Corona 355 ml", 47), ("Cervezas", "bar", "Corona Light 355 ml", 47),
    ("Cervezas", "bar", "Victoria 355 ml", 47), ("Cervezas", "bar", "Pacífico 355 ml", 53),
    ("Cervezas", "bar", "Negra Modelo 355 ml", 53), ("Cervezas", "bar", "Modelo Especial 355 ml", 53),
    ("Cervezas", "bar", "Michelob Ultra 355 ml", 57), ("Cervezas", "bar", "Stella Artois 355 ml", 57),
    ("Micheladas", "bar", "Michelada 600 ml", 105), ("Micheladas", "bar", "Clamato 600 ml", 75),
    ("Micheladas", "bar", "Extra rusa", 20),
    ("Destilados · tequila", "bar", "7 Leguas blanco · botella", 1180), ("Destilados · tequila", "bar", "7 Leguas blanco · copa", 165),
    ("Destilados · tequila", "bar", "Gran Centenario reposado · botella", 960), ("Destilados · tequila", "bar", "Gran Centenario reposado · copa", 125),
    ("Destilados · tequila", "bar", "Don Julio añejo 70 cristalino · botella", 2150), ("Destilados · tequila", "bar", "Don Julio añejo 70 cristalino · copa", 265),
    ("Destilados · tequila", "bar", "1800 reposado · botella", 1100), ("Destilados · tequila", "bar", "1800 reposado · copa", 160),
    ("Destilados · tequila", "bar", "Tradicional plata · botella", 960), ("Destilados · tequila", "bar", "Tradicional plata · copa", 125),
    ("Destilados · tequila", "bar", "Maestro Dobel Diamante · botella", 1650), ("Destilados · tequila", "bar", "Maestro Dobel Diamante · copa", 210),
    ("Destilados · whisky", "bar", "Etiqueta Roja · botella", 860), ("Destilados · whisky", "bar", "Etiqueta Roja · copa", 135),
    ("Destilados · whisky", "bar", "Etiqueta Negra · botella", 2100), ("Destilados · whisky", "bar", "Etiqueta Negra · copa", 270),
    ("Destilados · whisky", "bar", "Jack Daniel's · copa", 155),
    ("Destilados · vodka", "bar", "Absolut Azul · copa", 105), ("Destilados · ron", "bar", "Bacardí Blanco · copa", 105),
    ("Destilados · brandy", "bar", "Torres 10 · copa", 155),
    ("Mezcal", "bar", "Agua Maldita", 125), ("Mezcal", "bar", "400 Conejos", 125),
    ("Vino de mesa", "bar", "Misterio Finca Flichman · botella", 650), ("Vino de mesa", "bar", "Misterio Finca Flichman · copa", 145),
    ("Vino de mesa", "bar", "Portillo · botella", 620), ("Vino de mesa", "bar", "Cantagua Cabernet · botella", 600),
    ("Vino de mesa", "bar", "Mala Vida · botella", 770), ("Vino de mesa", "bar", "Mala Vida · copa", 165),
    ("Vino de mesa", "bar", "Calabuig tinto · botella", 580), ("Vino de mesa", "bar", "3V Casa Madero · botella", 900),
    ("Vino de mesa", "bar", "3V Casa Madero · copa", 215), ("Vino de mesa", "bar", "Garrafa de vino tinto · botella", 420),
    ("Vino de mesa", "bar", "De la casa · copa", 120),
]

def product_icon(category: str, name: str) -> str:
    """Genera una miniatura SVG local; no depende de imágenes ni internet."""
    text = f"{category} {name}".upper()
    icon, colors = "🍽️", ("#f97316", "#b91c1c")
    rules = [
        (("CERVEZA", "CORONA", "VICTORIA", "PACÍFICO", "MODELO", "MICHELOB", "STELLA"), "🍺", ("#f59e0b", "#b45309")),
        (("VINO DE MESA", "VINO TINTO", "MISTERIO", "PORTILLO", "CANTAGUA", "MALA VIDA", "CALABUIG", "CASA MADERO"), "🍷", ("#7f1d1d", "#be123c")),
        (("DESTILADOS", "TEQUILA", "WHISKY", "VODKA", "RON", "BRANDY"), "🍾" if "BOTELLA" in text else "🥃", ("#713f12", "#a16207")),
        (("MEZCAL",), "🥃", ("#365314", "#4d7c0f")),
        (("COCTELERÍA", "CANTARITO", "GIN ", "CLERICOT", "SANGRÍA", "MOJITO", "MARGARITA", "PIÑA COLADA", "APEROL"), "🍸", ("#0f766e", "#0891b2")),
        (("MICHELADA", "CLAMATO"), "🍺", ("#b91c1c", "#ea580c")),
        (("CAFÉ", "CAPUCHINO", "EXPRESO", "CARAJILLO"), "☕", ("#78350f", "#92400e")),
        (("POSTRE",), "🍰", ("#db2777", "#f472b6")),
        (("MALTEADA",), "🥤", ("#7c3aed", "#a855f7")),
        (("BURGER", "HAMBURGUESA"), "🍔", ("#ea580c", "#f59e0b")),
        (("PEPITO", "CHORIPÁN"), "🥪", ("#b45309", "#d97706")),
        (("PARRILLADA", "CORTES", "RIB EYE", "TOMAHAWK", "COWBOY", "VACÍO", "VACIO", "ARRACHERA", "PICAÑA", "PICA\u00d1A", "FILETE MIGNON"), "🥩", ("#991b1b", "#dc2626")),
        (("CAMARONES", "SALMÓN", "SALMON", "DEL MAR"), "🦐", ("#c2410c", "#f97316")),
        (("ENSALADA",), "🥗", ("#15803d", "#65a30d")),
        (("GUARNICIONES", "PAPA", "PURÉ", "PURE", "VEGETALES", "ELOTE"), "🥦", ("#15803d", "#16a34a")),
        (("CERVEZA",), "🍺", ("#f59e0b", "#b45309")),
        (("BEBIDAS", "LIMONADA", "NARANJADA", "REFRESCO", "AGUA", "TOPO CHICO", "PERRIER"), "🥤", ("#0369a1", "#0ea5e9")),
    ]
    for needles, candidate, palette in rules:
        if any(needle in text for needle in needles):
            icon, colors = candidate, palette
            break
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="{colors[0]}"/><stop offset="1" stop-color="{colors[1]}"/></linearGradient></defs>
      <rect width="160" height="160" rx="34" fill="url(#g)"/>
      <circle cx="80" cy="80" r="57" fill="#fff" fill-opacity=".16"/>
      <circle cx="118" cy="39" r="13" fill="#fff" fill-opacity=".18"/>
      <text x="80" y="103" text-anchor="middle" font-size="76" font-family="Segoe UI Emoji, Apple Color Emoji, sans-serif">{icon}</text>
    </svg>"""
    return "data:image/svg+xml;utf8," + quote(svg)


def main():
    db = SessionLocal()
    try:
        categories = {}
        for name, destination, _, _ in MENU:
            if name not in categories:
                category = db.query(Categoria).filter(Categoria.nombre == name).first()
                if category is None:
                    category = Categoria(nombre=name, destino=destination, activo=True)
                    db.add(category)
                    db.flush()
                else:
                    category.destino, category.activo = destination, True
                categories[name] = category

        # Products from an earlier run are refreshed below. Everything else is
        # hidden, never deleted, so historical order details remain intact.
        db.query(Producto).filter(Producto.activo == True).update(  # noqa: E712
            {Producto.activo: False}, synchronize_session=False
        )

        created = updated = 0
        for index, (category_name, _, name, price) in enumerate(MENU, start=1):
            code = f"MENU-JUL25-{index:03d}"
            product = db.query(Producto).filter(Producto.codigo == code).first()
            values = dict(
                nombre=name, precio=Decimal(str(price)), costo=Decimal("0"),
                categoria_id=categories[category_name].id, comanda=True, activo=True,
                imagen=product_icon(category_name, name),
            )
            if product is None:
                db.add(Producto(codigo=code, **values))
                created += 1
            else:
                for field, value in values.items():
                    setattr(product, field, value)
                updated += 1
        db.commit()
        print(f"Menú aplicado: {len(MENU)} productos activos; creados={created}; actualizados={updated}.")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
