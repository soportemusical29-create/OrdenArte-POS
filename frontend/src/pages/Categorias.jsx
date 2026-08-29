import { useState, useEffect } from 'react'

export default function Categorias() {
  const [categorias, setCategorias] = useState([])
  const [nombre, setNombre] = useState('')

  const cargar = async () => {
    const res = await fetch('/api/categorias')
    setCategorias(await res.json())
  }

  useEffect(() => { cargar() }, [])

  const crear = async (e) => {
    e.preventDefault()
    if (!nombre.trim()) return
    await fetch('/api/categorias', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre }),
    })
    setNombre('')
    cargar()
  }

  return (
    <div>
      <h1>Categorías</h1>
      <form className="card" onSubmit={crear}>
        <div className="form-row">
          <div>
            <label>Nombre</label>
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Bebidas" />
          </div>
          <div style={{ justifyContent: 'flex-end' }}>
            <button type="submit">Agregar categoría</button>
          </div>
        </div>
      </form>
      <div className="card">
        <table>
          <thead>
            <tr><th>ID</th><th>Nombre</th><th>Activo</th></tr>
          </thead>
          <tbody>
            {categorias.map((c) => (
              <tr key={c.id}>
                <td>{c.id}</td>
                <td>{c.nombre}</td>
                <td>{c.activo ? 'Sí' : 'No'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
