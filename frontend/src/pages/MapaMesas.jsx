import { useState, useEffect } from 'react'

const estados = (cheques) => {
  const mapa = {}
  cheques.forEach((c) => {
    if (c.mesa_id != null && c.estado === 'abierto') mapa[c.mesa_id] = 'ocupada'
  })
  return mapa
}

export default function MapaMesas() {
  const [mesas, setMesas] = useState([])
  const [cheques, setCheques] = useState([])
  const [reporte, setReporte] = useState(null)

  const cargar = async () => {
    const [m, c] = await Promise.all([
      fetch('/api/mesas').then((r) => r.json()),
      fetch('/api/cheques').then((r) => r.json()),
    ])
    setMesas(m)
    setCheques(c)
  }

  useEffect(() => { cargar() }, [])

  const estadoMesa = (id) => (estados(cheques)[id] ? 'ocupada' : 'libre')

  const abrirCheque = async (mesa) => {
    const body = { mesa_id: mesa.id, items: [] }
    await fetch('/api/cheques', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    cargar()
  }

  return (
    <div>
      <h1>Mapa de Mesas</h1>
      <div style={{ marginBottom: '1rem' }}>
        {mesas.map((m) => (
          <button
            key={m.id}
            className={`mesa-pin tipo-${m.tipo} ${estadoMesa(m.id)}`}
            style={{ left: m.posicion_x + 60, top: m.posicion_y + 60 }}
            title={`${m.nombre} (${m.capacidad}) - ${estadoMesa(m.id)}`}
            onClick={() => estadoMesa(m.id) === 'libre' && abrirCheque(m)}
          >
            {m.nombre}
          </button>
        ))}
        {mesas.length === 0 && <p className="mini">No hay mesas registradas.</p>}
      </div>
      <div className="badges" style={{ marginBottom: '1rem' }}>
        <span className="tag verde">Libre</span>
        <span className="tag rojo">Ocupada</span>
        <span className="mini">(clic en una mesa libre para abrir cheque)</span>
      </div>
      <div className="card">
        <h3>Cheques abiertos</h3>
        <table>
          <thead><tr><th>Folio</th><th>Mesa</th><th>Subtotal</th><th>IVA</th><th>Total</th></tr></thead>
          <tbody>
            {cheques.filter((c) => c.estado === 'abierto').map((c) => (
              <tr key={c.id}>
                <td>#{c.folio}</td>
                <td>{mesas.find((m) => m.id === c.mesa_id)?.nombre || '—'}</td>
                <td>${c.subtotal}</td>
                <td>${c.iva}</td>
                <td>${c.total}</td>
              </tr>
            ))}
            {cheques.filter((c) => c.estado === 'abierto').length === 0 && (
              <tr><td colSpan="5" className="mini">Sin cheques abiertos</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
