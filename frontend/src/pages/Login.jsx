import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth.jsx'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [usuario, setUsuario] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)

  const enviar = async (e) => {
    e.preventDefault()
    setError('')
    setCargando(true)
    try {
      await login(usuario, password)
      navigate('/')
    } catch (err) {
      setError(err.message || 'No se pudo iniciar sesión')
    } finally {
      setCargando(false)
    }
  }

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={enviar}>
        <div className="login-logo"><img src="./ordenarte-logo.png" alt="OrdenArte" /></div>
        <h1>OrdenArte</h1>
        <p className="login-sub">Ingresa a tu sistema de restaurante</p>

        {error && <div className="login-error">{error}</div>}

        <label>Usuario</label>
        <input
          value={usuario}
          onChange={(e) => setUsuario(e.target.value)}
          placeholder="Tu usuario"
          autoFocus
          required
        />

        <label>Contraseña</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Tu contraseña"
          required
        />

        <button type="submit" disabled={cargando} style={{ width: '100%', marginTop: '0.5rem' }}>
          {cargando ? 'Ingresando...' : 'Iniciar sesión'}
        </button>

        <p className="login-hint">
          Roles disponibles: admin · cajero · mesero · cocina
        </p>
      </form>
    </div>
  )
}
