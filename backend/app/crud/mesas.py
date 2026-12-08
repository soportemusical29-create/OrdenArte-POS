from datetime import datetime, timedelta
from decimal import Decimal

from sqlalchemy import case, func
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models.mesas import Orden, OrdenDetalle, OrdenPago, Mesa, Zona
from app.models.admin import Turno
from app.models.catalogo import Categoria, FormaPago, Producto
from app.models.comandas import Comanda, ComandaDetalle
from app.crud.comandas import _siguiente_folio_comanda
from app.crud import inventario as inventario_crud
from app.schemas.mesas import (
    AjustarOrden, OrdenCerrar, OrdenCreate, MesaCreate, MesaUpdate,
    PagoItem, ZonaCreate, ZonaUpdate,
)


def crear_mesa(db: Session, data: MesaCreate) -> Mesa:
    obj = Mesa(**data.model_dump())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def actualizar_mesa(db: Session, mesa_id: int, data: MesaUpdate) -> Mesa | None:
    obj = db.query(Mesa).filter(Mesa.id == mesa_id).first()
    if obj is None:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(obj, key, value)
    db.commit()
    db.refresh(obj)
    return obj


def listar_mesas(db: Session):
    return db.query(Mesa).order_by(Mesa.nombre).all()


# --- Zonas (espacios del local) ---
def crear_zona(db: Session, data: ZonaCreate) -> Zona:
    obj = Zona(**data.model_dump())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def listar_zonas(db: Session):
    return db.query(Zona).order_by(Zona.id).all()


def actualizar_zona(db: Session, zona_id: int, data: ZonaUpdate) -> Zona | None:
    obj = db.query(Zona).filter(Zona.id == zona_id).first()
    if obj is None:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(obj, key, value)
    db.commit()
    db.refresh(obj)
    return obj


def eliminar_zona(db: Session, zona_id: int) -> bool:
    obj = db.query(Zona).filter(Zona.id == zona_id).first()
    if obj is None:
        return False
    db.delete(obj)
    db.commit()
    return True


def siguiente_folio(db: Session) -> int:
    return (db.query(func.max(Orden.folio)).scalar() or 0) + 1


def abrir_orden(db: Session, data: OrdenCreate) -> Orden:
    if db.query(Turno).filter(Turno.estado == "abierto").first() is None:
        raise ValueError("No se puede abrir una cuenta: primero debes abrir un turno de caja.")
    if data.mesa_id is not None and not data.force_new:
        existe = (db.query(Orden)
                  .filter(Orden.mesa_id == data.mesa_id, Orden.estado == "abierto")
                  .first())
        if existe:
            return existe
    orden = Orden(
        folio=siguiente_folio(db),
        mesa_id=data.mesa_id,
        usuario_id=data.usuario_id,
        estado="abierto",
    )
    db.add(orden)
    db.flush()

    for item in data.items:
        producto = db.query(Producto).get(item.producto_id)
        if producto is None:
            raise ValueError(f"Producto {item.producto_id} no existe")
        importe = producto.precio * item.cantidad
        db.add(OrdenDetalle(
            orden_id=orden.id,
            producto_id=producto.id,
            cantidad=item.cantidad,
            precio=producto.precio,
            importe=importe,
        ))
        orden.subtotal += importe

    orden.iva = orden.subtotal * Decimal("0.16")
    orden.total = orden.subtotal + orden.iva
    db.commit()
    db.refresh(orden)
    return orden


def _rellenar_mesa_nombres(db: Session, ordenes) -> None:
    ids = {o.mesa_id for o in ordenes if o.mesa_id is not None}
    mapa = dict(db.query(Mesa.id, Mesa.nombre).filter(Mesa.id.in_(ids)).all()) if ids else {}
    for o in ordenes:
        o.mesa_nombre = mapa.get(o.mesa_id)


