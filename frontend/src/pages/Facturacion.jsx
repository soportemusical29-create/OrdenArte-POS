import { useState, useEffect } from 'react'
import { api } from '../api.js'

const ETIQUETAS_CFDI = {
  G01: 'G01 - Adquisición de mercancías',
  G03: 'G03 - Gastos en general',
  S01: 'S01 - Sin efectos fiscales',
}

const dia = (d) => {
  const x = new Date(d)
  return x.toISOString().slice(0, 10)
}

const fmtDate = (d) => {
  if (!d) return '—'
  const x = new Date(d)
  return isNaN(x.getTime()) ? String(d).slice(0, 10) : x.toLocaleString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export default function Facturacion() {
  const [facturas, setFacturas] = useState([])
  const [ordenes, setOrdenes] = useState([])
  const [cfg, setCfg] = useState({ usos_cfdi: ['G03', 'S01'], email_restaurante: '' })
  const [rango, setRango] = useState(() => {
    const ahora = new Date()
    const primero = new Date(ahora.getFullYear(), ahora.getMonth(), 1)
    const ultimo = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0)
    return { desde: dia(primero), hasta: dia(ultimo) }
  })
  const [venta, setVenta] = useState({ orden_id: '' })
  const [form, setForm] = useState({ rfc: '', razon_social: '', email: '', direccion: '', telefono: '', uso_cfdi: 'G03', metodo_pago: 'PUE' })
  const [editando, setEditando] = useState(null)
  const [formEdit, setFormEdit] = useState({ rfc: '', razon_social: '', email: '', direccion: '', telefono: '', uso_cfdi: 'G03', metodo_pago: 'PUE' })
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState('')

  const avisar = (t, m) => { setAviso({ tipo: t, texto: m }) }

  const cargarConfig = async () => {
    const r = await fetch(api('/api/configuracion')).then((x) => (x.ok ? x.json() : null)).catch(() => null)
    if (r?.facturacion) {
      const usos = (r.facturacion.usos_cfdi || 'G03').split(',').map((s) => s.trim()).filter(Boolean)
      setCfg({ usos_cfdi: usos.length ? usos : ['G03', 'S01'], email_restaurante: r.facturacion.email_restaurante || '' })
    }
  }

  const cargar = async () => {
    const [f, o] = await Promise.all([
      fetch(api('/api/facturas')).then((x) => x.json()).catch(() => []),
      fetch(api(`/api/ordenes?estado=cerrado&desde=${rango.desde}&hasta=${rango.hasta}`)).then((x) => x.json()).catch(() => []),
    ])
    setFacturas(f); setOrdenes(o)
  }

  useEffect(() => { cargarConfig(); cargar() }, [])
  useEffect(() => { cargar() }, [rango.desde, rango.hasta])

  const facturadas = new Set(facturas.map((f) => f.orden_id).filter(Boolean))
  const pendientes = ordenes.filter((o) => !facturadas.has(o.id))
  const ventaSeleccionada = pendientes.find((o) => o.id === Number(venta.orden_id))

  const crearUna = async (e) => {
    e.preventDefault()
    if (!venta.orden_id) { avisar('error', 'Elige una venta'); return }
    setOcupado('una')
    const r = await fetch(api('/api/facturas'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orden_id: Number(venta.orden_id), ...form }),
    })
    setOcupado('')
    if (!r.ok) { const d = await r.json().catch(() => ({})); avisar('error', d.detail || 'No se pudo crear'); return }
    avisar('ok', `Factura generada. Pulsa 📧 en la fila para enviarla por email.`)
    setVenta({ orden_id: '' })
    cargar()
  }

  const editar = (f) => {
    setEditando(f.id)
    setFormEdit({ rfc: f.rfc || '', razon_social: f.razon_social || '', email: f.email || '', direccion: f.direccion || '', telefono: f.telefono || '', uso_cfdi: f.uso_cfdi || 'G03', metodo_pago: f.metodo_pago || 'PUE' })
  }

  const guardarEdit = async (e) => {
    e.preventDefault()
    setOcupado('edit')
    const r = await fetch(api(`/api/facturas/${editando}`), {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(formEdit),
    })
    setOcupado('')
    if (!r.ok) { const d = await r.json().catch(() => ({})); avisar('error', d.detail || 'No se pudo guardar'); return }
    avisar('ok', 'Factura actualizada')
    setEditando(null)
    cargar()
  }

  const borrar = async (f) => {
    if (!confirm(`¿Eliminar la factura ${f.folio}?`)) return
    setOcupado(`del-${f.id}`)
    const r = await fetch(api(`/api/facturas/${f.id}`), { method: 'DELETE' })
    setOcupado('')
    if (r.status === 204) { if (editando === f.id) setEditando(null); cargar() }
    else avisar('error', 'No se pudo eliminar')
  }

  const descargarPdf = async (f) => {
    const r = await fetch(api(`/api/facturas/${f.id}/pdf`))
    if (!r.ok) { const d = await r.json().catch(() => ({})); avisar('error', d.detail || 'No se pudo generar el PDF'); return }
    const blob = await r.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = `datos_para_facturar_${f.folio}.pdf`; a.click()
    URL.revokeObjectURL(url)
  }

  const enviarFactura = async (id) => {
    const r = await fetch(api(`/api/facturas/${id}/enviar`), { method: 'POST' })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) return d.detail || 'No enviada'
    return null
  }

  const enviar = async (f) => {
    setOcupado(`env-${f.id}`)
    const err = await enviarFactura(f.id)
    setOcupado('')
    if (err) avisar('error', err)
    else avisar('ok', `Factura ${f.folio} enviada al cliente y copia al restaurante`)
  }

  const badge = (e) =>
    e === 'borrador' ? 'tag ambar' : e === 'timbrada' ? 'tag verde' : e === 'cancelada' ? 'tag rojo' : 'tag gris'

  return (
    <div>
      <div className="page-head">
        <div><h1>🧮 Facturación (borrador)</h1><p className="sub">Genera el PDF de apoyo y lo envía por correo.</p></div>
      </div>

      <div className="alerta ok">
        Para una factura <strong>válida ante SAT sin pagar PAC</strong>, usa{' '}
        <a href="#/solicitudes-factura">Solicitudes de factura</a>: el cliente captura sus datos desde el
        portal del ticket y se timbra gratis en “Genera tu factura” del SAT con la e.firma/CSD.
      </div>

      {aviso && <div className={`alerta ${aviso.tipo === 'ok' ? 'ok' : 'error'}`}>{aviso.texto}</div>}

      <div className="card">
        <h3>📆 Elegir venta y generar factura</h3>
        <div className="form-row">
          <div><label>Desde</label><input type="date" value={rango.desde} onChange={(e) => setRango({ ...rango, desde: e.target.value })} /></div>
          <div><label>Hasta</label><input type="date" value={rango.hasta} onChange={(e) => setRango({ ...rango, hasta: e.target.value })} /></div>
          <div style={{ width: '100%' }}><label>Venta (cheque cerrado)</label>
            <select value={venta.orden_id} onChange={(e) => setVenta({ ...venta, orden_id: e.target.value })} style={{ width: '100%' }}>
              <option value="">Seleccionar venta del rango...</option>
              {pendientes.map((c) => (
                <option key={c.id} value={c.id}>#{c.folio} — {fmtDate(c.cerrado_en)} — ${Number(c.total).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</option>
              ))}
            </select>
          </div>
          {venta.orden_id && (
            <div style={{ width: '100%' }}>
              <span className="tag verde">Venta seleccionada: #{pendientes.find((o) => o.id === Number(venta.orden_id))?.folio}</span>
            </div>
          )}
        </div>
        <h4 style={{ margin: '0.6rem 0 0.3rem' }}>Datos del receptor de la factura</h4>
        <div className="form-row">
          <div>
            <label>RFC</label><input value={form.rfc} onChange={(e) => setForm({ ...form, rfc: e.target.value })} placeholder="XAXX010101000" />
          </div>
          <div>
            <label>Razón social</label><input value={form.razon_social} onChange={(e) => setForm({ ...form, razon_social: e.target.value })} />
          </div>
          <div>
            <label>Email (enviar factura)</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label>Dirección</label><input value={form.direccion} onChange={(e) => setForm({ ...form, direccion: e.target.value })} />
          </div>
          <div>
            <label>Teléfono</label><input value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} />
          </div>
          <div>
            <label>Uso CFDI</label>
            <select value={form.uso_cfdi} onChange={(e) => setForm({ ...form, uso_cfdi: e.target.value })}>
              {cfg.usos_cfdi.map((u) => <option key={u} value={u}>{ETIQUETAS_CFDI[u] || u}</option>)}
            </select>
          </div>
          <div>
            <label>Forma de pago (de la venta)</label>
            <input value={ventaSeleccionada?.forma_pago || '—'} readOnly style={{ background: 'var(--fondo-suave, #f4f4f4)' }} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.4rem' }}>
          <button onClick={crearUna} disabled={ocupado === 'una' || !venta.orden_id}>
            {ocupado === 'una' ? 'Generando…' : '🧾 Generar factura de la venta'}
          </button>
          <button className="secondary" onClick={() => { cargar(); avisar('ok', 'Ventas actualizadas') }}>🔄 Actualizar</button>
        </div>
        <p className="mini" style={{ marginTop: 8 }}>
          Ventas cerradas del {rango.desde} al {rango.hasta}: <strong>{ordenes.length}</strong>
          {pendientes.length < ordenes.length && <> · ya facturadas: <strong>{ordenes.length - pendientes.length}</strong></>}
          · sin factura: <strong>{pendientes.length}</strong>
          {cfg.email_restaurante ? ` · los envíos se copian a ${cfg.email_restaurante}` : ' · ⚠️ sin email del restaurante configurado (ver Configuración)'}
        </p>
      </div>

      {editando && (
        <div className="card" style={{ marginTop: '1rem', border: '2px solid var(--primary)' }}>
          <h3>✏️ Editar factura #{editando}</h3>
          <form onSubmit={guardarEdit}>
            <div className="form-row">
              <div><label>RFC</label><input value={formEdit.rfc} onChange={(e) => setFormEdit({ ...formEdit, rfc: e.target.value })} /></div>
              <div><label>Razón social</label><input value={formEdit.razon_social} onChange={(e) => setFormEdit({ ...formEdit, razon_social: e.target.value })} /></div>
              <div><label>Email</label><input type="email" value={formEdit.email} onChange={(e) => setFormEdit({ ...formEdit, email: e.target.value })} /></div>
              <div><label>Dirección</label><input value={formEdit.direccion} onChange={(e) => setFormEdit({ ...formEdit, direccion: e.target.value })} /></div>
              <div><label>Teléfono</label><input value={formEdit.telefono} onChange={(e) => setFormEdit({ ...formEdit, telefono: e.target.value })} /></div>
              <div>
                <label>Uso CFDI</label>
                <select value={formEdit.uso_cfdi} onChange={(e) => setFormEdit({ ...formEdit, uso_cfdi: e.target.value })}>
                  {cfg.usos_cfdi.map((u) => <option key={u} value={u}>{ETIQUETAS_CFDI[u] || u}</option>)}
                </select>
              </div>
              <div>
                <label>Forma de pago (de la venta)</label>
                <input value={formEdit.metodo_pago || ''} readOnly style={{ background: 'var(--fondo-suave, #f4f4f4)' }} />
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="submit" disabled={ocupado === 'edit'}>💾 Guardar</button>
              <button type="button" className="secondary" onClick={() => setEditando(null)}>Cancelar</button>
            </div>
          </form>
        </div>
      )}

      <div className="card" style={{ marginTop: '1rem' }}>
        <h3>📄 Facturas emitidas</h3>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Folio</th><th>RFC</th><th>Razón social</th><th>Email</th><th>Total</th><th>Estado</th><th style={{ textAlign: 'right' }}>Acciones</th></tr></thead>
            <tbody>
              {facturas.map((f) => (
                <tr key={f.id}>
                  <td>{f.folio}</td>
                  <td>{f.rfc}</td>
                  <td>{f.razon_social}</td>
                  <td className="mini">{f.email || '—'}</td>
                  <td>${Number(f.total).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</td>
                  <td><span className={badge(f.estado)}>{f.estado}</span></td>
                  <td>
                    <div className="acciones-linea" style={{ justifyContent: 'flex-end' }}>
                      <button title="Editar" disabled={ocupado === `del-${f.id}` || ocupado === `env-${f.id}`} onClick={() => editar(f)}>✏️</button>
                      <button title="Descargar PDF" disabled={ocupado === `del-${f.id}` || ocupado === `env-${f.id}`} onClick={() => descargarPdf(f)}>⬇️</button>
                      <button title="Enviar por email" disabled={ocupado === `env-${f.id}`} onClick={() => enviar(f)}>{ocupado === `env-${f.id}` ? '…' : '📧'}</button>
                      <button className="danger" title="Eliminar" disabled={ocupado === `del-${f.id}`} onClick={() => borrar(f)}>🗑️</button>
                    </div>
                  </td>
                </tr>
              ))}
              {facturas.length === 0 && <tr><td colSpan="7" className="mini">Sin facturas emitidas.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}