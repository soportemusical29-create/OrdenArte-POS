import { useEffect, useState } from 'react'
import { api } from '../api.js'

const fecha = (d) => {
  const x = new Date(d)
  return isNaN(x.getTime()) ? String(d || '').slice(0, 16) : x.toLocaleString('es-MX')
}

const leerBase64 = (archivo, alTerminar) => {
  if (!archivo) return
  const lector = new FileReader()
  lector.onload = () => alTerminar(String(lector.result).split(',')[1] || '')
  lector.readAsDataURL(archivo)
}

const textoParaSat = (s) => [
  `Folio ticket: ${s.tiquete_folio}`,
  `RFC: ${s.rfc}`,
  `Razón social: ${s.razon_social}`,
  `Correo: ${s.email}`,
  `C.P.: ${s.codigo_postal || '—'}`,
  `Régimen fiscal: ${s.regimen_fiscal || '—'}`,
  `Uso CFDI: ${s.uso_cfdi}`,
  '',
  'Timbrar en https://portalcfdi.facturaelectronica.sat.gob.mx/ ("Genera tu factura") o en Factura SAT Móvil, con la e.firma/CSD del restaurante. Sin costo de PAC.',
].join('\n')

export default function SolicitudesFactura() {
  const [lista, setLista] = useState([])
  const [filtro, setFiltro] = useState('')
  const [msg, setMsg] = useState(null)
  const [sel, setSel] = useState(null)
  const [form, setForm] = useState({ uuid: '', xml_base64: '', pdf_base64: '' })
  const [ocupado, setOcupado] = useState('')

  const avisar = (t, x) => setMsg({ tipo: t, texto: x })

  const cargar = async () => {
    const r = await fetch(api('/factura-solicitudes' + (filtro ? `?estado=${filtro}` : '')))
    if (r.ok) setLista(await r.json())
  }

  useEffect(() => { cargar() }, [filtro])

  const abrir = (s) => {
    setSel(s)
    setForm({ uuid: s.uuid || '', xml_base64: '', pdf_base64: '' })
  }

  const guardarTimbrada = async (e) => {
    e.preventDefault()
    if (!form.pdf_base64) { avisar('error', 'Sube el PDF de la factura timbrada'); return }
    setOcupado('guardar')
    const r = await fetch(api(`/factura-solicitudes/${sel.id}`), {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        estado: 'timbrada',
        uuid: form.uuid || null,
        xml: form.xml_base64 || null,
        pdf_base64: form.pdf_base64,
      }),
    })
    setOcupado('')
    if (!r.ok) { const d = await r.json().catch(() => ({})); avisar('error', d.detail || 'No se pudo guardar'); return }
    avisar('ok', 'Factura marcada como timbrada. Ya puedes enviarla por correo.')
    await cargar()
    const actualizada = await fetch(api(`/factura-solicitudes/${sel.id}`)).then((x) => x.json())
    setSel(actualizada)
  }

  const enviar = async (s) => {
    setOcupado(`enviar-${s.id}`)
    const r = await fetch(api(`/factura-solicitudes/${s.id}/enviar`), { method: 'POST' })
    const d = await r.json().catch(() => ({}))
    setOcupado('')
    avisar(r.ok ? 'ok' : 'error', r.ok ? d.mensaje : (d.detail || 'No se pudo enviar'))
  }

  const badge = (e) => e === 'timbrada' ? 'tag verde' : e === 'cancelada' ? 'tag rojo' : 'tag ambar'

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>📨 Solicitudes de factura</h1>
          <p className="sub">Clientes que pidieron factura desde el portal del ticket. Se timbra gratis en el SAT.</p>
        </div>
      </div>

      {msg && <div className={`alerta ${msg.tipo === 'ok' ? 'ok' : 'error'}`}>{msg.texto}</div>}

      <div className="card">
        <div className="form-row" style={{ alignItems: 'flex-end' }}>
          <div>
            <label>Filtrar por estado</label>
            <select value={filtro} onChange={(e) => setFiltro(e.target.value)}>
              <option value="">Todas</option>
              <option value="pendiente">Pendientes</option>
              <option value="timbrada">Timbradas</option>
              <option value="cancelada">Canceladas</option>
            </select>
          </div>
          <button className="secondary" onClick={cargar}>🔄 Actualizar</button>
          <a href="#/factura" target="_blank" rel="noreferrer" className="secondary" style={{ padding: '0.5rem 0.8rem' }}>
            🌐 Ver portal del cliente
          </a>
        </div>
      </div>

      <div className="card" style={{ marginTop: '1rem' }}>
        <div className="table-wrap">
          <table>
            <thead><tr>
              <th>Folio</th><th>Cliente</th><th>RFC</th><th>Correo</th>
              <th>Uso</th><th>Fecha</th><th>Estado</th><th style={{ textAlign: 'right' }}>Acciones</th>
            </tr></thead>
            <tbody>
              {lista.map((s) => (
                <tr key={s.id}>
                  <td><strong>{s.tiquete_folio}</strong></td>
                  <td>{s.razon_social}</td>
                  <td>{s.rfc}</td>
                  <td className="mini">{s.email}</td>
                  <td>{s.uso_cfdi}</td>
                  <td className="mini">{fecha(s.creado_en)}</td>
                  <td><span className={badge(s.estado)}>{s.estado}</span></td>
                  <td>
                    <div className="acciones-linea" style={{ justifyContent: 'flex-end' }}>
                      <button title="Preparar / timbrar" onClick={() => abrir(s)}>🧾 Preparar</button>
                      <button title="Enviar por correo" disabled={s.estado !== 'timbrada' || ocupado === `enviar-${s.id}`} onClick={() => enviar(s)}>
                        {ocupado === `enviar-${s.id}` ? '…' : '📧'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {lista.length === 0 && <tr><td colSpan="8" className="mini">Sin solicitudes.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {sel && (
        <div className="modal-overlay" onClick={() => setSel(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
            <div className="panel-head">
              <h3 style={{ margin: 0 }}>🧾 {sel.tiquete_folio} — {sel.razon_social}</h3>
              <button className="secondary" onClick={() => setSel(null)}>✕</button>
            </div>
            <pre className="mini" style={{ whiteSpace: 'pre-wrap', background: '#f6f6f6', padding: '0.7rem', borderRadius: 8 }}>
              {textoParaSat(sel)}
            </pre>
            <div style={{ display: 'flex', gap: '0.5rem', margin: '0.6rem 0' }}>
              <button className="secondary" onClick={() => navigator.clipboard?.writeText(textoParaSat(sel))}>
                📋 Copiar datos para el SAT
              </button>
              <a href="https://portalcfdi.facturaelectronica.sat.gob.mx/" target="_blank" rel="noreferrer" className="secondary" style={{ padding: '0.5rem 0.8rem' }}>
                🔗 Abrir Genera tu factura
              </a>
            </div>

            <form onSubmit={guardarTimbrada}>
              <p className="mini">Después de timbrar gratis en el SAT, guarda aquí el UUID y sube el XML/PDF para enviarlo al cliente.</p>
              <div className="form-row">
                <div style={{ flex: '1 1 100%' }}>
                  <label>UUID (folio fiscal)</label>
                  <input value={form.uuid} onChange={(e) => setForm({ ...form, uuid: e.target.value })} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
                </div>
                <div>
                  <label>XML timbrado</label>
                  <input type="file" accept=".xml,text/xml" onChange={(e) => leerBase64(e.target.files?.[0], (v) => setForm((f) => ({ ...f, xml_base64: v })))} />
                </div>
                <div>
                  <label>PDF de la factura</label>
                  <input type="file" accept="application/pdf,.pdf" onChange={(e) => leerBase64(e.target.files?.[0], (v) => setForm((f) => ({ ...f, pdf_base64: v })))} />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.6rem' }}>
                <button type="submit" disabled={ocupado === 'guardar'}>{ocupado === 'guardar' ? 'Guardando…' : '💾 Guardar factura timbrada'}</button>
                <button type="button" className="secondary" onClick={() => setSel(null)}>Cerrar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
