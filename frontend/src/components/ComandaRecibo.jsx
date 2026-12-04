// Comanda térmica para cocina/barra. Se imprime localmente desde la terminal
// que envía la orden, por lo que cada área recibe su propio papel aunque el
// servidor esté en la PC de caja.
const ancho = 48
const sep = () => '-'.repeat(ancho)
const centro = (v) => {
  v = String(v || '')
  return v.length >= ancho ? v.slice(0, ancho) : ' '.repeat(Math.floor((ancho - v.length) / 2)) + v
}
const limpiar = (v) => String(v || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^\x20-\x7E]/g, '')

const partir = (texto, limite = ancho - 5) => {
  const palabras = limpiar(texto).split(/\s+/).filter(Boolean)
  const lineas = []
  let actual = ''
  for (const palabra of palabras) {
    if (!actual) actual = palabra
    else if (`${actual} ${palabra}`.length <= limite) actual += ` ${palabra}`
    else { lineas.push(actual); actual = palabra }
  }
  if (actual) lineas.push(actual)
  return lineas.length ? lineas : ['PRODUCTO']
}

export function textoComanda(comanda) {
  const destino = String(comanda?.destino || 'cocina').toUpperCase()
  const fecha = new Date(comanda?.creado_en || Date.now())
  const hora = isNaN(fecha.getTime()) ? '' : fecha.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
  const lineas = [
    centro(`*** ${destino} ***`),
    centro(`COMANDA ${limpiar(comanda?.folio)}`),
    centro(comanda?.mesa_nombre ? `MESA ${limpiar(comanda.mesa_nombre)}` : 'MOSTRADOR'),
    centro(hora),
    sep(),
  ]
  for (const detalle of (comanda?.detalle || [])) {
    const nombre = detalle?.producto?.nombre || `PRODUCTO #${detalle?.producto_id || ''}`
    const cantidad = `x${Number(detalle?.cantidad) || 1}`
    const trozos = partir(nombre)
    lineas.push(`${cantidad.padEnd(4)}${trozos[0]}`)
    for (const trozo of trozos.slice(1)) lineas.push(`    ${trozo}`)
    if (detalle?.observacion) {
      for (const obs of partir(`* ${detalle.observacion}`)) lineas.push(`    ${obs}`)
    }
  }
  lineas.push(sep(), centro(`FIN ${destino}`))
  return lineas.join('\n')
}

export async function imprimirComanda(comanda, impresora) {
  if (!impresora) return { ok: false, error: `No hay impresora configurada para ${comanda?.destino || 'esta comanda'}` }
  const texto = textoComanda(comanda)
  if (window.ordenartePrint) {
    try {
      return await window.ordenartePrint(texto, '', impresora)
    } catch (e) {
      return { ok: false, error: String(e) }
    }
  }
  // En navegador normal se deja una copia legible para impresión manual.
  const w = window.open('', '_blank', 'width=380,height=600')
  if (!w) return { ok: false, error: 'El navegador bloqueó la ventana de impresión' }
  w.document.write(`<pre style="font:14px monospace;white-space:pre-wrap">${texto.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre>`)
  w.document.close()
  w.print()
  return { ok: true }
}
