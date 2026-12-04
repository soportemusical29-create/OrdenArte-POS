"""Lógica de asignación automática de imágenes genéricas a productos sin imagen.

Extraída de backend/asignar_imagenes.py para reutilizarla desde la API.
"""

import re
import unicodedata


def norm(s):
    s = unicodedata.normalize("NFD", s or "")
    return "".join(c for c in s if unicodedata.category(c) != "Mn").upper()


# --- VINO: palabras y bodegas (debe ir ANTES que destilado generico) ---
VINO = ["VINO", "TINTO", "CABERNET", "MERLOT", "CHARDONNAY", "CARMENERE", "MALBEC",
        "TEMPRANILLO", "SANGRIA", "CLERICOT", "PORTILLO", "MALA VIDA", "CALABUIG",
        "CANTAGUA", "CASA MADERO", "ACQUARELLO", "VIGNOBLE", "VISTAMAR", "ROUND HILL",
        "ENCANTO", "FUZION", "PROTOCOLO", "CONDOR PEAK", "BRINGER", "BERINGER",
        "BORDEAUX", "GRAND BATEAU", "DOMINO", "FINCA FLICHMAN", "MISTERIO", "DESCORCHE",
        "3V", "MOET"]

# --- CERVEZA: marcas y terminos ---
CERVEZA = ["CERVEZA", "BARRIL", "MICHELADA", "CHELADA", "CLARA", "OSCURA", "CORONA",
           "MODELO", "VICTORIA", "PACIFICO", "BOHEMIA", "HEINEKEN", "STELLA", "INDIO",
           "DOSXUNO", "XX LAGER", "LEON", "MICHELOB", "TEKATE", "COLIMITA", "MONINGER",
           "MORNINGER", "NAIPE", "ESCALA", "TICUS", "PARAMO", "ICARO", "HATZ", "LUCKY",
           "GULDEN", "CUCAPA", "AGUA MALDITA", "CAGUAMON", "TARRO", "RUSA"]

# --- DESTILADO ---
DESTILADO = ["TEQUILA", "MEZCAL", "WHISKY", "WHISKEY", "VODKA", "SMIRNOFF", "ABSOLUT",
             "BACARDI", "JACK", "BUCHANANS", "CHIVAS", "BEEFEATER", "BOMBAY", "GIN ",
             "LICOR", "AMARETTO", "BAILEYS", "FRANGELICO", "SAMBUCA", "STREGA", "JAGER",
             "SHOT", "CAMPARI", "APEROL", "HENNESSY", "HENNESSY", "MORGAN", "HENDRIK",
             "SOTOL", "TORRES 10", "RAICILLA", "JACK DANIEL", "MARTINI"]

DESTILADO_TXT = ["DON JULIO", "1800", "CENTENARIO", "HERRADURA", "TRADICIONAL", "MAESTRO",
                 "LEGUAS", "ETIQUETA", "MATUSALEN", "DOBEL", "400 CONEJOS", "CONEJOS",
                 "ALTOS", "HACIENDA VIEJA", "COPA ", "BT ", "BOTELLA ", "ALICANTE",
                 "BACANORA", "LUMBRE", "TEPEXTATE", "TOBALA", "VERGONZOSO", "AGUA DULCE",
                 "4 CEROS", "SOTOL IMPERIAL", "MAESTRO DOBEL", "MARTEL", "REPOSADO"]


