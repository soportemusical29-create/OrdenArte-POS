import { useState, useEffect } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { datosRecibo, imprimirRecibo } from '../components/Recibo.jsx'

const TIQUETE_VACIO = { nombre: '', direccion: '', telefono: '', rfc: '', pie: '' }

export default function Configuracion() {
  const { esAdmin } = useAuth()
  const [impresoras, setImpresoras] = useState([])
  const [impCargando, setImpCargando] = useState(false)
  const [imp, setImp] = useState({ recibos: '', cocina: '', barra: '' })
  const [tiquete, setTiquete] = useState({ ...TIQUETE_VACIO })
  const [formas, setFormas] = useState([])
  const [forma, setForma] = useState({ id: null, nombre: '', activo: true })
  const [db, setDb] = useState({ auth: 'win', servidor: '', instancia: '', puerto: '', base: '', usuario: '', password: '' })
  const [dbCargada, setDbCargada] = useState(false)
  const [factu, setFactu] = useState({ email_restaurante: '', email_password: '', smtp_host: 'smtp.gmail.com', smtp_puerto: '587', usos_cfdi: 'G03,S01', codigo_fact: '', factura_en: '', portal_url: '', dias_vigencia: '72', folio_consecutivo_desde: '1' })
  const [msg, setMsg] = useState(null)
  const [ocupado, setOcupado] = useState('')

  const avisar = (tipo, texto) => setMsg({ tipo, texto })

  const cargarConfig = async () => {
    const r = await fetch(api('/api/configuracion')).then((x) => (x.ok ? x.json() : null)).catch(() => null)
    if (r) {
      setTiquete({ ...TIQUETE_VACIO, ...r.tiquete })
      setImp({
        recibos: r.impresora?.recibos || '',
        cocina: r.impresora?.cocina || r.impresora?.adicional || '',
        barra: r.impresora?.barra || '',
      })
      if (r.facturacion) {
        setFactu({
          email_restaurante: r.facturacion.email_restaurante || '',
          // El backend no devuelve el secreto; dejar vacio conserva el actual.
          email_password: '',
          smtp_host: r.facturacion.smtp_host || 'smtp.gmail.com',
          smtp_puerto: r.facturacion.smtp_puerto || '587',
          usos_cfdi: r.facturacion.usos_cfdi || 'G03,S01',
          codigo_fact: r.facturacion.codigo_fact || '',
          factura_en: r.facturacion.factura_en || '',
          portal_url: r.facturacion.portal_url || '',
          dias_vigencia: r.facturacion.dias_vigencia || '72',
          folio_consecutivo_desde: r.facturacion.folio_consecutivo_desde || '1',
        })
      }
    }
  }

  const cargarFormas = async () => {
    const r = await fetch(api('/api/formas-pago')).then((x) => (x.ok ? x.json() : [])).catch(() => [])
    setFormas(r)
  }

  const cargarDb = async () => {
    const r = await fetch(api('/api/configuracion/db')).then((x) => (x.ok ? x.json() : null)).catch(() => null)
    if (r) {
      setDb({
        auth: r.auth || 'win', servidor: r.servidor || '', instancia: r.instancia || '',
        puerto: r.puerto || '', base: r.base || '', usuario: r.usuario || '', password: '',
      })
      setDbCargada(true)
    }
  }

  const listarImpresoras = async () => {
    setImpCargando(true)
    const r = await fetch(api('/api/configuracion/impresoras')).then((x) => (x.ok ? x.json() : null)).catch(() => null)
    setImpCargando(false)
    if (r && r.ok) {
      setImpresoras(r.impresoras || [])
      avisar('ok', `Se encontraron ${(r.impresoras || []).length} impresoras`)
    } else avisar('error', 'No se pudieron listar las impresoras')
  }

  const guardarImp = async () => {
    setOcupado('imp')
    const r = await fetch(api('/api/configuracion/impresora'), {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(imp),
    })
    setOcupado('')
    avisar(r.ok ? 'ok' : 'error', r.ok ? 'Impresoras guardadas' : 'No se pudo guardar')
  }

  const probarImp = async (deviceName) => {
    setOcupado('probar')
    avisar(null)
    const d = datosRecibo({
      folio: 'PRUEBA',
      subtotal: 0, descuento: 0, iva: 0, propina: 0, total: 0,
      abierto_en: new Date().toISOString(),
      detalle: [{ producto: { nombre: 'PRUEBA DE IMPRESION' }, cantidad: 1, importe: 0 }],
    }, { tipo: 'precuenta', mesa: '—', tiquete })
    const ok = await imprimirRecibo(d, deviceName || null)
    setOcupado('')
    avisar(ok ? 'ok' : 'error', ok ? `Impresión enviada a ${deviceName || 'impresora predeterminada'}` : 'No se pudo imprimir (revisa la impresora)')
  }

  const guardarTiquete = async () => {
    setOcupado('tiquete')
    const r = await fetch(api('/api/configuracion/tiquete'), {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(tiquete),
    })
    setOcupado('')
    avisar(r.ok ? 'ok' : 'error', r.ok ? 'Datos del tiquete guardados' : 'No se pudo guardar')
  }

  const guardarFactu = async () => {
    setOcupado('factu')
    const r = await fetch(api('/api/configuracion/facturacion'), {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(factu),
    })
    setOcupado('')
    avisar(r.ok ? 'ok' : 'error', r.ok ? 'Configuración de facturación guardada' : 'No se pudo guardar')
  }

  const guardarForma = async (e) => {
    e.preventDefault()
    avisar(null)
    if (!forma.nombre.trim()) { avisar('error', 'El nombre es obligatorio'); return }
    setOcupado('forma')
    const metodo = forma.id ? 'PUT' : 'POST'
    const url = forma.id ? api(`/api/formas-pago/${forma.id}`) : api('/api/formas-pago')
    const r = await fetch(url, {
      method: metodo, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre: forma.nombre, activo: forma.activo }),
    })
    setOcupado('')
    if (!r.ok) {
      const d = await r.json().catch(() => ({}))
      avisar('error', d.detail || 'No se pudo guardar el punto de pago')
      return
    }
    avisar('ok', 'Punto de pago guardado')
    setForma({ id: null, nombre: '', activo: true })
    cargarFormas()
  }

  const borrarForma = async (f) => {
    if (!window.confirm(`¿Eliminar "${f.nombre}"?`)) return
    setOcupado(`del-${f.id}`)
    const r = await fetch(api(`/api/formas-pago/${f.id}`), { method: 'DELETE' })
    setOcupado('')
    avisar(r.status === 204 ? 'ok' : 'error', r.status === 204 ? 'Eliminado' : 'No se pudo eliminar')
    cargarFormas()
  }

  const probarDb = async () => {
    setOcupado('db-probar')
    avisar(null)
    const r = await fetch(api('/api/configuracion/db/probar'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(db),
    }).then((x) => x.json()).catch(() => ({ ok: false, mensaje: 'Sin respuesta del servidor' }))
    setOcupado('')
    avisar(r.ok ? 'ok' : 'error', r.mensaje || (r.ok ? 'Conexión exitosa' : 'Error de conexión'))
  }

  const guardarDb = async () => {
    setOcupado('db-guardar')
    avisar(null)
    const r = await fetch(api('/api/configuracion/db/guardar'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(db),
    }).then((x) => x.json()).catch(() => ({ ok: false, mensaje: 'Sin respuesta del servidor' }))
    setOcupado('')
    avisar(r.ok ? 'ok' : 'error', r.mensaje || (r.ok ? 'Guardado' : 'No se pudo guardar'))
  }

  useEffect(() => { cargarConfig(); cargarFormas(); cargarDb() }, [])

  if (!esAdmin) {
    return <div className="page"><h1>🔒 Solo administradores</h1></div>
  }

  return (
    <div>
      <div className="page-head">
        <div><h1>⚙️ Configuración</h1><p className="sub">Impresoras, tiquete, puntos de pago y conexión a la base de datos.</p></div>
      </div>

      {msg && <div className={msg.tipo === 'ok' ? 'alerta ok' : 'alerta error'}>{msg.texto}</div>}

      <div className="grid-2-inv">

        {/* IMPRESIÓN */}
        <div className="card">
          <h3>🖨️ Impresión</h3>
          <form onSubmit={(e) => { e.preventDefault(); guardarImp() }}>
            <div className="form-row">
              <div>
                <label>Impresora de recibos</label>
                <select value={imp.recibos} onChange={(e) => setImp({ ...imp, recibos: e.target.value })}>
                  <option value="">— Impresora predeterminada —</option>
                  {impresoras.map((p) => <option key={p.Name} value={p.Name}>{p.Name}</option>)}
                </select>
              </div>
              <div>
                <label>Impresora de cocina (alimentos)</label>
                <select value={imp.cocina} onChange={(e) => setImp({ ...imp, cocina: e.target.value })}>
                  <option value="">— Ninguna —</option>
                  {impresoras.map((p) => <option key={'a' + p.Name} value={p.Name}>{p.Name}</option>)}
                </select>
              </div>
              <div>
                <label>Impresora de barra (bebidas)</label>
                <select value={imp.barra} onChange={(e) => setImp({ ...imp, barra: e.target.value })}>
                  <option value="">— Ninguna —</option>
                  {impresoras.map((p) => <option key={'b' + p.Name} value={p.Name}>{p.Name}</option>)}
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.8rem' }}>
              <button type="button" className="secondary" onClick={listarImpresoras} disabled={impCargando}>
                {impCargando ? 'Buscando…' : '🔄 Buscar impresoras'}
              </button>
              <button type="button" className="secondary" onClick={() => probarImp(imp.recibos)} disabled={ocupado === 'probar'}>🧪 Probar Caja</button>
              <button type="button" className="secondary" onClick={() => probarImp(imp.cocina)} disabled={ocupado === 'probar'}>🧪 Probar Cocina</button>
              <button type="button" className="secondary" onClick={() => probarImp(imp.barra)} disabled={ocupado === 'probar'}>🧪 Probar Barra</button>
              <button type="submit" disabled={ocupado === 'imp'}>💾 Guardar</button>
            </div>
          </form>
          {impresoras.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Impresora</th><th>Controlador</th><th>Puerto</th></tr></thead>
                <tbody>
                  {impresoras.map((p) => (
                    <tr key={p.Name}>
                      <td>{p.Name}</td><td>{p.DriverName || ''}</td><td>{p.PortName || ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mini" style={{ marginTop: '0.6rem' }}>Caja imprime tickets de cobro; Cocina recibe alimentos y Barra recibe bebidas. Usa una prueba para cada impresora.</p>
        </div>

        {/* TIQUETE */}
        <div className="card">
          <h3>🧾 Datos del tiquete</h3>
          <form onSubmit={(e) => { e.preventDefault(); guardarTiquete() }}>
            <div className="form-row">
              <div><label>Nombre del negocio</label>
                <input value={tiquete.nombre} onChange={(e) => setTiquete({ ...tiquete, nombre: e.target.value })} />
              </div>
              <div><label>Representante</label>
                <input value={tiquete.telefono} onChange={(e) => setTiquete({ ...tiquete, telefono: e.target.value })} />
              </div>
              <div><label>Dirección</label>
                <input value={tiquete.direccion} onChange={(e) => setTiquete({ ...tiquete, direccion: e.target.value })} />
              </div>
              <div><label>RFC</label>
                <input value={tiquete.rfc} onChange={(e) => setTiquete({ ...tiquete, rfc: e.target.value })} />
              </div>
              <div><label>Mensaje al pie</label>
                <input value={tiquete.pie} onChange={(e) => setTiquete({ ...tiquete, pie: e.target.value })} />
              </div>
            </div>
            <button type="submit" disabled={ocupado === 'tiquete'}>💾 Guardar tiquete</button>
          </form>
          <p className="mini" style={{ marginTop: '0.6rem' }}>Estos datos aparecen en el encabezado y pie del ticket que imprime la aplicación.</p>
        </div>

        {/* PUNTOS DE PAGO */}
        <div className="card">
          <h3>💳 Puntos de pago</h3>
          <form onSubmit={guardarForma}>
            <div className="form-row">
              <div><label>Nombre</label>
                <input value={forma.nombre} onChange={(e) => setForma({ ...forma, nombre: e.target.value })} placeholder="Efectivo, Tarjeta, Transferencia…" />
              </div>
              <div><label>Estado</label>
                <select value={forma.activo ? '1' : '0'} onChange={(e) => setForma({ ...forma, activo: e.target.value === '1' })}>
                  <option value="1">Activo</option><option value="0">Inactivo</option>
                </select>
              </div>
              {forma.id && (
                <div style={{ justifyContent: 'flex-end' }}>
                  <label style={{ visibility: 'hidden' }}>·</label>
                  <button type="button" className="secondary" onClick={() => setForma({ id: null, nombre: '', activo: true })}>Cancelar edición</button>
                </div>
              )}
            </div>
            <button type="submit" className={forma.id ? 'secondary' : ''} disabled={ocupado === 'forma'}>
              {forma.id ? '💾 Actualizar' : '➕ Agregar punto de pago'}
            </button>
          </form>
          {formas.length > 0 && (
            <div className="table-wrap" style={{ marginTop: '0.8rem' }}>
              <table>
                <thead><tr><th>Punto de pago</th><th>Estado</th><th style={{ textAlign: 'right' }}>Acciones</th></tr></thead>
                <tbody>
                  {formas.map((f) => (
                    <tr key={f.id}>
                      <td>{f.nombre}</td>
                      <td><span className={f.activo ? 'status-activo' : 'status-inactivo'}>{f.activo ? 'Activo' : 'Inactivo'}</span></td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button className="secondary" style={{ padding: '0.2rem 0.6rem', marginRight: '0.3rem' }}
                          onClick={() => setForma({ id: f.id, nombre: f.nombre, activo: !!f.activo })}>✏️</button>
                        <button className="danger" style={{ padding: '0.2rem 0.6rem' }}
                          disabled={ocupado === `del-${f.id}`} onClick={() => borrarForma(f)}>🗑️</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* FACTURACIÓN / EMAIL */}
        <div className="card">
          <h3>🧮 Facturación y correo</h3>
          <form onSubmit={(e) => { e.preventDefault(); guardarFactu() }}>
            <p className="mini" style={{ marginTop: 0 }}>Usa una cuenta de Gmail como remitente (activa la "contraseña de aplicación" en tu cuenta). Las facturas se copian al email del restaurante.</p>
            <div className="form-row">
              <div style={{ flex: '1 1 100%' }}><label>Email del restaurante (remitente y copia)</label>
                <input type="email" value={factu.email_restaurante} onChange={(e) => setFactu({ ...factu, email_restaurante: e.target.value })} placeholder="restaurante@gmail.com" />
              </div>
              <div><label>Contraseña de aplicación (Gmail)</label>
                <input type="password" value={factu.email_password} onChange={(e) => setFactu({ ...factu, email_password: e.target.value })} placeholder="xxxx xxxx xxxx xxxx" />
                <small className="mini">Déjalo vacío para conservar la contraseña guardada.</small>
              </div>
              <div><label>Servidor SMTP</label>
                <input value={factu.smtp_host} onChange={(e) => setFactu({ ...factu, smtp_host: e.target.value })} placeholder="smtp.gmail.com" />
              </div>
              <div><label>Puerto</label>
                <input value={factu.smtp_puerto} onChange={(e) => setFactu({ ...factu, smtp_puerto: e.target.value })} placeholder="587" />
              </div>
              <div style={{ flex: '1 1 100%' }}><label>Usos de CFDI permitidos (separados por coma)</label>
                <input value={factu.usos_cfdi} onChange={(e) => setFactu({ ...factu, usos_cfdi: e.target.value })} placeholder="G03,S01" />
                <p className="mini">Estos son los únicos que aparecerán al crear facturas.</p>
              </div>
            </div>
            <button type="submit" disabled={ocupado === 'factu'}>💾 Guardar facturación</button>
          </form>
        </div>

        {/* CUADRO DE INFORMACIÓN */}
        <div className="card">
          <h3>ℹ️ Información de facturación</h3>
          <p className="mini" style={{ marginTop: 0 }}>Estos datos aparecen en el cuadro de información del PDF "Datos para facturar".</p>
          <div className="form-row">
            <div style={{ flex: '1 1 100%' }}>
              <label>Link del portal de factura (se imprime en el ticket)</label>
              <input value={factu.portal_url} onChange={(e) => setFactu({ ...factu, portal_url: e.target.value })} placeholder="http://192.168.123.200:8000/factura" />
              <p className="mini">Pon aquí el dominio público cuando publiques el portal. Reemplaza el link de SoftRestaurant.</p>
            </div>
            <div><label>Código Fact (solo referencia interna)</label>
              <input value={factu.codigo_fact} onChange={(e) => setFactu({ ...factu, codigo_fact: e.target.value })} placeholder="A, B, C1…" />
            </div>
            <div><label>Días Vigencia</label>
              <input value={factu.dias_vigencia} onChange={(e) => setFactu({ ...factu, dias_vigencia: e.target.value })} placeholder="72 días" />
            </div>
          </div>
          <div className="form-row">
            <div><label>Folio consecutivo desde</label>
              <input value={factu.folio_consecutivo_desde} onChange={(e) => setFactu({ ...factu, folio_consecutivo_desde: e.target.value })} placeholder="1" />
              <p className="mini">Al guardar, la serie arranca en este número y sigue consecutivo (1, 2, 3…).</p>
            </div>
          </div>
          <button onClick={guardarFactu} disabled={ocupado === 'factu'}>💾 Guardar información</button>
        </div>

        {/* BASE DE DATOS */}
        <div className="card">
          <h3>🗄️ Conexión a la base de datos</h3>
          <div className="form-row">
            <div><label>Autenticación</label>
              <select value={db.auth} onChange={(e) => setDb({ ...db, auth: e.target.value })}>
                <option value="win">Windows (integrada)</option>
                <option value="sql">SQL Server (usuario)</option>
              </select>
            </div>
            <div><label>Servidor / IP</label>
              <input value={db.servidor} onChange={(e) => setDb({ ...db, servidor: e.target.value })} placeholder="192.168.1.50" />
            </div>
            <div><label>Instancia</label>
              <input value={db.instancia} onChange={(e) => setDb({ ...db, instancia: e.target.value })} placeholder="SQLEXPRESS (opcional)" />
            </div>
            <div><label>Puerto</label>
              <input value={db.puerto} onChange={(e) => setDb({ ...db, puerto: e.target.value })} placeholder="1433 (opcional)" />
            </div>
            <div><label>Base de datos</label>
              <input value={db.base} onChange={(e) => setDb({ ...db, base: e.target.value })} placeholder="SOFT_RESTAURANT_POS" />
            </div>
            {db.auth === 'sql' && (
              <>
                <div><label>Usuario</label>
                  <input value={db.usuario} onChange={(e) => setDb({ ...db, usuario: e.target.value })} />
                </div>
                <div><label>Contraseña</label>
                  <input type="password" value={db.password} onChange={(e) => setDb({ ...db, password: e.target.value })} />
                </div>
              </>
            )}
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="secondary" onClick={probarDb} disabled={ocupado === 'db-probar'}>
              {ocupado === 'db-probar' ? 'Probando…' : '🔄 Probar conexión'}
            </button>
            <button type="button" onClick={guardarDb} disabled={ocupado === 'db-guardar'}>
              💾 Guardar y aplicar
            </button>
          </div>
          {dbCargada && <p className="mini" style={{ marginTop: '0.6rem' }}>Conexión actual: {db.servidor}{db.instancia ? `\\${db.instancia}` : ''} / {db.base} — al guardar se reinicia el backend para aplicar los cambios.</p>}
        </div>

      </div>
    </div>
  )
}
