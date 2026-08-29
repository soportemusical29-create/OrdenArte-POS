import { Routes, Route, NavLink } from 'react-router-dom'
import Productos from './pages/Productos.jsx'
import Categorias from './pages/Categorias.jsx'
import Inicio from './pages/Inicio.jsx'

export default function App() {
  return (
    <div className="app">
      <nav className="sidebar">
        <div className="brand">Soft Restaurant POS</div>
        <NavLink to="/" end>Inicio</NavLink>
        <NavLink to="/productos">Productos</NavLink>
        <NavLink to="/categorias">Categorías</NavLink>
      </nav>
      <main className="content">
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/productos" element={<Productos />} />
          <Route path="/categorias" element={<Categorias />} />
        </Routes>
      </main>
    </div>
  )
}
