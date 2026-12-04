# -*- coding: utf-8 -*-
"""Instalador / reparador de la base de datos SOFT_RESTAURANT_POS.

Uso:
    python instalar_bd.py          # crea tablas + migraciones + siembra solo si vacio
    python instalar_bd.py --checar # solo verifica e imprime conteos, no escribe nada

Idempotente: se puede ejecutar cuantas veces se quiera; NO borra tablas, NO
reinicia datos existentes y NO toca inventario ni mesas con datos reales.
"""
import sys

from app.database.session import Base, engine
import app.models  # noqa: F401  registra todos los modelos

from sqlalchemy import text

# Migraciones identicas a las de app/main.py (ALTER TABLE ADD COLUMN idempotente).
_MIGRACIONES = [
    "IF COL_LENGTH('turnos','egresos') IS NULL ALTER TABLE turnos ADD egresos numeric(10,2) NOT NULL DEFAULT 0",
    "IF COL_LENGTH('turnos','retiro') IS NULL ALTER TABLE turnos ADD retiro numeric(10,2) NOT NULL DEFAULT 0",
    "IF COL_LENGTH('turnos','notas') IS NULL ALTER TABLE turnos ADD notas nvarchar(max) NULL",
]


def vacia(t):
    with engine.connect() as c:
        return c.execute(text(f"SELECT COUNT(*) FROM dbo.{t}")).scalar() == 0


def main():
    solo_checar = "--checar" in sys.argv or "-c" in sys.argv
    print("=" * 62)
    if solo_checar:
        print("  INSTALADOR DE BD - SOLO VERIFICACION (sin escritura)")
    else:
        print("  INSTALADOR DE BD - SOFT_RESTAURANT_POS")
    print("=" * 62)

    try:
        with engine.connect() as c:
            c.execute(text("SELECT 1"))
        print("  [OK] Conectado a SQL Server (BD SOFT_RESTAURANT_POS).")
    except Exception as e:
        print("  [ERROR] No hay conexion a la BD:", str(e)[:120])
        print("  SUGERENCIA: revisa backend/.env  (DATABASE_URL) y el servicio SQLEXPRESS.")
        return 1

    if not solo_checar:
        Base.metadata.create_all(bind=engine)
        print("  [OK] Esquema creado/actualizado (create_all).")
        with engine.begin() as conn:
            for sql in _MIGRACIONES:
                conn.execute(text(sql))
        print("  [OK] Migraciones idempotentes aplicadas.")

        # ---- SIEMBRA SOLO CUANDO LA TABLA ESTA VACIA (nunca toca datos reales) ----
        if vacia("usuarios"):
            from app.crud.usuarios import hash_password, crear_usuario
            from app.schemas.admin import UsuarioCreate
            from app.database.session import SessionLocal
            db = SessionLocal()
            try:
                crear_usuario(db, UsuarioCreate(
                    usuario="admin", nombre="Administrador",
                    password="admin", rol="admin",
                ))
                print("  [OK] Usuario admin creado (usuario=admin, contrasena=admin).")
            finally:
                db.close()
        else:
            print("  [OK] usuarios con datos - no se siembra admin (respetado).")

        if vacia("formas_pago"):
            from app.database.session import SessionLocal
            db = SessionLocal()
            try:
                for nombre in ("Efectivo", "Tarjeta MAST", "Transferencia",
                               "Tarjeta AMEX", "Tarjeta VISA"):
                    from app.models.admin import FormaPago
                    db.add(FormaPago(nombre=nombre, activo=True))
                db.commit()
                print("  [OK] 5 formas de pago base creadas.")
            finally:
                db.close()
        else:
            print("  [OK] formas_pago con datos - no se siembra (respetado).")

        if vacia("mesas"):
            from app.database.session import SessionLocal
            db = SessionLocal()
            try:
                from app.models.mesas import Mesa
                for i in range(1, 21):
                    db.add(Mesa(nombre=f"Mesa {i}", capacidad=4, activo=True))
                db.commit()
                print("  [OK] 20 mesas creadas (solo si no habia ninguna).")
            finally:
                db.close()
        else:
            print("  [OK] mesas con datos - no se siembra (respetado).")

    print("=" * 62)
    print("  VERIFICACION ACTUAL:")
    con = engine.connect()
    for t in ("usuarios", "forma_pagos", "mesas", "turnos", "cheques",
              "cheques_detalle", "cheques_pagos", "usuarios"):
        pass
    tablas = ("usuarios", "formas_pago", "mesas", "turnos",
              "cheques", "cheques_detalle", "cheques_pagos",
              "productos", "categorias", "reservaciones", "gastos")
    with engine.connect() as c:
        for t in tablas:
            try:
                n = c.execute(text(
                    f"SELECT COUNT(*) FROM dbo.{t}"
                )).scalar()
                print(f"    {t:>18}: {n}")
            except Exception as e:
                print(f"    {t:>18}: ERROR {str(e)[:60]}")
    con.close()
    print("=" * 62)
    if not solo_checar:
        print("  Instalacion verificada. Reinicia OrdenArte para cargar todo.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
