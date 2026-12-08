import { useState, useEffect, useRef } from 'react'
import { api } from '../api.js'
import { datosRecibo, htmlRecibo, imprimirRecibo } from '../components/Recibo.jsx'
import { imprimirComanda } from '../components/ComandaRecibo.jsx'
import SelectorProductos from '../components/SelectorProductos.jsx'
import { useAuth } from '../auth.jsx'

export default function Venta() {
  const { sesion, esAdmin } = useAuth()
  const puedeCancelar = esAdmin || sesion?.rol === 'contadora'
  const [ordenes, setOrdenes] = useState([])
  const [productos, setProductos] = useState([])
  const [formas, setFormas] = useState([])
  const [mesas, setMesas] = useState([])
  const [config, setConfig] = useState({ tiquete: {}, impresora: {}, facturacion: {} })
  const [sel, setSel] = useState(null) // id de la cuenta activa
  const [detalle, setDetalle] = useState(null) // cuenta cargada con detalle
  const [pagos, setPagos] = useState([{ forma_pago_id: '', monto: '' }])
  const [ajuste, setAjuste] = useState({ desc_tipo: 'valor', desc_val: '', prop_tipo: 'valor', prop_val: '' })
  const [aviso, setAviso] = useState('')
  const [agregarAbierto, setAgregarAbierto] = useState(false)
  const [nuevaMesaId, setNuevaMesaId] = useState('')
  const [recibo, setRecibo] = useState(null)
  const [cerradas, setCerradas] = useState([])
  const [verCerradas, setVerCerradas] = useState(false)
  const [enviandoComanda, setEnviandoComanda] = useState(false)
  const [cancelarMotivo, setCancelarMotivo] = useState('')
  const [cancelarCuentaId, setCancelarCuentaId] = useState(null)
  const [cancelarCerradaId, setCancelarCerradaId] = useState(null)
  const cancelarInputRef = useRef(null)

  const cargar = async () => {
    const segura = (p) => fetch(p).then((r) => (r.ok ? r.json() : null)).catch(() => null)
    const [c, p, f, m, cfg] = await Promise.all([
      segura(api('/api/ordenes?estado=abierto')),
      segura(api('/api/productos')),
      segura(api('/api/formas-pago')),
      segura(api('/api/mesas')),
      segura(api('/api/configuracion')),
    ])
    if (c) setOrdenes(c)
    if (p) setProductos(p)
    if (f) setFormas(f)
    if (m) setMesas(m.filter((x) => x.activo))
    if (cfg) setConfig({ tiquete: cfg.tiquete || {}, impresora: cfg.impresora || {}, facturacion: cfg.facturacion || {} })
  }

  const cargarCerradas = async () => {
    const hoy = new Date()
    const desde = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).toISOString()
    const hasta = hoy.toISOString()
    const r = await fetch(api(`/api/ordenes?estado=cerrado&desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta)}`))
    if (r.ok) setCerradas(await r.json())
  }

  const editarCerrada = async (id, folio) => {
    if (!window.confirm(`¿Reabrir la cuenta #${folio} para editarla?\nSe quitarán los pagos y quedará como cuenta abierta para modificar y volver a cobrar.`)) return
    const r = await fetch(api(`/api/ordenes/${id}/reabrir`), { method: 'POST' })
    if (r.ok) {
      nonEsperar(`Cuenta #${folio} reabierta para editar`)
      setVerCerradas(false)
      await cargar()
      seleccionar(id)
    } else { const e = await r.json().catch(() => ({})); nonEsperar(e.detail || 'No se pudo reabrir la cuenta') }
  }

  // Reimprime el comprobante de una cuenta cerrada. No vuelve a cobrar ni
  // consume folio: usa el tiquete_folio guardado al cerrar la cuenta.
  const reimprimirCerrada = async (c) => {
    const r = await fetch(api(`/api/ordenes/${c.id}`))
    if (!r.ok) { nonEsperar('No se pudo cargar la cuenta para reimprimir'); return }
    const orden = await r.json()
    const pagos = orden.pagos || []
    const desc = pagos.map((p) => `${p.forma_pago?.nombre || 'Pago'}: $${(Number(p.monto) || 0).toFixed(2)}`).join(' + ')
    const recibido = pagos.reduce((s, p) => s + (Number(p.monto) || 0), 0)
    const d = datosRecibo(orden, {
      tipo: 'cobro',
      mesa: orden.mesa_nombre || c.mesa_nombre || 'Mostrador',
      tiquete: config.tiquete,
      facturacion: config.facturacion,
      formaPago: desc || null,
      recibido: recibido || null,
      cambio: Math.max(0, recibido - (Number(orden.total) || 0)),
    })
    const imprimio = await imprimirRecibo(d, config.impresora.recibos || null)
    setRecibo({ datos: d, imprimio })
  }

  const cancelarCerrada = async (c) => {
    setCancelarMotivo('')
    setCancelarCuentaId(c.id)
    setCancelarCerradaId(c.id)
  }

  useEffect(() => { cargar() }, [])
  useEffect(() => {
    if (!cancelarCuentaId) return undefined
    const foco = setTimeout(() => cancelarInputRef.current?.focus(), 180)
    return () => clearTimeout(foco)
  }, [cancelarCuentaId])

  const nonEsperar = (msg) => { setAviso(msg); setTimeout(() => setAviso(''), 4000) }

  const resetPagos = () => setPagos([{ forma_pago_id: (formas[0]?.id || 1).toString(), monto: '' }])

  const abiertas = ordenes.filter((c) => c.estado === 'abierto')
  const ordenActiva = detalle || abiertas.find((c) => c.id === sel) || null

  const seleccionar = async (id) => {
    const r = await fetch(api(`/api/ordenes/${id}`))
    if (!r.ok) return
    const full = await r.json()
    setSel(full.id)
    setDetalle(full)
    setAjuste({
      desc_tipo: 'valor', desc_val: Number(full.descuento) > 0 ? String(Number(full.descuento)) : '',
      prop_tipo: 'valor', prop_val: Number(full.propina) > 0 ? String(Number(full.propina)) : '',
    })
    resetPagos()
  }

  const abrirCuenta = async () => {
    if (!nuevaMesaId) { nonEsperar('Elige una mesa para abrir la cuenta'); return }
    const r = await fetch(api('/api/ordenes'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mesa_id: Number(nuevaMesaId), items: [], force_new: true }),
    })
    if (!r.ok) { const e = await r.json().catch(() => ({})); nonEsperar(e.detail || 'No se pudo abrir la cuenta'); return }
    const nueva = await r.json()
    setNuevaMesaId('')
    await cargar()
    seleccionar(nueva.id)
  }

  const agregarProducto = async (pid) => {
    if (!ordenActiva) return
    const r = await fetch(api(`/api/ordenes/${ordenActiva.id}/agregar?producto_id=${pid}&cantidad=1`), { method: 'POST' })
    if (r.ok) { await cargar(); seleccionar(ordenActiva.id) }
    else nonEsperar('No se pudo agregar el producto')
  }

  const enviarComanda = async () => {
    if (!ordenActiva) return
    if (enviandoComanda) return
    setEnviandoComanda(true)
    try {
      const r = await fetch(api(`/api/ordenes/${ordenActiva.id}/enviar-comanda`), { method: 'POST' })
      if (!r.ok) {
        const e = await r.json().catch(() => ({}))
        nonEsperar(e.detail || `No se pudo enviar la comanda (HTTP ${r.status})`)
        return
      }
      const creadas = await r.json()
      const resultados = await Promise.all(creadas.map(async (comanda) => {
        const impresora = comanda.destino === 'bar'
          ? config.impresora?.barra
          : config.impresora?.cocina
        const salida = await imprimirComanda(comanda, impresora)
        if (salida?.ok) {
          const estado = await fetch(api(`/api/comandas/${comanda.id}/estado?estado=enviado`), { method: 'POST' })
          if (!estado.ok) return { destino: comanda.destino, ok: false, error: 'No se actualizó el estado' }
        }
        return { destino: comanda.destino, ok: !!salida?.ok, error: salida?.error }
      }))
      const fallidas = resultados.filter((x) => !x.ok)
      nonEsperar(fallidas.length
        ? `Comanda guardada, pero no se imprimió en: ${fallidas.map((x) => `${x.destino}${x.error ? ` (${x.error})` : ''}`).join(', ')}.`
        : `Comanda impresa en: ${resultados.map((x) => x.destino).join(', ')}`)
      await cargar()
      await seleccionar(ordenActiva.id)
    } catch (e) {
      nonEsperar(`Error al enviar la comanda: ${e.message || e}`)
    } finally {
      setEnviandoComanda(false)
    }
  }

  const quitarProducto = async (detalleId) => {
    if (!ordenActiva) return
    if (!window.confirm('¿Quitar este producto de la cuenta?')) return
    const r = await fetch(api(`/api/ordenes/${ordenActiva.id}/detalle/${detalleId}`), { method: 'DELETE' })
    if (r.ok) { nonEsperar('Producto quitado'); await cargar(); seleccionar(ordenActiva.id) }
    else nonEsperar('No se pudo quitar el producto')
  }

  const aplicarAjustes = async () => {
    if (!ordenActiva) return
    const body = { propina_tipo: ajuste.prop_tipo, descuento_tipo: ajuste.desc_tipo }
    if (ajuste.desc_val !== '' && Number(ajuste.desc_val) >= 0) body.descuento = Number(ajuste.desc_val)
    if (ajuste.prop_val !== '' && Number(ajuste.prop_val) >= 0) body.propina = Number(ajuste.prop_val)
    const r = await fetch(api(`/api/ordenes/${ordenActiva.id}/ajustar`), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    if (r.ok) { nonEsperar('Ajustes aplicados ✅'); await cargar(); seleccionar(ordenActiva.id) }
    else { const e = await r.json().catch(() => ({})); nonEsperar(e.detail || 'No se pudieron aplicar los ajustes') }
  }

  const cancelarCuenta = async () => {
    if (!ordenActiva) return
    setCancelarMotivo('')
    setCancelarCerradaId(null)
    setCancelarCuentaId(ordenActiva.id)
  }

  const confirmarCancelacion = async () => {
    if (!cancelarCuentaId || !cancelarMotivo.trim()) {
      nonEsperar('Escribe el motivo para cancelar la cuenta.')
      return
    }
    const r = await fetch(api(`/api/ordenes/${cancelarCuentaId}/cancelar`), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ motivo: cancelarMotivo.trim() }),
    })
    if (r.ok) {
      nonEsperar(cancelarCerradaId ? 'Cuenta cancelada (fuera del cierre del día) 🗑' : 'Cuenta cancelada 🗑')
      setOrdenes((prev) => prev.map((c) => (c.id === cancelarCuentaId ? { ...c, estado: 'cancelada' } : c)))
      setSel(null); setDetalle(null)
      setCancelarCuentaId(null)
      setCancelarCerradaId(null)
      if (cancelarCerradaId) await cargarCerradas()
      await cargar()
    }
    else { const e = await r.json().catch(() => ({})); nonEsperar(e.detail || 'No se pudo cancelar la cuenta') }
  }

  const quitarAjuste = async (tipo) => {
    // tipo: 'desc' quita el descuento, 'prop' quita la propina
    if (!ordenActiva) return
    const body = tipo === 'desc'
      ? { descuento_tipo: 'valor', descuento: 0 }
      : { propina_tipo: 'valor', propina: 0 }
    const r = await fetch(api(`/api/ordenes/${ordenActiva.id}/ajustar`), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    if (r.ok) { nonEsperar(tipo === 'desc' ? 'Descuento quitado' : 'Propina quitada'); await cargar(); seleccionar(ordenActiva.id) }
    else { const e = await r.json().catch(() => ({})); nonEsperar(e.detail || 'No se pudo quitar el ajuste') }
  }

  const cobrarCuenta = async () => {
    if (!ordenActiva) return
    const total = Number(ordenActiva.total) || 0
    const pagosValidos = pagos
      .filter((p) => p.forma_pago_id && Number(p.monto) > 0)
      .map((p) => ({ forma_pago_id: Number(p.forma_pago_id), monto: Number(p.monto) }))
    if (pagosValidos.length === 0) { nonEsperar('Agrega al menos un pago (forma y monto)'); return }
    const recibido = pagosValidos.reduce((s, p) => s + p.monto, 0)
    if (recibido + 0.005 < total) { nonEsperar(`Falta por cubrir: $${(total - recibido).toFixed(2)}`); return }
    const cambio = recibido > total ? recibido - total : 0
    const r = await fetch(api(`/api/ordenes/${ordenActiva.id}/cerrar`), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pagos: pagosValidos }),
    })
    if (r.ok) {
      const cerrada = await r.json()
      nonEsperar('Cuenta cobrada ✅')
      setOrdenes((prev) => prev.map((c) => (c.id === ordenActiva.id ? { ...c, estado: 'cerrado' } : c)))
      setSel(null); setDetalle(null)
      resetPagos()
      cargar()
      const desc = pagosValidos.map((p) => {
        const f = formas.find((x) => x.id === p.forma_pago_id)
        return `${f?.nombre || 'Pago'}: $${p.monto.toFixed(2)}`
      }).join(' + ')
      const d = datosRecibo(cerrada, {
        tipo: 'cobro',
        mesa: ordenActiva.mesa_nombre || 'Mostrador',
        formaPago: desc,
        recibido,
        cambio,
        tiquete: config.tiquete,
        facturacion: config.facturacion,
      })
      const imprimio = await imprimirRecibo(d, config.impresora.recibos || null)
      setRecibo({ datos: d, imprimio })
    }
    else { const e = await r.json().catch(() => ({})); nonEsperar(e.detail || 'Error al cobrar') }
  }

  return (
    <div>
      <div className="page-head">
        <div><h1>🧾 Venta / POS</h1><p className="sub">Gestiona órdenes abiertas por mesa, agrega productos y cobra (admite pagos divididos).</p></div>
      </div>
      <div className="grid-2">
        <div className="col">
          <div className="card">
            <h3>Cuentas abiertas ({abiertas.length})</h3>
            {abiertas.length === 0 && <p className="mini">No hay cuentas abiertas. Abre una desde el formulario de abajo.</p>}
            <ul className="lista-ops" style={{ marginTop: '0.4rem' }}>
              {abiertas.map((c) => (
                <li key={c.id}
                  onClick={() => seleccionar(c.id)}
                  style={{ cursor: 'pointer', background: sel === c.id ? '#e6f4ff' : undefined, border: sel === c.id ? '1px solid #79b8e8' : undefined, borderRadius: 8, padding: '0.5rem 0.6rem' }}>
                  <strong>#{c.folio} {c.mesa_nombre || 'Mostrador'}</strong>
                  <span><span className="tag rojo">Abierta</span></span>
                  <span className="mini">{c.n_items || 0} ítems</span>
                  <strong>${Number(c.total) || 0}</strong>
                </li>
              ))}
            </ul>
          </div>

          <div className="card">
            <div className="panel-head">
              <h3 style={{ margin: 0 }}>🕛 Cuentas cerradas (hoy)</h3>
              <button className="secondary" style={{ padding: '0.2rem 0.6rem' }}
                onClick={async () => { if (!verCerradas) await cargarCerradas(); setVerCerradas(!verCerradas) }}>
                {verCerradas ? 'Ocultar' : 'Ver'}
              </button>
            </div>
            {!verCerradas && <p className="mini" style={{ marginTop: '0.4rem' }}>Muestra las cuentas ya cobradas hoy para reabrir (editar) o cancelar antes del corte.</p>}
            {verCerradas && (
              <>
                {cerradas.length === 0 && <p className="mini" style={{ marginTop: '0.4rem' }}>No hay cuentas cerradas hoy.</p>}
                <ul className="lista-ops" style={{ marginTop: '0.4rem' }}>
                  {cerradas.map((c) => (
                    <li key={c.id} style={{ padding: '0.5rem 0.6rem', borderRadius: 8, border: '1px solid #e2e6ea', marginBottom: '0.4rem' }}>
                      <strong>#{c.folio} {c.mesa_nombre || 'Mostrador'}</strong>
                      <span className="tag verde">Cerrada</span>
                      <div className="mini">{new Date(c.cerrado_en).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {c.n_items} ítems</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.3rem' }}>
                        <strong style={{ flex: 1 }}>${Number(c.total) || 0}</strong>
                        <button className="secondary" title="Reimprimir con el mismo folio" style={{ padding: '0.2rem 0.5rem' }} onClick={() => reimprimirCerrada(c)}>🧾 Reimprimir</button>
                        <button className="secondary" title="Reabrir y editar" style={{ padding: '0.2rem 0.5rem' }} onClick={() => editarCerrada(c.id, c.folio)}>✏️ Editar</button>
                        {puedeCancelar && <button className="danger" title="Cancelar cuenta" style={{ padding: '0.2rem 0.5rem' }} onClick={() => cancelarCerrada(c)}>🗑 Cancelar</button>}
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div className="card">
            <h3>➕ Abrir nueva cuenta</h3>
            <div className="form-row" style={{ alignItems: 'flex-end' }}>
              <div style={{ flex: 1 }}><label>Mesa</label>
                <select value={nuevaMesaId} onChange={(e) => setNuevaMesaId(e.target.value)} style={{ width: '100%' }}>
                  <option value="">Seleccionar mesa...</option>
                  {mesas.map((m) => (
                    <option key={m.id} value={m.id}>🪑 {m.nombre}</option>
                  ))}
                </select>
              </div>
              <button onClick={abrirCuenta}>Abrir</button>
            </div>
            <p className="mini" style={{ marginTop: '0.4rem' }}>Puedes abrir varias cuentas en la misma mesa (cada comensal).</p>
          </div>
        </div>

        <div className="col">
          {!ordenActiva ? (
            <div className="card">
              <h3>Cuenta seleccionada</h3>
              <p className="mini">Selecciona una cuenta abierta de la lista para verla, agregarle productos y cobrarla.</p>
            </div>
          ) : (
            <>
              <div className="card">
                <div className="panel-head">
                  <h3 style={{ margin: 0 }}>🧾 Productos de la cuenta #{ordenActiva.folio}</h3>
                  {puedeCancelar && <button className="danger" onClick={cancelarCuenta}>🗑 Cancelar cuenta</button>}
                </div>
                <div className="mini" style={{ marginTop: '0.3rem' }}>
                  Mesa: <strong>{ordenActiva.mesa_nombre || 'Mostrador'}</strong> · <span className="tag rojo">Abierta</span>
                </div>
                <ul className="detalle-orden" style={{ marginTop: '0.4rem' }}>
                  {(ordenActiva.detalle || []).map((d) => (
                    <li key={d.id} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      {d.producto?.imagen ? (
                        <img src={d.producto.imagen} alt="" style={{ width: 36, height: 36, borderRadius: 8, objectFit: 'cover' }} />
                      ) : (
                        <span style={{ width: 36, height: 36, borderRadius: 8, background: '#eef0f3', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>🍽️</span>
                      )}
                      <span style={{ flex: 1 }}>{d.producto?.nombre || `#${d.producto_id}`} <small className="mini">x{d.cantidad}</small></span>
                      <span>${d.importe}</span>
                      {!d.enviado_comanda && <span className="tag ambar">por enviar</span>}
                      {d.enviado_comanda && <span className="tag verde">enviado</span>}
                      <button className="danger" title="Quitar producto" style={{ padding: '0.2rem 0.5rem' }} onClick={() => quitarProducto(d.id)}>✖</button>
                    </li>
                  ))}
                  {Number(ordenActiva.descuento) > 0 && (
                    <li style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', background: '#fff7e8' }}>
                      <span style={{ width: 36, height: 36, borderRadius: 8, background: '#fdeecb', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>🏷️</span>
                      <span style={{ flex: 1 }}>Descuento</span>
                      <span>−${ordenActiva.descuento}</span>
                      <button className="danger" title="Quitar descuento" style={{ padding: '0.2rem 0.5rem' }} onClick={() => quitarAjuste('desc')}>✖</button>
                    </li>
                  )}
                  {Number(ordenActiva.propina) > 0 && (
                    <li style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', background: '#eafff0' }}>
                      <span style={{ width: 36, height: 36, borderRadius: 8, background: '#d3f6dd', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>+</span>
                      <span style={{ flex: 1 }}>Propina</span>
                      <span>+${ordenActiva.propina}</span>
                      <button className="danger" title="Quitar propina" style={{ padding: '0.2rem 0.5rem' }} onClick={() => quitarAjuste('prop')}>✖</button>
                    </li>
                  )}
                  {(ordenActiva.detalle || []).length === 0 && Number(ordenActiva.descuento) <= 0 && Number(ordenActiva.propina) <= 0 && <li className="mini">Sin productos aún. Usa «➕ Agregar».</li>}
                </ul>
                <div className="total-box" style={{ marginTop: '0.6rem' }}>
                  Subtotal ${ordenActiva.subtotal}
                  {Number(ordenActiva.descuento) > 0 && <> · Descuento −${ordenActiva.descuento}</>}
                  {Number(ordenActiva.propina) > 0 && <> · Propina +${ordenActiva.propina}</>}
                  · IVA ${ordenActiva.iva}
                  <br /><strong>TOTAL ${Number(ordenActiva.total) || 0}</strong>
                </div>
                <div className="comanda-acciones" style={{ marginTop: '0.7rem' }}>
                  <button onClick={() => setAgregarAbierto(true)}>➕ Agregar</button>
                  <button className="secondary" onClick={() => setRecibo({ datos: datosRecibo(ordenActiva, { mesa: ordenActiva.mesa_nombre || 'Mostrador', tiquete: config.tiquete, facturacion: config.facturacion }), imprimio: null })}>🧾 Presentar recibo</button>
                  <button className="secondary" style={{ marginTop: '0.3rem' }} onClick={enviarComanda} disabled={enviandoComanda || !(ordenActiva.detalle || []).some((d) => !d.enviado_comanda)}>
                    {enviandoComanda ? '⏳ Enviando…' : '🍳 Enviar a cocina'}
                  </button>
                </div>
              </div>

              {/* Ajustes: descuento y propina */}
              <div className="card">
                <h3>💲 Descuento y propina</h3>
                <div className="form-row" style={{ alignItems: 'flex-end' }}>
                  <div>
                    <label>Descuento</label>
                    <div style={{ display: 'flex', gap: '0.3rem' }}>
                      <select value={ajuste.desc_tipo} onChange={(e) => setAjuste({ ...ajuste, desc_tipo: e.target.value })} style={{ width: 70 }}>
                        <option value="valor">$</option>
                        <option value="pct">%</option>
                      </select>
                      <input type="number" step="0.01" min="0" value={ajuste.desc_val} onChange={(e) => setAjuste({ ...ajuste, desc_val: e.target.value })} style={{ width: 90 }} placeholder="0.00" />
                    </div>
                  </div>
                  <div>
                    <label>Propina</label>
                    <div style={{ display: 'flex', gap: '0.3rem' }}>
                      <select value={ajuste.prop_tipo} onChange={(e) => setAjuste({ ...ajuste, prop_tipo: e.target.value })} style={{ width: 70 }}>
                        <option value="valor">$</option>
                        <option value="pct">%</option>
                      </select>
                      <input type="number" step="0.01" min="0" value={ajuste.prop_val} onChange={(e) => setAjuste({ ...ajuste, prop_val: e.target.value })} style={{ width: 90 }} placeholder="0.00" />
                    </div>
                    <div className="propina-rapida">
                      {[10, 15, 20].map((porcentaje) => (
                        <button
                          key={porcentaje}
                          type="button"
                          className="secondary"
                          onClick={() => setAjuste({ ...ajuste, prop_tipo: 'pct', prop_val: String(porcentaje) })}
                        >
                          {porcentaje}%
                        </button>
                      ))}
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => setAjuste({ ...ajuste, prop_tipo: 'valor', prop_val: '' })}
                      >
                        Otro
                      </button>
                    </div>
                  </div>
                  <button onClick={aplicarAjustes}>✓ Aplicar</button>
                </div>
              </div>

              {/* Cobrar */}
              <div className="card">
                <div className="panel-head">
                  <h3 style={{ margin: 0 }}>💵 Cobrar</h3>
                  <span className="mini">Admite pagos divididos</span>
                </div>
                {pagos.map((p, i) => (
                  <div key={i} className="form-row" style={{ alignItems: 'flex-end' }}>
                    <div style={{ flex: 1 }}><label>Forma {pagos.length > 1 ? `${i + 1}` : 'de pago'}</label>
                      <select value={p.forma_pago_id} onChange={(e) => setPagos((prev) => prev.map((x, j) => (j === i ? { ...x, forma_pago_id: e.target.value } : x)))} style={{ width: '100%' }}>
                        <option value="">Seleccionar...</option>
                        {formas.map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}
                      </select>
                    </div>
                    <div><label>Monto</label><input type="number" step="0.01" min="0" value={p.monto} onChange={(e) => setPagos((prev) => prev.map((x, j) => (j === i ? { ...x, monto: e.target.value } : x)))} style={{ width: 120 }} placeholder="0.00" /></div>
                    {pagos.length > 1 && (
                      <button className="secondary" title="Quitar pago" style={{ padding: '0.2rem 0.6rem' }} onClick={() => setPagos((prev) => prev.filter((_, j) => j !== i))}>✖</button>
                    )}
                  </div>
                ))}
                <button className="secondary" style={{ marginTop: '0.4rem' }} onClick={() => setPagos((prev) => [...prev, { forma_pago_id: (formas[0]?.id || 1).toString(), monto: '' }])}>➕ Agregar pago</button>
                {(() => {
                  const totalC = Number(ordenActiva.total) || 0
                  const recibidoC = pagos.reduce((s, p) => s + (Number(p.monto) || 0), 0)
                  const restanteC = totalC - recibidoC
                  const cambioC = recibidoC > totalC ? recibidoC - totalC : 0
                  return (
                    <div className="mini" style={{ marginTop: '0.4rem', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                      <span>Total: <strong>${totalC.toFixed(2)}</strong></span>
                      <span>Pagado: <strong>${recibidoC.toFixed(2)}</strong></span>
                      <span>{restanteC > 0.005
                        ? <span style={{ color: '#d64545', fontWeight: 700 }}>Falta: ${restanteC.toFixed(2)}</span>
                        : (cambioC > 0
                          ? <span style={{ color: '#1f9d55', fontWeight: 700 }}>Cambio: $${cambioC.toFixed(2)}</span>
                          : <span>Cambio: $0.00</span>)}
                      </span>
                    </div>
                  )
                })()}
                <button onClick={cobrarCuenta}>💵 Cobrar ${Number(ordenActiva.total) || 0}</button>
              </div>
            </>
          )}
        </div>
      </div>

      {aviso && <div className="alerta">{aviso}</div>}

      {/* --- MODAL AGREGAR PRODUCTOS (táctil por categorías) --- */}
      <SelectorProductos
        abierto={agregarAbierto}
        productos={productos}
        onAgregar={(pid) => agregarProducto(pid)}
        onCerrar={() => setAgregarAbierto(false)}
      />

      {/* --- MODAL RECIBO / PREVIA IMPRESIÓN --- */}
      {recibo && (
        <div className="modal-overlay" onClick={() => setRecibo(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ width: 420 }}>
            <div className="panel-head">
              <h3 style={{ margin: 0 }}>🧾 {recibo.datos.tipo === 'cobro' ? 'Comprobante de pago' : 'Pre-orden'} #{recibo.datos.folio}</h3>
              <button className="secondary" style={{ padding: '0.2rem 0.6rem' }} onClick={() => setRecibo(null)}>✕</button>
            </div>
            <div
              className="recibo-preview"
              style={{ background: '#fff', border: '1px solid #ddd', borderRadius: 8, maxHeight: '60vh', overflow: 'auto', padding: 12 }}
              dangerouslySetInnerHTML={{ __html: htmlRecibo(recibo.datos) }}
            />
            <div className="modal-acciones" style={{ justifyContent: 'space-between', marginTop: '0.7rem' }}>
              <span className="mini">{recibo.imprimio ? '📤 Se envió a la impresora' : recibo.imprimio === false ? '⚠ No se pudo imprimir automáticamente' : ''}</span>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button className="secondary" onClick={() => setRecibo(null)}>Cerrar</button>
                <button onClick={async () => { setRecibo({ ...recibo, imprimio: await imprimirRecibo(recibo.datos, config.impresora.recibos || null) }) }}>🖨️ Imprimir</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {cancelarCuentaId && (
        <div className="modal-overlay" onClick={() => setCancelarCuentaId(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>🗑️ Cancelar cuenta</h3>
            <p className="mini">Indica el motivo. Quedará guardado en el historial.</p>
            <label>Motivo obligatorio</label>
            <textarea
              ref={cancelarInputRef}
              tabIndex={0}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => { e.stopPropagation(); e.currentTarget.focus() }}
              value={cancelarMotivo}
              onChange={(e) => setCancelarMotivo(e.target.value)}
              placeholder="Ej. Cuenta abierta por error"
              rows={3}
            />
            <div className="modal-acciones">
              <button className="secondary" onClick={() => setCancelarCuentaId(null)}>No cancelar</button>
              <button className="danger" onClick={confirmarCancelacion}>Cancelar cuenta</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