def listar_ordenes(db: Session, estado: str | None = None,
                   desde: datetime | None = None, hasta: datetime | None = None,
                   limite: int = 1000):
    q = db.query(Orden)
    if estado:
        q = q.filter(Orden.estado == estado)
    col = Orden.cerrado_en if estado == "cerrado" else Orden.abierto_en
    if desde and hasta:
        q = q.filter(col >= desde, col <= hasta)
    elif desde:
        q = q.filter(col >= desde)
    else:
        # Sin filtros: ventana reciente para evitar cargar todo el historial.
        ventana = (hasta or datetime.now()) - timedelta(days=30)
        q = q.filter(col >= ventana)
        if hasta:
            q = q.filter(col <= hasta)
    res = q.order_by(Orden.abierto_en.desc()).limit(limite).all()
    _rellenar_mesa_nombres(db, res)
    if res:
        ids = [o.id for o in res]
        conteo: dict[int, tuple[int, int]] = {}
        filas = (
            db.query(OrdenDetalle.orden_id, func.count(OrdenDetalle.id),
                    func.sum(case((OrdenDetalle.enviado_comanda == False, 1), else_=0)))
            .filter(OrdenDetalle.orden_id.in_(ids))
            .group_by(OrdenDetalle.orden_id)
            .all()
        )
        for oid, n, pend in filas:
            conteo[oid] = (n, pend or 0)
        pagos = dict(
            db.query(OrdenPago.orden_id, func.count(OrdenPago.id))
            .filter(OrdenPago.orden_id.in_(ids))
            .group_by(OrdenPago.orden_id)
            .all()
        )
        formas_q = (
            db.query(OrdenPago.orden_id, FormaPago.nombre)
            .join(FormaPago, OrdenPago.forma_pago_id == FormaPago.id)
            .filter(OrdenPago.orden_id.in_(ids))
            .all()
        )
        formas: dict[int, list[str]] = {}
        for oid, nombre in formas_q:
            if nombre and nombre not in formas.setdefault(oid, []):
                formas[oid].append(nombre)
        for o in res:
            n, pend = conteo.get(o.id, (0, 0))
            o.n_items = n
            o.pendientes_comanda = pend
            o.n_pagos = pagos.get(o.id, 0)
            o.forma_pago = " + ".join(formas.get(o.id, [])) or None
    return res


def obtener_orden(db: Session, orden_id: int) -> Orden | None:
    obj = (
        db.query(Orden)
        .options(
            joinedload(Orden.detalle)
            .joinedload(OrdenDetalle.producto)
            .joinedload(Producto.categoria),
            joinedload(Orden.pagos).joinedload(OrdenPago.forma_pago),
        )
        .filter(Orden.id == orden_id)
        .first()
    )
    if obj is not None:
        _rellenar_mesa_nombres(db, [obj])
    return obj


def obtener_orden_detalle(db: Session, orden_id: int,
                          limite: int = 400, limite_pagos: int = 20) -> Orden | None:
    """Detalle acotado para la pantalla: evita explotar la memoria
    con órdenes gigantes heredadas (decenas de miles de líneas)."""
    obj = db.query(Orden).filter(Orden.id == orden_id).first()
    if obj is None:
        return None
    ds = (
        db.query(OrdenDetalle)
        .options(joinedload(OrdenDetalle.producto).joinedload(Producto.categoria))
        .filter(OrdenDetalle.orden_id == orden_id)
        .order_by(OrdenDetalle.id.desc())
        .limit(limite)
        .all()
    )
    ds.reverse()
    pg = (
        db.query(OrdenPago)
        .options(joinedload(OrdenPago.forma_pago))
        .filter(OrdenPago.orden_id == orden_id)
        .order_by(OrdenPago.id.desc())
        .limit(limite_pagos)
        .all()
    )
    pg.reverse()
    obj.detalle = ds
    obj.pagos = pg
    obj.n_items = db.query(func.count(OrdenDetalle.id)).filter(OrdenDetalle.orden_id == orden_id).scalar() or 0
    # Autocorrección de totales: cuentas abiertas heredadas pueden tener
    # subtotal/iva/total desactualizados (p. ej. migración). Si no coincide
    # con el detalle real, se recalcula para que el total aparezca correcto
    # desde el primer momento al abrir la cuenta.
    if obj.estado == "abierto":
        bruto = db.query(func.sum(OrdenDetalle.importe)) \
            .filter(OrdenDetalle.orden_id == orden_id).scalar() or 0
        esperado = Decimal(bruto or 0) - (obj.descuento or 0)
        if (obj.subtotal is None or obj.total is None
                or abs((obj.subtotal or 0) - esperado) > Decimal("0.009")):
            _recalcular(db, obj)
            db.commit()
    _rellenar_mesa_nombres(db, [obj])
    return obj


