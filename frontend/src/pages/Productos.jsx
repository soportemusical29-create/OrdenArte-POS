import { useState, useEffect, useRef } from 'react'
import { api } from '../api.js'
import SubirImagen from '../components/SubirImagen.jsx'

const vacio = { codigo: '', nombre: '', descripcion: '', precio: '', costo: '', categoria_id: '', imagen: '' }

export default function Productos() {
  const [productos, setProductos] = useState([])
  const [categorias, setCategorias] = useState([])
  const [form, setForm] = useState(vacio)
  const [editando, setEditando] = useState(null)
  const [edit, setEdit] = useState(vacio)
  const [importando, setImportando] = useState(false)
  const [resultado, setResultado] = useState(null)
  const [sinImagen, setSinImagen] = useState(null)
  const [asignando, setAsignando] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const fileRef = useRef(null)

  const cargar = async () => {
    const [p, c] = await Promise.all([
      fetch(api('/api/productos')).then((r) => r.json()),
      fetch(api('/api/categorias')).then((r) => r.json()),
    ])
    setProductos(p)
    setCategorias(c)
  }

  useEffect(() => { cargar() }, [])

  const revisarSinImagen = async () => {
    try {
      const r = await fetch(api('/api/productos/sin-imagen')).then((res) => res.json())
      setSinImagen(r)
    } catch { /* silencioso */ }
  }

  useEffect(() => { revisarSinImagen() }, [productos])

  const asignarGenericas = async () => {
    setAsignando(true)
    setResultado(null)
    try {
      const r = await fetch(api('/api/productos/asignar-genericas'), { method: 'POST' })
      const data = await r.json()
      if (!r.ok) throw new Error(data.detail || 'Error al asignar')
      setResultado({ genericas: data })
      cargar()
    } catch (err) {
      setResultado({ error: err.message })
    } finally {
      setAsignando(false)
    }
  }

  const cambiar = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const guardar = async (e) => {
    e.preventDefault()
    const body = {
      ...form,
      precio: Number(form.precio) || 0,
      costo: Number(form.costo) || 0,
      categoria_id: form.categoria_id ? Number(form.categoria_id) : null,
      comanda: true,
    }
    await fetch(api('/api/productos'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    setForm(vacio)
    cargar()
  }

  const abrirEdicion = (p) => {
    setEditando(p)
    setEdit({
      codigo: p.codigo, nombre: p.nombre, descripcion: p.descripcion || '',
      precio: p.precio, costo: p.costo, categoria_id: p.categoria_id || '',
      imagen: p.imagen || '',
    })
  }

  const guardarEdicion = async () => {
    const body = {
      nombre: edit.nombre,
      descripcion: edit.descripcion,
      precio: Number(edit.precio) || 0,
      costo: Number(edit.costo) || 0,
      categoria_id: edit.categoria_id ? Number(edit.categoria_id) : null,
      imagen: edit.imagen || null,
    }
    await fetch(api(`/api/productos/${editando.id}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    setEditando(null)
    cargar()
  }

  const subirExcel = async (e) => {
    const archivo = e.target.files && e.target.files[0]
    if (!archivo) return
    e.target.value = ''
    setImportando(true)
    setResultado(null)
    const form = new FormData()
    form.append('file', archivo)
    try {
      const r = await fetch(api('/api/productos/importar'), { method: 'POST', body: form })
      const data = await r.json()
      if (!r.ok) throw new Error(data.detail || 'Error al procesar el archivo')
      setResultado(data)
      cargar()
    } catch (err) {
      setResultado({ error: err.message })
    } finally {
      setImportando(false)
    }
  }

  const exportarExcel = async () => {
    try {
      const r = await fetch(api('/api/productos/exportar'))
      if (!r.ok) throw new Error('Error al exportar')
      const blob = await r.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'productos_catalogo.xlsx'
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setResultado({ error: err.message })
    }
  }

  const filtrados = (() => {
    const q = busqueda.trim().toLowerCase()
    if (!q) return productos
    return productos.filter((p) =>
      (p.nombre || '').toLowerCase().includes(q) || (p.codigo || '').toLowerCase().includes(q)
    )
  })()

  return (
    <div>
      <div className="page-head">
        <div><h1>🥘 Productos</h1><p className="sub">Administra el catálogo de platillos y bebidas con sus imágenes.</p></div>
        <div className="form-row">
          <input ref={fileRef} type="file" accept=".xlsx,.xlsm" hidden onChange={subirExcel} />
          <button className="secondary" onClick={() => fileRef.current?.click()} disabled={importando}>
            {importando ? '⏳ Importando…' : '📥 Importar (Excel)'}
          </button>
          <button className="secondary" onClick={exportarExcel}>📤 Exportar catálogo</button>
          {sinImagen != null && (
            <button onClick={asignarGenericas} disabled={asignando || sinImagen.total === 0}>
              {asignando ? '⏳ Asignando…' : `🖼️ Asignar genéricas (faltan ${sinImagen.total})`}
            </button>
          )}
        </div>
      </div>

      {resultado && (resultado.error || resultado.genericas?.asignados === 0) && (resultado.error ? (
        <div className="card" style={{ borderLeft: '4px solid #e74c3c' }}>
          <strong>Error:</strong> {resultado.error}
        </div>
      ) : (
        <div className="card" style={{ borderLeft: '4px solid #27ae60' }}>
          <strong>No hay imágenes pendientes.</strong> Todos los productos ya tienen imagen.
        </div>
      ))}
      {resultado?.genericas?.asignados > 0 && (
        <div className="card" style={{ borderLeft: '4px solid #27ae60' }}>
          <h3>Imágenes genéricas asignadas: {resultado.genericas.asignados}</h3>
          <p className="mini">
            {Object.entries(resultado.genericas.por_imagen).map(([k, v]) => `${k}: ${v}`).join(' · ')}
          </p>
        </div>
      )}

      {resultado && (resultado.error ? (
        <div className="card" style={{ borderLeft: '4px solid #e74c3c' }}>
          <strong>Error:</strong> {resultado.error}
        </div>
      ) : (
        <div className="card" style={{ borderLeft: '4px solid #27ae60' }}>
          <h3>Resultado de la importación</h3>
          <p className="mini">Se empareja por <b>Código</b>. Actualiza <b>Categoría</b>, <b>Precio</b>, <b>Costo</b> y <b>Descripción</b> (las celdas vacías se ignoran).</p>
          <p>
            ✅ Productos actualizados: <b>{resultado.actualizados}</b>
            {resultado.sin_codigo > 0 && <span> · ⚠️ Filas sin código: {resultado.sin_codigo}</span>}
          </p>
          {resultado.categorias_creadas_total > 0 && (
            <p className="mini" style={{ color: '#2980b9' }}>
              Categorías creadas ({resultado.categorias_creadas_total}): {resultado.categorias_creadas.join(', ')}
            </p>
          )}
          {resultado.no_encontrados_total > 0 && (
            <p className="mini" style={{ color: '#c0392b' }}>
              Códigos no encontrados en el catálogo ({resultado.no_encontrados_total}):{' '}
              {resultado.no_encontrados.join(', ')}
            </p>
          )}
          {resultado.invalidos_total > 0 && (
            <p className="mini" style={{ color: '#c0392b' }}>
              Valores inválidos ({resultado.invalidos_total}): {resultado.invalidos.join(', ')}
            </p>
          )}
        </div>
      ))}

      <form className="card" onSubmit={guardar}>
        <h3>➕ Nuevo producto</h3>
        <div className="form-row" style={{ alignItems: 'flex-start' }}>
          <div style={{ minWidth: 200 }}>
            <label>Imagen</label>
            <SubirImagen valor={form.imagen} onChange={(imagen) => setForm({ ...form, imagen })} placeholder="producto" altura={80} />
          </div>
          <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem' }}>
            <div><label>Código</label><input name="codigo" value={form.codigo} onChange={cambiar} required /></div>
            <div><label>Nombre</label><input name="nombre" value={form.nombre} onChange={cambiar} required /></div>
            <div><label>Descripción</label><input name="descripcion" value={form.descripcion} onChange={cambiar} style={{ gridColumn: '1 / -1' }} /></div>
            <div><label>Precio</label><input name="precio" type="number" step="0.01" value={form.precio} onChange={cambiar} required /></div>
            <div><label>Costo</label><input name="costo" type="number" step="0.01" value={form.costo} onChange={cambiar} /></div>
            <div><label>Categoría</label>
              <select name="categoria_id" value={form.categoria_id} onChange={cambiar}>
                <option value="">Sin categoría</option>
                {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}><button type="submit">Guardar</button></div>
          </div>
        </div>
      </form>

      <div className="card">
        <div className="form-row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0 }}>Catálogo</h3>
          <input
            type="search"
            placeholder="🔍 Buscar por nombre o código…"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            style={{ width: 320 }}
          />
        </div>
        {productos.length === 0 && <p className="mini">No hay productos.</p>}
        <div className="grid-4">
          {filtrados.map((p) => (
            <div className="prod-card" key={p.id}>
              {p.imagen ? (
                <img className="prod-card-img" src={p.imagen} alt={p.nombre} />
              ) : (
                <div className="prod-card-noimg">🍽️</div>
              )}
              <div className="prod-card-body">
                <strong>{p.nombre}</strong>
                <span className="mini">{categorias.find((c) => c.id === p.categoria_id)?.nombre || 'Sin categoría'}</span>
                <span className="prod-card-precio">${p.precio}</span>
                <div className="prod-card-acciones">
                  <button onClick={() => abrirEdicion(p)}>✏️ Editar</button>
                </div>
              </div>
            </div>
          ))}
        </div>
        {busqueda.trim() && productos.length > 0 && (
          <p className="mini">{filtrados.length} de {productos.length} productos</p>
        )}
      </div>

      {editando && (
        <div className="modal-overlay" onClick={() => setEditando(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Editar «{editando.nombre}»</h3>
            <label>Nombre</label>
            <input value={edit.nombre} onChange={(e) => setEdit({ ...edit, nombre: e.target.value })} />
            <label>Descripción</label>
            <input value={edit.descripcion} onChange={(e) => setEdit({ ...edit, descripcion: e.target.value })} />
            <div className="form-row" style={{ marginTop: '0.5rem' }}>
              <div><label>Precio</label><input type="number" step="0.01" value={edit.precio} onChange={(e) => setEdit({ ...edit, precio: e.target.value })} /></div>
              <div><label>Costo</label><input type="number" step="0.01" value={edit.costo} onChange={(e) => setEdit({ ...edit, costo: e.target.value })} /></div>
              <div><label>Categoría</label>
                <select value={edit.categoria_id} onChange={(e) => setEdit({ ...edit, categoria_id: e.target.value })}>
                  <option value="">Sin categoría</option>
                  {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select>
              </div>
            </div>
            <label style={{ marginTop: '0.4rem' }}>Imagen del plato</label>
            <SubirImagen valor={edit.imagen} onChange={(imagen) => setEdit({ ...edit, imagen })} placeholder={edit.nombre || 'plato'} />
            <div className="modal-acciones">
              <button onClick={guardarEdicion}>💾 Guardar</button>
              <button className="secondary" onClick={() => setEditando(null)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
