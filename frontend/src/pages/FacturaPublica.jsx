import { useEffect, useState } from 'react'
import { api } from '../api.js'

const ETIQUETAS = {
  G01: 'Adquisición de mercancías',
  G03: 'Gastos en general',
  I07: 'Comida y bebida',
  P01: 'Por definir',
  S01: 'Sin efectos fiscales',
}

const folioInicial = () => {
  const hash = window.location.hash || ''
  const qs = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : ''
  return new URLSearchParams(qs).get('folio') || ''
}

export default function FacturaPublica() {
  const [cfg, setCfg] = useState({ usos_cfdi: ['G03', 'S01'], emisor: {}, portal_url: '' })
  const [form, setForm] = useState({
    folio: folioInicial(), rfc: '', razon_social: '', email: '',
    codigo_postal: '', regimen_fiscal: '', uso_cfdi: 'G03',
  })
  const [msg, setMsg] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const [hecho, setHecho] = useState(false)

  useEffect(() => {
    fetch(api('/factura-portal'))
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        setCfg(d)
        if ((d.usos_cfdi || []).length && !d.usos_cfdi.includes(form.uso_cfdi)) {
          setForm((f) => ({ ...f, uso_cfdi: d.usos_cfdi[0] }))
        }
      })
      .catch(() => {})
  }, [])

  const campo = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  const enviar = async (e) => {
    e.preventDefault()
    setMsg(null)
    setEnviando(true)
    try {
      const r = await fetch(api('/factura-solicitudes'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) {
        setMsg({ tipo: 'error', texto: d.detail || 'No se pudo enviar la solicitud' })
        return
      }
      setHecho(true)
      setMsg({ tipo: 'ok', texto: 'Recibimos tus datos. Te enviaremos tu factura al correo indicado.' })
    } catch (err) {
      setMsg({ tipo: 'error', texto: 'No se pudo conectar. Intenta de nuevo.' })
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: '#eef1f5', padding: '1.5rem' }}>
      <div style={{ maxWidth: 620, margin: '0 auto' }}>
        <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
          <h1 style={{ margin: 0 }}>🧾 Solicitud de factura</h1>
          <p className="sub" style={{ margin: '0.3rem 0 0' }}>
            {cfg.emisor?.nombre || 'OrdenArte'} · Captura los datos de tu compra
          </p>
        </div>

        {msg && <div className={`alerta ${msg.tipo === 'ok' ? 'ok' : 'error'}`}>{msg.texto}</div>}

        {hecho ? (
          <div className="card" style={{ textAlign: 'center' }}>
            <h3>✅ Solicitud registrada</h3>
            <p className="mini">
              Tu folio <strong>{form.folio}</strong> quedó registrado. El restaurante timbrará tu
              factura y te la enviará por correo a <strong>{form.email}</strong>.
            </p>
            <button className="secondary" onClick={() => { setHecho(false); setForm({ ...form, rfc: '', razon_social: '', email: '' }) }}>
              Facturar otra compra
            </button>
          </div>
        ) : (
          <form className="card" onSubmit={enviar}>
            <p className="mini" style={{ marginTop: 0 }}>
              Ingresa el <strong>folio que aparece en tu ticket</strong> (por ejemplo F-4029) y tus datos fiscales.
            </p>
            <div className="form-row">
              <div>
                <label>Folio del ticket</label>
                <input value={form.folio} onChange={(e) => campo('folio', e.target.value)} placeholder="F-4029" required />
              </div>
              <div>
                <label>RFC</label>
                <input value={form.rfc} onChange={(e) => campo('rfc', e.target.value.toUpperCase())} placeholder="XAXX010101000" maxLength={13} required />
              </div>
              <div style={{ flex: '1 1 100%' }}>
                <label>Razón social / Nombre</label>
                <input value={form.razon_social} onChange={(e) => campo('razon_social', e.target.value)} placeholder="Nombre o empresa" required />
              </div>
              <div>
                <label>Correo electrónico</label>
                <input type="email" value={form.email} onChange={(e) => campo('email', e.target.value)} placeholder="cliente@correo.com" required />
              </div>
              <div>
                <label>Código postal</label>
                <input value={form.codigo_postal} onChange={(e) => campo('codigo_postal', e.target.value)} placeholder="44100" maxLength={5} />
              </div>
              <div>
                <label>Régimen fiscal</label>
                <input value={form.regimen_fiscal} onChange={(e) => campo('regimen_fiscal', e.target.value.toUpperCase())} placeholder="616" maxLength={5} />
              </div>
              <div>
                <label>Uso de CFDI</label>
                <select value={form.uso_cfdi} onChange={(e) => campo('uso_cfdi', e.target.value)}>
                  {(cfg.usos_cfdi || []).map((u) => (
                    <option key={u} value={u}>{u} - {ETIQUETAS[u] || u}</option>
                  ))}
                </select>
              </div>
            </div>
            <button type="submit" disabled={enviando || !form.folio.trim()}>
              {enviando ? 'Enviando…' : '📨 Enviar solicitud'}
            </button>
          </form>
        )}

        <p className="mini" style={{ textAlign: 'center', marginTop: '1rem' }}>
          tu factura se timbra con la e.firma del restaurante · sin costo de PAC
        </p>
      </div>
    </div>
  )
}