def agregar_producto(db: Session, orden_id: int, producto_id: int, cantidad: float = 1) -> Orden:
    orden = obtener_orden(db, orden_id)
    if orden is None or orden.estado != "abierto":
        raise ValueError("Orden no disponible")
    producto = db.query(Producto).get(producto_id)
    if producto is None:
        raise ValueError("Producto no existe")
    cantidad = Decimal(str(cantidad))
    importe = producto.precio * cantidad
    # Acumula el mismo producto en una sola línea mientras aún no se haya
    # enviado a cocina/barra. Una línea ya enviada se conserva separada para
    # no volver a imprimir la cantidad anterior en la siguiente comanda.
    existente = (
        db.query(OrdenDetalle)
        .filter(
            OrdenDetalle.orden_id == orden.id,
            OrdenDetalle.producto_id == producto.id,
            OrdenDetalle.enviado_comanda == False,
        )
        .order_by(OrdenDetalle.id)
        .first()
    )
    if existente is not None:
        existente.cantidad = (existente.cantidad or 0) + cantidad
        existente.importe = (existente.importe or 0) + importe
    else:
        db.add(OrdenDetalle(
            orden_id=orden.id,
            producto_id=producto.id,
            cantidad=cantidad,
            precio=producto.precio,
            importe=importe,
        ))
    _recalcular(db, orden)
    db.commit()
    db.refresh(orden)
    return orden


def _recalcular(db: Session, orden: Orden) -> None:
    db.flush()
    # Suma en SQL: evita cargar todas las líneas del detalle a memoria
    # (las cuentas gigantes heredadas pueden tener decenas de miles de líneas).
    subtotal = Decimal(
        db.query(func.coalesce(func.sum(OrdenDetalle.importe), 0))
        .filter(OrdenDetalle.orden_id == orden.id)
        .scalar()
    )
    orden.subtotal = subtotal - (orden.descuento or 0)
    orden.iva = orden.subtotal * Decimal("0.16")
    orden.total = orden.subtotal + orden.iva + (orden.propina or 0)


def quitar_producto(db: Session, orden_id: int, detalle_id: int) -> Orden:
    orden = obtener_orden(db, orden_id)
    if orden is None or orden.estado != "abierto":
        raise ValueError("Orden no disponible")
    det = (db.query(OrdenDetalle)
           .filter(OrdenDetalle.id == detalle_id, OrdenDetalle.orden_id == orden_id)
           .first())
    if det is None:
        raise ValueError("Producto no encontrado en la cuenta")
    db.delete(det)
    _recalcular(db, orden)
    db.commit()
    db.refresh(orden)
    return orden


def combinar_cuentas(db: Session, destino_id: int, origen_id: int) -> Orden:
    """Une todos los productos de la cuenta origen en la cuenta destino
    (ambas abiertas y de la misma mesa). La cuenta origen queda cancelada."""
    origen = obtener_orden(db, origen_id)
    destino = obtener_orden(db, destino_id)
    if origen is None or destino is None:
        raise ValueError("Cuenta no encontrada")
    if origen.estado != "abierto" or destino.estado != "abierto":
        raise ValueError("Solo se pueden combinar cuentas abiertas")
    if origen.id == destino.id:
        raise ValueError("Elige dos cuentas distintas para combinar")
    if origen.mesa_id != destino.mesa_id:
        raise ValueError("Las cuentas deben pertenecer a la misma mesa")
    for det in (
        db.query(OrdenDetalle).filter(OrdenDetalle.orden_id == origen_id).all()
    ):
        det.orden_id = destino_id
    destino.descuento = destino.descuento or Decimal("0")
    destino.propina = destino.propina or Decimal("0")
    _recalcular(db, destino)
    origen.descuento = Decimal("0")
    origen.propina = Decimal("0")
    origen.estado = "cancelada"
    origen.motivo_cancelacion = f"Cuenta combinada con la cuenta #{destino.folio}"
    origen.cerrado_en = func.now()
    _recalcular(db, origen)
    db.commit()
    db.refresh(destino)
    _rellenar_mesa_nombres(db, [destino])
    return destino


