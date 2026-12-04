import { useState, useEffect } from 'react'
import { api } from '../api.js'

export default function Inventario() {
  const [insumos, setInsumos] = useState([])
  const [almacenes, setAlmacenes] = useState([])
  const [movimientos, setMovimientos] = useState([])
  const [nuevo, setNuevo] = useState({ codigo: '', nombre: '', unidad: 'pza', costo: '', stock_minimo: '' })
  const [mov, setMov] = useState({ insumo_id: '', almacen_id: '', tipo: 'entrada', cantidad: '' })

  const cargar = async () => {
    const [i, a, m] = await Promise.all([
      fetch(api('/api/insumos')).then((r) => r.json()),
      fetch(api('/api/almacenes')).then((r) => r.json()),
      fetch(api('/api/inventario/movimientos')).then((r) => r.json()),
    ])
    setInsumos(i); setAlmacenes(a); setMovimientos(m)
  }

  useEffect(() => { cargar() }, [])

  const crearInsumo = async (e) => {
    e.preventDefault()
    await fetch(api('/api/insumos'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...nuevo, costo: Number(nuevo.costo) || 0, stock_minimo: Number(nuevo.stock_minimo) || 0 }),
    })
    setNuevo({ codigo: '', nombre: '', unidad: 'pza', costo: '', stock_minimo: '' })
    cargar()
  }

  const registrarMov = async (e) => {
    e.preventDefault()
    await fetch(api('/api/inventario/movimientos'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...mov, cantidad: Number(mov.cantidad) || 0 }),
    })
    setMov({ insumo_id: '', almacen_id: '', tipo: 'entrada', cantidad: '' })
    cargar()
  }

  const stockTotal = (insumo) => insumo.stock.reduce((s, x) => s + Number(x.cantidad), 0)

  return (
    <div>
      <div className="page-head">
        <div><h1>📦 Inventario / Almacén</h1><p className="sub">Controla insumos, almacenes y movimientos de stock.</p></div>
      </div>
      <div className="grid-2-inv">
        <div className="card">
          <h3>Nuevo insumo</h3>
          <form onSubmit={crearInsumo}>
            <div className="form-row">
              <div><label>Código</label><input value={nuevo.codigo} onChange={(e) => setNuevo({ ...nuevo, codigo: e.target.value })} required /></div>
              <div><label>Nombre</label><input value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} required /></div>
              <div><label>Unidad</label><input value={nuevo.unidad} onChange={(e) => setNuevo({ ...nuevo, unidad: e.target.value })} /></div>
              <div><label>Costo</label><input type="number" step="0.01" value={nuevo.costo} onChange={(e) => setNuevo({ ...nuevo, costo: e.target.value })} /></div>
              <div><label>Stock mínimo</label><input type="number" step="0.01" value={nuevo.stock_minimo} onChange={(e) => setNuevo({ ...nuevo, stock_minimo: e.target.value })} /></div>
            </div>
            <button type="submit">Guardar insumo</button>
          </form>
        </div>
        <div className="card">
          <h3>Registrar movimiento</h3>
          <form onSubmit={registrarMov}>
            <div className="form-row">
              <div><label>Insumo</label>
                <select value={mov.insumo_id} onChange={(e) => setMov({ ...mov, insumo_id: e.target.value })} required>
                  <option value="">Seleccionar...</option>
                  {insumos.map((i) => <option key={i.id} value={i.id}>{i.nombre}</option>)}
                </select>
              </div>
              <div><label>Almacén</label>
                <select value={mov.almacen_id} onChange={(e) => setMov({ ...mov, almacen_id: e.target.value })} required>
                  <option value="">Seleccionar...</option>
                  {almacenes.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                </select>
              </div>
              <div><label>Tipo</label>
                <select value={mov.tipo} onChange={(e) => setMov({ ...mov, tipo: e.target.value })}>
                  <option value="entrada">Entrada</option>
                  <option value="salida">Salida</option>
                  <option value="ajuste">Ajuste</option>
                </select>
              </div>
              <div><label>Cantidad</label><input type="number" step="0.01" value={mov.cantidad} onChange={(e) => setMov({ ...mov, cantidad: e.target.value })} required /></div>
            </div>
            <button type="submit">Registrar</button>
          </form>
        </div>
      </div>
      <div className="card">
        <h3>Stock de insumos</h3>
        <table>
          <thead><tr><th>Código</th><th>Insumo</th><th>Unidad</th><th>Stock total</th><th>Stock mínimo</th><th>Estado</th></tr></thead>
          <tbody>
            {insumos.map((i) => {
              const st = stockTotal(i)
              return (
                <tr key={i.id}>
                  <td>{i.codigo}</td><td>{i.nombre}</td><td>{i.unidad}</td>
                  <td>{st}</td><td>{i.stock_minimo}</td>
                  <td>{st <= Number(i.stock_minimo) ? <span className="status-inactivo">Bajo</span> : <span className="status-activo">OK</span>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h3>Movimientos recientes</h3>
        <table>
          <thead><tr><th>ID</th><th>Tipo</th><th>Cantidad</th><th>Fecha</th></tr></thead>
          <tbody>
            {movimientos.slice(0, 20).map((m) => (
              <tr key={m.id}>
                <td>{m.id}</td><td>{m.tipo}</td><td>{m.cantidad}</td>
                <td>{new Date(m.creado_en).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
