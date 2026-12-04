from datetime import date, datetime
from decimal import Decimal
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.database.session import get_db
from app.models.admin import Gasto, Turno, Usuario
from app.models.auditoria import Auditoria
from app.models.mesas import Orden, OrdenDetalle, OrdenPago, Mesa
from app.models.catalogo import FormaPago, Producto
from app.schemas.admin import TurnoCreate, TurnoOut, TurnoCerrar, GastoCreate, GastoOut, GastoUpdate
from app.schemas.mesas import OrdenListaOut
from app.crud import mesas as mesas_crud

router = APIRouter(prefix="/api", tags=["administracion"])


@router.get("/auditoria")
def listar_auditoria(limit: int = 200, db: Session = Depends(get_db)):
    filas = db.query(Auditoria).order_by(Auditoria.creado_en.desc()).limit(min(max(limit, 1), 1000)).all()
    return [{
        "id": x.id, "usuario_id": x.usuario_id, "usuario": x.usuario,
        "rol": x.rol, "metodo": x.metodo, "ruta": x.ruta,
        "resultado": x.resultado, "detalle": x.detalle, "creado_en": x.creado_en,
    } for x in filas]

def _rango_datetime(d=None, h=None):
    desde_dt = datetime.combine(d, datetime.min.time()) if d else None
    hasta_dt = datetime.combine(h, datetime.max.time()) if h else None
    return desde_dt, hasta_dt


def _enriquecer(turno: Turno) -> Turno:
    turno.usuario_nombre = turno.usuario.nombre if turno.usuario else None
    esperado = (turno.fondo_inicial or 0) + (turno.ventas or 0) - (turno.egresos or 0)
    turno.esperado = esperado
    turno.diferencia = (turno.retiro or 0) - esperado if turno.estado == "cerrado" else Decimal("0")
    return turno


def _turno_dict(turno: Turno) -> dict:
    return {
        "id": turno.id,
        "usuario_id": turno.usuario_id,
        "usuario_nombre": (turno.usuario.nombre if turno.usuario else None),
        "inicio": turno.inicio,
        "fin": turno.fin,
        "fondo_inicial": float(turno.fondo_inicial or 0),
        "ventas": float(turno.ventas or 0),
        "egresos": float(turno.egresos or 0),
        "retiro": float(turno.retiro or 0),
        "notas": turno.notas,
        "esperado": float(turno.esperado),
        "diferencia": float(turno.diferencia),
        "estado": turno.estado,
    }


def _ventas_y_egresos_turno(db: Session, turno: Turno, hasta_dt=None):
    desde_dt = turno.inicio
    filtro_hasta = hasta_dt if hasta_dt is not None else func.now()
    ventas_total, n_ventas = (
        db.query(func.coalesce(func.sum(Orden.total), 0), func.count(Orden.id))
        .filter(
            Orden.estado == "cerrado",
            Orden.cerrado_en >= desde_dt,
            Orden.cerrado_en <= filtro_hasta,
        )
        .one()
    )
    egresos_total = (
        db.query(func.coalesce(func.sum(Gasto.monto), 0))
        .filter(Gasto.fecha >= desde_dt, Gasto.fecha <= filtro_hasta)
        .scalar()
    )
    return ventas_total, n_ventas, egresos_total


@router.post("/turnos", response_model=TurnoOut, status_code=201)
def abrir_turno(data: TurnoCreate, db: Session = Depends(get_db)):
    abierto = db.query(Turno).filter(Turno.estado == "abierto").first()
    if abierto:
        raise HTTPException(status_code=400, detail="Ya hay un turno en curso. Ciérralo antes de abrir otro.")
    usuario_id = data.usuario_id
    if data.usuario:
        usr = db.query(Usuario).filter(Usuario.usuario == data.usuario.strip(), Usuario.activo == True).first()
        if usr:
            usuario_id = usr.id
    turno = Turno(
        usuario_id=usuario_id,
        fondo_inicial=data.fondo_inicial or 0,
        estado="abierto",
    )
    db.add(turno)
    db.commit()
    db.refresh(turno)
    return _enriquecer(turno)


