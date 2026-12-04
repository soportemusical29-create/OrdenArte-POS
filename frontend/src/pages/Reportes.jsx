import { useState, useEffect } from 'react'
import { api } from '../api.js'

const fmtFecha = (d) => {
  const s = new Date(d)
  if (isNaN(s)) return '—'
  return s.toLocaleString('es-MX', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
}
const monto = (n) => (Number(n) || 0).toLocaleString('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2 })

const catGastos = ['Compras', 'Sueldos', 'Servicios', 'Renta', 'Mantenimiento', 'Mercadotecnia', 'Otros']
const metodos = ['Efectivo', 'Tarjeta', 'Transferencia', 'Otro']

export default function Reportes() {
  const [data, setData] = useState(null)
  const [vista, setVista] = useState('lista') // lista | detalle
  const [prefijo, setPrefijo] = useState('hoy')
  const [desde, setDesde] = useState(() => new Date().toISOString().slice(0, 10))
  const [hasta, setHasta] = useState(() => new Date().toISOString().slice(0, 10))
  const [cargando, setCargando] = useState(false)
  const [formGasto, setFormGasto] = useState({ concepto: '', categoria: 'Compras', monto: '', metodo: 'Efectivo', fecha: new Date().toISOString().slice(0, 10), comentario: '' })
  const [editGasto, setEditGasto] = useState(null) // gasto en edición modal
  const [aviso, setAviso] = useState('')

  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

  const cargar = async (d, h) => {
    setCargando(true)
    const params = new URLSearchParams()
    if (d) params.set('desde', d)
    if (h) params.set('hasta', h)
    const q = params.toString()
    try {
      const r = await fetch(api(`/api/reportes/ingresos-egresos${q ? '?' + q : ''}`))
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      setData(await r.json())
    } catch (err) {
      setAviso('No se pudo cargar el reporte con esas fechas. Intenta de nuevo.')
      setData(null)
    }
    setCargando(false)
  }

  useEffect(() => { cargar(desde, hasta) }, [desde, hasta])

  const aplicarPreset = (p) => {
    setPrefijo(p)
    const hoy = new Date()
    let d = '', h = ''
    if (p === 'hoy') { d = iso(hoy); h = iso(hoy) }
    else if (p === 'ayer') { const a = new Date(hoy); a.setDate(a.getDate() - 1); d = iso(a); h = iso(a) }
    else if (p === 'semana') { const a = new Date(hoy); a.setDate(a.getDate() - 6); d = iso(a); h = iso(hoy) }
    else if (p === 'mes') { const a = new Date(hoy); a.setDate(a.getDate() - 29); d = iso(a); h = iso(hoy) }
    setDesde(d); setHasta(h)
    if (p === 'todo') setPrefijo('todo')
    cargar(d, h)
  }

  // Al cambiar Desde/Hasta el reporte se recarga solo; Filtrar es opcional
  const filtrar = (e) => { e.preventDefault(); cargar(desde, hasta) }

  const nombreGastoPreset = prefijo === 'todo' ? '(todo)' : prefijo === 'semana' ? '(7 días)' : prefijo === 'mes' ? '(30 días)' : prefijo === 'ayer' ? '(ayer)' : '(hoy)'

  // --- exportación ---
  const escCSV = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const escXML = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

  const construirHojas = () => {
    const d = data || { resumen: {}, ingresos_por_forma: [], egresos_por_categoria: [], ventas: [], gastos: [], cancelaciones: [] }
    const hojas = []
    hojas.push(['Resumen', [
      ['Concepto', 'Monto', 'Cantidad'],
      ['Ingresos (ventas)', Number(d.resumen.ingresos) || 0, d.resumen.num_ventas || 0],
      ['Propinas (ventas)', Number(d.resumen.propinas) || 0, ''],
      ['Descuentos (ventas)', Number(d.resumen.descuentos) || 0, ''],
      ['Cancelaciones', Number(d.resumen.monto_cancelado) || 0, d.resumen.num_canceladas || 0],
      ['Egresos (gastos)', Number(d.resumen.egresos) || 0, d.resumen.num_gastos || 0],
      ['Saldo (utilidad)', Number(d.resumen.saldo) || 0, ''],
    ]])
    hojas.push(['Ingresos por forma de pago', [
      ['Forma de pago', 'Monto', '# Pagos'],
      ...(d.ingresos_por_forma || []).map((f) => [f.forma, f.monto, f.num]),
      ['TOTAL INGRESOS', Number(d.resumen.ingresos) || 0, ''],
    ]])
    hojas.push(['Egresos por categoría', [
      ['Categoría', 'Monto', '# Gastos'],
      ...(d.egresos_por_categoria || []).map((c) => [c.categoria, c.monto, c.num]),
      ['TOTAL EGRESOS', Number(d.resumen.egresos) || 0, ''],
    ]])
    hojas.push(['Ventas', [
      ['Folio', 'Mesa', 'Fecha', 'Forma de pago', 'Subtotal', 'Descuento', 'IVA', 'Propina', 'Total', 'Detalle'],
      ...(d.ventas || []).map((v) => [v.folio, v.mesa || '', fmtFecha(v.fecha), v.formas, v.subtotal, v.descuento, v.iva, v.propina, v.total, (v.items || []).map((i) => `${i.producto} x${i.cantidad}`).join('; ')]),
    ]])
    hojas.push(['Cancelaciones', [
      ['Folio', 'Mesa', 'Fecha', 'Subtotal', 'Descuento', 'Propina', 'Total', 'Detalle'],
      ...(d.cancelaciones || []).map((c) => [c.folio, c.mesa || '', fmtFecha(c.fecha), c.subtotal, c.descuento, c.propina, c.total, (c.items || []).map((i) => `${i.producto} x${i.cantidad}`).join('; ')]),
    ]])
    hojas.push(['Gastos', [
      ['Concepto', 'Categoría', 'Fecha', 'Método', 'Monto', 'Comentario'],
      ...(d.gastos || []).map((g) => [g.concepto, g.categoria, fmtFecha(g.fecha), g.metodo || '', g.monto, g.comentario || '']),
    ]])
    return hojas
  }

  const exportarCSV = () => {
    const lineas = []
    for (const [titulo, rows] of construirHojas()) {
      lineas.push(titulo)
      rows.forEach((r) => lineas.push(r.map(escCSV).join(',')))
      lineas.push('')
    }
    const blob = new Blob(['\ufeff' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `reporte_ingresos_egresos_${desde || 'todo'}_${hasta || 'todo'}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const exportarExcel = () => {
    const celdas = (rows) => rows.map((r) =>
      '<Row>' + r.map((c) => {
        const num = /^-?[\d.]+$/.test(c) && c !== ''
        const tipo = num ? 'Number' : 'String'
        return `<Cell><Data ss:Type="${tipo}">${num ? c : escXML(c)}</Data></Cell>`
      }).join('') + '</Row>'
    ).join('')
    const hojas = construirHojas().map(([titulo, rows]) =>
      `<Worksheet ss:Name="${escXML(titulo.slice(0, 31))}"><Table>${celdas(rows)}</Table></Worksheet>`
    ).join('')
    const xml = `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">${hojas}</Workbook>`
    const blob = new Blob(['\ufeff' + xml], { type: 'application/vnd.ms-excel' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `reporte_ingresos_egresos_${desde || 'todo'}_${hasta || 'todo'}.xls`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  // --- gastos ---
  const guardarGasto = async () => {
    if (!formGasto.concepto.trim() || !formGasto.monto) { setAviso('Concepto y monto son obligatorios'); return }
    const body = { ...formGasto, monto: Number(formGasto.monto) || 0, fecha: formGasto.fecha || undefined }
    if (editGasto) {
      await fetch(api(`/api/gastos/${editGasto.id}`), {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
    } else {
      await fetch(api('/api/gastos'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
    }
    setEditGasto(null)
    setFormGasto({ concepto: '', categoria: 'Compras', monto: '', metodo: 'Efectivo', fecha: new Date().toISOString().slice(0, 10), comentario: '' })
    cargar(desde, hasta)
  }

  const eliminarGasto = async (g) => {
    if (!window.confirm(`¿Eliminar el gasto «${g.concepto}» por ${monto(g.monto)}?`)) return
    await fetch(api(`/api/gastos/${g.id}`), { method: 'DELETE' })
    cargar(desde, hasta)
  }

  const resumen = data?.resumen

  return (
    <div>
      <div className="page-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
        <div><h1>📊 Reporte de ingresos y egresos</h1><p className="sub">Tabulado de ventas (ingresos) y gastos (egresos), con exportación a CSV o Excel.</p></div>
        {data && (
          <div className="badges" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button className={vista === 'lista' ? '' : 'secondary'} onClick={() => setVista('lista')}>📑 Lista</button>
            <button className={vista === 'detalle' ? '' : 'secondary'} onClick={() => setVista('detalle')}>🔍 Detalle</button>
            <button className="secondary" onClick={exportarCSV}>⬇ CSV</button>
            <button className="secondary" onClick={exportarExcel}>📗 Excel</button>
          </div>
        )}
      </div>

      {aviso && <div className="alerta">{aviso}</div>}

      <div className="card">
        <form onSubmit={filtrar} className="form-row" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div><label>Desde</label><input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></div>
          <div><label>Hasta</label><input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></div>
          <button type="submit">Filtrar</button>
          <button type="button" className="secondary" style={{ marginLeft: 'auto' }} onClick={() => { setEditGasto(null); setFormGasto({ concepto: '', categoria: 'Compras', monto: '', metodo: 'Efectivo', fecha: new Date().toISOString().slice(0, 10), comentario: '' }); document.getElementById('modal-gasto').style.display = 'block' }}>➕ Registrar gasto</button>
        </form>
      </div>

      <div className="card filtro-box">
        <span className="mini" style={{ fontWeight: 700 }}>Filtrar por periodo:</span>
        <div className="seg-presets">
          {[['hoy', 'Hoy'], ['ayer', 'Ayer'], ['semana', '7 días'], ['mes', '30 días'], ['todo', 'Todas']].map(([v, l]) => (
            <button key={v} className={prefijo === v ? 'activo' : ''} onClick={() => aplicarPreset(v)}>{l}</button>
          ))}
        </div>
      </div>

      {cargando && !data && <div className="card"><p className="mini" style={{ padding: '1rem 0' }}>Cargando…</p></div>}

      {data && (
        <>
          <div className="resumen-grid" style={{ marginTop: '1rem' }}>
            <div className="card resumen-ing" style={{ borderTop: '4px solid var(--green)' }}>
              <p className="mini">INGRESOS {nombreGastoPreset}</p>
              <h2 style={{ margin: 0 }}>{monto(resumen.ingresos)}</h2>
              <p className="mini">{resumen.num_ventas} venta(s)</p>
            </div>
            <div className="card resumen-egr" style={{ borderTop: '4px solid var(--red)' }}>
              <p className="mini">EGRESOS {nombreGastoPreset}</p>
              <h2 style={{ margin: 0 }}>{monto(resumen.egresos)}</h2>
              <p className="mini">{resumen.num_gastos} gasto(s)</p>
            </div>
            <div className="card resumen-sal" style={{ borderTop: '4px solid var(--primary)' }}>
              <p className="mini">SALDO / UTILIDAD</p>
              <h2 style={{ margin: 0 }}>{monto(resumen.saldo)}</h2>
              <p className="mini">Ingresos − Egresos</p>
            </div>
            <div className="card" style={{ borderTop: '4px solid #e67e22' }}>
              <p className="mini">PROPINAS {nombreGastoPreset}</p>
              <h2 style={{ margin: 0 }}>{monto(resumen.propinas)}</h2>
              <p className="mini">Propinas cobradas en ventas</p>
            </div>
            <div className="card" style={{ borderTop: '4px solid #3498db' }}>
              <p className="mini">DESCUENTOS {nombreGastoPreset}</p>
              <h2 style={{ margin: 0 }}>{monto(resumen.descuentos)}</h2>
              <p className="mini">Descuentos otorgados en ventas</p>
            </div>
            <div className="card resumen-egr" style={{ borderTop: '4px solid var(--red)' }}>
              <p className="mini">CANCELACIONES {nombreGastoPreset}</p>
              <h2 style={{ margin: 0 }}>{monto(resumen.monto_cancelado)}</h2>
              <p className="mini">{resumen.num_canceladas} cuenta(s) cancelada(s)</p>
            </div>
          </div>

          {vista === 'lista' && (
            <>
              <div className="card" style={{ marginTop: '1rem' }}>
                <h3>💵 Ingresos por forma de pago</h3>
                <table className="tabla-ventas">
                  <thead><tr><th>Forma de pago</th><th>Monto</th><th># Pagos</th></tr></thead>
                  <tbody>
                    {(data.ingresos_por_forma || []).map((f) => (
                      <tr key={f.forma}><td>{f.forma}</td><td><strong>{monto(f.monto)}</strong></td><td>{f.num}</td></tr>
                    ))}
                    {(data.ingresos_por_forma || []).length === 0 && <tr><td colSpan="3" className="mini">Sin ventas en el periodo.</td></tr>}
                    <tr><td><strong>TOTAL</strong></td><td><strong>{monto(resumen.ingresos)}</strong></td><td>{resumen.num_ventas}</td></tr>
                  </tbody>
                </table>
              </div>
              <div className="card" style={{ marginTop: '1rem' }}>
                <h3>💸 Egresos por categoría</h3>
                <table className="tabla-ventas">
                  <thead><tr><th>Categoría</th><th>Monto</th><th># Gastos</th></tr></thead>
                  <tbody>
                    {(data.egresos_por_categoria || []).map((c) => (
                      <tr key={c.categoria}><td>{c.categoria}</td><td><strong>{monto(c.monto)}</strong></td><td>{c.num}</td></tr>
                    ))}
                    {(data.egresos_por_categoria || []).length === 0 && <tr><td colSpan="3" className="mini">Sin gastos en el periodo.</td></tr>}
                    <tr><td><strong>TOTAL</strong></td><td><strong>{monto(resumen.egresos)}</strong></td><td>{resumen.num_gastos}</td></tr>
                  </tbody>
                </table>
              </div>
            </>
          )}

          {vista === 'detalle' && (
            <>
              <div className="card" style={{ marginTop: '1rem' }}>
                <h3>🧾 Ventas (detalle)</h3>
                <table className="tabla-ventas">
                  <thead><tr><th>Folio</th><th>Mesa</th><th>Fecha</th><th>Forma de pago</th><th>Subtotal</th><th>Desc.</th><th>IVA</th><th>Propina</th><th>Total</th><th>Ítems</th></tr></thead>
                  <tbody>
                    {(data.ventas || []).map((v) => (
                      <tr key={v.id}>
                        <td><strong>#{v.folio}</strong></td>
                        <td>{v.mesa || '—'}</td>
                        <td className="mini">{fmtFecha(v.fecha)}</td>
                        <td className="mini">{v.formas}</td>
                        <td>{monto(v.subtotal)}</td>
                        <td>{monto(v.descuento)}</td>
                        <td>{monto(v.iva)}</td>
                        <td>{monto(v.propina)}</td>
                        <td><strong>{monto(v.total)}</strong></td>
                        <td className="mini">{(v.items || []).map((i) => `${i.producto} x${i.cantidad} (${monto(i.importe)})`).join(' · ') || '—'}</td>
                      </tr>
                    ))}
                    {(data.ventas || []).length === 0 && <tr><td colSpan="10" className="mini">Sin ventas en el periodo.</td></tr>}
                  </tbody>
                </table>
              </div>
              <div className="card" style={{ marginTop: '1rem' }}>
                <h3>💸 Gastos (detalle)</h3>
                <table className="tabla-ventas">
                  <thead><tr><th>Concepto</th><th>Categoría</th><th>Fecha</th><th>Método</th><th>Monto</th><th></th></tr></thead>
                  <tbody>
                    {(data.gastos || []).map((g) => (
                      <tr key={g.id}>
                        <td><strong>{g.concepto}</strong>{g.comentario && <div className="obs">“{g.comentario}”</div>}</td>
                        <td>{g.categoria}</td>
                        <td className="mini">{fmtFecha(g.fecha)}</td>
                        <td className="mini">{g.metodo || '—'}</td>
                        <td><strong>{monto(g.monto)}</strong></td>
                        <td>
                          <button className="secondary" style={{ padding: '0.2rem 0.5rem' }} onClick={() => { setEditGasto(g); setFormGasto({ concepto: g.concepto, categoria: g.categoria, monto: String(g.monto), metodo: g.metodo || 'Efectivo', fecha: (g.fecha || '').slice(0, 10), comentario: g.comentario || '' }); document.getElementById('modal-gasto').style.display = 'block' }}>✏️</button>
                          <button className="danger" style={{ padding: '0.2rem 0.5rem', marginLeft: '0.3rem' }} onClick={() => eliminarGasto(g)}>🗑</button>
                        </td>
                      </tr>
                    ))}
                    {(data.gastos || []).length === 0 && <tr><td colSpan="6" className="mini">Sin gastos en el periodo.</td></tr>}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {(data.cancelaciones || []).length > 0 && (
            <div className="card" style={{ marginTop: '1rem' }}>
              <h3>❌ Cancelaciones ({resumen.num_canceladas}) — {monto(resumen.monto_cancelado)}</h3>
              <table className="tabla-ventas">
                <thead><tr><th>Folio</th><th>Mesa</th><th>Fecha</th><th>Subtotal</th><th>Desc.</th><th>Propina</th><th>Total</th><th>Ítems</th></tr></thead>
                <tbody>
                  {(data.cancelaciones || []).map((c) => (
                    <tr key={c.id}>
                      <td><strong>#{c.folio}</strong></td>
                      <td>{c.mesa || '—'}</td>
                      <td className="mini">{fmtFecha(c.fecha)}</td>
                      <td>{monto(c.subtotal)}</td>
                      <td>{monto(c.descuento)}</td>
                      <td>{monto(c.propina)}</td>
                      <td><strong>{monto(c.total)}</strong></td>
                      <td className="mini">{(c.items || []).map((i) => `${i.producto} x${i.cantidad} (${monto(i.importe)})`).join(' · ') || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Modal gasto */}
      <div id="modal-gasto" className="modal-overlay" style={{ display: 'none' }} onClick={() => { document.getElementById('modal-gasto').style.display = 'none'; setEditGasto(null) }}>
        <div className="modal" onClick={(e) => e.stopPropagation()}>
          <h3>{editGasto ? `Editar gasto #${editGasto.id}` : 'Registrar gasto (egreso)'}</h3>
          <label>Concepto</label>
          <input value={formGasto.concepto} onChange={(e) => setFormGasto({ ...formGasto, concepto: e.target.value })} placeholder="Ej. Compra de carne, luz, sueldo..." />
          <div className="form-row" style={{ marginTop: '0.5rem' }}>
            <div style={{ flex: 1 }}><label>Categoría</label>
              <select value={formGasto.categoria} onChange={(e) => setFormGasto({ ...formGasto, categoria: e.target.value })} style={{ width: '100%' }}>
                {catGastos.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div><label>Monto</label><input type="number" step="0.01" min="0" value={formGasto.monto} onChange={(e) => setFormGasto({ ...formGasto, monto: e.target.value })} style={{ width: 110 }} /></div>
            <div><label>Método</label>
              <select value={formGasto.metodo} onChange={(e) => setFormGasto({ ...formGasto, metodo: e.target.value })}>
                {metodos.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div><label>Fecha</label><input type="date" value={formGasto.fecha} onChange={(e) => setFormGasto({ ...formGasto, fecha: e.target.value })} /></div>
          </div>
          <label style={{ marginTop: '0.5rem' }}>Comentario (opcional)</label>
          <input value={formGasto.comentario} onChange={(e) => setFormGasto({ ...formGasto, comentario: e.target.value })} placeholder="Nota del gasto..." />
          <div className="modal-acciones" style={{ justifyContent: 'flex-end', marginTop: '0.7rem' }}>
            <button className="secondary" onClick={() => { document.getElementById('modal-gasto').style.display = 'none'; setEditGasto(null) }}>Cancelar</button>
            <button onClick={() => { guardarGasto(); document.getElementById('modal-gasto').style.display = 'none' }}>💾 Guardar</button>
          </div>
        </div>
      </div>
    </div>
  )
}