import { useState, useEffect } from 'react'
import { Routes, Route, NavLink, useNavigate } from 'react-router-dom'
import { useAuth, AuthProvider } from './auth.jsx'
import Inicio from './pages/Inicio.jsx'
import Productos from './pages/Productos.jsx'
import Categorias from './pages/Categorias.jsx'
import MapaMesas from './pages/MapaMesas.jsx'
import Venta from './pages/Venta.jsx'
import Comandas from './pages/Comandas.jsx'
import Monitor from './pages/Monitor.jsx'
import Auditoria from './pages/Auditoria.jsx'
import Inventario from './pages/Inventario.jsx'
import Reservaciones from './pages/Reservaciones.jsx'
import Facturacion from './pages/Facturacion.jsx'
import FacturaPublica from './pages/FacturaPublica.jsx'
import Reportes from './pages/Reportes.jsx'
import Usuarios from './pages/Usuarios.jsx'
import Configuracion from './pages/Configuracion.jsx'
import Caja from './pages/Caja.jsx'
import Login from './pages/Login.jsx'

function Sidebar({ onBuscarActualizacion, comprobandoActualizacion }) {
  const { sesion, logout, esAdmin } = useAuth()
  const navigate = useNavigate()

  const salir = () => {
    logout()
    navigate('/login')
  }

  const rolNombre = { admin: 'Administrador', contadora: 'Contadora', cajero: 'Cajero', mesero: 'Mesero', cocina: 'Cocina' }

  return (
    <>
      <div className="brand">
        <span className="logo"><img src="./ordenarte-logo.png" alt="OrdenArte" /></span>
        <span>OrdenArte<small>Sistema de Restaurante</small></span>
      </div>

      <div className="user-chip">
        <span className="user-avatar">👤</span>
        <span className="user-meta">
          <strong>{sesion?.nombre || sesion?.usuario}</strong>
          <small>{rolNombre[sesion?.rol] || sesion?.rol}</small>
        </span>
      </div>

      <div className="nav-group">Operación</div>
      <NavLink to="/" end><span className="ico">🏠</span> Inicio</NavLink>
      <NavLink to="/mapa"><span className="ico">🗺️</span> Mapa de mesas</NavLink>


      <NavLink to="/venta"><span className="ico">🟭</span> Venta / POS</NavLink>
      {(sesion?.rol === 'admin' || sesion?.rol === 'cajero' || sesion?.rol === 'cocina') && <NavLink to="/monitor"><span className="ico">🖥️</span> Monitor cocina/barra</NavLink>}
      <NavLink to="/caja"><span className="ico">💵</span> Caja / turnos</NavLink>


      <div className="nav-group">Catálogo</div>
      <NavLink to="/productos"><span className="ico">🥘</span> Productos</NavLink>
      <NavLink to="/categorias"><span className="ico">🗂️</span> Categorías</NavLink>
      <NavLink to="/inventario"><span className="ico">📦</span> Inventario</NavLink>

      <div className="nav-group">Gestión</div>
      <NavLink to="/reservaciones"><span className="ico">📅</span> Reservaciones</NavLink>
      <NavLink to="/facturacion"><span className="ico">🧮</span> Facturación</NavLink>
      <NavLink to="/reportes"><span className="ico">📊</span> Reportes</NavLink>
      {esAdmin && <NavLink to="/usuarios"><span className="ico">👤</span> Manejo de cuentas</NavLink>}
      {esAdmin && <NavLink to="/configuracion"><span className="ico">⚙️</span> Configuración</NavLink>}
      {esAdmin && <NavLink to="/auditoria"><span className="ico">🧾</span> Bitácora</NavLink>}

      <div className="foot">
        <span>Conectado como <strong>{sesion?.usuario}</strong></span>
        <button className="btn-salir" onClick={onBuscarActualizacion} disabled={comprobandoActualizacion}>
          {comprobandoActualizacion ? '⏳ Buscando...' : '🔄 Buscar actualizaciones'}
        </button>
        <button className="btn-salir" onClick={salir}>🚪 Cerrar sesión</button>
      </div>
    </>
  )
}

