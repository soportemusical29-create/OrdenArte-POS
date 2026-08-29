import { useState, useEffect } from 'react'

export default function Venta() {
  const [cheques, setCheques] = useState([])
  const [productos, setProductos] = useState([])
  const [formas, setFormas] = useState([])
  const [sel, setSel] = useState(null)
  const [pago, setPago] = useState({ forma_pago_id: '', monto: '', propina: '' })

  const cargar = async () => {
    const [c, p, f] = await Promise.all([
      fetch('/api/cheques').then((r) => r.json()),
      fetch('/api/productos').then((r) => r.json()),
      fetch('/api/formas-pago').then((r) => r.json()).catch(() => []),
    ])
    setCheques(c)
    setProductos(p)
    setFormas(f)
  }

  useEffect(() => { cargar() }, [])

  useEffect(() => {
    if (sel) {
      fetch(`/api/cheques/${sel}`).then((r) => r.json()).then((data) => {
        setSel(Number(sel))
        setCheques((prev) => prev.map((x) => (x.id === data.id ? data : x)))
      })
    }
  }, [sel])

  const chequeActivo = cheques.find((c) => c.id === sel && c.estado === 'abierto')

  const agregar = async (pid) => {
    if (!chequeActivo) return
    const r = await fetch(`/api/cheques/${chequeActivo.id}/agregar?producto_id=${pid}&cantidad=1`, { method: 'POST' })
    const data = await r.json()
    setCheques((prev) => prev.map((x) => (x.id === data.id ? data : x)))
  }

  const cobrar = async () => {
    if (!chequeActivo) return
    const body = {
      forma_pago_id: Number(pago.forma_pago_id),
      monto: Number(pago.monto) || 0,
      propina: Number(pago.propina) || 0,
      descuento: 0,
    }
    await fetch(`/api/cheques/${chequeActivo.id}/cerrar`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    setPago({ forma_pago_id: '', monto: '', propina: '' })
    setSel(null)
    cargar()
  }

  return (
    <div>
      <h1>Venta / POS</h1>
      <div className="grid-2">
        <div className="col">
          <div className="card">
            <h3>Cheques abiertos</h3>
            <select value={sel || ''} onChange={(e) => setSel(e.target.value ? Number(e.target.value) : null)} style={{ width: '100%' }}>
              <option value="">Seleccionar cheque...</option>
              {cheques.filter((c) => c.estado === 'abierto').map((c) => (
                <option key={c.id} value={c.id}>Folio #{c.folio} — ${c.total}</option>
              ))}
            </select>
          </div>

          {chequeActivo && (
            <div className="card">
              <h3>Productos para agregar ({chequeActivo.detalle?.length || 0} ítems)</h3>
              <div className="botones-prod">
                {productos.map((p) => (
                  <button key={p.id} onClick={() => agregar(p.id)}>{p.nombre}<br /><small>${p.precio}</small></button>
                ))}
              </div>
            </div>
          )}

          <div className="card">
            <h3>Ticket</h3>
            {chequeActivo ? (
              <>
                <ul className="detalle-cheque">
                  {(chequeActivo.detalle || []).map((d) => (
                    <li key={d.id}>
                      <span>{d.producto_id} x {d.cantidad}</span>
                      <span>${d.importe}</span>
                    </li>
                  ))}
                </ul>
                <div className="total-box">
                  Subtotal ${chequeActivo.subtotal} · IVA ${chequeActivo.iva}
                  <br />TOTAL ${chequeActivo.total}
                </div>
              </>
            ) : <p className="mini">Selecciona un cheque abierto.</p>}
          </div>
        </div>

        <div className="col">
          <div className="card">
            <h3>Cobrar ({chequeActivo ? `Total $${chequeActivo.total}` : '—'})</h3>
            <div className="form-row">
              <div><label>Forma de pago</label>
                <select value={pago.forma_pago_id} onChange={(e) => setPago({ ...pago, forma_pago_id: e.target.value })}>
                  <option value="">Seleccionar...</option>
                  {formas.map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}
                </select>
              </div>
              <div><label>Monto</label><input type="number" step="0.01" value={pago.monto} onChange={(e) => setPago({ ...pago, monto: e.target.value })} /></div>
              <div><label>Propina</label><input type="number" step="0.01" value={pago.propina} onChange={(e) => setPago({ ...pago, propina: e.target.value })} /></div>
            </div>
            <button onClick={cobrar} disabled={!chequeActivo}>Cobrar</button>
          </div>
          <div className="card">
            <h3>Servicios</h3>
            <p className="mini">Últimos cheques procesados en este módulo. Cierra un cheque con la pantalla de cobro.</p>
          </div>
        </div>
      </div>
    </div>
  )
}
