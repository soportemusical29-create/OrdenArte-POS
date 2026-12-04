import { useEffect, useState } from 'react'
import { api } from '../api.js'

export default function Auditoria() {
  const [filas, setFilas] = useState([])
  useEffect(() => {
    fetch(api('/api/auditoria?limit=500')).then((r) => (r.ok ? r.json() : [])).then(setFilas).catch(() => setFilas([]))
  }, [])
  return (
    <div>
      <div className="page-head"><div><h1>🧾 Bitácora de cambios</h1><p className="sub">Registro de operaciones realizadas por cada usuario.</p></div></div>
      <div className="card table-wrap">
        <table><thead><tr><th>Fecha</th><th>Usuario</th><th>Rol</th><th>Acción</th><th>Ruta</th><th>Resultado</th></tr></thead>
          <tbody>{filas.map((x) => <tr key={x.id}><td className="mini">{x.creado_en ? new Date(x.creado_en).toLocaleString() : '—'}</td><td>{x.usuario || '—'}</td><td>{x.rol || '—'}</td><td>{x.metodo}</td><td className="mini">{x.ruta}</td><td><span className={`tag ${x.resultado < 400 ? 'verde' : 'rojo'}`}>{x.resultado}</span></td></tr>)}</tbody>
        </table>
        {!filas.length && <p className="mini">No hay operaciones registradas.</p>}
      </div>
    </div>
  )
}