def mover_detalle(db: Session, origen_id: int, detalle_id: int,
                  destino_id: int) -> Orden:
    """Pasa un producto concreto de una cuenta a otra abierta (misma mesa)."""
    origen = obtener_orden(db, origen_id)
    destino = obtener_orden(db, destino_id)
    if origen is None or destino is None:
        raise ValueError("Cuenta no encontrada")
    if origen.estado != "abierto" or destino.estado != "abierto":
        raise ValueError("Solo se pueden mover productos entre cuentas abiertas")
    if origen.id == destino.id:
        raise ValueError("Elige una cuenta distinta para pasar el producto")
    if origen.mesa_id != destino.mesa_id:
        raise ValueError("Las cuentas deben pertenecer a la misma mesa")
    det = (
        db.query(OrdenDetalle)
        .filter(OrdenDetalle.id == detalle_id, OrdenDetalle.orden_id == origen_id)
        .first()
    )
    if det is None:
        raise ValueError("Producto no encontrado en la cuenta")
    det.orden_id = destino_id
    _recalcular(db, origen)
    _recalcular(db, destino)
    db.commit()
    db.refresh(destino)
    _rellenar_mesa_nombres(db, [destino])
    return destino


def ajustar_orden(db: Session, orden_id: int, data: AjustarOrden) -> Orden:
    orden = obtener_orden(db, orden_id)
    if orden is None or orden.estado != "abierto":
        raise ValueError("Orden no disponible")
    bruto = Decimal(
        db.query(func.coalesce(func.sum(OrdenDetalle.importe), 0))
        .filter(OrdenDetalle.orden_id == orden.id)
        .scalar()
    )
    if data.descuento is not None:
        if data.descuento > 0:
            if data.descuento_tipo == "pct":
                orden.descuento = (bruto * data.descuento / Decimal("100")).quantize(Decimal("0.01"))
            else:
                orden.descuento = min(data.descuento, bruto).quantize(Decimal("0.01"))
        else:
            orden.descuento = Decimal("0")
    if data.propina is not None:
        if data.propina > 0:
            base = bruto - orden.descuento
            if data.propina_tipo == "pct":
                orden.propina = (base * data.propina / Decimal("100")).quantize(Decimal("0.01"))
            else:
                orden.propina = Decimal(data.propina).quantize(Decimal("0.01"))
        else:
            orden.propina = Decimal("0")
    _recalcular(db, orden)
    db.commit()
    db.refresh(orden)
    return orden


def cancelar_orden(db: Session, orden_id: int, motivo: str) -> Orden:
    """Cancela una cuenta abierta o ya cobrada (cerrada). Si estaba cerrada,
    elimina sus pagos para que no cuente en el cierre del día."""
    orden = obtener_orden(db, orden_id)
    if orden is None or orden.estado not in ("abierto", "cerrado"):
        raise ValueError("Orden no disponible para cancelar")
    motivo = (motivo or "").strip()
    if not motivo:
        raise ValueError("Debes indicar el motivo de la cancelación")
    if orden.estado == "cerrado":
        for p in list(orden.pagos or []):
            db.delete(p)
    for detalle in orden.detalle:
        if detalle.inventario_descontado and not detalle.inventario_reintegrado:
            inventario_crud.reintegrar_receta(
                db, detalle.producto_id, detalle.cantidad,
                f"Cancelación cuenta #{orden.folio}",
            )
            detalle.inventario_reintegrado = True
    orden.estado = "cancelada"
    orden.motivo_cancelacion = motivo[:500]
    orden.cerrado_en = func.now()
    db.commit()
    db.refresh(orden)
    return orden


def reabrir_orden(db: Session, orden_id: int) -> Orden:
    """Reabre una cuenta ya pagada (cerrada) para corregirla. Quita los pagos
    hechos y la deja otra vez en 'abierto' para editar y volver a cobrar."""
    orden = obtener_orden(db, orden_id)
    if orden is None or orden.estado != "cerrado":
        raise ValueError("La cuenta no está cerrada o no existe")
    for p in list(orden.pagos or []):
        db.delete(p)
    orden.estado = "abierto"
    orden.cerrado_en = None
    # Al reabrir se libera el folio del tiquete: al volver a cobrar la cuenta
    # se emitirá uno nuevo.
    orden.tiquete_folio = None
    db.commit()
    db.refresh(orden)
    return orden


