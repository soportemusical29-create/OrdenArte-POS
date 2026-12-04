import re
from datetime import date, datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.auth import sesiones, token_de_header, usuario_id_de_token
from app.database.session import get_db

router = APIRouter(prefix="/api/explorador", tags=["explorador"])

_NOMBRE_TABLA = re.compile(r"^[A-Za-z0-9_]+$")
_MAX_FILAS = 1000


def _usuario_actual(authorization: str = Header(None)) -> int:
    usuario_id = usuario_id_de_token(token_de_header(authorization))
    if usuario_id is None:
        raise HTTPException(status_code=401, detail="Sesión inválida o expirada")
    return usuario_id


def _validar_tabla(db: Session, tabla: str) -> str:
    if not _NOMBRE_TABLA.match(tabla):
        raise HTTPException(status_code=400, detail="Nombre de tabla inválido")
    ok = db.execute(
        text(
            "SELECT 1 FROM INFORMATION_SCHEMA.TABLES "
            "WHERE TABLE_TYPE='BASE TABLE' AND TABLE_NAME=:t"
        ),
        {"t": tabla},
    ).scalar()
    if not ok:
        raise HTTPException(status_code=404, detail=f"Tabla '{tabla}' no existe")
    return tabla


@router.get("/tablas")
def listar_tablas(db: Session = Depends(get_db), _: int = Depends(_usuario_actual)):
    filas = db.execute(
        text(
            "SELECT t.name, SUM(p.rows) AS filas "
            "FROM sys.tables t "
            "LEFT JOIN sys.partitions p ON p.object_id = t.object_id AND p.index_id IN (0,1) "
            "WHERE t.is_ms_shipped = 0 "
            "GROUP BY t.name ORDER BY t.name"
        )
    ).all()
    negras = {"turnos_backup_y2026"}
    return [
        {"tabla": nombre, "filas": int(nfilas)}
        for nombre, nfilas in filas if nombre not in negras
    ]


@router.get("/tabla/{tabla}/esquema")
def esquema_tabla(tabla: str, db: Session = Depends(get_db),
                  _: int = Depends(_usuario_actual)):
    _validar_tabla(db, tabla)
    columnas = db.execute(
        text(
            "SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE, CHARACTER_MAXIMUM_LENGTH "
            "FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME=:t "
            "ORDER BY ORDINAL_POSITION"
        ),
        {"t": tabla},
    ).all()
    return [
        {
            "columna": c[0],
            "tipo": c[1],
            "nullable": c[2] == "YES",
            "longitud": c[3],
        }
        for c in columnas
    ]


@router.get("/tabla/{tabla}")
def ver_tabla(tabla: str, limit: int = 200, offset: int = 0,
              db: Session = Depends(get_db), _: int = Depends(_usuario_actual)):
    _validar_tabla(db, tabla)
    if limit < 1 or limit > _MAX_FILAS:
        limit = 200
    if offset < 0:
        offset = 0

    total = db.execute(
        text(f"SELECT COUNT(*) FROM [{tabla}]")
    ).scalar() or 0

    col_rows = db.execute(
        text(
            "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS "
            "WHERE TABLE_NAME=:t ORDER BY ORDINAL_POSITION"
        ),
        {"t": tabla},
    ).all()
    columnas = [r[0] for r in col_rows]
    if not columnas:
        return {"tabla": tabla, "total": 0, "columnas": [], "filas": [], "limit": limit, "offset": offset}

    cols_sql = ", ".join(f"[{c}]" for c in columnas)
    filas_bd = db.execute(
        text(f"SELECT {cols_sql} FROM [{tabla}] ORDER BY (SELECT NULL) OFFSET :of ROWS FETCH NEXT :lim ROWS ONLY"),
        {"of": offset, "lim": limit},
    ).all()

    def _conv(v):
        if isinstance(v, (datetime, date)):
            return v.isoformat(sep=" ")
        if isinstance(v, Decimal):
            return float(v)
        return v

    filas = [[_conv(v) for v in fila] for fila in filas_bd]
    return {
        "tabla": tabla,
        "total": total,
        "columnas": columnas,
        "filas": filas,
        "limit": limit,
        "offset": offset,
    }