@router.get("/turnos", response_model=List[TurnoOut])
def listar_turnos(desde: Optional[date] = None, hasta: Optional[date] = None,
                  db: Session = Depends(get_db)):
    q = db.query(Turno).options(joinedload(Turno.usuario))
    ds, hs = _rango_datetime(desde, hasta)
    if ds:
        q = q.filter(Turno.inicio >= ds)
    if hs:
        q = q.filter(Turno.inicio <= hs)
    turnos = q.order_by(Turno.inicio.desc()).all()
    return [_enriquecer(t) for t in turnos]


@router.get("/turnos/activo", response_model=TurnoOut)
def turno_activo(db: Session = Depends(get_db)):
    turno = (
        db.query(Turno)
        .options(joinedload(Turno.usuario))
        .filter(Turno.estado == "abierto")
        .order_by(Turno.inicio.desc())
        .first()
    )
    if turno is None:
        raise HTTPException(status_code=404, detail="No hay turno abierto")
    ventas_total, n_ventas, egresos_total = _ventas_y_egresos_turno(db, turno)
    turno.ventas = ventas_total
    turno.egresos = egresos_total
    return _enriquecer(turno)


@router.post("/turnos/{turno_id}/cerrar")
def cerrar_turno(turno_id: int, data: Optional[TurnoCerrar] = None,
                 db: Session = Depends(get_db)):
    turno = (
        db.query(Turno)
        .options(joinedload(Turno.usuario))
        .filter(Turno.id == turno_id)
        .first()
    )
    if turno is None:
        raise HTTPException(status_code=404, detail="Turno no encontrado")
    if turno.estado == "cerrado":
        raise HTTPException(status_code=400, detail="El turno ya está cerrado")

    hasta_dt = func.now()
    ventas_total, n_ventas, egresos_total = _ventas_y_egresos_turno(db, turno, hasta_dt)

    ventas_por_forma = [
        {"forma": r[0], "monto": float(r[1] or 0), "num": r[2]}
        for r in db.query(
            FormaPago.nombre,
            func.coalesce(func.sum(OrdenPago.monto), 0),
            func.count(OrdenPago.id),
        )
        .join(OrdenPago, OrdenPago.forma_pago_id == FormaPago.id)
        .join(Orden, Orden.id == OrdenPago.orden_id)
        .filter(
            Orden.estado == "cerrado",
            Orden.cerrado_en >= turno.inicio,
            Orden.cerrado_en <= hasta_dt,
        )
        .group_by(FormaPago.nombre)
        .all()
    ]

    turno.ventas = ventas_total
    turno.egresos = egresos_total
    turno.retiro = (data.retiro if data and data.retiro else 0)
    turno.notas = data.notas if data else None
    turno.fin = func.now()
    turno.estado = "cerrado"
    db.commit()
    db.refresh(turno)
    _enriquecer(turno)

    return {
        "turno": _turno_dict(turno),
        "n_ventas": n_ventas,
        "ventas_por_forma": ventas_por_forma,
    }


@router.get("/turnos/{turno_id}/ventas", response_model=List[OrdenListaOut])
def ventas_del_turno(turno_id: int, db: Session = Depends(get_db)):
    turno = db.query(Turno).filter(Turno.id == turno_id).first()
    if turno is None:
        raise HTTPException(status_code=404, detail="Turno no encontrado")
    desde_dt = turno.inicio
    # Debe ser un datetime de Python: listar_ordenes lo evalua en condicionales.
    # func.now() es una expresion SQL y lanza TypeError ("Boolean value ...").
    hasta_dt = turno.fin or datetime.now()
    return mesas_crud.listar_ordenes(db, estado="cerrado", desde=desde_dt, hasta=hasta_dt)


