import { useState, useEffect, useRef, Fragment } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'

const isoDia = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const exportarCorteCSV = (c) => {
  const t = c.turno
  const filas = [
    ['Caso', 'Valor'],
    ['Fondo inicial', monto(t.fondo_inicial)],
    ['Ventas', monto(t.ventas)],
    ['Egresos', monto(t.egresos)],
    ['Esperado', monto(t.esperado)],
    ['Retiro', monto(t.retiro)],
    ['Diferencia', monto(t.diferencia)],
  ]
  ;(c.ventas_por_forma || []).forEach((x) => filas.push(['Venta ' + x.forma, monto(x.monto)]))
  const csv = filas.map((r) => r.join(';')).join(String.fromCharCode(10))
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv' })
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'corte_turno.csv'; a.click(); URL.revokeObjectURL(a.href)
}

const monto = (n) => (Number(n) || 0).toLocaleString('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2 })
const fmt = (d) => { const s = new Date(d); return isNaN(s) ? '—' : s.toLocaleString('es-MX', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) }
const textoCorte = (c) => {
  const t = c?.turno || {}
  const lineas = [
    '              *** ORDENARTE ***',
    '              CORTE DE CAJA',
    '-----------------------------------------------',
    `TURNO: #${t.id || '—'}`,
    `OPERADOR: ${t.usuario_nombre || '—'}`,
    `INICIO: ${fmt(t.inicio)}`,
    `CIERRE: ${fmt(t.fin)}`,
    '-----------------------------------------------',
    `FONDO INICIAL: ${monto(t.fondo_inicial)}`,
    `VENTAS:         ${monto(t.ventas)}`,
    `EGRESOS:        ${monto(t.egresos)}`,
    `ESPERADO:       ${monto(t.esperado)}`,
    `RETIRO:         ${monto(t.retiro)}`,
    `DIFERENCIA:     ${monto(t.diferencia)}`,
  ]
  ;(c?.ventas_por_forma || []).forEach((x) => lineas.push(`${x.forma}: ${monto(x.monto)}`))
  lineas.push('-----------------------------------------------', '          FIN DEL CORTE', '', '')
  return lineas.join('\n')
}

export default function Caja() {
  const [historial, setHistorial] = useState([])
  const [activo, setActivo] = useState(null)
  const [fondo, setFondo] = useState('')
  const [errAbrir, setErrAbrir] = useState('')
  const [modalGasto, setModalGasto] = useState(false)
  const [formGasto, setFormGasto] = useState({ concepto: '', categoria: 'Otros', monto: '', metodo: 'Efectivo', comentario: '' })
  const [modalCierre, setModalCierre] = useState(false)
  const [cierre, setCierre] = useState(null) // resultado del cierre
  const [retiro, setRetiro] = useState('')
  const [notas, setNotas] = useState('')
  const [aviso, setAviso] = useState('')
  const [filtro, setFiltro] = useState({ desde: '', hasta: '' })
  const filtroRef = useRef({ desde: '', hasta: '' })
  const [ventasTurno, setVentasTurno] = useState({}) // turno_id -> lista de cuentas pagadas
  const [canceladas, setCanceladas] = useState([])
  const [config, setConfig] = useState({ impresora: {} })
  const { esAdmin, sesion } = useAuth()

  const avisar = (m) => { setAviso(m); setTimeout(() => setAviso(''), 4000) }

  const cargar = async () => {
    try {
      const q = new URLSearchParams()
      if (filtroRef.current.desde) q.set('desde', filtroRef.current.desde)
      if (filtroRef.current.hasta) q.set('hasta', filtroRef.current.hasta)
      const qs = q.toString()
      const qCanceladas = new URLSearchParams({ estado: 'cancelada' })
      if (filtroRef.current.desde) qCanceladas.set('desde', `${filtroRef.current.desde}T00:00:00`)
      if (filtroRef.current.hasta) qCanceladas.set('hasta', `${filtroRef.current.hasta}T23:59:59`)
      const [h, a, c, cfg] = await Promise.all([
        fetch(api(`/api/turnos${qs ? `?${qs}` : ''}`))
          .then((r) => (r.ok ? r.json() : []))
          // Un 401 devuelve {detail}, no una lista: nunca lo pongas en el estado.
          .then((x) => (Array.isArray(x) ? x : [])),
        fetch(api('/api/turnos/activo')).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(api(`/api/ordenes?${qCanceladas.toString()}`))
          .then((r) => (r.ok ? r.json() : []))
          .then((x) => (Array.isArray(x) ? x : [])),
        fetch(api('/api/configuracion')).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ])
      setHistorial(h)
      setActivo(a && typeof a === 'object' && a.id ? a : null)
      setCanceladas(c)
      if (cfg) setConfig({ impresora: cfg.impresora || {} })
    } catch { /* sin red */ }
  }

  const aplicarFiltro = (desde, hasta) => {
    filtroRef.current = { desde, hasta }
    setFiltro({ desde, hasta })
    cargar()
  }

  const limpiarFiltro = () => aplicarFiltro('', '')

  const toggleVentas = async (t) => {
    if (ventasTurno[t.id]) {
      setVentasTurno((p) => { const n = { ...p }; delete n[t.id]; return n })
      return
    }
    try {
      const r = await fetch(api(`/api/turnos/${t.id}/ventas`))
      if (!r.ok) return avisar('No se pudieron cargar las cuentas del turno')
      const lista = await r.json()
      setVentasTurno((p) => ({ ...p, [t.id]: Array.isArray(lista) ? lista : [] }))
    } catch {
      avisar('Sin conexión con el servidor.')
    }
  }

  const reabrirCuenta = async (v) => {
    const mesa = v.mesa_nombre || 'Mostrador'
    if (!window.confirm(`¿Reabrir la cuenta #${v.folio} (${mesa}) por un error?\nSe eliminarán sus pagos y quedará abierta para editarla y volver a cobrarla.`)) return
    try {
      const r = await fetch(api(`/api/ordenes/${v.id}/reabrir`), { method: 'POST' })
      if (r.ok) {
        avisar(`Cuenta #${v.folio} reabierta ✅ — edítala en Mapa de mesas o Venta/POS`)
        setVentasTurno({})
        cargar()
      } else {
        const e = await r.json().catch(() => ({}))
        avisar(e.detail || 'No se pudo reabrir la cuenta')
      }
    } catch {
      avisar('Sin conexión con el servidor.')
    }
  }

  const filtroHoy = () => {
    const hoy = new Date()
    aplicarFiltro(isoDia(hoy), isoDia(hoy))
  }

  const filtroSemana = () => {
    const h = new Date()
    const d = new Date(); d.setDate(d.getDate() - 6)
    aplicarFiltro(isoDia(d), isoDia(h))
  }

  useEffect(() => { cargar() }, [])

  // Refresco en vivo mientras hay turno abierto
  useEffect(() => {
    if (!activo) return
    const t = setInterval(() => {
      fetch(api('/api/turnos/activo')).then((r) => (r.ok ? r.json() : null)).catch(() => null).then(setActivo)
    }, 15000)
    return () => clearInterval(t)
  }, [activo?.id, activo?.estado])

  const abrir = async (e) => {
    e.preventDefault()
    const fondo_inicial = Number(fondo) || 0
    try {
      const r = await fetch(api('/api/turnos'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        // El turno debe quedar a nombre de quien abre la sesión, no de 'admin'.
        body: JSON.stringify({ usuario: sesion?.usuario, fondo_inicial }),
      })
      const d = await r.json().catch(() => null)
      if (r.ok) { setFondo(''); setErrAbrir(''); avisar(`Turno abierto con ingreso de ${monto(fondo_inicial)} ✅`); cargar() }
      else setErrAbrir(d?.detail || `No se pudo abrir el turno (HTTP ${r.status})`)
    } catch {
      setErrAbrir('Sin conexión con el servidor: revisa que el backend esté encendido.')
    }
  }

  const guardarGasto = async () => {
    if (!formGasto.concepto.trim() || !formGasto.monto) return avisar('Concepto y monto son obligatorios')
    try {
    const r = await fetch(api('/api/gastos'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...formGasto, monto: Number(formGasto.monto) }),
    })
    const d = await r.json().catch(() => null)
    if (r.ok) { avisar(`Salida de dinero registrada: ${monto(Number(formGasto.monto))} 💸`); setModalGasto(false); setFormGasto({ concepto: '', categoria: 'Otros', monto: '', metodo: 'Efectivo', comentario: '' }); cargar() }
    else avisar(d?.detail || 'No se pudo registrar la salida')
    } catch {
      avisar('Sin conexión con el servidor: revisa que el backend esté encendido.')
    }
  }

  const cerrarTurno = async (e) => {
    e.preventDefault()
    if (!activo) return
    const r = await fetch(api(`/api/turnos/${activo.id}/cerrar`), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ retiro: Number(retiro) || 0, notas }),
    })
    const d = await r.json().catch(() => null)
    if (r.ok) {
      let impreso = false
      if (window.ordenartePrint && d) {
        const salida = await window.ordenartePrint(textoCorte(d), '', config.impresora?.recibos || null)
        impreso = !!salida?.ok
      }
      setCierre({ ...d, impreso })
      setModalCierre(false)
      cargar()
    }
    else avisar(d?.detail || 'No se pudo cerrar el turno')
  }

  const reimprimirCorte = async (turno) => {
    const salida = window.ordenartePrint
      ? await window.ordenartePrint(textoCorte({ turno }), '', config.impresora?.recibos || null)
      : { ok: false }
    avisar(salida?.ok ? `Corte #${turno.id} reimpreso en Caja ✅` : 'No se pudo imprimir el corte')
  }

  const esperado = activo?.esperado ?? null

  return (
    <div>
      <div className="page-head">
        <div><h1>💵 Caja</h1><p className="sub">Apertura de turno con ingreso de dinero, salidas (egresos) y cierre con retiro del efectivo.</p></div>
      </div>

      {aviso && <div className="alerta">{aviso}</div>}

      {/* --- Turno actual / apertura --- */}
      {!activo ? (
        <div className="card">
          <h3>📌 Apertura de turno</h3>
          {errAbrir && <div className="alerta">{errAbrir}</div>}
          <form onSubmit={abrir} className="form-row" style={{ alignItems: 'flex-end', marginTop: '0.5rem' }}>
            <div><label>Ingreso inicial (fondo de caja)</label>
              <input type="number" step="0.01" min="0" value={fondo} onChange={(e) => { setFondo(e.target.value); setErrAbrir('') }} placeholder="0.00" autoFocus /></div>
            <button type="submit">💵 Abrir turno con {monto(Number(fondo) || 0)}</button>
          </form>
          <p className="mini" style={{ marginTop: '0.5rem' }}>Registra el dinero que entra a la caja al comenzar el turno.</p>
          {historial.length === 0 && <p className="mini">Sin turnos registrados aún.</p>}
        </div>
      ) : (
        <div className="card" style={{ borderLeft: '6px solid var(--green)' }}>
          <div className="panel-head">
            <h3 style={{ margin: 0 }}>🕐 Turno abierto <span className="tag verde">En curso</span></h3>
            <button className="danger" onClick={() => { setRetiro(''); setNotas(''); setModalCierre(true) }}>🔒 Cerrar turno</button>
          </div>
          <div className="resumen-grid" style={{ marginTop: '0.7rem' }}>
            <div className="card resumen-card-ing"><p className="mini">FONDO (ingreso inicial)</p><h2 style={{ margin: 0 }}>{monto(activo.fondo_inicial)}</h2></div>
            <div className="card resumen-card-ing"><p className="mini">VENTAS EN VIVO</p><h2 style={{ margin: 0 }}>{monto(activo.ventas)}</h2><p className="mini">{activo.n_ventas ?? 0} venta(s)</p></div>
            <div className="card resumen-card-egr"><p className="mini">SALIDAS (egresos)</p><h2 style={{ margin: 0 }}>{monto(activo.egresos)}</h2></div>
            <div className="card" style={{ borderTop: '4px solid var(--primary)' }}><p className="mini">ESPERADO EN CAJA</p><h2 style={{ margin: 0 }}>{monto(esperado)}</h2></div>
          </div>
          <div className="mini" style={{ marginTop: '0.5rem' }}>Abierto el {fmt(activo.inicio)} · Operador: <strong>{activo.usuario_nombre || '—'}</strong></div>
          <button className="secondary" style={{ marginTop: '0.7rem' }} onClick={() => setModalGasto(true)}>💸 Registrar salida de dinero (gasto)</button>
        </div>
      )}

      {/* --- Historial de cuentas canceladas: nunca se borran de la base. --- */}
      <div className="card" style={{ marginTop: '1rem' }}>
        <div className="panel-head">
          <div>
            <h3 style={{ margin: 0 }}>🗑️ Cuentas canceladas</h3>
            <p className="mini" style={{ margin: '0.25rem 0 0' }}>Usa el mismo rango de fechas del historial de turnos.</p>
          </div>
          <span className="tag rojo">{canceladas.length}</span>
        </div>
        <div className="table-wrap" style={{ marginTop: '0.7rem' }}>
          <table className="tabla-ventas">
            <thead><tr><th>Cuenta</th><th>Folio ticket</th><th>Mesa</th><th>Abierta</th><th>Cancelada</th><th>Productos</th><th>Motivo</th><th>Total anulado</th></tr></thead>
            <tbody>
              {canceladas.map((c) => (
                <tr key={c.id}>
                  <td><strong>#{c.folio}</strong></td>
                  <td>{c.tiquete_folio || '—'}</td>
                  <td>{c.mesa_nombre || 'Mostrador'}</td>
                  <td className="mini">{fmt(c.abierto_en)}</td>
                  <td className="mini">{fmt(c.cerrado_en)}</td>
                  <td>{c.n_items || 0}</td>
                  <td className="mini">{c.motivo_cancelacion || 'Sin motivo registrado'}</td>
                  <td className="rojo-neg"><strong>{monto(c.total)}</strong></td>
                </tr>
              ))}
              {canceladas.length === 0 && <tr><td colSpan="8" className="mini">No hay cuentas canceladas en este rango.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* --- Historial de turnos --- */}
      <div className="card" style={{ marginTop: '1rem' }}>
        <div className="panel-head">
          <h3 style={{ margin: 0 }}>📜 Historial de turnos</h3>
          <div className="form-row" style={{ alignItems: 'flex-end', margin: 0 }}>
            <div><label>Desde</label>
              <input type="date" value={filtro.desde} onChange={(e) => aplicarFiltro(e.target.value, filtro.hasta)} /></div>
            <div><label>Hasta</label>
              <input type="date" value={filtro.hasta} onChange={(e) => aplicarFiltro(filtro.desde, e.target.value)} /></div>
            <button className="secondary" onClick={filtroHoy}>Hoy</button>
            <button className="secondary" onClick={filtroSemana}>7 días</button>
            <button className="secondary" onClick={limpiarFiltro}>Todo</button>
          </div>
        </div>
        <table className="tabla-ventas">
          <thead><tr><th>#</th><th>Operador</th><th>Inicio</th><th>Fin</th><th>Fondo</th><th>Ventas</th><th>Egresos</th><th>Retiro</th><th>Esperado</th><th>Dif.</th><th>Estado</th><th>Acciones</th>{esAdmin && <th style={{ textAlign: 'center' }}>Cuentas</th>}</tr></thead>
          <tbody>
            {(historial || []).map((t) => (
              <Fragment key={t.id}>
                <tr>
                  <td><strong>#{t.id}</strong></td>
                  <td>{t.usuario_nombre || '—'}</td>
                  <td className="mini">{fmt(t.inicio)}</td>
                  <td className="mini">{fmt(t.fin)}</td>
                  <td>{monto(t.fondo_inicial)}</td>
                  <td>{monto(t.ventas)}</td>
                  <td>{monto(t.egresos)}</td>
                  <td>{monto(t.retiro)}</td>
                  <td>{monto(t.esperado)}</td>
                  <td className={Number(t.diferencia) < 0 ? 'neg' : ''}>{monto(t.diferencia)}</td>
                  <td>{t.estado === 'cerrado' ? <span className="tag verde">Cerrado</span> : <span className="tag">Abierto</span>}</td>
                  <td><button className="secondary" onClick={() => reimprimirCorte(t)}>🖨️ Corte</button></td>
                  {esAdmin && (
                    <td style={{ textAlign: 'center' }}>
                      <button className="secondary" title="Ver cuentas pagadas de este turno" onClick={() => toggleVentas(t)}>
                        {ventasTurno[t.id] ? '▲' : '👁'}
                      </button>
                    </td>
                  )}
                </tr>
                {esAdmin && ventasTurno[t.id] && (
                  <tr>
                    <td colSpan={12} style={{ background: 'var(--bg-soft)' }}>
                      <div style={{ padding: '0.2rem 0.4rem' }}>
                        <p className="mini" style={{ margin: '0 0 0.4rem' }}><strong>Cuentas pagadas del turno #{t.id}</strong> — reabre una cuenta para corregirla si tuvo un error:</p>
                        {ventasTurno[t.id].length === 0 ? (
                          <p className="mini" style={{ margin: 0 }}>Sin ventas en este turno.</p>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                            {ventasTurno[t.id].map((v) => (
                              <div key={v.id} className="form-row" style={{ margin: 0 }}>
                                <span style={{ flex: 1 }}>#{v.folio} · {v.mesa_nombre || 'Mostrador'} · {fmt(v.cerrado_en)} · <strong>{monto(v.total)}</strong></span>
                                <button className="danger" onClick={() => reabrirCuenta(v)}>↩ Reabrir y editar</button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
        {(!historial || historial.length === 0) && <p className="mini" style={{ marginTop: '0.6rem' }}>{filtroRef.current.desde || filtroRef.current.hasta ? 'Sin turnos en el rango seleccionado.' : 'Aún no hay turnos cerrados.'}</p>}
      </div>

      {/* --- Modal: registrar gasto (salida de dinero) --- */}
      {modalGasto && (
        <div className="modal-overlay" onClick={() => setModalGasto(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>💸 Registrar salida de dinero</h3>
            <form onSubmit={(e) => { e.preventDefault(); guardarGasto() }} className="form-grid">
              <div><label>Concepto</label><input value={formGasto.concepto} onChange={(e) => setFormGasto({ ...formGasto, concepto: e.target.value })} placeholder="Ej. Compra de insumos" /></div>
              <div><label>Categoría</label>
                <select value={formGasto.categoria} onChange={(e) => setFormGasto({ ...formGasto, categoria: e.target.value })}>
                  {['Otros', 'Proveedores', 'Insumos', 'Servicios', 'Personal', 'Impuestos'].map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div><label>Monto</label><input type="number" step="0.01" min="0" value={formGasto.monto} onChange={(e) => setFormGasto({ ...formGasto, monto: e.target.value })} placeholder="0.00" /></div>
              <div><label>Método de pago</label>
                <select value={formGasto.metodo} onChange={(e) => setFormGasto({ ...formGasto, metodo: e.target.value })}>
                  {['Efectivo', 'Tarjeta', 'Transferencia', 'Cheque'].map((m) => <option key={m}>{m}</option>)}
                </select>
              </div>
              <div className="full"><label>Comentario (opcional)</label><input value={formGasto.comentario} onChange={(e) => setFormGasto({ ...formGasto, comentario: e.target.value })} /></div>
              <div className="full">
                <button type="submit" className="primary">💾 Registrar gasto</button>
                <button type="button" className="secondary" style={{ marginLeft: '0.5rem' }} onClick={() => setModalGasto(false)}>Cancelar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- Modal: cierre de turno --- */}
      {modalCierre && (
        <div className="modal-overlay" onClick={() => setModalCierre(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>🔒 Cerrar turno</h3>
            <form onSubmit={cerrarTurno} className="form-grid">
              <div><label>Retiro de efectivo</label><input type="number" step="0.01" min="0" value={retiro} onChange={(e) => setRetiro(e.target.value)} placeholder="0.00" /></div>
              <div><label>Notas (opcional)</label><input value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Observaciones del cierre" /></div>
              <div className="full">
                <button type="submit" className="danger">🔒 Cerrar y cortar caja</button>
                <button type="button" className="secondary" style={{ marginLeft: '0.5rem' }} onClick={() => setModalCierre(false)}>Cancelar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- Modal: resultado del cierre / corte --- */}
      {cierre && (
        <div className="modal-overlay" onClick={() => setCierre(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>✅ Corte de caja</h3>
            {cierre.turno && (
              <div className="resumen-grid">
                <div className="card"><p className="mini">FONDO INICIAL</p><h3 style={{ margin: 0 }}>{monto(cierre.turno.fondo_inicial)}</h3></div>
                <div className="card"><p className="mini">VENTAS</p><h3 style={{ margin: 0 }}>{monto(cierre.turno.ventas)}</h3></div>
                <div className="card"><p className="mini">EGRESOS</p><h3 style={{ margin: 0 }}>{monto(cierre.turno.egresos)}</h3></div>
                <div className="card"><p className="mini">ESPERADO</p><h3 style={{ margin: 0 }}>{monto(cierre.turno.esperado)}</h3></div>
                <div className="card"><p className="mini">RETIRO</p><h3 style={{ margin: 0 }}>{monto(cierre.turno.retiro)}</h3></div>
                <div className="card"><p className="mini">DIFERENCIA</p><h3 style={{ margin: 0, color: Number(cierre.turno.diferencia) < 0 ? 'var(--danger)' : 'var(--green)' }}>{monto(cierre.turno.diferencia)}</h3></div>
              </div>
            )}
            <div className="corte-acciones">
              <span className="mini estado-corte">{cierre.impreso ? '🖨️ Corte impreso en Caja' : '⚠️ Corte no impreso automáticamente'}</span>
              <button className="secondary" onClick={() => exportarCorteCSV(cierre)}>📜 Exportar corte (CSV)</button>
              <button className="secondary" onClick={async () => {
                const salida = window.ordenartePrint
                  ? await window.ordenartePrint(textoCorte(cierre), '', config.impresora?.recibos || null)
                  : { ok: false }
                avisar(salida?.ok ? 'Corte reimpreso en Caja ✅' : 'No se pudo imprimir el corte')
              }}>🖨️ Reimprimir corte</button>
              <button className="primary" onClick={() => setCierre(null)}>Entendido</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
