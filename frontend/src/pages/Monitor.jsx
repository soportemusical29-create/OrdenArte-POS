import { useEffect, useState } from 'react'
import { api } from '../api.js'

export default function Monitor() {
  const [destino, setDestino] = useState('cocina')
  const [comandas, setComandas] = useState([])
  const cargar = async () => {
    const r = await fetch(api('/api/comandas')).catch(() => null)
    if (r?.ok) setComandas(await r.json())
  }
  useEffect(() => {
    cargar()
    const reloj = setInterval(cargar, 5000)
    return () => clearInterval(reloj)
  }, [])
  const visibles = comandas.filter((c) => c.destino === destino && c.estado !== 'impreso')
  const cambiarEstado = async (id, estado) => {
    await fetch(api(`/api/comandas/${id}/estado?estado=${estado}`), { method: 'POST' })
    cargar()
  }
  return (
    <div className="monitor-pantalla">
      <div className="monitor-cabecera">
        <div><h1>{destino === 'cocina' ? '🍳 Cocina' : '🍹 Barra'}</h1><p>OrdenArte · actualización automática</p></div>
        <div>
          <button className={destino === 'cocina' ? '' : 'secondary'} onClick={() => setDestino('cocina')}>Cocina</button>
          <button className={destino === 'bar' ? '' : 'secondary'} onClick={() => setDestino('bar')}>Barra</button>
        </div>
      </div>
      <div className="monitor-grid">
        {visibles.map((c) => (
          <article className={`monitor-comanda ${c.estado}`} key={c.id}>
            <header><strong>{c.folio}</strong><span>{c.mesa_nombre || 'Mostrador'}</span></header>
            <ul>{(c.detalle || []).map((d) => <li key={d.id}><b>x{d.cantidad}</b> {d.producto?.nombre || `Producto #${d.producto_id}`}</li>)}</ul>
            <footer>
              {c.estado === 'pendiente' && <button onClick={() => cambiarEstado(c.id, 'enviado')}>▶ En proceso</button>}
              {c.estado === 'enviado' && <button onClick={() => cambiarEstado(c.id, 'impreso')}>✅ Entregada</button>}
            </footer>
          </article>
        ))}
        {!visibles.length && <div className="monitor-vacio">No hay comandas pendientes.</div>}
      </div>
    </div>
  )
}
