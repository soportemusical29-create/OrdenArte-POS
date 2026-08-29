import { useState, useEffect } from 'react'

export default function Productos() {
  const [productos, setProductos] = useState([])
  const [categorias, setCategorias] = useState([])
  const [form, setForm] = useState({
    codigo: '', nombre: '', descripcion: '', precio: '',
    costo: '', categoria_id: '', comanda: true,
  })

  const cargar = async () => {
    const [p, c] = await Promise.all([
      fetch('/api/productos').then((r) => r.json()),
      fetch('/api/categorias').then((r) => r.json()),
    ])
    setProductos(p)
    setCategorias(c)
  }

  useEffect(() => { cargar() }, [])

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
    await fetch('/api/productos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    setForm({ codigo: '', nombre: '', descripcion: '', precio: '', costo: '', categoria_id: '', comanda: true })
    cargar()
  }

  return (
    <div>
      <h1>Productos</h1>
      <form className="card" onSubmit={guardar}>
        <div className="form-row">
          <div><label>Código</label><input name="codigo" value={form.codigo} onChange={cambiar} required /></div>
          <div><label>Nombre</label><input name="nombre" value={form.nombre} onChange={cambiar} required style={{ width: 250 }} /></div>
          <div><label>Descripción</label><input name="descripcion" value={form.descripcion} onChange={cambiar} /></div>
          <div><label>Precio</label><input name="precio" type="number" step="0.01" value={form.precio} onChange={cambiar} required /></div>
          <div><label>Costo</label><input name="costo" type="number" step="0.01" value={form.costo} onChange={cambiar} /></div>
          <div>
            <label>Categoría</label>
            <select name="categoria_id" value={form.categoria_id} onChange={cambiar}>
              <option value="">Sin categoría</option>
              {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </div>
          <div style={{ justifyContent: 'flex-end' }}><button type="submit">Guardar</button></div>
        </div>
      </form>
      <div className="card">
        <table>
          <thead>
            <tr><th>Código</th><th>Nombre</th><th>Descripción</th><th>Precio</th><th>Costo</th><th>Categoría</th><th>Comanda</th></tr>
          </thead>
          <tbody>
            {productos.map((p) => (
              <tr key={p.id}>
                <td>{p.codigo}</td>
                <td>{p.nombre}</td>
                <td>{p.descripcion}</td>
                <td>${p.precio}</td>
                <td>${p.costo}</td>
                <td>{categorias.find((c) => c.id === p.categoria_id)?.nombre || '—'}</td>
                <td>{p.comanda ? 'Sí' : 'No'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
