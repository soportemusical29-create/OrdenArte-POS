import { useState, useEffect } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'

const ROLES = [
  { valor: 'admin', etiqueta: 'Administrador', ico: '🛡️' },
  { valor: 'contadora', etiqueta: 'Contadora', ico: '📊' },
  { valor: 'cajero', etiqueta: 'Cajero', ico: '💳' },
  { valor: 'mesero', etiqueta: 'Mesero', ico: '🍽️' },
  { valor: 'cocina', etiqueta: 'Cocina', ico: '👨‍🍳' },
]

export default function Usuarios() {
  const { sesion, esAdmin } = useAuth()
  const [usuarios, setUsuarios] = useState([])
  const [form, setForm] = useState({ usuario: '', nombre: '', password: '', rol: 'mesero' })
  const [editar, setEditar] = useState(null) // usuario a editar
  const [formE, setFormE] = useState({ usuario: '', nombre: '', rol: 'mesero', activo: true, password: '' })
  const [mensaje, setMensaje] = useState('')

  const cargar = async () => {
    const r = await fetch(api('/api/usuarios'))
    setUsuarios(await r.json())
  }

  useEffect(() => { cargar() }, [])

  const cambiar = (e) => setForm({ ...form, [e.target.name]: e.target.value })
  const cambiarE = (e) => setFormE({ ...formE, [e.target.name]: e.target.value })

  const avisar = (tipo, texto) => setMensaje({ tipo, texto })

  const crear = async (e) => {
    e.preventDefault()
    setMensaje('')
    if (!form.usuario.trim() || !form.nombre.trim() || !form.password) {
      avisar('error', 'Completa usuario, nombre y contraseña')
      return
    }
    const r = await fetch(api('/api/usuarios'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    if (!r.ok) {
      const d = await r.json().catch(() => ({}))
      avisar('error', d.detail || 'No se pudo crear el usuario')
      return
    }
    avisar('ok', 'Usuario creado correctamente')
    setForm({ usuario: '', nombre: '', password: '', rol: 'mesero' })
    cargar()
  }

  const abrirEditar = (u) => {
    setFormE({ usuario: u.usuario, nombre: u.nombre, rol: u.rol, activo: u.activo, password: '' })
    setEditar(u)
  }

  const guardarEdicion = async (e) => {
    e.preventDefault()
    if (!editar) return
    const body = {
      nombre: formE.nombre,
      rol: formE.rol,
      activo: formE.activo,
    }
    if (formE.usuario !== editar.usuario) body.usuario = formE.usuario
    if (formE.password) body.password = formE.password
    const r = await fetch(api(`/api/usuarios/${editar.id}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!r.ok) {
      const d = await r.json().catch(() => ({}))
      avisar('error', d.detail || 'No se pudo guardar el usuario')
      return
    }
    avisar('ok', 'Usuario actualizado ✅')
    setEditar(null)
    cargar()
  }

  const alternarActivo = async (u) => {
    if (u.usuario === sesion?.usuario) {
      avisar('error', 'No puedes desactivar tu propia cuenta')
      return
    }
    const r = await fetch(api(`/api/usuarios/${u.id}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ activo: !u.activo }),
    })
    if (!r.ok) {
      const d = await r.json().catch(() => ({}))
      avisar('error', d.detail || 'No se pudo cambiar el estado')
      return
    }
    avisar('ok', u.activo ? `Usuario "${u.usuario}" desactivado` : `Usuario "${u.usuario}" activado`)
    cargar()
  }

  const eliminar = async (u) => {
    if (u.usuario === sesion?.usuario) {
      avisar('error', 'No puedes eliminar tu propia cuenta')
      return
    }
    if (!window.confirm(`¿Eliminar la cuenta "${u.usuario}" (${u.nombre})?\nEsta acción no se puede deshacer.`)) return
    const r = await fetch(api(`/api/usuarios/${u.id}`), { method: 'DELETE' })
    if (!r.ok) {
      const d = await r.json().catch(() => ({}))
      avisar('error', d.detail || 'No se pudo eliminar el usuario')
      return
    }
    avisar('ok', `Cuenta "${u.usuario}" eliminada`)
    cargar()
  }

  const badgeRol = (rol) => {
    const r = ROLES.find((x) => x.valor === rol)
    const color =
      rol === 'admin' ? 'verde' : rol === 'cajero' ? 'ambar' : rol === 'cocina' ? 'rojo' : 'gris'
    return <span className={`tag ${color}`}>{r ? `${r.ico} ${r.etiqueta}` : rol}</span>
  }

  return (
    <div>
      <div className="page-head">
        <div><h1>👤 Manejo de Cuentas</h1><p className="sub">Administra los usuarios y roles que acceden al sistema.</p></div>
      </div>

      {mensaje && (
        <div className={mensaje.tipo === 'ok' ? 'alerta ok' : 'alerta error'}>
          {mensaje.texto}
        </div>
      )}

      <div className="grid-2-inv">
        {esAdmin && (
          <div className="card">
            <h3>➕ Crear usuario</h3>
            <form onSubmit={crear}>
              <div className="form-row">
                <div><label>Usuario</label><input name="usuario" value={form.usuario} onChange={cambiar} required /></div>
                <div><label>Nombre completo</label><input name="nombre" value={form.nombre} onChange={cambiar} required /></div>
                <div><label>Contraseña</label><input type="password" name="password" value={form.password} onChange={cambiar} required /></div>
                <div>
                  <label>Rol</label>
                  <select name="rol" value={form.rol} onChange={cambiar}>
                    {ROLES.map((r) => <option key={r.valor} value={r.valor}>{r.ico} {r.etiqueta}</option>)}
                  </select>
                </div>
              </div>
              <button type="submit">Crear cuenta</button>
            </form>
            <p className="mini" style={{ marginTop: '0.6rem' }}>
              Puedes crear usuarios por rol para controlar los permisos de acceso.
            </p>
          </div>
        )}

        <div className="card">
          <h3>👥 Usuarios registrados</h3>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Usuario</th><th>Nombre</th><th>Rol</th><th>Estado</th>{esAdmin && <th>Acciones</th>}</tr></thead>
              <tbody>
                {usuarios.map((u) => (
                  <tr key={u.id}>
                    <td>{u.usuario}{u.usuario === sesion?.usuario && <span className="mini" style={{ marginLeft: '0.4rem' }}>(tú)</span>}</td>
                    <td>{u.nombre}</td>
                    <td>{badgeRol(u.rol)}</td>
                    <td>
                      {esAdmin ? (
                        <button
                          className={u.activo ? 'secondary' : 'primary'}
                          onClick={() => alternarActivo(u)}
                          title={u.activo ? 'Desactivar esta cuenta' : 'Activar esta cuenta'}
                        >
                          {u.activo ? '✅' : '⛔'}
                        </button>
                      ) : (
                        <span className={u.activo ? 'status-activo' : 'status-inactivo'}>
                          {u.activo ? '✅ Activo' : '⛔ Inactivo'}
                        </span>
                      )}
                    </td>
                    {esAdmin && (
                      <td>
                        <div className="acciones-linea" style={{ justifyContent: 'flex-end' }}>
                          <button title="Editar cuenta" onClick={() => abrirEditar(u)}>✏️</button>
                          <button className="danger" title="Eliminar cuenta" disabled={u.usuario === sesion?.usuario} onClick={() => eliminar(u)}>🗑️</button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {usuarios.length === 0 && <tr><td colSpan="5" className="empty">Sin usuarios registrados</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {editar && (
        <div className="modal-overlay" onClick={() => setEditar(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>✏️ Editar cuenta</h3>
            <form onSubmit={guardarEdicion} className="form-grid">
              <div><label>Usuario</label><input name="usuario" value={formE.usuario} onChange={cambiarE} required /></div>
              <div><label>Nombre completo</label><input name="nombre" value={formE.nombre} onChange={cambiarE} required /></div>
              <div>
                <label>Rol</label>
                <select name="rol" value={formE.rol} onChange={cambiarE}>
                  {ROLES.map((r) => <option key={r.valor} value={r.valor}>{r.ico} {r.etiqueta}</option>)}
                </select>
              </div>
              <div>
                <label>Nueva contraseña (déjala vacía para no cambiarla)</label>
                <input type="password" name="password" value={formE.password} onChange={cambiarE} placeholder="••••••••" />
              </div>
              <div className="full">
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <input type="checkbox" checked={formE.activo} onChange={(e) => setFormE({ ...formE, activo: e.target.checked })} />
                  Cuenta activa (puede iniciar sesión)
                </label>
              </div>
              <div className="full">
                <button type="submit" className="primary">💾 Guardar cambios</button>
                <button type="button" className="secondary" style={{ marginLeft: '0.5rem' }} onClick={() => setEditar(null)}>Cancelar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
