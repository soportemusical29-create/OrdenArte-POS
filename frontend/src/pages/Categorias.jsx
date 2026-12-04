import { useState, useEffect } from 'react'
import { api } from '../api.js'

export default function Categorias() {
  const [categorias, setCategorias] = useState([])
  const [nombre, setNombre] = useState('')
  const [destino, setDestino] = useState('cocina')

  const cargar = async () => {
    const res = await fetch(api('/api/categorias'))
    setCategorias(await res.json())
  }

  useEffect(() => { cargar() }, [])

  const crear = async (e) => {
    e.preventDefault()
    if (!nombre.trim()) return
    await fetch(api('/api/categorias'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre, destino }),
    })
    setNombre('')
    setDestino('cocina')
    cargar()
  }

  const cambiarDestino = async (categoria, nuevoDestino) => {
    const r = await fetch(api(`/api/categorias/${categoria.id}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ destino: nuevoDestino }),
    })
    if (r.ok) cargar()
  }

  return (
    <div>
      <div className="page-head">
        <div><h1>🗂️ Categorías</h1><p className="sub">Define si cada categoría imprime su comanda en Cocina o Barra.</p></div>
      </div>
      <form className="card" onSubmit={crear}>
        <div className="form-row">
          <div>
            <label>Nombre</label>
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Bebidas" />
          </div>
          <div>
            <label>Imprimir comanda en</label>
            <select value={destino} onChange={(e) => setDestino(e.target.value)}>
              <option value="cocina">🍳 Cocina</option>
              <option value="bar">🍹 Barra</option>
            </select>
          </div>
          <div style={{ justifyContent: 'flex-end' }}>
            <button type="submit">Agregar categoría</button>
          </div>
        </div>
      </form>
      <div className="card">
        <table>
          <thead>
            <tr><th>ID</th><th>Nombre</th><th>Imprime en</th><th>Activo</th></tr>
          </thead>
          <tbody>
            {categorias.map((c) => (
              <tr key={c.id}>
                <td>{c.id}</td>
                <td>{c.nombre}</td>
                <td>
                  <select value={c.destino || 'cocina'} onChange={(e) => cambiarDestino(c, e.target.value)}>
                    <option value="cocina">🍳 Cocina</option>
                    <option value="bar">🍹 Barra</option>
                  </select>
                </td>
                <td>{c.activo ? 'Sí' : 'No'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
