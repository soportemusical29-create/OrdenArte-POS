import { useState, useEffect, useRef } from 'react'
import { api } from '../api.js'

export default function Reservaciones() {
  const [reservaciones, setReservaciones] = useState([])
  const [mesas, setMesas] = useState([])
  const [clientes, setClientes] = useState([])
  const [editando, setEditando] = useState(null) // reservación en edición (id) o null
  const [aviso, setAviso] = useState('')
  const [nueva, setNueva] = useState({ nombre: '', telefono: '', email: '', mesa_id: '', personas: 1, fecha: '', estado: 'pendiente', notas: '' })
  const mapaRef = useRef(null)

  const hoyISO = () => {
    const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
    return d.toISOString().slice(0, 16)
  }

  const cargar = async () => {
    const [r, m, c] = await Promise.all([
      fetch(api('/api/reservaciones')).then((x) => (x.ok ? x.json() : [])),
      fetch(api('/api/mesas')).then((x) => (x.ok ? x.json() : [])),
      fetch(api('/api/clientes')).then((x) => (x.ok ? x.json() : [])),
    ])
    setReservaciones(r); setMesas(m); setClientes(c)
  }

  useEffect(() => { cargar() }, [])

  const nombreCliente = (r) => {
    if (r.cliente_id) return clientes.find((x) => x.id === r.cliente_id)?.nombre || `Cliente #${r.cliente_id}`
    return (clientes.find((x) => x.id === r.cliente_id)?.nombre) || '—'
  }

  const reservadaEn = (mesa_id) => reservaciones.some((x) => x.mesa_id === mesa_id && !['cancelada', 'cumplida'].includes(x.estado))

  const estadoMesa = (m) => {
    if (Number(nueva.mesa_id) === m.id) return 'seleccionada'
    return reservadaEn(m.id) ? 'reservada' : 'libre'
  }

  const seleccionarMesa = (m) => setNueva({ ...nueva, mesa_id: m.id })

  const crearActualizar = async (e) => {
    e.preventDefault()
    if (!nueva.nombre.trim()) { setAviso('El nombre del cliente es obligatorio'); return }
    const body = {
      ...nueva,
      mesa_id: nueva.mesa_id ? Number(nueva.mesa_id) : null,
      personas: Number(nueva.personas) || 1,
      fecha: nueva.fecha ? new Date(nueva.fecha).toISOString() : undefined,
    }
    const url = editando ? api(`/api/reservaciones/${editando}`) : api('/api/reservaciones')
    const r = await fetch(url, {
      method: editando ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!r.ok) { setAviso(r.status === 400 ? 'Datos inválidos' : 'No se pudo guardar'); return }
    setAviso('')
    setNueva({ nombre: '', telefono: '', email: '', mesa_id: '', personas: 1, fecha: '', estado: 'pendiente', notas: '' })
    setEditando(null)
    cargar()
  }

  const iniciarEdicion = (r) => {
    setEditando(r.id)
    const cl = r.cliente_id ? clientes.find((x) => x.id === r.cliente_id) : null
    setNueva({
      nombre: cl?.nombre || '',
      telefono: cl?.telefono || '',
      email: cl?.email || '',
      mesa_id: r.mesa_id || '',
      personas: r.personas || 1,
      fecha: (r.fecha || '').slice(0, 16),
      estado: r.estado || 'pendiente',
      notas: r.notas || '',
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const cancelarEdicion = () => { setEditando(null); setNueva({ nombre: '', telefono: '', email: '', mesa_id: '', personas: 1, fecha: '', estado: 'pendiente', notas: '' }) }

  const estado = async (id, e) => {
    await fetch(api(`/api/reservaciones/${id}/estado?estado=${e}`), { method: 'POST' })
    cargar()
  }

  const borrar = async (id) => {
    if (!confirm('¿Eliminar esta reservación?')) return
    await fetch(api(`/api/reservaciones/${id}`), { method: 'DELETE' })
    if (editando === id) cancelarEdicion()
    cargar()
  }

  const badge = (e) =>
    e === 'pendiente' ? 'tag ambar' : e === 'confirmada' ? 'tag verde' : e === 'cancelada' ? 'tag rojo' : 'tag gris'

  const limpiarMesa = () => setNueva({ ...nueva, mesa_id: '' })

  return (
    <div>
      <div className="page-head">
        <div><h1>📅 Reservaciones</h1><p className="sub">Registra clientes y aparta mesas desde el mapa.</p></div>
      </div>

      {aviso && <div className="alerta">{aviso}</div>}

      <div className="grid-2">
        <div className="card">
          <h3>{editando ? `Editar reservación #${editando}` : 'Nueva reservación'}</h3>
          <form onSubmit={crearActualizar}>
            <div className="form-row">
              <div><label>Cliente</label><input value={nueva.nombre} onChange={(e) => setNueva({ ...nueva, nombre: e.target.value })} required /></div>
              <div><label>Teléfono</label><input value={nueva.telefono} onChange={(e) => setNueva({ ...nueva, telefono: e.target.value })} /></div>
              <div><label>Email (opcional)</label><input type="email" value={nueva.email} onChange={(e) => setNueva({ ...nueva, email: e.target.value })} /></div>
              <div><label>Personas</label><input type="number" min="1" value={nueva.personas} onChange={(e) => setNueva({ ...nueva, personas: e.target.value })} /></div>
              <div><label>Fecha y hora</label><input type="datetime-local" value={nueva.fecha} onChange={(e) => setNueva({ ...nueva, fecha: e.target.value })} required /></div>
              <div>
                <label>Estado</label>
                <select value={nueva.estado} onChange={(e) => setNueva({ ...nueva, estado: e.target.value })}>
                  {['pendiente', 'confirmada', 'cancelada', 'cumplida'].map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
              </div>
              <div style={{ flex: '1 1 100%' }}><label>Notas</label><input value={nueva.notas} onChange={(e) => setNueva({ ...nueva, notas: e.target.value })} /></div>
            </div>

            <h4 style={{ margin: '0.8rem 0 0.4rem' }}>Mesa asignada
              {nueva.mesa_id && <span className="tag verde" style={{ marginLeft: 8 }}>{(mesas.find((m) => m.id === Number(nueva.mesa_id))?.nombre) || 'Mesa'}</span>}
            </h4>
            <div className="mapa mapa-reservas" ref={mapaRef}>
              {mesas.filter((m) => m.activo).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`mesa-pin tipo-${m.tipo} ${estadoMesa(m)}`}
                  style={{
                    left: m.posicion_x || 0,
                    top: m.posicion_y || 0,
                    width: m.ancho || 84,
                    height: m.alto || 58,
                    backgroundImage: m.imagen ? `url('${m.imagen}')` : undefined,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    borderRadius: m.tipo === 'redonda' ? '50%' : undefined,
                  }}
                  title={`${m.nombre} (${m.capacidad})${reservadaEn(m.id) ? ' — ya tiene reservación' : ''}`}
                  onClick={() => seleccionarMesa(m)}
                >
                  {!m.imagen && m.nombre}
                  {m.imagen && <span className="mesa-nombre-chip">{m.nombre}</span>}
                </button>
              ))}
              {mesas.filter((m) => m.activo).length === 0 && <p className="mini" style={{ paddingTop: 200 }}>No hay mesas en el mapa.</p>}
            </div>
            <p className="mini" style={{ marginTop: '0.4rem' }}>
              Toca una mesa del plano para asignarla · <button type="button" className="secondary" style={{ padding: '0.1rem 0.5rem' }} onClick={limpiarMesa}>Quitar mesa</button>
            </p>

            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.7rem' }}>
              <button type="submit">{editando ? '💾 Guardar cambios' : 'Crear reservación'}</button>
              {editando && <button type="button" className="secondary" onClick={cancelarEdicion}>Cancelar edición</button>}
            </div>
          </form>
        </div>

        <div className="card">
          <h3>Próximas reservaciones</h3>
          <table>
            <thead><tr><th>Cliente</th><th>Mesa</th><th>Personas</th><th>Fecha</th><th>Estado</th><th>Acciones</th></tr></thead>
            <tbody>
              {reservaciones.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{nombreCliente(r)}</strong>
                    {clientes.find((x) => x.id === r.cliente_id)?.email && <div className="obs">{clientes.find((x) => x.id === r.cliente_id).email}</div>}
                    {r.notas && <div className="obs">“{r.notas}”</div>}
                  </td>
                  <td>{mesas.find((m) => m.id === r.mesa_id)?.nombre || '—'}</td>
                  <td>{r.personas}</td>
                  <td className="mini">{new Date(r.fecha).toLocaleString('es-MX', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
                  <td><span className={badge(r.estado)}>{r.estado}</span></td>
                  <td>
                    <div className="acciones-linea">
                      <button title="Editar" onClick={() => iniciarEdicion(r)}>✏️</button>
                      {r.estado === 'pendiente' && <button title="Confirmar" onClick={() => estado(r.id, 'confirmada')}>✅</button>}
                      {(r.estado === 'pendiente' || r.estado === 'confirmada') && <button className="danger" title="Cancelar" onClick={() => estado(r.id, 'cancelada')}>✖️</button>}
                      {r.estado === 'cumplida' && <span className="tag verde">✅</span>}
                      <button className="danger" title="Eliminar" onClick={() => borrar(r.id)}>🗑️</button>
                    </div>
                  </td>
                </tr>
              ))}
              {reservaciones.length === 0 && <tr><td colSpan="6" className="mini">Sin reservaciones.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}