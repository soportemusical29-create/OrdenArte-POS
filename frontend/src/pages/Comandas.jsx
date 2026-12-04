import { useState, useEffect, useRef } from 'react'
import { api } from '../api.js'
import { imprimirComanda } from '../components/ComandaRecibo.jsx'

export default function Comandas() {
  const [comandas, setComandas] = useState([])
  const [mesas, setMesas] = useState([])
  const [ventas, setVentas] = useState([])
  const [destino, setDestino] = useState('cocina')
  const [soloPendientes, setSoloPendientes] = useState(true)
  const [vista, setVista] = useState('iconos') // 'iconos' | 'lista' | 'detalle'
  const [monitor, setMonitor] = useState(false)
  const [filtroVentas, setFiltroVentas] = useState('hoy')
  const filtroRef = useRef('hoy')
  const [impresora, setImpresora] = useState({})

  const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`
  const rangoVentas = (f) => {
    const fin = new Date(); fin.setHours(23, 59, 59, 999)
    let ini = null
    if (f === 'hoy') { ini = new Date(); ini.setHours(0, 0, 0, 0) }
    else if (f === 'ayer') { ini = new Date(); ini.setDate(ini.getDate() - 1); ini.setHours(0, 0, 0, 0); fin.setDate(fin.getDate() - 1) }
    else if (f === 'semana') { ini = new Date(); ini.setDate(ini.getDate() - 6); ini.setHours(0, 0, 0, 0) }
    return { desde: ini ? isoLocal(ini) : null, hasta: isoLocal(fin) }
  }

  const cargar = async () => {
    const segura = (p) => fetch(p).then((r) => (r.ok ? r.json() : null)).catch(() => null)
    const rango = rangoVentas(filtroRef.current)
    const qVen = new URLSearchParams({ estado: 'cerrado' })
    if (rango.desde) qVen.set('desde', rango.desde)
    if (rango.hasta) qVen.set('hasta', rango.hasta)
    const [com, mesa, ven, cfg] = await Promise.all([
      segura(api('/api/comandas')),
      segura(api('/api/mesas')),
      segura(api(`/api/ordenes?${qVen.toString()}`)),
      segura(api('/api/configuracion')),
    ])
    if (com) setComandas(com)
    if (mesa) setMesas(mesa)
    if (ven) setVentas(ven)
    if (cfg?.impresora) setImpresora(cfg.impresora)
  }

  useEffect(() => { cargar() }, [])
  useEffect(() => {
    if (!monitor) return undefined
    const reloj = setInterval(cargar, 5000)
    return () => clearInterval(reloj)
  }, [monitor])

  const cambiarFiltroVentas = (f) => { filtroRef.current = f; setFiltroVentas(f); cargar() }

  const cambiarEstado = async (id, estado) => {
    await fetch(api(`/api/comandas/${id}/estado?estado=${estado}`), { method: 'POST' })
    cargar()
  }

  const reimprimir = async (comanda) => {
    const nombre = comanda.destino === 'bar' ? impresora.barra : impresora.cocina
    const r = await imprimirComanda(comanda, nombre)
    if (r?.ok) {
      await cambiarEstado(comanda.id, 'enviado')
    } else {
      window.alert(`No se pudo imprimir en ${comanda.destino}. Revisa la impresora configurada.`)
    }
  }

  const badgeEstado = (e) =>
    e === 'pendiente' ? 'tag ambar' : e === 'enviado' ? 'tag verde' : 'tag gris'

  const filtradas = comandas
    .filter((c) => c.destino === destino)
    .filter((c) => !soloPendientes || c.estado === 'pendiente' || c.estado === 'enviado')

  return (
    <div className={monitor ? 'comandas-monitor' : ''}>
      <div className="page-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
        <div><h1>📋 Comandas</h1><p className="sub">Controla lo que va a cocina y bar, y consulta las ventas.</p></div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="badges" style={{ display: 'flex', gap: '0.4rem' }}>
            <button className={vista === 'iconos' ? '' : 'secondary'} onClick={() => setVista('iconos')}>🖼 Iconos</button>
            <button className={vista === 'lista' ? '' : 'secondary'} onClick={() => setVista('lista')}>📄 Lista</button>
            <button className={vista === 'detalle' ? '' : 'secondary'} onClick={() => setVista('detalle')}>🔍 Detalle</button>
          </div>
          <label className="mini" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <input type="checkbox" checked={soloPendientes} onChange={(e) => setSoloPendientes(e.target.checked)} /> Solo activas
          </label>
           <button onClick={cargar}>🔄 Refrescar</button>
          <button className={monitor ? '' : 'secondary'} onClick={() => setMonitor((v) => !v)}>
            {monitor ? '⏹ Salir monitor' : '🖥️ Modo monitor'}
          </button>
        </div>
      </div>

      <div className="card">
        <div className="badges" style={{ marginBottom: '0.3rem', display: 'flex', gap: '0.5rem' }}>
          <button onClick={() => setDestino('cocina')} className={destino === 'cocina' ? '' : 'secondary'}>🍳 Cocina</button>
          <button onClick={() => setDestino('bar')} className={destino === 'bar' ? '' : 'secondary'}>🍹 Bar</button>
        </div>
        <p className="mini"><span className={`comanda-destino ${destino}`}>{destino}</span> — {filtradas.length} comanda(s) en pantalla.{monitor && ' Actualización automática cada 5 segundos.'}</p>
      </div>

      {filtradas.length === 0 && <div className="card"><p className="mini" style={{ textAlign: 'center', padding: '1rem 0' }}>No hay comandas activas para {destino}.</p></div>}

{vista === 'iconos' && (
  <div className="grid-2-inv">
    {filtradas.map((c) => (
      <div className="card comanda-card" key={c.id}>
        <div className="comanda-head">
          <div>
            <strong style={{ fontSize: '1.05rem' }}>{c.folio}</strong>
            {c.mesa_nombre && <div className="mini">Mesa: <strong>{c.mesa_nombre}</strong></div>}
          </div>
          <span className={`tag ${badgeEstado(c.estado)}`}>{c.estado}</span>
        </div>
        <div className="mini" style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>🕒 {new Date(c.creado_en).toLocaleTimeString()}</span>
          <span className={`comanda-destino ${c.destino}`}>{c.destino}</span>
        </div>
        <hr style={{ margin: '0.5rem 0' }} />
        <ul className="comanda-items">
          {(c.detalle || []).map((d) => (
            <li className="comanda-item" key={d.id}>
              {d.producto?.imagen ? (
                <img src={d.producto.imagen} alt={d.producto.nombre} />
              ) : (
                <div className="comanda-item-noimg">🍽️</div>
              )}
              <div className="comanda-item-info">
                <strong>{d.producto?.nombre || `Producto #${d.producto_id}`}</strong>
                {d.observacion && <div className="obs">“{d.observacion}”</div>}
              </div>
              <span className="cant">x{d.cantidad}</span>
            </li>
          ))}
          {(c.detalle || []).length === 0 && <li className="mini">Sin ítems.</li>}
        </ul>
        <div className="comanda-acciones">
          {c.estado === 'pendiente' && (
            <button onClick={() => cambiarEstado(c.id, 'enviado')}>▶ Enviar a {c.destino}</button>
          )}
          <button className="secondary" onClick={() => reimprimir(c)}>🖨️ Reimprimir</button>
          {c.estado === 'enviado' && (
            <button className="secondary" onClick={() => cambiarEstado(c.id, 'impreso')}>✔ Marcar entregado</button>
          )}
          {c.estado === 'impreso' && <span className="mini" style={{ alignSelf: 'center' }}>✅ Comanda entregada</span>}
        </div>
      </div>
    ))}
  </div>
)}

