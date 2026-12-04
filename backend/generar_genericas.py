import os

DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "uploads", "genericas")
os.makedirs(DIR, exist_ok=True)

# (nombre, emoji, color de fondo)
ITEMS = [
    ("hamburguesa", "🍔", "#f6c453"),
    ("pizza", "🍕", "#f4a261"),
    ("tacos", "🌮", "#e9c46a"),
    ("burrito", "🌯", "#d4a373"),
    ("hotdog", "🌭", "#e76f51"),
    ("ensalada", "🥗", "#90c47c"),
    ("sopa", "🍲", "#84a59d"),
    ("pescado", "🐟", "#5ea0b8"),
    ("camarones", "🍤", "#f28482"),
    ("carne", "🥩", "#c4735c"),
    ("pollo", "🍗", "#d9a566"),
    ("pasta", "🍝", "#e0c1a0"),
    ("arroz", "🍚", "#f4e1b2"),
    ("huevo", "🍳", "#e0c3fc"),
    ("queso", "🧀", "#f6d365"),
    ("torta", "🍰", "#f7cac9"),
    ("helado", "🍨", "#eebefa"),
    ("frutas", "🍓", "#faa0a0"),
    ("jugo", "🧃", "#ffd166"),
    ("refresco", "🥤", "#6ec6ff"),
    ("cerveza", "🍺", "#f8b878"),
    ("cafe", "☕", "#d08c60"),
    ("te", "🍵", "#a7c957"),
    ("vino", "🍷", "#b23a48"),
    ("pan", "🥖", "#e5c07b"),
    ("postre", "🍮", "#f2c6de"),
    ("nachos", "🥔", "#f4d58d"),
    ("sushi", "🍣", "#95d5b2"),
    ("destilado", "🥃", "#d8b08c"),
    ("coctel", "🍹", "#f08080"),
]

TEMPLATE = """<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
  <rect width="160" height="160" rx="24" fill="{color}"/>
  <circle cx="80" cy="80" r="56" fill="rgba(255,255,255,0.35)"/>
  <text x="80" y="104" font-size="72" text-anchor="middle">{emoji}</text>
</svg>"""

for nombre, emoji, color in ITEMS:
    with open(os.path.join(DIR, f"{nombre}.svg"), "w", encoding="utf-8") as f:
        f.write(TEMPLATE.format(color=color, emoji=emoji))

print(f"OK: {len(ITEMS)} SVG en {DIR}")