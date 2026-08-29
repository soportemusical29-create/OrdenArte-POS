import { useState, useEffect } from 'react'

export default function Reservaciones() {
  const [reservaciones, setReservaciones] = useState([])
  const [mesas, setMesas] = useState([])
  const [nueva, setNueva] = useState({ nombre: '', telefono: '', mesa_id: '', personas: 1, fecha: '', estado: 'pendiente', notas: '' })

  const cargar = async () => {
    const [r, m] = await Promise.all([
      fetch('/api/reservaciones').then((r) => r.json()),
      fetch('/api/mesas').then((r) => r.json()),
    ])
    setReservaciones(r); setMesas(m)
  }

  useEffect(() => { cargar() }, [])

  const crear = async (e) => {
    e.preventDefault()
    await fetch('/api/reservaciones', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...nueva, mesa_id: nueva.mesa_id ? Number(nueva.mesa_id) : null, personas: Number(nueva.personas) }),
    })
    setNueva({ nombre: '', telefono: '', mesa_id: '', personas: 1, fecha: '', estado: 'pendiente', notas: '' })
    cargar()
  }

  const estado = async (id, e) => {
    await fetch(`/api/reservaciones/${id}/estado?estado=${e}`, { method: 'POST' })
    cargar()
  }

  const badge = (e) =>
    e === 'pendiente' ? 'tag ambar' : e === 'confirmada' ? 'tag verde' : e === 'cancelada' ? 'tag rojo' : 'tag gris'

  return (
    <div>
      <h1>Reservaciones</h1>
      <div className="grid-2">
        <div className="card">
          <h3>Nueva reservación</h3>
          <form onSubmit={crear}>
            <div className="form-row">
              <div><label>Cliente</label><input value={nueva.nombre} onChange={(e) => setNueva({ ...nueva, nombre: e.target.value })} required /></div>
              <div><label>Teléfono</label><input value={nueva.telefono} onChange={(e) => setNueva({ ...nueva, telefono: e.target.value })} /></div>
              <div><label>Personas</label><input type="number" value={nueva.personas} onChange={(e) => setNueva({ ...nueva, personas: e.target.value })} /></div>
              <div><label>Fecha y hora</label><input type="datetime-local" value={nueva.fecha} onChange={(e) => setNueva({ ...nueva, fecha: e.target.value })} required /></div>
              <div><label>Mesa</label>
                <select value={nueva.mesa_id} onChange={(e) => setNueva({ ...nueva, mesa_id: e.target.value })}>
                  <option value="">Sin asignar</option>
                  {mesas.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                </select>
              </div>
              <div><label>Notas</label><input value={nueva.notas} onChange={(e) => setNueva({ ...nueva, notas: e.target.value })} /></div>
            </div>
            <button type="submit">Crear reservación</button>
          </form>
        </div>
        <div className="card">
          <h3>Próximas reservaciones</h3>
          <table>
            <thead><tr><th>Cliente</th><th>Mesa</th><th>Personas</th><th>Fecha</th><th>Estado</th><th>Acciones</th></tr></thead>
            <tbody>
              {reservaciones.map((r) => (
                <tr key={r.id}>
                  <td>Cliente #{r.cliente_id}</td>
                  <td>{mesas.find((m) => m.id === r.mesa_id)?.nombre || '—'}</td>
                  <td>{r.personas}</td>
                  <td>{new Date(r.fecha).toLocaleString()}</td>
                  <td><span className={badge(r.estado)}>{r.estado}</span></td>
                  <td>
                    {r.estado === 'pendiente' && <button style={{ marginRight: 4 }} onClick={() => estado(r.id, 'confirmada')}>Confirmar</button>}
                    {r.estado !== 'cancelada' && <button className="danger" onClick={() => estado(r.id, 'cancelada')}>Cancelar</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