function ModalActualizacion({ actualizacion, setActualizacion }) {
  if (!actualizacion?.disponible) return null

  return (
    <div className="modal-overlay" onClick={() => setActualizacion(null)}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>🔄 Actualización disponible</h3>
        <p>Hay una nueva versión de OrdenArte: <strong>v{actualizacion.version}</strong>.</p>
        {actualizacion.notas && <p className="mini">{actualizacion.notas}</p>}
        <div className="modal-acciones">
          <button className="secondary" onClick={() => setActualizacion(null)}>Más tarde</button>
          <button onClick={async () => {
            const r = await window.ordenarteUpdates.install(actualizacion.url)
            if (!r?.ok) window.alert(r?.mensaje || 'No se pudo instalar la actualización.')
          }}>Sí, actualizar</button>
        </div>
      </div>
    </div>
  )
}

function Shell() {
  const { sesion } = useAuth()
  const [sidebarOculto, setSidebarOculto] = useState(() => localStorage.getItem('sidebar_oculto') === '1')
  const [actualizacion, setActualizacion] = useState(null)
  const [comprobandoActualizacion, setComprobandoActualizacion] = useState(false)

  const buscarActualizacion = async (mostrarAviso = true) => {
    if (!window.ordenarteUpdates?.check) return
    setComprobandoActualizacion(true)
    const manifestUrl = import.meta.env.VITE_UPDATE_MANIFEST_URL
      || 'https://api.github.com/repos/soportemusical29-create/OrdenArte-POS/releases/latest'
    const resultado = await window.ordenarteUpdates.check(manifestUrl)
    setComprobandoActualizacion(false)
    if (resultado?.disponible) setActualizacion(resultado)
    else if (mostrarAviso) window.alert(resultado?.mensaje || 'OrdenArte está actualizado.')
  }

  useEffect(() => {
    const reloj = setTimeout(() => buscarActualizacion(false), 1200)
    return () => clearTimeout(reloj)
  }, [])

  if (!sesion) {
    // El portal del cliente es público; el resto (incluido /caja) exige login.
    return <>
      <Routes>
        <Route path="/factura" element={<FacturaPublica />} />
        <Route path="*" element={<Login />} />
      </Routes>
      <ModalActualizacion actualizacion={actualizacion} setActualizacion={setActualizacion} />
    </>
  }

  const toggleSidebar = () => {
    const v = !sidebarOculto
    setSidebarOculto(v)
    localStorage.setItem('sidebar_oculto', v ? '1' : '0')
  }

  return (
    <div className={sidebarOculto ? 'app colapsado' : 'app'}>
      <button className="btn-sidebar-toggle" onClick={toggleSidebar} title={sidebarOculto ? 'Mostrar menú' : 'Ocultar menú'}>
        {sidebarOculto ? '☰' : '◀'}
      </button>
      <nav className="sidebar">
         <Sidebar onBuscarActualizacion={() => buscarActualizacion(true)} comprobandoActualizacion={comprobandoActualizacion} />
      </nav>
      <main className="content">
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/mapa" element={<MapaMesas />} />
          <Route path="/venta" element={<Venta />} />
          <Route path="/comandas" element={<Comandas />} />
          <Route path="/monitor" element={<Monitor />} />
          <Route path="/auditoria" element={<Auditoria />} />
          <Route path="/productos" element={<Productos />} />
          <Route path="/categorias" element={<Categorias />} />
          <Route path="/inventario" element={<Inventario />} />
          <Route path="/reservaciones" element={<Reservaciones />} />
          <Route path="/facturacion" element={<Facturacion />} />
          <Route path="/factura" element={<FacturaPublica />} />
          <Route path="/reportes" element={<Reportes />} />
          <Route path="/usuarios" element={<Usuarios />} />
          <Route path="/configuracion" element={<Configuracion />} />
          <Route path="*" element={<Inicio />} />
        <Route path="/caja" element={<Caja />} /></Routes>
      </main>
      <ModalActualizacion actualizacion={actualizacion} setActualizacion={setActualizacion} />
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  )
}
