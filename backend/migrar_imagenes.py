from sqlalchemy import text
from app.database.session import engine

with engine.connect() as conn:
    for tabla, col, tipo in [
        ("categorias", "destino", "NVARCHAR(20)"),
        ("categorias", "imagen", "NVARCHAR(MAX)"),
        ("mesas", "ancho", "INT"),
        ("mesas", "alto", "INT"),
    ]:
        existe = conn.execute(
            text(
                "SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS "
                "WHERE TABLE_NAME = :t AND COLUMN_NAME = :c"
            ),
            {"t": tabla, "c": col},
        ).scalar()
        if existe:
            print(f"{tabla}: {col} ya existe")
        else:
            conn.execute(text(f"ALTER TABLE {tabla} ADD {col} {tipo} NULL"))
            print(f"{tabla}: {col} agregada")

    # Backfill de destino según nombre
    conn.execute(
        text(
            "UPDATE categorias SET destino = 'bar' "
            "WHERE destino IS NULL AND (LOWER(nombre) LIKE '%bar%' "
            "OR LOWER(nombre) LIKE '%bebida%' OR LOWER(nombre) LIKE '%vino%' "
            "OR LOWER(nombre) LIKE '%licor%' OR LOWER(nombre) LIKE '%refresco%' "
            "OR LOWER(nombre) LIKE '%jugo%' OR LOWER(nombre) LIKE '%cerveza%' OR LOWER(nombre) LIKE '%coctel%')"
        )
    )
    conn.execute(
        text("UPDATE categorias SET destino = 'cocina' WHERE destino IS NULL")
    )
    conn.commit()
print("Migración categorias completada")