# --- Reportes ---
@router.get("/reportes/ventas")
def reporte_ventas(desde: Optional[date] = None, hasta: Optional[date] = None,
                   db: Session = Depends(get_db)):
    q = db.query(Orden).filter(Orden.estado == "cerrado")
    ds, hs = _rango_datetime(desde, hasta)
    if ds:
        q = q.filter(Orden.cerrado_en >= ds)
    if hs:
        q = q.filter(Orden.cerrado_en <= hs)
    ordenes = q.all()
    total = sum((c.total or 0) for c in ordenes)
    return {
        "total_general": total,
        "num_ordenes": len(ordenes),
        "desde": desde.isoformat() if desde else None,
        "hasta": hasta.isoformat() if hasta else None,
    }


# --- Gastos (egresos) ---
@router.get("/gastos", response_model=List[GastoOut])
def listar_gastos(desde: Optional[date] = None, hasta: Optional[date] = None,
                  db: Session = Depends(get_db)):
    q = db.query(Gasto).order_by(Gasto.fecha.desc())
    # Gasto.fecha es DATETIME: usar el rango completo del dia, no medianoche.
    ds, hs = _rango_datetime(desde, hasta)
    if ds:
        q = q.filter(Gasto.fecha >= ds)
    if hs:
        q = q.filter(Gasto.fecha <= hs)
    return q.all()


