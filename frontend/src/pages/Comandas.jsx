import { useState, useEffect } from 'react'

export default function Comandas() {
  const [comandas, setComandas] = useState([])
  const [destino, setDestino] = useState('cocina')

  const cargar = async () => {
    const r = await fetch('/api/comandas')
    setComandas(await r.json())
  }

  useEffect(() => { cargar() }, [])

  const cambiarEstado = async (id, estado) => {
    await fetch(`/api/comandas/${id}/estado?estado=${estado}`, { method: 'POST' })
    cargar()
  }

  const badge = (e) =>
    e === 'pendiente' ? 'tag ambar' : e === 'impreso' ? 'tag verde' : 'tag gris'

  return (
    <div>
      <h1>Comandanero (Cocina)</h1>
      <div className="card">
        <div className="badges" style={{ marginBottom: '0.5rem' }}>
          <button onClick={() => setDestino('cocina')} className={destino === 'cocina' ? '' : 'secondary'}>Cocina</button>
          <button onClick={() => setDestino('bar')} className={destino === 'bar' ? '' : 'secondary'}>Bar</button>
        </div>
        <p className="mini">Comandas pendientes e impresas para {destino}.</p>
      </div>
      <div className="grid-2-inv">
        {comandas.filter((c) => c.destino === destino).map((c) => (
          <div className="card" key={c.id}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>{c.folio}</strong>
              <span className={`tag ${badge(c.estado)}`}>{c.estado}</span>
            </div>
            <div className="mini">{new Date(c.creado_en).toLocaleTimeString()}</div>
            <hr />
            {c.estado === 'impreso' ? (
              <p className="mini">Comanda ya impresa/entregada.</p>
            ) : (
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button onClick={() => cambiarEstado(c.id, 'impreso')}>Marcar impreso</button>
              </div>
            )}
          </div>
        ))}
        {comandas.filter((c) => c.destino === destino).length === 0 && (
          <p className="mini">No hay comandas para {destino}.</p>
        )}
      </div>
    </div>
  )
}
