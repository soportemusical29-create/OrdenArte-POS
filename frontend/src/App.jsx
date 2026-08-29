import { Routes, Route, NavLink } from 'react-router-dom'
import Inicio from './pages/Inicio.jsx'
import Productos from './pages/Productos.jsx'
import Categorias from './pages/Categorias.jsx'
import MapaMesas from './pages/MapaMesas.jsx'
import Venta from './pages/Venta.jsx'
import Comandas from './pages/Comandas.jsx'
import Inventario from './pages/Inventario.jsx'
import Reservaciones from './pages/Reservaciones.jsx'
import Facturacion from './pages/Facturacion.jsx'
import Reportes from './pages/Reportes.jsx'

export default function App() {
  return (
    <div className="app">
      <nav className="sidebar">
        <div className="brand">Soft Restaurant POS</div>
        <NavLink to="/" end>Inicio</NavLink>
        <NavLink to="/mapa">Mapa de mesas</NavLink>
        <NavLink to="/venta">Venta / POS</NavLink>
        <NavLink to="/comandas">Comandanero</NavLink>
        <NavLink to="/productos">Productos</NavLink>
        <NavLink to="/categorias">Categorías</NavLink>
        <NavLink to="/inventario">Inventario</NavLink>
        <NavLink to="/reservaciones">Reservaciones</NavLink>
        <NavLink to="/facturacion">Facturación</NavLink>
        <NavLink to="/reportes">Reportes</NavLink>
      </nav>
      <main className="content">
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/mapa" element={<MapaMesas />} />
          <Route path="/venta" element={<Venta />} />
          <Route path="/comandas" element={<Comandas />} />
          <Route path="/productos" element={<Productos />} />
          <Route path="/categorias" element={<Categorias />} />
          <Route path="/inventario" element={<Inventario />} />
          <Route path="/reservaciones" element={<Reservaciones />} />
          <Route path="/facturacion" element={<Facturacion />} />
          <Route path="/reportes" element={<Reportes />} />
        </Routes>
      </main>
    </div>
  )
}