@router.post("/gastos", response_model=GastoOut, status_code=201)
def crear_gasto(data: GastoCreate, db: Session = Depends(get_db)):
    obj = Gasto(
        concepto=data.concepto,
        categoria=data.categoria,
        monto=data.monto,
        metodo=data.metodo,
        fecha=data.fecha if data.fecha else func.now(),
        comentario=data.comentario,
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.put("/gastos/{gasto_id}", response_model=GastoOut)
def actualizar_gasto(gasto_id: int, data: GastoUpdate, db: Session = Depends(get_db)):
    obj = db.query(Gasto).filter(Gasto.id == gasto_id).first()
    if obj is None:
        raise HTTPException(status_code=404, detail="Gasto no encontrado")
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(obj, key, value)
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/gastos/{gasto_id}", status_code=204)
def eliminar_gasto(gasto_id: int, db: Session = Depends(get_db)):
    obj = db.query(Gasto).filter(Gasto.id == gasto_id).first()
    if obj is None:
        raise HTTPException(status_code=404, detail="Gasto no encontrado")
    db.delete(obj)
    db.commit()


# --- Reporte de ingresos y egresos ---
_DETALLE_LIMITE = 1000  # ordenes incluidas en el listado detallado
_ITEMS_POR_ORDEN = 300  # líneas de detalle máximas por orden (cheques gigantes)


def _detalle_ordenes(db: Session, ds, hs, limite: int):
    """Listado acotado de órdenes (cerradas y canceladas) con sus ítems.
    Se proyectan columnas puntuales y se agrupan ítems con una sola consulta
    por estado, sin materializar las líneas históricas en memoria.
    Los filtros de ítems usan subconsultas (no IN con cientos de literales)."""
    resultados = {"cerrado": [], "cancelada": []}
    for estado, es_venta in (("cerrado", True), ("cancelada", False)):
        base = db.query(Orden.id).filter(Orden.estado == estado)
        if ds:
            base = base.filter(Orden.cerrado_en >= ds)
        if hs:
            base = base.filter(Orden.cerrado_en <= hs)
        subq = base.order_by(Orden.cerrado_en.desc()).limit(limite).subquery()
        ids_col = subq.c.id

        filas = (
            db.query(
                Orden.id, Orden.folio, Orden.cerrado_en,
                Orden.subtotal, Orden.descuento, Orden.iva, Orden.propina, Orden.total,
                Mesa.nombre.label("mesa_nombre"),
            )
            .join(subq, Orden.id == ids_col)
            .outerjoin(Mesa, Mesa.id == Orden.mesa_id)
            .order_by(Orden.cerrado_en.desc())
            .all()
        )
        if not filas:
            continue

        items_map: dict[int, list] = {}
        # Límite de ítems por orden: evita volcar cheques gigantes heredados
        # (60k+ líneas) en el reporte. Los totales ya vienen de las columnas
        # subtotal/total del cheque.
        rn = func.row_number().over(
            partition_by=OrdenDetalle.orden_id,
            order_by=OrdenDetalle.id.desc(),
        ).label("rn")
        prod_nombre = func.coalesce(
            Producto.nombre, func.concat("#", OrdenDetalle.producto_id)
        ).label("nombre")
        detalle_sub = (
            db.query(
                OrdenDetalle.orden_id,
                prod_nombre,
                OrdenDetalle.cantidad,
                OrdenDetalle.importe,
                rn,
            )
            .join(subq, OrdenDetalle.orden_id == ids_col)
            .outerjoin(Producto, Producto.id == OrdenDetalle.producto_id)
            .subquery()
        )
        for oid, nombre, cantidad, importe in (
            db.query(detalle_sub.c.orden_id, detalle_sub.c.nombre,
                     detalle_sub.c.cantidad, detalle_sub.c.importe)
            .filter(detalle_sub.c.rn <= _ITEMS_POR_ORDEN)
            .order_by(detalle_sub.c.orden_id, detalle_sub.c.rn)
            .all()
        ):
            items_map.setdefault(oid, []).append({
                "producto": nombre,
                "cantidad": float(cantidad or 0),
                "importe": float(importe or 0),
            })

        formas_map: dict[int, list[str]] = {}
        if es_venta:
            for oid, nombre in (
                db.query(OrdenPago.orden_id, FormaPago.nombre)
                .join(subq, OrdenPago.orden_id == ids_col)
                .outerjoin(FormaPago, FormaPago.id == OrdenPago.forma_pago_id)
                .all()
            ):
                formas_map.setdefault(oid, []).append(nombre or "Otra")

        for (oid, folio, cerrado_en,
             subtotal, descuento, iva, propina, total, mesa_nombre) in filas:
            fila = {
                "id": oid,
                "folio": folio,
                "mesa": mesa_nombre,
                "fecha": cerrado_en,
                "subtotal": float(subtotal or 0),
                "descuento": float(descuento or 0),
                "propina": float(propina or 0),
                "total": float(total or 0),
                "items": items_map.get(oid, []),
            }
            if es_venta:
                formas = formas_map.get(oid) or ["No registrada"]
                fila["formas"] = "; ".join(dict.fromkeys(formas))
            resultados[estado].append(fila)
    return resultados["cerrado"], resultados["cancelada"]


@router.get("/reportes/ingresos-egresos")
def reporte_ingresos_egresos(desde: Optional[date] = None, hasta: Optional[date] = None,
                             limite_detalle: int = _DETALLE_LIMITE,
                             db: Session = Depends(get_db)):
    ds, hs = _rango_datetime(desde, hasta)

    # Totales agregados en SQL (sin materializar las órdenes en memoria).
    qv = (db.query(
        func.coalesce(func.sum(Orden.total), 0),
        func.count(Orden.id),
        func.coalesce(func.sum(Orden.propina), 0),
        func.coalesce(func.sum(Orden.descuento), 0),
    ).filter(Orden.estado == "cerrado"))
    if ds:
        qv = qv.filter(Orden.cerrado_en >= ds)
    if hs:
        qv = qv.filter(Orden.cerrado_en <= hs)
    total_ingresos, num_ventas, total_propinas, total_descuentos = qv.one()

    qc = (db.query(
        func.coalesce(func.sum(Orden.total), 0),
        func.count(Orden.id),
    ).filter(Orden.estado == "cancelada"))
    if ds:
        qc = qc.filter(Orden.cerrado_en >= ds)
    if hs:
        qc = qc.filter(Orden.cerrado_en <= hs)
    total_cancelado, num_canceladas = qc.one()

    # Egresos por categoría agregados en SQL.
    qg = (db.query(
        Gasto.categoria,
        func.coalesce(func.sum(Gasto.monto), 0),
        func.count(Gasto.id),
    ).group_by(Gasto.categoria))
    if ds:
        qg = qg.filter(Gasto.fecha >= ds)
    if hs:
        qg = qg.filter(Gasto.fecha <= hs)
    egresos_por_categoria = sorted(
        ({"categoria": r[0] or "Otros", "monto": float(r[1] or 0), "num": r[2]}
         for r in qg.all()),
        key=lambda x: -x["monto"],
    )
    total_egresos = sum(r["monto"] for r in egresos_por_categoria)
    num_gastos = sum(r["num"] for r in egresos_por_categoria)

    # Ingresos por forma de pago agregados en SQL.
    qf = (db.query(
        FormaPago.nombre,
        func.coalesce(func.sum(OrdenPago.monto), 0),
        func.count(OrdenPago.id),
    )
        .join(OrdenPago, OrdenPago.forma_pago_id == FormaPago.id)
        .join(Orden, Orden.id == OrdenPago.orden_id)
        .filter(Orden.estado == "cerrado"))
    if ds:
        qf = qf.filter(Orden.cerrado_en >= ds)
    if hs:
        qf = qf.filter(Orden.cerrado_en <= hs)
    ingresos_por_forma = sorted(
        ({"forma": r[0], "monto": float(r[1] or 0), "num": r[2]}
         for r in qf.group_by(FormaPago.nombre, FormaPago.id).all()),
        key=lambda x: -x["monto"],
    )

    # Cuentas cerradas sin pago registrado -> "No registrada".
    pagado = sum(r["monto"] for r in ingresos_por_forma)
    no_reg = float(total_ingresos) - pagado
    num_no_reg = 0
    if no_reg > 0.004:
        qnr = (db.query(func.count(func.distinct(Orden.id)))
               .outerjoin(OrdenPago, OrdenPago.orden_id == Orden.id)
               .filter(Orden.estado == "cerrado", OrdenPago.id.is_(None)))
        if ds:
            qnr = qnr.filter(Orden.cerrado_en >= ds)
        if hs:
            qnr = qnr.filter(Orden.cerrado_en <= hs)
        num_no_reg = qnr.scalar() or 0
        ingresos_por_forma.append({
            "forma": "No registrada", "monto": round(no_reg, 2), "num": num_no_reg,
        })

    # Gastos detallados acotados (con id real para editar/eliminar).
    qgd = db.query(
        Gasto.id, Gasto.concepto, Gasto.categoria, Gasto.monto, Gasto.metodo,
        Gasto.fecha, Gasto.comentario,
    ).order_by(Gasto.fecha.desc())
    if ds:
        qgd = qgd.filter(Gasto.fecha >= ds)
    if hs:
        qgd = qgd.filter(Gasto.fecha <= hs)
    gastos_detalle = [{
        "id": r[0],
        "concepto": r[1],
        "categoria": r[2],
        "monto": float(r[3] or 0),
        "metodo": r[4],
        "fecha": r[5],
        "comentario": r[6],
    } for r in qgd.limit(limite_detalle).all()]

    ventas_detalle, cancelaciones_detalle = _detalle_ordenes(db, ds, hs, limite_detalle)

    return {
        "desde": desde.isoformat() if desde else None,
        "hasta": hasta.isoformat() if hasta else None,
        "resumen": {
            "ingresos": float(total_ingresos),
            "egresos": total_egresos,
            "saldo": float(total_ingresos) - total_egresos,
            "num_ventas": num_ventas,
            "num_gastos": num_gastos,
            "propinas": float(total_propinas),
            "descuentos": float(total_descuentos),
            "num_canceladas": num_canceladas,
            "monto_cancelado": float(total_cancelado),
        },
        "ingresos_por_forma": ingresos_por_forma,
        "egresos_por_categoria": egresos_por_categoria,
        "ventas": ventas_detalle,
        "gastos": gastos_detalle,
        "cancelaciones": cancelaciones_detalle,
    }
