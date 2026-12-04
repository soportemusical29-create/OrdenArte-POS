import { useEffect, useState, useRef } from 'react'
import { api } from '../api.js'

export default function SubirImagen({ valor, onChange, placeholder = 'Sin imagen', altura = 96 }) {
  const [url, setUrl] = useState('')
  const [cargando, setCargando] = useState(false)
  const [banco, setBanco] = useState([])
  const [bancoAbierto, setBancoAbierto] = useState(false)
  const fileRef = useRef(null)

  const cargarBanco = async () => {
    const r = await fetch(api('/api/imagenes-genericas')).catch(() => null)
    if (r?.ok) setBanco(await r.json())
  }

  useEffect(() => {
    if (bancoAbierto && banco.length === 0) cargarBanco()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bancoAbierto])

  const subirArchivo = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setCargando(true)
    try {
      const form = new FormData()
      form.append('file', file)
      const r = await fetch(api('/api/upload'), { method: 'POST', body: form })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) {
        alert(data.detail || 'No se pudo subir la imagen')
        return
      }
      if (!data.url) {
        alert('El servidor no devolvió la URL de la imagen')
        return
      }
      onChange(data.url)
    } catch (err) {
      console.error(err)
      alert('No se pudo subir la imagen')
    } finally {
      setCargando(false)
      e.target.value = ''
    }
  }

  const usarUrl = () => {
    if (url.trim()) {
      onChange(url.trim())
      setUrl('')
    }
  }

  return (
    <div className="subir-imagen">
      <div className="subir-imagen-preview" style={{ height: altura }}>
        {valor ? (
          <img src={valor} alt={placeholder} onError={(e) => { e.target.style.display = 'none' }} />
        ) : (
          <span className="subir-imagen-vacio">📷 {placeholder}</span>
        )}
      </div>
      <div className="subir-imagen-acciones">
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={subirArchivo} />
        <button type="button" className="secondary" onClick={() => fileRef.current.click()} disabled={cargando}>
          {cargando ? 'Subiendo...' : '📁 Subir archivo'}
        </button>
        <button type="button" className="secondary" onClick={() => setBancoAbierto((v) => !v)}>
          🎨 Banco de imágenes
        </button>
        <div className="subir-imagen-url">
          <input
            type="text"
            placeholder="o pega una URL de imagen"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && usarUrl()}
          />
          <button type="button" className="secondary" onClick={usarUrl}>Usar</button>
        </div>
      </div>

      {bancoAbierto && (
        <div style={{ marginTop: '0.6rem', border: '1px solid #e2e6ea', borderRadius: 10, padding: '0.6rem' }}>
          <div className="mini" style={{ marginBottom: '0.4rem' }}>
            Banco de imágenes genéricas — elige una para este producto:
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(64px, 1fr))', gap: '0.4rem' }}>
            {banco.map((img) => (
              <button
                type="button"
                key={img.url}
                title={img.etiqueta}
                onClick={() => { onChange(img.url); setBancoAbierto(false) }}
                style={{
                  border: valor === img.url ? '2px solid #1f9d55' : '1px solid #e2e6ea',
                  borderRadius: 8, padding: 0, overflow: 'hidden', background: '#fff', cursor: 'pointer',
                }}
              >
                <img src={img.url} alt={img.etiqueta} style={{ width: '100%', height: 56, objectFit: 'cover', display: 'block' }} />
              </button>
            ))}
            {banco.length === 0 && <span className="mini">No hay imágenes genéricas disponibles.</span>}
          </div>
        </div>
      )}
    </div>
  )
}