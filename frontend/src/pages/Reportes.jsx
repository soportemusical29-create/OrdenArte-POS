import { useState, useEffect } from 'react'

export default function Reportes() {
  const [ventas, setVentas] = useState(null)
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')

  const cargar = async (d, h) => {
    let url = '/api/reportes/ventas'
    const params = []
    if (d) params.push(`desde=${d}`)
    if (h) params.push(`hasta=${h}`)
    if (params.length) url += '?' + params.join('&')
    setVentas(await fetch(url).then((r) => r.json()))
  }

  useEffect(() => { cargar() }, [])

  const filtrar = (e) => { e.preventDefault(); cargar(desde, hasta) }

  return (
    <div>
      <h1>Reportes</h1>
      <div className="card">
        <h3>Ventas</h3>
        <form onSubmit={filtrar} className="form-row" style={{ alignItems: 'flex-end' }}>
          <div><label>Desde</label><input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></div>
          <div><label>Hasta</label><input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></div>
          <button type="submit">Filtrar</button>
        </form>
        {ventas && (
          <div style={{ marginTop: '1rem' }}>
            <div className="total-box">Total: ${ventas.total_general}</div>
            <p className="mini">Número de cheques: {ventas.num_cheques}</p>
          </div>
        )}
      </div>
      <div className="card">
        <h3>Resumen del sistema</h3>
        <p className="mini">Módulos integrados: Ventas/POS, Mapa de mesas, Comandanero, Inventario, Reservaciones, Facturación, Reportes, Usuarios.</p>
      </div>
    </div>
  )
}
