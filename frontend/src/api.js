// Definición de la URL base de la API.
// - En la app de escritorio (Electron) o red local, usamos la IP real del backend.
// - En desarrollo local con Vite, el proxy resuelve /api a 127.0.0.1:8000.
const API_HOST = (import.meta.env?.VITE_API_HOST || '').replace(/\/+$/, '')

// Devuelve la URL completa para una ruta API, p. ej. api('/productos') -> /api/productos
export function api(path) {
  const clean = path.startsWith('/') ? path : '/' + path
  if (API_HOST) {
    return API_HOST + clean
  }
  return clean
}

// El backend valida el token en TODA la API. Guardarlo aquí permite que las
// ~100 llamadas fetch existentes (incluidas las de los helpers `segura`)
// envíen la cabecera sin tener que cambiar cada página.
let tokenActual = ''

export function setToken(token) {
  tokenActual = token || ''
}

const fetchOriginal = globalThis.fetch.bind(globalThis)

if (!globalThis.__ordenarteFetchAutorizado) {
  globalThis.__ordenarteFetchAutorizado = true
  globalThis.fetch = (input, init = {}) => {
    const url = typeof input === 'string' ? input : (input?.url || '')
    if (tokenActual && url.includes('/api/')) {
      const headers = new Headers(init.headers || input?.headers || {})
      if (!headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${tokenActual}`)
      }
      const respuesta = fetchOriginal(input, { ...init, headers })
      // Si el backend se reinicio, su token ya no existe: limpiar la sesion
      // y volver al login en vez de dejar paginas vacias.
      return respuesta.then((r) => {
        if (r.status === 401 && !url.includes('/api/login')) {
          tokenActual = ''
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event('ordenarte:sesion-expirada'))
          }
        }
        return r
      })
    }
    return fetchOriginal(input, init)
  }
}