def cerrar_orden(db: Session, orden_id: int, data: OrdenCerrar) -> Orden:
    orden = obtener_orden(db, orden_id)
    if orden is None or orden.estado != "abierto":
        raise ValueError("Orden no disponible para cierre")
    if data.descuento is not None:
        orden.descuento = data.descuento
    if data.propina is not None:
        orden.propina = data.propina
    _recalcular(db, orden)

    pagos = None
    if data.pagos:
        pagos = data.pagos
    elif data.forma_pago_id is not None:
        pagos = [PagoItem(forma_pago_id=data.forma_pago_id, monto=data.monto or Decimal("0"))]
    if pagos:
        if any((p.monto or Decimal("0")) <= 0 for p in pagos):
            raise ValueError("El monto de cada pago debe ser mayor a 0")
        cubierto = sum((Decimal(str(p.monto or 0)) for p in pagos), Decimal("0"))
        if cubierto + Decimal("0.005") < (orden.total or Decimal("0")):
            raise ValueError(f"Falta por cubrir: ${(orden.total - cubierto):.2f}")
        for p in pagos:
            db.add(OrdenPago(
                orden_id=orden.id,
                forma_pago_id=p.forma_pago_id,
                monto=p.monto,
            ))
    elif (orden.total or Decimal("0")) > 0:
        raise ValueError("Agrega al menos un pago")

    orden.estado = "cerrado"
    orden.cerrado_en = func.now()
    # Folio del tiquete: se asigna una sola vez al cobrar la cuenta y se
    # conserva en reimpresiones. Comparte serie con las facturas (CFDI).
    if not orden.tiquete_folio:
        from app.routers.facturacion import _siguiente_folio

        # commit=False: el contador se guarda junto con el cierre en el commit
        # final, para no consumir un folio si el cobro falla.
        orden.tiquete_folio = _siguiente_folio(db, commit=False)
    db.commit()
    db.refresh(orden)
    return orden


def enviar_comanda(db: Session, orden_id: int) -> list[Comanda]:
    """Crea la comanda(s) con los ítems del orden aún no enviados,
    repartiendo cada producto según el destino de su categoría."""
    orden = obtener_orden(db, orden_id)
    if orden is None or orden.estado != "abierto":
        raise ValueError("Orden no disponible")

    pendientes = [d for d in orden.detalle if not d.enviado_comanda]
    if not pendientes:
        raise ValueError("No hay ítems pendientes por enviar a comanda")

    # destino por producto desde su categoría
    por_destino: dict[str, list[OrdenDetalle]] = {}
    for det in pendientes:
        destino = det.producto.categoria.destino if det.producto and det.producto.categoria else "cocina"
        por_destino.setdefault(destino, []).append(det)

    creadas: list[Comanda] = []
    indice = _siguiente_folio_comanda(db)
    unico = len(por_destino) == 1
    for n, (destino, items) in enumerate(por_destino.items()):
        folio = f"C-{indice:04d}" if unico else f"C-{indice:04d}-{n + 1}"
        comanda = Comanda(
            folio=folio,
            orden_id=orden.id,
            mesa_id=orden.mesa_id,
            destino=destino,
            estado="pendiente",
        )
        db.add(comanda)
        db.flush()
        for det in items:
            db.add(ComandaDetalle(
                comanda_id=comanda.id,
                producto_id=det.producto_id,
                cantidad=det.cantidad,
            ))
            inventario_crud.descontar_receta(
                db, det.producto_id, det.cantidad,
                f"Comanda {folio} / cuenta #{orden.folio}",
            )
            det.enviado_comanda = True
            det.inventario_descontado = True
        creadas.append(comanda)

    db.commit()
    for c in creadas:
        db.refresh(c)
    return _rellenar_nombres(db, creadas)


def _rellenar_nombres(db, comandas):
    ids = {c.mesa_id for c in comandas if c.mesa_id is not None}
    mapa = dict(db.query(Mesa.id, Mesa.nombre).filter(Mesa.id.in_(ids)).all()) if ids else {}
    for c in comandas:
        c.mesa_nombre = mapa.get(c.mesa_id)
    return comandas
