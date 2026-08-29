import { useState, useEffect } from 'react'

export default function Facturacion() {
  const [facturas, setFacturas] = useState([])
  const [cheques, setCheques] = useState([])
  const [form, setForm] = useState({ cheque_id: '', rfc: '', razon_social: '', uso_cfdi: 'G03', metodo_pago: 'PUE' })

  const cargar = async () => {
    const [f, c] = await Promise.all([
      fetch('/api/facturas').then((r) => r.json()),
      fetch('/api/cheques').then((r) => r.json()),
    ])
    setFacturas(f); setCheques(c)
  }

  useEffect(() => { cargar() }, [])

  const crear = async (e) => {
    e.preventDefault()
    await fetch('/api/facturas', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, cheque_id: Number(form.cheque_id) }),
    })
    setForm({ cheque_id: '', rfc: '', razon_social: '', uso_cfdi: 'G03', metodo_pago: 'PUE' })
    cargar()
  }

  const badge = (e) =>
    e === 'borrador' ? 'tag ambar' : e === 'timbrada' ? 'tag verde' : e === 'cancelada' ? 'tag rojo' : 'tag gris'

  return (
    <div>
      <h1>Facturación (CFDI)</h1>
      <div className="grid-2">
        <div className="card">
          <h3>Generar factura desde cheque</h3>
          <form onSubmit={crear}>
            <div className="form-row">
              <div style={{ width: '100%' }}><label>Cheque cerrado</label>
                <select value={form.cheque_id} onChange={(e) => setForm({ ...form, cheque_id: e.target.value })} required style={{ width: '100%' }}>
                  <option value="">Seleccionar cheque...</option>
                  {cheques.filter((c) => c.estado === 'cerrado').map((c) => (
                    <option key={c.id} value={c.id}>#{c.folio} — ${c.total}</option>
                  ))}
                </select>
              </div>
              <div><label>RFC</label><input value={form.rfc} onChange={(e) => setForm({ ...form, rfc: e.target.value })} required /></div>
              <div><label>Razón social</label><input value={form.razon_social} onChange={(e) => setForm({ ...form, razon_social: e.target.value })} required /></div>
              <div><label>Uso CFDI</label>
                <select value={form.uso_cfdi} onChange={(e) => setForm({ ...form, uso_cfdi: e.target.value })}>
                  <option value="G03">G03 - Gastos generales</option>
                  <option value="I01">I01 - Construcciones</option>
                  <option value="G01">G01 - Adquisición mercancías</option>
                </select>
              </div>
            </div>
            <button type="submit">Generar factura</button>
          </form>
          <p className="mini">Nota: el timbrado real requiere un PAC (p. ej. SAT). Este módulo genera el registro base.</p>
        </div>
        <div className="card">
          <h3>Facturas emitidas</h3>
          <table>
            <thead><tr><th>Folio</th><th>RFC</th><th>Razón social</th><th>Total</th><th>Estado</th></tr></thead>
            <tbody>
              {facturas.map((f) => (
                <tr key={f.id}>
                  <td>{f.folio}</td><td>{f.rfc}</td><td>{f.razon_social}</td><td>${f.total}</td>
                  <td><span className={badge(f.estado)}>{f.estado}</span></td>
                </tr>
              ))}
              {facturas.length === 0 && <tr><td colSpan="5" className="mini">Sin facturas</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
