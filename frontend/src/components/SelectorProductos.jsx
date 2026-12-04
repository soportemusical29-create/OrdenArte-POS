import { useState, useEffect, useMemo } from 'react'
import { api } from '../api.js'

const iconosCategoria = {
  'BEBIDAS': '🥤', 'ALIMENTOS': '🍽️', 'CORTES': '🥩', 'PAQUETES': '📦',
  'POSTRES': '🍰', 'ENSALADAS': '🥗', 'BOTANAS': '🍟', 'TACOS': '🌮',
  'MARISCOS': '🦐', 'PIZZA': '🍕', 'HAMBURGUESAS': '🍔', 'PADECES': '🌯',
  'GUARNICIONES': '🧆', 'SOPAS': '🍲', 'CAFE': '☕', 'REFRESCOS': '🥤',
  'CERVEZA': '🍺', 'VINO': '🍷', 'DESTILADOS': '🥃', 'EXTRAS': '✨',
  'ENTRADAS': '🍽️', 'ENTRADAS ESPECIALES': '🔥', 'FUERTES': '🍝',
  'PARRILLADAS TRADICIONALES': '🔥', 'CORTES A LA PARRILLA': '🥩',
  'CALIDAD ALTO CHOICE': '⭐', 'DEL MAR': '🦐', 'BURGERS & SHAKES': '🍔',
  'PEPITOS & MÁS': '🥪', 'MENÚ INFANTIL': '🧒', 'POSTRES & CAFÉ': '🍰',
  'DIGESTIVOS': '🥃', 'COCTELERÍA': '🍸', 'CERVEZAS': '🍺',
  'MICHELADAS': '🍺', 'MEZCAL': '🥃', 'VINO DE MESA': '🍷',
  'DESTILADOS · TEQUILA': '🍾', 'DESTILADOS · WHISKY': '🥃',
  'DESTILADOS · VODKA': '🍸', 'DESTILADOS · RON': '🥃',
  'DESTILADOS · BRANDY': '🥃',
}
const icoCat = (n) => {
  const c = (n || '').trim().toUpperCase()
  return iconosCategoria[c] || (c.startsWith('DESTILADOS') ? '🥃' : (c ? c[0] : '🏷️'))
}

const monto = (n) => {
  const v = Number(n) || 0
  return v.toLocaleString('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2 })
}

export default function SelectorProductos({ abierto, productos, onAgregar, onCerrar }) {
  const [categorias, setCategorias] = useState([])
  const [catSel, setCatSel] = useState('todas')
  const [busca, setBusca] = useState('')
  const [categoriasAbiertas, setCategoriasAbiertas] = useState(false)

  useEffect(() => {
    if (!abierto) return
    setCatSel('todas')
    setBusca('')
    setCategoriasAbiertas(false)
    let vivo = true
    fetch(api('/api/categorias'))
      .then((r) => (r.ok ? r.json() : []))
      .then((c) => { if (vivo) setCategorias(c) })
      .catch(() => {})
    return () => { vivo = false }
  }, [abierto])

  const vendibles = useMemo(
    () => (productos || []).filter((p) => Number(p.precio) > 0),
    [productos],
  )

  const q = busca.trim().toLowerCase()
  const visibles = q
    ? vendibles.filter((p) => p.nombre.toLowerCase().includes(q))
    : (catSel === 'todas' ? vendibles : vendibles.filter((p) => p.categoria_id === catSel))

  const conCategoria = categorias.filter((c) => vendibles.some((p) => p.categoria_id === c.id))

  if (!abierto) return null

  return (
    <div className="modal-overlay" onClick={onCerrar}>
      <div className="modal sel-prod-modal" onClick={(e) => e.stopPropagation()}>
        <div className="panel-head">
          <h3 style={{ margin: 0 }}>➕ Agregar producto</h3>
          <button className="secondary" style={{ padding: '0.2rem 0.6rem' }} onClick={onCerrar}>✕</button>
        </div>

        <input
          autoFocus
          placeholder="🔍 Buscar producto por nombre…"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          style={{ marginTop: '0.6rem', width: '100%', fontSize: '1.1rem', padding: '0.7rem 0.8rem' }}
        />

        <button
          type="button"
          className="sel-prod-cats-toggle secondary"
          onClick={() => setCategoriasAbiertas((v) => !v)}
          aria-expanded={categoriasAbiertas}
        >
          {categoriasAbiertas ? '▴ Ocultar categorías' : '▾ Mostrar categorías'}
          <span>{catSel === 'todas' ? 'Todas' : (categorias.find((c) => c.id === catSel)?.nombre || 'Categoría')}</span>
        </button>

        {categoriasAbiertas && <div className="sel-prod-cats">
          <button
            className={`sel-prod-cat ${catSel === 'todas' ? 'activa' : ''}`}
            onClick={() => { setCatSel('todas'); setCategoriasAbiertas(false) }}
          >
            <span className="spc-ico">🍴</span>
            <span className="spc-nom">Todas</span>
            <span className="spc-num">{vendibles.length}</span>
          </button>
          {conCategoria.map((c) => {
            const n = vendibles.filter((p) => p.categoria_id === c.id).length
            return (
              <button
                key={c.id}
                className={`sel-prod-cat ${catSel === c.id ? 'activa' : ''}`}
                onClick={() => { setCatSel(c.id); setCategoriasAbiertas(false) }}
              >
                <span className="spc-ico">{icoCat(c.nombre)}</span>
                <span className="spc-nom">{c.nombre}</span>
                <span className="spc-num">{n}</span>
              </button>
            )
          })}
        </div>}

        <div className="sel-prod-grid">
          {visibles.map((p) => (
            <button key={p.id} className="sel-prod" onClick={() => onAgregar(p.id)}>
              {p.imagen ? <img src={p.imagen} alt={p.nombre} /> : <span className="sel-prod-ico">{icoCat((categorias.find((c) => c.id === p.categoria_id) || {}).nombre)}</span>}
              <span className="sel-prod-nombre">{p.nombre}</span>
              <span className="sel-prod-precio">{monto(p.precio)}</span>
            </button>
          ))}
          {visibles.length === 0 && <p className="mini">Sin productos que coincidan.</p>}
        </div>

        <div className="modal-acciones" style={{ justifyContent: 'space-between', marginTop: '0.6rem' }}>
          <span className="mini">El módulo permanece abierto para seguir agregando.</span>
          <button className="secondary" onClick={onCerrar}>Listo ✅</button>
        </div>
      </div>
    </div>
  )
}