def match(nombre):
    n = norm(nombre)
    if any(k in n for k in VINO):
        return "vino"
    if any(k in n for k in CERVEZA):
        return "cerveza"
    if any(k in n for k in DESTILADO) or any(k in n for k in DESTILADO_TXT):
        return "destilado"
    if any(k in n for k in ["CAFE", "CAPPUCCINO", "CAPUCCINO", "CARAJILLO", "CARAJILLA",
                            "EXPRESSO", "EXPRESO", "AMERICANO", "IRLANDES", "IRISH COCO", "IRISH"]):
        return "cafe"
    if any(k in n for k in ["COCA", "SPRITE", "SQUIRT", "7UP", "SEVEN", "SIDRAL", "BOOST",
                            "TOPO CHICO", "REFRESCO"]):
        return "refresco"
    if any(k in n for k in ["AGUACHILE", "CODORNIZ"]):
        return "pescado"
    if any(k in n for k in ["AGUA", "JUGO", "LIMONADA", "NARANJADA", "JAMAICA", "GUAYABA",
                            "MARACUYA", "FRUTOS", "JARRA", "SABOR", "PINA", "PI\xd1A"]):
        return "jugo"
    if any(k in n for k in ["MALTEADA", "HELADO"]):
        return "helado"
    if any(k in n for k in ["CHESSECAKE", "CREME BRULEE", "CREME", "TARTA", "STRUDEL", "FLAN",
                            "BROWNIE", "TORTA", "POSTRE"]):
        return "torta"
    if any(k in n for k in ["HAMBURGUESA", "BURGER", "BURGUER", "PATATA"]):
        return "hamburguesa"
    if any(k in n for k in ["PIZZA", "PEPPERONI"]):
        return "pizza"
    if any(k in n for k in ["EMPANADA"]):
        return "pan"
    if any(k in n for k in ["TACO", "TAQUIQUESO", "VOLCAN", "MOLCAJETE"]):
        return "tacos"
    if any(k in n for k in ["SUSHI", "ATUN", "PESCADO", "SALMON", "CAMARON", "MARISCO"]):
        return "pescado"
    if any(k in n for k in ["POLLO", "PECHUGA", "NUGGET"]):
        return "pollo"
    if any(k in n for k in ["ENSALADA", "CESAR", "VERDURAS", "VEGETALES"]):
        return "ensalada"
    if any(k in n for k in ["SOPA", "CREMA", "BROCOLI"]):
        return "sopa"
    if any(k in n for k in ["PASTA", "LASAGNA", "LASA\xd1A", "FETUCCINI", "ALFREDO", "BOLONESA"]):
        return "pasta"
    if any(k in n for k in ["QUESO", "QUESADILLA", "PROVOLETA", "PANELA"]):
        return "queso"
    if any(k in n for k in ["TORTILLA", "BOLILLO"]):
        return "pan"
    if re.search(r"\bPAN\b", n):
        return "pan"
    if "HUEVO" in n:
        return "huevo"
    if any(k in n for k in ["FRUTAS", "FRUTA"]):
        return "frutas"
    if any(k in n for k in ["ARROZ", "FRIJOLES", "GUACAMOLE", "NACHOS", "PAPA", "ESQUITES", "ELOTE"]):
        return "nachos"
    # carnes por defecto (parrillada / corte)
    return "carne"


def imagen_por_categoria(categoria, nombre):
    """Define la imagen según la categoría del producto.

    Reglas:
      - Bebidas: se afina por el nombre (cerveza/vino/destilado/café/té/jugo)
        y lo que no cuadre queda como refresco.
      - Cualquier otra categoría (Cortes, Alimentos, Paquetes, etc.): carne.
    """
    cat = norm(categoria)
    if "BEBIDAS" in cat or cat == "BAR" or "BEBIDA" in cat:
        n = norm(nombre)
        if any(k in n for k in VINO):
            return "vino"
        if any(k in n for k in CERVEZA):
            return "cerveza"
        if any(k in n for k in DESTILADO) or any(k in n for k in DESTILADO_TXT):
            return "destilado"
        if any(k in n for k in ["CAFE", "CAPPUCCINO", "CAPUCCINO", "CARAJILLO", "CARAJILLA",
                                "EXPRESSO", "EXPRESO", "AMERICANO", "IRLANDES", "IRISH COCO", "IRISH"]):
            return "cafe"
        if re.search(r"\bTE\b", n) or any(k in n for k in ["TE VERDE", "TE NEGRO", "INFUSION", "TE MANZANILLA"]):
            return "te"
        if any(k in n for k in ["JUGO", "LIMONADA", "NARANJADA", "JAMAICA", "GUAYABA",
                                "MARACUYA", "FRUTOS", "SABOR", "PINA", "PI\xd1A", "AGUA DE"]):
            return "jugo"
        return "refresco"
    return "carne"