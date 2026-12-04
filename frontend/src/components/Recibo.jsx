// Recibo.jsx — genera la vista del ticket/recibo (pre-orden y comprobante de cobro)
// y su impresión. En la app de escritorio imprime en silencio vía preload (ipcMain);
// en navegador web cae al diálogo de impresión.

const NEGOCIO = 'OrdenArte'
const SUBNEGOCIO = 'OrdenArte / Sistema de Gestion'

const fmt = (n) => (Number(n) || 0).toFixed(2)

// Los datos vienen de la BD (productos, formas de pago, configuración).
// Se escapan antes de meterlos en innerHTML para no ejecutar HTML inyectado.
const esc = (v) => String(v ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;')

export function datosRecibo(orden, extra = {}) {
  const bruto = (Number(orden.subtotal) || 0) + (Number(orden.descuento) || 0)
  const items = (orden.detalle || []).map((d) => ({
    nombre: d.producto?.nombre || `#${d.producto_id}`,
    cantidad: d.cantidad,
    importe: d.importe,
  }))
  const tiquete = extra.tiquete || {}
  const factu = extra.facturacion || {}
  return {
    folio: orden.folio,
    tiqueteFolio: orden.tiquete_folio || extra.tiqueteFolio || null,
    mesa: extra.mesa || null,
    fecha: extra.fecha || orden.cerrado_en || orden.abierto_en || new Date().toISOString(),
    items,
    bruto,
    subtotal: orden.subtotal,
    descuento: orden.descuento,
    iva: orden.iva,
    propina: orden.propina,
    total: orden.total,
    formaPago: extra.formaPago || null,
    recibido: extra.recibido ?? null,
    cambio: extra.cambio ?? null,
    tipo: extra.tipo || 'precuenta',
    tiquete: {
      nombre: tiquete.nombre || NEGOCIO,
      direccion: tiquete.direccion || '',
      telefono: tiquete.telefono || '',
      rfc: tiquete.rfc || '',
      pie: tiquete.pie || '¡Gracias por su visita!',
    },
    facturacion: {
      codigo_fact: factu.codigo_fact || '',
      email_restaurante: factu.email_restaurante || '',
      factura_en: factu.factura_en || '',
      portal_url: factu.portal_url || '',
      dias_vigencia: factu.dias_vigencia || '',
      folio_consecutivo_desde: factu.folio_consecutivo_desde || '',
    },
  }
}

export function htmlRecibo(d) {
  const fh = new Date(d.fecha)
  const fecha = isNaN(fh.getTime())
    ? String(d.fecha).slice(0, 16)
    : fh.toLocaleString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

  const itemsHtml = (d.items || []).map((i) => {
    const nombre = String(i.nombre || '').length > 26 ? String(i.nombre).slice(0, 23) + '...' : i.nombre
    const cant = `${Number(i.cantidad) || 0}x`
    return `<tr><td>${esc(nombre)}</td><td class="r">${cant}</td><td class="r">$${fmt(i.importe)}</td></tr>`
  }).join('')
  if (!itemsHtml) return ''

  const filasTotales = []
  filasTotales.push(`<tr><td>Bruto ${d.items.length > 0 ? '(' + d.items.length + ' productos)' : ''}</td><td class="r">$${fmt(d.bruto)}</td></tr>`)
  if (Number(d.descuento) > 0) filasTotales.push(`<tr><td>Descuento</td><td class="r">−$${fmt(d.descuento)}</td></tr>`)
  filasTotales.push(`<tr><td>Subtotal</td><td class="r">$${fmt((Number(d.subtotal) || 0))}</td></tr>`)
  filasTotales.push(`<tr><td>IVA (16%)</td><td class="r">$${fmt(d.iva)}</td></tr>`)
  if (Number(d.propina) > 0) filasTotales.push(`<tr><td>Propina</td><td class="r">$${fmt(d.propina)}</td></tr>`)
  filasTotales.push(`<tr class="fila-total"><td>${d.tipo === 'cobro' ? 'TOTAL A PAGAR' : 'TOTAL'}</td><td class="r">$${fmt(d.total)}</td></tr>`)

  const filasPago = []
  if (d.formaPago) filasPago.push(`<tr><td>Forma de pago</td><td class="r"><strong>${esc(d.formaPago)}</strong></td></tr>`)
  if (d.recibido != null) filasPago.push(`<tr><td>Recibido</td><td class="r">$${fmt(d.recibido)}</td></tr>`)
  if (d.cambio != null && Number(d.cambio) > 0) filasPago.push(`<tr class="fila-total"><td>CAMBIO ${d.formaPago === 'Efectivo' ? '(efectivo)' : ''}</td><td class="r">$${fmt(d.cambio)}</td></tr>`)

  const subtitulo = d.tipo === 'cobro' ? 'COMPROBANTE DE PAGO' : 'PRE-ORDEN'

  // Cuadro de información de facturación: se imprime en el tiquete al cobrar
  // para que el cliente sepa cómo y dónde pedir su factura.
  const f = d.tipo === 'cobro' ? (d.facturacion || {}) : {}
  const filasFact = []
  // El folio va junto a los datos de facturación, solo el número (sin el "F-").
  // Solo en cobros: la pre-orden no lleva datos de facturación.
  if (d.tipo === 'cobro') {
    const folioNumero = d.tiqueteFolio ? String(d.tiqueteFolio).replace(/^F-/i, '') : ''
    if (folioNumero) filasFact.push(['Folio:', folioNumero])
  }
  if (f.email_restaurante) filasFact.push(['Enviar datos a:', f.email_restaurante])
  if (f.email_restaurante) filasFact.push(['Enviar:', 'RFC, nombre, C.P., régimen, uso CFDI'])
  if (f.dias_vigencia) filasFact.push(['Dias Vigencia:', f.dias_vigencia])
  const bloqueFact =
    filasFact.length
      ? `<div class="li"></div>` +
        `<div class="info-titulo">DATOS PARA FACTURAR</div>` +
        filasFact
          .map(([k, v]) => `<div class="fila info-fila"><span>${esc(k)}</span><span>${esc(v)}</span></div>`)
          .join('')
      : ''

  const t = d.tiquete || {}
  const lineasEnc =
    (t.direccion ? `<div class="fila center">${esc(t.direccion)}</div>` : '') +
    (t.telefono ? `<div class="fila center">${esc(t.telefono)}</div>` : '') +
    (t.rfc ? `<div class="fila center">RFC: ${esc(t.rfc)}</div>` : '')

  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(t.nombre)} · ${subtitulo} ${esc(d.folio)}</title><style>
    @page { margin: 0; }
    * { box-sizing: border-box; }
    body { font-family: 'Courier New', Courier, monospace; width: 80mm; margin: 0 auto; padding: 4mm; font-size: 12px; color: #000; }
    h1 { font-size: 15px; margin: 0 0 2px; text-align: center; letter-spacing: 1px; }
    .sub { text-align: center; font-size: 10px; margin: 0 0 6px; }
    .center { text-align: center; }
    .li { border-top: 1px dashed #000; margin: 5px 0; }
    .fila { font-size: 11px; }
    .fila td { padding: 0; }
    table { width: 100%; border-collapse: collapse; }
    td { vertical-align: top; }
    .r { text-align: right; white-space: nowrap; }
    .fila-total td { font-size: 14px; font-weight: 700; }
    .pie { text-align: center; font-size: 11px; margin-top: 6px; }
    .tipo { text-align: center; font-size: 11px; font-weight: 700; margin: 4px 0 2px; }
    .info-titulo { text-align: center; font-size: 11px; font-weight: 700; letter-spacing: 1px; margin: 2px 0 3px; }
    .info-fila { display: flex; justify-content: space-between; gap: 6px; }
    .info-fila span:first-child { font-weight: 700; }
    .info-fila span:last-child { text-align: right; word-break: break-all; }
    .folio-tq { text-align: center; font-size: 13px; font-weight: 700; letter-spacing: 1px; margin: 3px 0 1px; }
  </style></head><body>
    <h1>${esc(t.nombre)}</h1>
    <div class="sub">${SUBNEGOCIO}</div>
    ${lineasEnc}
    <div class="tipo">· ${subtitulo} #${esc(d.folio)} ·</div>
    ${d.tiqueteFolio ? `<div class="folio-tq">FOLIO ${esc(d.tiqueteFolio)}</div>` : ''}
    <div class="li"></div>
    <div class="fila">Fecha: ${esc(fecha)}</div>
    <div class="fila">Mesa: ${d.mesa ? esc(d.mesa) : 'Mostrador'}</div>
    <div class="li"></div>
    <table>${itemsHtml}</table>
    <div class="li"></div>
    <table>${filasTotales.join('')}</table>
    ${filasPago.length ? `<div class="li"></div><table>${filasPago.join('')}</table>` : ''}
    ${bloqueFact}
    <div class="li"></div>
    <div class="pie">${esc(t.pie)}<br>${SUBNEGOCIO}</div>
  </body></html>`
}

// Texto plano para impresoras térmicas ESC/POS. El manejo de la impresión en
// Electron envía estos bytes en crudo (winspool, datatype "raw"); el HTML se
// conserva solo para la vista previa y el navegador.
const ANCHO = 48
const limpio = (v) => String(v ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^\x20-\x7E]/g, ' ')
const centro = (v) => {
  const s = limpio(v)
  const relleno = Math.max(0, ANCHO - s.length)
  return ' '.repeat(Math.floor(relleno / 2)) + s + ' '.repeat(Math.ceil(relleno / 2))
}
const fila = (izq, der) => {
  const a = limpio(izq).slice(0, ANCHO - 12)
  const b = limpio(der).slice(0, Math.max(1, ANCHO - a.length - 1))
  return a + ' '.repeat(Math.max(1, ANCHO - a.length - b.length)) + b
}
const sep = (c = '-') => String(c).repeat(ANCHO)

export function textoRecibo(d) {
  const fh = new Date(d.fecha)
  const fecha = isNaN(fh.getTime())
    ? String(d.fecha).slice(0, 16)
    : fh.toLocaleString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

  const t = d.tiquete || {}
  const subtitulo = d.tipo === 'cobro' ? 'COMPROBANTE DE PAGO' : 'PRE-ORDEN'
  const L = []

  L.push(centro(t.nombre || NEGOCIO))
  L.push(centro(SUBNEGOCIO))
  if (t.direccion) L.push(centro(t.direccion))
  if (t.telefono) L.push(centro(t.telefono))
  if (t.rfc) L.push(centro('RFC: ' + t.rfc))
  L.push('')
  L.push(centro('- ' + subtitulo + ' #' + d.folio + ' -'))
  if (d.tiqueteFolio) L.push(centro('FOLIO ' + d.tiqueteFolio))
  L.push(sep('='))
  L.push(fila('Fecha:', fecha))
  L.push(fila('Mesa:', d.mesa || 'Mostrador'))
  L.push(sep())

  for (const i of (d.items || [])) {
    const nombre = limpio(i.nombre).slice(0, 30)
    const cant = (Number(i.cantidad) || 0) + 'x'
    L.push(fila(cant + ' ' + nombre, '$' + fmt(i.importe)))
  }
  if (!(d.items || []).length) return ''

  L.push(sep())
  L.push(fila('Bruto (' + d.items.length + ' productos)', '$' + fmt(d.bruto)))
  if (Number(d.descuento) > 0) L.push(fila('Descuento', '-' + fmt(d.descuento)))
  L.push(fila('Subtotal', '$' + fmt(d.subtotal)))
  L.push(fila('IVA (16%)', '$' + fmt(d.iva)))
  if (Number(d.propina) > 0) L.push(fila('Propina', '$' + fmt(d.propina)))
  L.push(fila(d.tipo === 'cobro' ? 'TOTAL A PAGAR' : 'TOTAL', '$' + fmt(d.total)))

  if (d.formaPago || d.recibido != null) {
    L.push(sep())
    if (d.formaPago) L.push(fila('Forma de pago', d.formaPago))
    if (d.recibido != null) L.push(fila('Recibido', '$' + fmt(d.recibido)))
    if (d.cambio != null && Number(d.cambio) > 0) {
      L.push(fila('CAMBIO' + (d.formaPago === 'Efectivo' ? ' (efectivo)' : ''), '$' + fmt(d.cambio)))
    }
  }

  const f = d.tipo === 'cobro' ? (d.facturacion || {}) : {}
  const datosFact = []
  if (d.tipo === 'cobro') {
    const folioNumero = d.tiqueteFolio ? String(d.tiqueteFolio).replace(/^F-/i, '') : ''
    if (folioNumero) datosFact.push(['Folio:', folioNumero])
  }
  if (f.email_restaurante) datosFact.push(['Enviar datos a:', f.email_restaurante])
  if (f.email_restaurante) datosFact.push(['Enviar:', 'RFC, nombre, C.P., regimen, uso CFDI'])
  if (f.dias_vigencia) datosFact.push(['Dias Vigencia:', f.dias_vigencia])
  if (datosFact.length) {
    L.push(sep())
    L.push(centro('DATOS PARA FACTURAR'))
    for (const [k, v] of datosFact) {
      // El correo no debe cortarse en dos columnas: se imprime completo para
      // que el cliente pueda copiarlo tal cual desde el ticket.
      if (k === 'Enviar datos a:' || k === 'Enviar:') {
        L.push(centro(k))
        L.push(centro(v))
      } else {
        L.push(fila(k, v))
      }
    }
  }

  L.push(sep())
  L.push(centro(t.pie || 'Gracias por su visita!'))
  L.push(centro(SUBNEGOCIO))
  return L.join('\n')
}

export async function imprimirRecibo(d, deviceName) {
  const html = htmlRecibo(d)
  const texto = textoRecibo(d)
  if (!html || !texto) return false
  if (window.ordenartePrint) {
    try {
      const r = await window.ordenartePrint(texto, html, deviceName || null)
      return r && r.ok
    } catch (e) {
      return false
    }
  }
  try {
    const w = window.open('', '_blank', 'width=420,height=600')
    if (!w) return false
    w.document.write(html)
    w.document.close()
    w.focus()
    w.print()
    return true
  } catch (e) {
    return false
  }
}