{(vista === 'lista' || vista === 'detalle') && (
  <div className="card">
    <table className="tabla-ventas">
      <thead>
        <tr><th>Folio</th><th>Mesa</th><th>Hora</th><th>Estado</th><th>Productos</th><th>Acciones</th></tr>
      </thead>
      <tbody>
        {filtradas.map((c) => (
          <tr key={c.id}>
            <td><strong>{c.folio}</strong></td>
            <td>{c.mesa_nombre ? `Mesa ${c.mesa_nombre}` : '—'}</td>
            <td className="mini">{new Date(c.creado_en).toLocaleTimeString()}</td>
            <td><span className={`tag ${badgeEstado(c.estado)}`}>{c.estado}</span></td>
            <td className="mini">
              {vista === 'lista'
                ? ((c.detalle || []).map((d) => `${d.producto?.nombre || `#${d.producto_id}`} x${d.cantidad}`).join(', ') || '—')
                : (
                  <ul className="lista-ops" style={{ maxHeight: 'none' }}>
                    {(c.detalle || []).map((d) => (
                      <li key={d.id} style={{ border: 'none', padding: '0.15rem 0' }}>
                        {d.producto?.nombre || `#${d.producto_id}`} <strong>x{d.cantidad}</strong>
                        {d.observacion && <span style={{ color: 'var(--amber)', fontWeight: 700 }}> · “{d.observacion}”</span>}
                      </li>
                    ))}
                    {(c.detalle || []).length === 0 && <li style={{ border: 'none' }} className="mini">Sin ítems.</li>}
                  </ul>
                )}
            </td>
            <td>
              {c.estado === 'pendiente' && (
                <button onClick={() => cambiarEstado(c.id, 'enviado')}>▶ Enviar</button>
              )}
              {c.estado === 'enviado' && (
                <button className="secondary" onClick={() => cambiarEstado(c.id, 'impreso')}>✔ Entregado</button>
              )}
              {c.estado === 'impreso' && <span className="tag verde">✅ entregada</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
)}

      {/* Ventas recientes */}
      <div className="card" style={{ marginTop: '1rem' }}>
        <h3>💰 Ventas {filtroVentas === 'hoy' ? '(hoy)' : filtroVentas === 'ayer' ? '(ayer)' : filtroVentas === 'semana' ? '(7 días)' : '(todas)'}</h3>
        <div className="badges" style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
          {[['hoy', 'Hoy'], ['ayer', 'Ayer'], ['semana', '7 días'], ['todo', 'Todas']].map(([v, l]) => (
            <button key={v} className={filtroVentas === v ? '' : 'secondary'} onClick={() => cambiarFiltroVentas(v)}>{l}</button>
          ))}
        </div>
        {ventas.length === 0 && <p className="mini">Sin ventas en este rango.</p>}
        {ventas.length > 0 && (
          <table className="tabla-ventas">
            <thead><tr><th>Orden</th><th>Mesa</th><th>Fecha</th><th>Total</th><th>Detalle</th></tr></thead>
            <tbody>
              {ventas.map((v) => (
                <tr key={v.id}>
                  <td><strong>#{v.folio}</strong></td>
                  <td>{mesas.find((m) => m.id === v.mesa_id)?.nombre || '—'}</td>
                  <td className="mini">{new Date(v.cerrado_en).toLocaleString('es-MX', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
                  <td><strong>${v.total}</strong></td>
                  <td className="mini">{(v.detalle || []).map((d) => d.producto?.nombre || d.producto_id).join(', ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
