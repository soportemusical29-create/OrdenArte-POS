import { useState, useEffect } from 'react'
import { api } from '../api.js'
import { Link } from 'react-router-dom'

export default function Inicio() {
  const [resumen, setResumen] = useState(null)
  const [dia, setDia] = useState(null)
  const [cargandoDia, setCargandoDia] = useState(true)

  useEffect(() => {
    const cargar = async () => {
      try {
        const [p, c, m, ch] = await Promise.all([
          fetch(api('/api/productos')).then((r) => r.json()).catch(() => []),
          fetch(api('/api/categorias')).then((r) => r.json()).catch(() => []),
          fetch(api('/api/mesas')).then((r) => r.json()).catch(() => []),
          fetch(api('/api/ordenes')).then((r) => r.json()).catch(() => []),
        ])
        setResumen({
          productos: Array.isArray(p) ? p.length : 0,
          categorias: Array.isArray(c) ? c.length : 0,
          mesas: Array.isArray(m) ? m.length : 0,
          ordenesAbiertas: Array.isArray(ch) ? ch.filter((x) => x.estado === 'abierto').length : 0,
        })
      } catch { setResumen({ productos: 0, categorias: 0, mesas: 0, ordenesAbiertas: 0 }) }
    }
    cargar()

    const cargarDia = async () => {
      setCargandoDia(true)
      const hoy = new Date()
      const desde = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).toISOString()
      const hasta = hoy.toISOString()
      const segura = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      const [turno, abiertas, cerradas] = await Promise.all([
        segura(api('/api/turnos/activo')),
        segura(api('/api/ordenes?estado=abierto')),
        segura(api(`/api/ordenes?estado=cerrado&desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta)}`)),
      ])
      const ventaDia = (cerradas || []).reduce((s, o) => s + (Number(o.total) || 0), 0)
      setDia({
        turno,
        abiertas: Array.isArray(abiertas) ? abiertas : [],
        cerradas: Array.isArray(cerradas) ? cerradas : [],
        ventaDia,
      })
      setCargandoDia(false)
    }
    cargarDia()
  }, [])

  const dinero = (n) => (Number(n) || 0).toLocaleString('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2 })

  const modulos = [
    { to: '/mapa', ico: '🗺️', color: '#e2f0fb', t: 'Mapa de mesas', s: 'Abrir y gestionar mesas' },
    { to: '/venta', ico: '🧾', color: '#fbe9d9', t: 'Venta / POS', s: 'Órdenes, ticket y cobro' },
    { to: '/comandas', ico: '👨‍🍳', color: '#fdf1d6', t: 'Comandanero', s: 'Comandas a cocina y bar' },
    { to: '/productos', ico: '🥘', color: '#e2f4e9', t: 'Productos', s: 'Catálogo del negocio' },
    { to: '/categorias', ico: '🗂️', color: '#eee5fb', t: 'Categorías', s: 'Clasificación de productos' },
    { to: '/inventario', ico: '📦', color: '#fbe4e4', t: 'Inventario', s: 'Insumos y almacenes' },
    { to: '/reservaciones', ico: '📅', color: '#e0f2f5', t: 'Reservaciones', s: 'Clientes y reservas' },
    { to: '/facturacion', ico: '🧮', color: '#f5ecdc', t: 'Facturación', s: 'Facturas CFDI' },
    { to: '/reportes', ico: '📊', color: '#e7eef8', t: 'Reportes', s: 'Ventas y resúmenes' },
  ]

  const stats = [
    { ico: '🥘', color: '#fbe9d9', val: resumen?.productos ?? '—', lbl: 'Productos' },
    { ico: '🗂️', color: '#eee5fb', val: resumen?.categorias ?? '—', lbl: 'Categorías' },
    { ico: '🗺️', color: '#e2f0fb', val: resumen?.mesas ?? '—', lbl: 'Mesas' },
    { ico: '🧾', color: '#e2f4e9', val: resumen?.ordenesAbiertas ?? '—', lbl: 'Órdenes abiertas' },
  ]

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Bienvenido a OrdenArte</h1>
          <p className="sub">Sistema de punto de venta para restaurante — todo tu negocio en un solo lugar.</p>
        </div>
      </div>

      <div className="grid-4">
        {stats.map((s) => (
          <div className="stat-card" key={s.lbl}>
            <span className="stat-ico" style={{ background: s.color }}>{s.ico}</span>
            <span className="stat-val">{s.val}</span>
            <span className="stat-lbl">{s.lbl}</span>
          </div>
        ))}
      </div>

      <h3 style={{ margin: '1.3rem 0 0.7rem', fontSize: '1.05rem' }}>📊 Resumen del día</h3>
      {cargandoDia ? (
        <p className="mini">Cargando resumen del día…</p>
      ) : (
        <div className="card" style={{ padding: '0.9rem 1rem' }}>
          <div className="grid-4">
            <div className="stat-card">
              <span className="stat-ico" style={{ background: '#e2f4e9' }}>💵</span>
              <span className="stat-val">{dinero(dia?.ventaDia)}</span>
              <span className="stat-lbl">Venta del día</span>
            </div>
            <div className="stat-card">
              <span className="stat-ico" style={{ background: dia?.turno ? '#fdeecb' : '#fbe4e4' }}>🕛</span>
              <span className="stat-val">{dia?.turno ? 'Abierto' : 'Sin turno'}</span>
              <span className="stat-lbl">{dia?.turno
                ? `Inicio ${new Date(dia.turno.inicio).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · Fondo ${dinero(dia.turno.fondo_inicial)}`
                : 'No hay turno abierto'}</span>
            </div>
            <div className="stat-card">
              <span className="stat-ico" style={{ background: '#e2f0fb' }}>🧾</span>
              <span className="stat-val">{(dia?.abiertas || []).length}</span>
              <span className="stat-lbl">Cuentas abiertas</span>
            </div>
            <div className="stat-card">
              <span className="stat-ico" style={{ background: '#eee5fb' }}>✅</span>
              <span className="stat-val">{(dia?.cerradas || []).length}</span>
              <span className="stat-lbl">Cuentas cerradas hoy</span>
            </div>
          </div>
          {dia?.turno && (
            <div className="mini" style={{ marginTop: '0.6rem', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
              <span>Ventas turno: <strong>{dinero(dia.turno.ventas)}</strong></span>
              <span>Egresos turno: <strong style={{ color: '#d64545' }}>−{dinero(dia.turno.egresos)}</strong></span>
              <span>Esperado: <strong>{dinero(dia.turno.esperado)}</strong></span>
              {dia.turno.estado === 'cerrado' && <span className="tag verde">Turno cerrado</span>}
            </div>
          )}
        </div>
      )}

      <h3 style={{ margin: '1.2rem 0 0.7rem', fontSize: '1.05rem' }}>Accesos rápidos</h3>
      <div className="grid-3">
        {modulos.map((m) => (
          <Link to={m.to} className="quick-module" key={m.to}>
            <span className="qm-ico" style={{ background: m.color }}>{m.ico}</span>
            <span>
              <span className="qm-t">{m.t}</span>
              <br />
              <span className="qm-s">{m.s}</span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  )
}
