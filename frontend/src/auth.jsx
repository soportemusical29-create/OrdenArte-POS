import { createContext, useContext, useState, useCallback, useEffect } from 'react'
import { api, setToken } from './api.js'

const AuthContext = createContext(null)

// Cada vez que se abre la app se pide login: no se restaura ninguna sesión.
export function AuthProvider({ children }) {
  const [sesion, setSesion] = useState(null)

  useEffect(() => {
    const expirada = () => setSesion(null)
    window.addEventListener('ordenarte:sesion-expirada', expirada)
    return () => window.removeEventListener('ordenarte:sesion-expirada', expirada)
  }, [])

  const login = useCallback(async (usuario, password) => {
    const res = await fetch(api('/api/login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usuario, password }),
    })
    if (!res.ok) throw new Error('Credenciales inválidas')
    const data = await res.json()
    const nueva = {
      token: data.token,
      usuario: data.usuario,
      rol: data.rol,
      nombre: data.nombre,
    }
    setToken(nueva.token)
    setSesion(nueva)
    return nueva
  }, [])

  const logout = useCallback(() => {
    setToken('')
    setSesion(null)
  }, [])

  const esAdmin = sesion?.rol === 'admin'

  return (
    <AuthContext.Provider value={{ sesion, login, logout, esAdmin }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
