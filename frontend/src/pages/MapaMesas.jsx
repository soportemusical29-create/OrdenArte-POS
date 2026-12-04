import { useState, useEffect, useRef } from 'react'
import { api } from '../api.js'
import SubirImagen from '../components/SubirImagen.jsx'
import { datosRecibo, htmlRecibo, imprimirRecibo } from '../components/Recibo.jsx'
import { imprimirComanda } from '../components/ComandaRecibo.jsx'
import SelectorProductos from '../components/SelectorProductos.jsx'

const formasPagoDefault = []

export default function MapaMesas() {
  const [mesas, setMesas] = useState([])
  const [ordenes, setOrdenes] = useState([])
  const [productos, setProductos] = useState([])
  const [formas, setFormas] = useState(formasPagoDefault)
  const [comandasActivas, setComandasActivas] = useState([])
  const [ventas, setVentas] = useState([])
  const [barra, setBarra] = useState([]) // rejillo info

  const [modoEdicion, setModoEdicion] = useState(false)
  const [fondo, setFondo] = useState(() => localStorage.getItem('mapa_fondo') || 'restaurante')
  const [seleccionada, setSeleccionada] = useState(null) // mesa seleccionada (para cuenta)
  const [ordenDetalle, setOrdenDetalle] = useState(null) // orden con detalle de productos
  const [editando, setEditando] = useState(null) // modal editar mesa
  const [formMesa, setFormMesa] = useState({ nombre: '', tipo: 'cuadrada', capacidad: 4, ancho: 84, alto: 58, imagen: '' })
  const [pagos, setPagos] = useState([{ forma_pago_id: '', monto: '' }]) // pagos divididos al cobrar
  const [ordenSelId, setOrdenSelId] = useState(null) // orden/cuenta activa dentro de la mesa
  const [ajuste, setAjuste] = useState({ desc_tipo: 'valor', desc_val: '', prop_tipo: 'valor', prop_val: '' })
  const [aviso, setAviso] = useState('')
  const [cancelarMotivo, setCancelarMotivo] = useState('')
  const [cancelarCuentaId, setCancelarCuentaId] = useState(null)
  const cancelarInputRef = useRef(null)
  const [recibo, setRecibo] = useState(null) // recibo a previsualizar (datos o 'print'?)
  const [config, setConfig] = useState({ tiquete: {}, impresora: {}, facturacion: {} })
  const [agregarAbierto, setAgregarAbierto] = useState(false) // módulo de agregar productos
  const [combinarAbierto, setCombinarAbierto] = useState(false) // modal combinar cuentas
  const [combinaOrigen, setCombinaOrigen] = useState(null)
  const [combinaDestino, setCombinaDestino] = useState(null)
  const [moverAbierto, setMoverAbierto] = useState(null) // id del detalle a pasar a otra cuenta
  const [moverDestino, setMoverDestino] = useState(null)
  const arrastreRef = useRef(null) // mesa que acaba de ser arrastrada (para no disparar el click)
  const [filtroVentas, setFiltroVentas] = useState('hoy')
  const filtroRef = useRef('hoy')
  const [panelDer, setPanelDer] = useState(() => localStorage.getItem('panel_lateral') !== '0')
  const [zonas, setZonas] = useState([])
  const [editandoZona, setEditandoZona] = useState(null)
  const [formZona, setFormZona] = useState({ nombre: '', color: '#eaf2fb', posicion_x: 40, posicion_y: 40, ancho: 200, alto: 120 })
  const arrastreZonaRef = useRef(null)

  const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`
  const rangoVentas = (f) => {
    const fin = new Date(); fin.setHours(23, 59, 59, 999)
    let ini = null
    if (f === 'hoy') { ini = new Date(); ini.setHours(0, 0, 0, 0) }
    else if (f === 'ayer') { ini = new Date(); ini.setDate(ini.getDate() - 1); ini.setHours(0, 0, 0, 0); fin.setDate(fin.getDate() - 1) }
    else if (f === 'semana') { ini = new Date(); ini.setDate(ini.getDate() - 6); ini.setHours(0, 0, 0, 0) }
    return { desde: ini ? isoLocal(ini) : null, hasta: isoLocal(fin) }
  }

  const mapaRef = useRef(null)

  const cargar = async () => {
    const segura = (p) => fetch(p).then((r) => (r.ok ? r.json() : null)).catch(() => null)
    const rango = rangoVentas(filtroRef.current)
    const qVen = new URLSearchParams({ estado: 'cerrado' })
    if (rango.desde) qVen.set('desde', rango.desde)
    if (rango.hasta) qVen.set('hasta', rango.hasta)
    const [m, c, p, f, com, ven, z, cfg] = await Promise.all([
      segura(api('/api/mesas')),
      segura(api('/api/ordenes?estado=abierto')),
      segura(api('/api/productos')),
      segura(api('/api/formas-pago')),
      segura(api('/api/comandas')),
      segura(api(`/api/ordenes?${qVen.toString()}`)),
      segura(api('/api/zonas')),
      segura(api('/api/configuracion')),
    ])
    if (m) setMesas(m)
    if (c) setOrdenes(c)
    if (p) setProductos(p)
    if (f) setFormas(f)
    if (com) setComandasActivas(com.filter((x) => x.estado !== 'impreso'))
    if (ven) setVentas(ven.slice(0, 10))
    if (z) setZonas(z.filter((x) => x.activo))
    if (cfg) setConfig({ tiquete: cfg.tiquete || {}, impresora: cfg.impresora || {}, facturacion: cfg.facturacion || {} })
  }

  const cambiarFiltroVentas = (f) => { filtroRef.current = f; setFiltroVentas(f); cargar() }
  const cambiarPanel = (v) => { setPanelDer(v); localStorage.setItem('panel_lateral', v ? '1' : '0') }

  useEffect(() => { cargar(); const t = setInterval(cargar, 10000); return () => clearInterval(t) }, [])
  useEffect(() => {
    if (!cancelarCuentaId) return undefined
    const foco = setTimeout(() => cancelarInputRef.current?.focus(), 180)
    return () => clearTimeout(foco)
  }, [cancelarCuentaId])

  const nonEsperar = (msg) => { setAviso(msg); setTimeout(() => setAviso(''), 4000) }

  // --- estado de mesas ---
  const ordenesDeMesa = (mesaId) => ordenes.filter((c) => c.mesa_id === mesaId && c.estado === 'abierto')
  const estadoMesa = (id) => (ordenesDeMesa(id).length > 0 ? 'ocupada' : 'libre')

  // Devuelve el orden con detalle (recargado) si existe selección abierta
  const ordenSeleccionada =
    ordenDetalle ||
    (seleccionada
      ? (ordenesDeMesa(seleccionada.id).find((c) => c.id === ordenSelId) ||
         ordenesDeMesa(seleccionada.id)[0] ||
         null)
      : null)

  // --- acciones operación ---
  const resetPagos = () => setPagos([{ forma_pago_id: (formas[0]?.id || 1).toString(), monto: '' }])

  const cargarOrdenDetalle = async (ordenId) => {
    if (!ordenId) { setOrdenDetalle(null); return null }
    const r = await fetch(api(`/api/ordenes/${ordenId}`))
    if (!r.ok) { setOrdenDetalle(null); return null }
    const full = await r.json()
    setOrdenDetalle(full)
    setOrdenSelId(full.id)
    return full
  }

  const abrirCuenta = async (mesa) => {
    // Abre una NUEVA cuenta en la mesa (puede haber otras abiertas)
    const body = { mesa_id: mesa.id, items: [], force_new: true }
    const r = await fetch(api('/api/ordenes'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    const orden = await r.json().catch(() => ({}))
    if (!r.ok) {
      nonEsperar(orden.detail || 'No se puede abrir la cuenta. Abre primero un turno de caja.')
      return
    }
    setSeleccionada(mesa)
    resetPagos()
    await cargar()
    await cargarOrdenDetalle(orden.id)
  }

  const seleccionarMesaLibre = (mesa) => {
    if (seleccionada?.id === mesa.id && !ordenDetalle) { setSeleccionada(null); return }
    setOrdenDetalle(null)
    setOrdenSelId(null)
    setSeleccionada(mesa)
    resetPagos()
  }

  const seleccionarMesaOcupada = (mesa) => {
    if (seleccionada?.id === mesa.id && ordenDetalle) { setSeleccionada(null); setOrdenDetalle(null); return }
    const abiertas = ordenesDeMesa(mesa.id)
    setSeleccionada(mesa)
    resetPagos()
    if (abiertas.length > 0) {
      const previa = ordenDetalle && abiertas.some((c) => c.id === ordenDetalle.id) ? ordenDetalle.id : null
      cargarOrdenDetalle(previa || abiertas[0].id)
    }
  }

  const agregarProducto = async (pid) => {
    if (!ordenSeleccionada) return
    const r = await fetch(api(`/api/ordenes/${ordenSeleccionada.id}/agregar?producto_id=${pid}&cantidad=1`), { method: 'POST' })
    if (r.ok) { await cargar(); await cargarOrdenDetalle(ordenSeleccionada.id) }
    else nonEsperar('No se pudo agregar el producto')
  }

  const enviarComanda = async () => {
    if (!ordenSeleccionada) return
    const r = await fetch(api(`/api/ordenes/${ordenSeleccionada.id}/enviar-comanda`), { method: 'POST' })
    if (r.ok) {
      const creadas = await r.json()
      const resultados = await Promise.all(creadas.map(async (comanda) => {
        const impresora = comanda.destino === 'bar'
          ? config.impresora?.barra
          : config.impresora?.cocina
        const salida = await imprimirComanda(comanda, impresora)
        if (salida?.ok) {
          await fetch(api(`/api/comandas/${comanda.id}/estado?estado=enviado`), { method: 'POST' })
        }
        return { destino: comanda.destino, ok: !!salida?.ok }
      }))
      const fallidas = resultados.filter((x) => !x.ok).map((x) => x.destino)
      nonEsperar(fallidas.length
        ? `Comanda guardada, pero no se imprimió en: ${fallidas.join(', ')}. Revísala y reimprime desde Comandas.`
        : `Comanda impresa en: ${resultados.map((x) => x.destino).join(', ')}`)
      await cargar(); await cargarOrdenDetalle(ordenSeleccionada.id)
    }
    else { const e = await r.json().catch(() => ({})); nonEsperar(e.detail || 'No se pudo enviar la comanda') }
  }

  const cobrarCuenta = async () => {
    const mesa = seleccionada
    const orden = ordenSeleccionada
    if (!mesa || !orden) { nonEsperar('No hay cuenta abierta seleccionada'); return }
    const total = Number(orden.total) || 0
    const pagosValidos = pagos
      .filter((p) => p.forma_pago_id && Number(p.monto) > 0)
      .map((p) => ({ forma_pago_id: Number(p.forma_pago_id), monto: Number(p.monto) }))
    if (pagosValidos.length === 0) { nonEsperar('Agrega al menos un pago (forma y monto)'); return }
    const recibido = pagosValidos.reduce((s, p) => s + p.monto, 0)
    if (recibido + 0.005 < total) { nonEsperar(`Falta por cubrir: $${(total - recibido).toFixed(2)}`); return }
    const cambio = recibido > total ? recibido - total : 0
    const r = await fetch(api(`/api/ordenes/${orden.id}/cerrar`), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pagos: pagosValidos }),
    })
    if (r.ok) {
      const cerrada = await r.json()
      nonEsperar('Cuenta cobrada ✅')
      setOrdenes((prev) => prev.map((c) => (c.id === orden.id ? { ...c, estado: 'cerrado' } : c)))
      setSeleccionada(null); setOrdenDetalle(null); setOrdenSelId(null); resetPagos()
      cargar()
      const desc = pagosValidos.map((p) => {
        const f = formas.find((x) => x.id === p.forma_pago_id)
        return `${f?.nombre || 'Pago'}: $${p.monto.toFixed(2)}`
      }).join(' + ')
      const d = datosRecibo(cerrada, {
        tipo: 'cobro',
        mesa: mesa.nombre,
        formaPago: desc,
        recibido,
        cambio,
        tiquete: config.tiquete,
        facturacion: config.facturacion,
      })
      const imprimio = await imprimirRecibo(d, config.impresora.recibos || null)
      setRecibo({ datos: d, imprimio })
    }
    else { const e = await r.json().catch(() => ({})); nonEsperar(e.detail || 'Error al cobrar') }
  }

  const quitarProducto = async (detalleId) => {
    if (!ordenSeleccionada) return
    if (!window.confirm('¿Quitar este producto de la cuenta?')) return
    const r = await fetch(api(`/api/ordenes/${ordenSeleccionada.id}/detalle/${detalleId}`), { method: 'DELETE' })
    if (r.ok) { nonEsperar('Producto quitado'); await cargar(); await cargarOrdenDetalle(ordenSeleccionada.id) }
    else nonEsperar('No se pudo quitar el producto')
  }

  const aplicarAjustes = async () => {
    if (!ordenSeleccionada) return
    const body = { propina_tipo: ajuste.prop_tipo, descuento_tipo: ajuste.desc_tipo }
    if (ajuste.prop_val !== '' && Number(ajuste.prop_val) > 0) body.propina = Number(ajuste.prop_val)
    if (ajuste.desc_val !== '' && Number(ajuste.desc_val) > 0) body.descuento = Number(ajuste.desc_val)
    const r = await fetch(api(`/api/ordenes/${ordenSeleccionada.id}/ajustar`), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    if (r.ok) { nonEsperar('Ajustes aplicados ✅'); await cargar(); await cargarOrdenDetalle(ordenSeleccionada.id) }
    else { const e = await r.json().catch(() => ({})); nonEsperar(e.detail || 'No se pudieron aplicar los ajustes') }
  }

  const cancelarCuenta = async () => {
    if (!ordenSeleccionada) return
    setCancelarMotivo('')
    setCancelarCuentaId(ordenSeleccionada.id)
  }

  const confirmarCancelacion = async () => {
    if (!cancelarCuentaId || !cancelarMotivo.trim()) {
      nonEsperar('Escribe el motivo para cancelar la cuenta.')
      return
    }
    const r = await fetch(api(`/api/ordenes/${cancelarCuentaId}/cancelar`), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ motivo: cancelarMotivo.trim() }),
    })
    if (r.ok) {
      nonEsperar('Cuenta cancelada 🗑')
      setOrdenes((prev) => prev.map((c) => (c.id === cancelarCuentaId ? { ...c, estado: 'cancelada' } : c)))
      setSeleccionada(null); setOrdenDetalle(null); setOrdenSelId(null); resetPagos()
      setCancelarCuentaId(null)
      cargar()
    }
    else { const e = await r.json().catch(() => ({})); nonEsperar(e.detail || 'No se pudo cancelar la cuenta') }
  }

  const quitarAjuste = async (tipo) => {
    // tipo: 'desc' quita el descuento, 'prop' quita la propina
    if (!ordenSeleccionada) return
    const body = tipo === 'desc'
      ? { descuento_tipo: 'valor', descuento: 0 }
      : { propina_tipo: 'valor', propina: 0 }
    const r = await fetch(api(`/api/ordenes/${ordenSeleccionada.id}/ajustar`), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    if (r.ok) { nonEsperar(tipo === 'desc' ? 'Descuento quitado' : 'Propina quitada'); await cargar(); await cargarOrdenDetalle(ordenSeleccionada.id) }
    else { const e = await r.json().catch(() => ({})); nonEsperar(e.detail || 'No se pudo quitar el ajuste') }
  }

  const combinarCuentas = async () => {
    let origen = combinaOrigen
    let destino = combinaDestino
    if (!origen || !destino) { nonEsperar('Elige las dos cuentas'); return }
    if (origen === destino) { nonEsperar('Origen y destino deben ser cuentas distintas'); return }
    const mesa = seleccionada
    const r = await fetch(api(`/api/ordenes/${destino}/combinar`), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ origen_id: origen }),
    })
    if (r.ok) {
      const unida = await r.json()
      nonEsperar(`Cuentas combinadas en la #${unida.folio} ✅`)
      setCombinarAbierto(false)
      await cargar()
      await cargarOrdenDetalle(unida.id)
    }
    else { const e = await r.json().catch(() => ({})); nonEsperar(e.detail || 'No se pudieron combinar las cuentas') }
  }

  const procesarMoverProducto = async () => {
    if (!moverAbierto || !moverDestino) { nonEsperar('Elige a qué cuenta pasar el producto'); return }
    const r = await fetch(api(`/api/ordenes/${ordenSeleccionada.id}/mover-detalle/${moverAbierto}`), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ destino_id: moverDestino }),
    })
    if (r.ok) {
      const target = await r.json()
      nonEsperar('Producto pasado a la otra cuenta ✅')
      setMoverAbierto(null)
      setMoverDestino(null)
      await cargar()
      await cargarOrdenDetalle(target.id)
    }
    else { const e = await r.json().catch(() => ({})); nonEsperar(e.detail || 'No se pudo pasar el producto') }
  }

  // --- edición del espacio ---
  const arrastrarMesa = (id) => (e) => {
    e.preventDefault()
    const el = mapaRef.current
    const pin = e.currentTarget
    const startX = e.clientX, startY = e.clientY
    const ox = pin.dataset.x, oy = pin.dataset.y
    const mover = (ev) => {
      const rect = el.getBoundingClientRect()
      let nx = Number(ox) + (ev.clientX - startX)
      let ny = Number(oy) + (ev.clientY - startY)
      nx = Math.max(10, Math.min(rect.width - 30, nx))
      ny = Math.max(10, Math.min(rect.height - 20, ny))
      pin.style.left = nx + 'px'
      pin.style.top = ny + 'px'
      pin.dataset.moved = '1'
      pin.dataset.nx = nx
      pin.dataset.ny = ny
    }
    const soltar = async () => {
      document.removeEventListener('mousemove', mover)
      document.removeEventListener('mouseup', soltar)
      if (pin.dataset.moved === '1') {
        arrastreRef.current = id
        await fetch(api(`/api/mesas/${id}`), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ posicion_x: Math.round(Number(pin.dataset.nx)), posicion_y: Math.round(Number(pin.dataset.ny)) }),
        })
        cargar()
      }
    }
    document.addEventListener('mousemove', mover)
    document.addEventListener('mouseup', soltar)
  }

  const redimensionar = (id) => (e) => {
    e.preventDefault()
    e.stopPropagation()
    const el = mapaRef.current
    const pin = e.currentTarget.closest('.mesa-pin')
    const startX = e.clientX, startY = e.clientY
    const ow = Number(pin.dataset.w || 84), oh = Number(pin.dataset.h || 58)
    const rect = el.getBoundingClientRect()
    const mover = (ev) => {
      let w = ow + (ev.clientX - startX)
      let h = oh + (ev.clientY - startY)
      w = Math.max(40, Math.min(rect.width - 20, w))
      h = Math.max(30, Math.min(rect.height - 20, h))
      pin.style.width = w + 'px'
      pin.style.height = h + 'px'
      pin.dataset.moved = '1'
      pin.dataset.w = w
      pin.dataset.h = h
    }
    const soltar = async () => {
      document.removeEventListener('mousemove', mover)
      document.removeEventListener('mouseup', soltar)
      if (pin.dataset.moved === '1') {
        arrastreRef.current = id
        await fetch(api(`/api/mesas/${id}`), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ancho: Math.round(Number(pin.dataset.w)), alto: Math.round(Number(pin.dataset.h)) }),
        })
        cargar()
      }
    }
    document.addEventListener('mousemove', mover)
    document.addEventListener('mouseup', soltar)
  }

  const abrirEdicion = (m) => {
    setEditando(m)
    setFormMesa({ nombre: m.nombre, tipo: m.tipo, capacidad: m.capacidad, ancho: m.ancho, alto: m.alto, imagen: m.imagen || '' })
  }

  const guardarMesa = async () => {
    await fetch(api(`/api/mesas/${editando.id}`), {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(formMesa),
    })
    setEditando(null); cargar()
  }

  const eliminarMesa = async () => {
    if (!editando) return
    if (!window.confirm(`¿Eliminar la mesa «${editando.nombre}»?`)) return
    await fetch(api(`/api/mesas/${editando.id}`), { method: 'DELETE' })
    setEditando(null); cargar()
  }

  const agregarMesa = async () => {
    const px = 60 + Math.floor(Math.random() * 260)
    const py = 60 + Math.floor(Math.random() * 160)
    const r = await fetch(api('/api/mesas'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre: `Mesa ${mesas.length + 1}`, tipo: 'cuadrada', capacidad: 4, posicion_x: px, posicion_y: py, ancho: 84, alto: 58 }),
    })
    const m = await r.json()
    await cargar()
    abrirEdicion(m)
  }

  // --- edición de zonas (espacios del local) ---
  const arrastrarZona = (id) => (e) => {
    e.preventDefault()
    const el = mapaRef.current
    const pin = e.currentTarget
    const startX = e.clientX, startY = e.clientY
    const ox = Number(pin.dataset.x), oy = Number(pin.dataset.y)
    const mover = (ev) => {
      const rect = el.getBoundingClientRect()
      let nx = ox + (ev.clientX - startX)
      let ny = oy + (ev.clientY - startY)
      nx = Math.max(0, Math.min(rect.width - 30, nx))
      ny = Math.max(0, Math.min(rect.height - 30, ny))
      pin.style.left = nx + 'px'
      pin.style.top = ny + 'px'
      pin.dataset.moved = '1'
      pin.dataset.nx = nx
      pin.dataset.ny = ny
    }
    const soltar = async () => {
      document.removeEventListener('mousemove', mover)
      document.removeEventListener('mouseup', soltar)
      if (pin.dataset.moved === '1') {
        arrastreZonaRef.current = id
        await fetch(api(`/api/zonas/${id}`), {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ posicion_x: Math.round(Number(pin.dataset.nx)), posicion_y: Math.round(Number(pin.dataset.ny)) }),
        })
        cargar()
      }
    }
    document.addEventListener('mousemove', mover)
    document.addEventListener('mouseup', soltar)
  }

  const redimensionarZona = (id) => (e) => {
    e.preventDefault()
    e.stopPropagation()
    const el = mapaRef.current
    const pin = e.currentTarget.closest('.zona-pin')
    const startX = e.clientX, startY = e.clientY
    const ow = Number(pin.dataset.w || 200), oh = Number(pin.dataset.h || 120)
    const rect = el.getBoundingClientRect()
    const mover = (ev) => {
      let w = ow + (ev.clientX - startX)
      let h = oh + (ev.clientY - startY)
      w = Math.max(80, Math.min(rect.width - 10, w))
      h = Math.max(50, Math.min(rect.height - 10, h))
      pin.style.width = w + 'px'
      pin.style.height = h + 'px'
      pin.dataset.moved = '1'
      pin.dataset.w = w
      pin.dataset.h = h
    }
    const soltar = async () => {
      document.removeEventListener('mousemove', mover)
      document.removeEventListener('mouseup', soltar)
      if (pin.dataset.moved === '1') {
        arrastreZonaRef.current = id
        await fetch(api(`/api/zonas/${id}`), {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ancho: Math.round(Number(pin.dataset.w)), alto: Math.round(Number(pin.dataset.h)) }),
        })
        cargar()
      }
    }
    document.addEventListener('mousemove', mover)
    document.addEventListener('mouseup', soltar)
  }

  const abrirEdicionZona = (z) => {
    setEditandoZona(z)
    setFormZona({ ...z })
  }

  const nuevaZona = async () => {
    const r = await fetch(api('/api/zonas'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre: `Zona ${zonas.length + 1}`, color: '#eaf2fb', posicion_x: 50, posicion_y: 50, ancho: 200, alto: 120 }),
    })
    const z = await r.json()
    cargar()
    setTimeout(() => abrirEdicionZona(z), 100)
  }

  const guardarZona = async () => {
    await fetch(api(`/api/zonas/${editandoZona.id}`), {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(formZona),
    })
    setEditandoZona(null); cargar()
  }

  const eliminarZona = async () => {
    if (!editandoZona) return
    if (!window.confirm(`¿Eliminar la zona «${editandoZona.nombre}»?`)) return
    await fetch(api(`/api/zonas/${editandoZona.id}`), { method: 'DELETE' })
    setEditandoZona(null); cargar()
  }

  const hayPendientesComanda = (ch) => (ch?.pendientes_comanda || 0) > 0 || (ch?.detalle || []).some((d) => !d.enviado_comanda)

  const cambiarFondo = (f) => { setFondo(f); localStorage.setItem('mapa_fondo', f) }

  const Plano = () => {
    const T = { fontSize: 3.1, fontWeight: 700, fill: '#8a93a0' }
    return (
      <svg className="mapa-fondo" viewBox="0 0 100 64" preserveAspectRatio="none" aria-hidden="true">
        {fondo === 'restaurante' && (
          <>
            <rect x="3" y="3" width="94" height="58" rx="1.2" fill="rgba(255,255,255,0.30)" stroke="#aeb4be" strokeWidth="1.3" vectorEffect="non-scaling-stroke" />
            <rect x="6" y="6" width="88" height="52" rx="1" fill="none" stroke="#d3d7dd" strokeWidth="0.5" vectorEffect="non-scaling-stroke" />
            <rect x="70" y="56.4" width="16" height="1" fill="#f6f7f9" />
            <line x1="70" y1="57" x2="86" y2="57" stroke="#9aa2ad" strokeWidth="0.5" vectorEffect="non-scaling-stroke" strokeDasharray="1.2 0.9" />
            {[18, 32, 46, 60].map((x) => (
              <rect key={x} x={x} y="2.35" width="9" height="1.1" rx="0.35" fill="#cfe0ef" stroke="#9ab8d0" strokeWidth="0.3" vectorEffect="non-scaling-stroke" />
            ))}
            <rect x="74" y="10" width="2" height="13" fill="#59616d" opacity="0.5" />
            <rect x="24" y="10" width="2" height="13" fill="#59616d" opacity="0.5" />
            <rect x="6" y="11" width="34" height="6" rx="0.9" fill="#3a4552" opacity="0.93" />
            <text x="8.5" y="15.6" fontSize="2.6" fontWeight="700" fill="#fff">BARRA</text>
            <rect x="71" y="38" width="25" height="19" rx="0.7" fill="#f2e8d3" stroke="#d9c69b" strokeWidth="0.5" vectorEffect="non-scaling-stroke" />
            <text x="76" y="47.5" style={T} fill="#8a7447">COCINA</text>
            <text x="6.5" y="33" style={T}>SALÓN</text>
            <text x="6.5" y="60" style={{ ...T, fontSize: 2.4 }}>← ENTRADA</text>
          </>
        )}
        {fondo === 'bar' && (
          <>
            <rect x="3" y="3" width="94" height="58" rx="1.2" fill="rgba(248,244,235,0.32)" stroke="#b7a98d" strokeWidth="1.3" vectorEffect="non-scaling-stroke" />
            <rect x="6" y="6" width="88" height="52" rx="1" fill="none" stroke="#d9d0bd" strokeWidth="0.5" vectorEffect="non-scaling-stroke" />
            <rect x="8" y="52.4" width="84" height="8" rx="0.8" fill="#5a4632" opacity="0.92" />
            <text x="13" y="58.5" fontSize="2.4" fontWeight="700" fill="#fff" opacity="0.95">BARRA DE BEBIDAS</text>
            {[18, 30, 42, 54].map((x) => (
              <rect key={x} x={x} y="8" width="3.4" height="12" rx="1.2" fill="#c98d5a" stroke="#8f5f38" strokeWidth="0.3" vectorEffect="non-scaling-stroke" />
            ))}
            {[12, 24, 36].map((x) => (
              <circle key={x} cx={x} cy="12.5" r="4.6" fill="rgba(90,70,50,0.22)" />
            ))}
            <text x="6.5" y="33" style={T}>PIANO</text>
          </>
        )}
        {fondo === 'terraza' && (
          <>
            <rect x="3" y="3" width="94" height="58" rx="1.2" fill="rgba(214,232,214,0.30)" stroke="#9db89d" strokeWidth="1.3" vectorEffect="non-scaling-stroke" />
            <rect x="6" y="6" width="88" height="52" rx="1" fill="none" stroke="#c6d8c6" strokeWidth="0.5" vectorEffect="non-scaling-stroke" />
            {[[16, 16], [40, 16], [64, 16], [28, 40], [52, 40], [76, 34]].map(([cx, cy], i) => (
              <g key={i}>
                <rect x={cx} y={cy} width="10" height="10" rx="6" fill="#cfe3cf" stroke="#9db89d" strokeWidth="0.4" vectorEffect="non-scaling-stroke" />
                <circle cx={cx + 5} cy={cy + 5} r="1.4" fill="#8aa88a" />
              </g>
            ))}
            <text x="6.5" y="33" style={T}>TERRAZA</text>
          </>
        )}
        {fondo === 'ninguno' && null}
      </svg>
    )
  }

  return (
    <div>
      {!seleccionada ? (
      <>
      <div className="page-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ margin: 0 }}>🗺️ Salón</h1>
          <p className="sub" style={{ marginTop: '0.3rem' }}>Plano del restaurante · toca una mesa para abrir o ver su cuenta.</p>
          {barra && <p className="mini" style={{ margin: '0.2rem 0 0', color: 'var(--text-soft)' }}>{barra}</p>}
        </div>
        <div className="badges" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {modoEdicion && (
            <>
              <select value={fondo} onChange={(e) => cambiarFondo(e.target.value)} title="Fondo del plano" style={{ padding: '0.45rem', borderRadius: 9, border: '1px solid var(--border)' }}>
                <option value="restaurante">🧱 Restaurante</option>
                <option value="bar">🍹 Bar</option>
                <option value="terraza">🌿 Terraza</option>
                <option value="ninguno">☁️ Sin fondo</option>
              </select>
              <button className="secondary" onClick={agregarMesa}>➕ Nueva mesa</button>
              <button className="secondary" onClick={nuevaZona}>▭ Zona / espacio</button>
            </>
          )}
          <button className={modoEdicion ? '' : 'secondary'} onClick={() => setModoEdicion(!modoEdicion)}>✏️ Editar plano</button>
        </div>
      </div>

      <div className="card mapa-info-top">
        <h3 style={{ margin: 0 }}>Cuenta de la mesa</h3>
        <p className="mini" style={{ margin: 0, paddingTop: '0.3rem' }}>👆 Toca una mesa en el plano para abrir o ver su cuenta. Las mesas libres se pintan <span className="tag verde">verde</span> y las ocupadas <span className="tag rojo">rojo</span>.</p>
      </div>

      <div className="mapa-layout">
        {/* --- MAPA --- */}
        <div className="mapa-area">
          <div
            className="mapa"
            ref={mapaRef}
            style={{ minHeight: 560, overflow: 'hidden', position: 'relative', cursor: modoEdicion ? 'grab' : 'default' }}
            onMouseMove={(e) => {
              if (modoEdicion) {
                const r = e.currentTarget.getBoundingClientRect()
                setBarra(`x:${Math.round(e.clientX - r.left)} · y:${Math.round(e.clientY - r.top)}`)
              }
            }}
          >
            {fondo !== 'ninguno' && <Plano />}
            {zonas.map((z) => (
              <div
                key={z.id}
                data-x={z.posicion_x}
                data-y={z.posicion_y}
                data-w={z.ancho || 200}
                data-h={z.alto || 120}
                className={`zona-pin ${modoEdicion ? 'editable' : ''}`}
                style={{
                  left: z.posicion_x,
                  top: z.posicion_y,
                  width: z.ancho || 200,
                  height: z.alto || 120,
                  backgroundColor: z.color || '#eaf2fb',
                }}
                onMouseDown={arrastrarZona(z.id)}
                onClick={() => {
                  if (!modoEdicion) return
                  if (arrastreZonaRef.current === z.id) { arrastreZonaRef.current = null; return }
                  abrirEdicionZona(z)
                }}
                title={modoEdicion ? `${z.nombre} — editar` : z.nombre}
              >
                <span className="zona-nombre">{z.nombre}</span>
                {modoEdicion && <span className="zona-resize" onMouseDown={redimensionarZona(z.id)} title="Redimensionar" />}
              </div>
            ))}
            {mesas.filter((m) => m.activo).map((m) => (
              <button
                key={m.id}
                data-x={m.posicion_x}
                data-y={m.posicion_y}
                data-w={m.ancho || 84}
                data-h={m.alto || 58}
                className={`mesa-pin tipo-${m.tipo} ${estadoMesa(m.id)} ${seleccionada?.id === m.id ? 'seleccionada' : ''} ${!m.imagen ? '' : 'con-img'}`}
                style={{
                  left: m.posicion_x,
                  top: m.posicion_y,
                  width: modoEdicion ? undefined : (m.ancho || 84),
                  height: modoEdicion ? undefined : (m.alto || 58),
                  backgroundImage: m.imagen ? `url('${m.imagen}')` : undefined,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
                title={modoEdicion ? `${m.nombre} — editar` : `${m.nombre} (${m.capacidad}) — ${estadoMesa(m.id)}`}
                onMouseDown={arrastrarMesa(m.id)}
                onClick={(e) => {
                  if (arrastreRef.current === m.id) { arrastreRef.current = null; return }
                  if (modoEdicion) { e.stopPropagation(); abrirEdicion(m) }
                  else if (estadoMesa(m.id) === 'ocupada') seleccionarMesaOcupada(m)
                  else seleccionarMesaLibre(m)
                }}
              >
                {!m.imagen && m.nombre}
                {m.imagen && <span className="mesa-nombre-chip">{m.nombre}</span>}
                {modoEdicion && (
                  <span className="mesa-resize" onMouseDown={redimensionar(m.id)} title="Redimensionar" />
                )}
              </button>
            ))}
            {mesas.filter((m) => m.activo).length === 0 && (
              <p className="mini" style={{ textAlign: 'center', paddingTop: 200 }}>No hay mesas. Usa «Nueva mesa» para empezar a diseñar.</p>
            )}
          </div>
          {modoEdicion && (
            <p className="mini" style={{ marginTop: '0.5rem' }}>
              💡 <strong>Mesas:</strong> arrastrar · ⤡ redimensionar · clic para editar. &nbsp;▭ <strong>Zonas:</strong> arrastrar · ⤡ redimensionar · clic para editar nombre y color.
            </p>
          )}
        </div>

        {panelDer && (
          <aside className="card panel-lateral">
            <div className="panel-lateral-head">
              <h3 style={{ margin: 0 }}>🗂️ Operación</h3>
              <button className="secondary" onClick={() => cambiarPanel(false)} title="Ocultar panel">✕</button>
            </div>
            <div className="pl-seccion">
              <h4>📋 Comandas activas</h4>
              {comandasActivas.length === 0 && <p className="mini">Sin comandas pendientes.</p>}
              <ul className="lista-ops">
                {comandasActivas.map((co) => (
                  <li key={co.id}>
                    <strong>{co.folio}</strong>
                    <span className={`tag ${co.destino}`}>{co.destino === 'cocina' ? '🍳' : '🍹'} {co.destino}</span>
                    <span>{co.mesa_nombre ? `Mesa ${co.mesa_nombre}` : '—'}</span>
                    <span className="mini">{co.detalle?.length} prod · {new Date(co.creado_en).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}</span>
                    <span className={`tag ${co.estado === 'impreso' ? 'verde' : co.estado === 'enviado' ? 'ambar' : 'rojo'}`}>{co.estado}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="pl-seccion">
              <h4>💰 Ventas {filtroVentas === 'hoy' ? '(hoy)' : filtroVentas === 'ayer' ? '(ayer)' : filtroVentas === 'semana' ? '(7 días)' : '(todas)'}</h4>
              <div className="badges" style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                {[['hoy', 'Hoy'], ['ayer', 'Ayer'], ['semana', '7d'], ['todo', 'Todas']].map(([v, l]) => (
                  <button key={v} className={filtroVentas === v ? '' : 'secondary'} onClick={() => cambiarFiltroVentas(v)}>{l}</button>
                ))}
              </div>
              {ventas.length === 0 && <p className="mini">Sin ventas en este rango.</p>}
              <ul className="lista-ops">
                {ventas.map((v) => (
                  <li key={v.id}>
                    <strong>Orden #{v.folio}</strong>
                    <span>{mesas.find((m) => m.id === v.mesa_id)?.nombre || '—'}</span>
                    <span className="mini">{new Date(v.cerrado_en).toLocaleString('es-MX', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                    <strong>${v.total}</strong>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        )}
      </div>

      {!panelDer && (
        <button className="btn-panel-der" onClick={() => cambiarPanel(true)} title="Mostrar panel de operación">◀ Operación</button>
      )}
      </>
      ) : (
      <>
      <div className="panel-full">
        <div className="card panel-head">
          <div>
            <h3 style={{ margin: 0 }}>Cuenta de {seleccionada.nombre}</h3>
            {ordenSeleccionada
              ? <div className="mini">Orden #{ordenSeleccionada.folio} · <span className="tag rojo">Abierta</span></div>
              : <div className="mini"><span className="tag verde">Libre</span> · sin cuenta abierta</div>}
          </div>
          <button className="secondary" onClick={() => { setSeleccionada(null); setOrdenDetalle(null) }}>← Volver al mapa</button>
        </div>
        <div>

          {seleccionada && ordenesDeMesa(seleccionada.id).length > 0 && (
            <div className="card">
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <strong className="mini" style={{ marginRight: '0.3rem' }}>Cuentas de esta mesa:</strong>
                {ordenesDeMesa(seleccionada.id).map((c) => (
                  <button key={c.id}
                    className={ordenSeleccionada?.id === c.id ? '' : 'secondary'}
                    onClick={() => { resetPagos(); cargarOrdenDetalle(c.id) }}
                    title={ordenSeleccionada?.id === c.id ? 'Cuenta activa' : `Cambiar a cuenta #${c.folio}`}
                  >
                    #{c.folio}{ordenSeleccionada?.id === c.id ? ' ✓' : ` · $${Number(c.total) || 0}`}
                  </button>
                ))}
                <button className="secondary" onClick={() => abrirCuenta(seleccionada)}>➕ Nueva cuenta</button>
                {ordenesDeMesa(seleccionada.id).length > 1 && (
                  <button className="secondary"
                    onClick={() => {
                      const abiertas = ordenesDeMesa(seleccionada.id)
                      setCombinaOrigen(abiertas[0].id)
                      setCombinaDestino(ordenSeleccionada?.id || abiertas[1]?.id || abiertas[0].id)
                      setCombinarAbierto(true)
                    }}
                    title="Unir dos cuentas de esta mesa en una sola"
                  >🔀 Combinar cuentas</button>
                )}
              </div>
            </div>
          )}

          {seleccionada && !ordenSeleccionada && (
            <div className="card">
              <h3>Cuenta de {seleccionada.nombre}</h3>
              <p className="mini">Esta mesa está <span className="tag verde">libre</span>. Abre una cuenta para empezar a tomar el pedido.</p>
              <button onClick={() => abrirCuenta(seleccionada)}>🕛 Abrir cuenta</button>
            </div>
          )}

          {seleccionada && ordenSeleccionada && (
            <>
              <div className="card">
                <div className="panel-head">
                  <h3 style={{ margin: 0 }}>🧾 Productos de la cuenta</h3>
                  <button className="danger" onClick={cancelarCuenta}>🗑 Cancelar cuenta</button>
                </div>
                <ul className="detalle-orden" style={{ marginTop: '0.2rem' }}>
                  {(ordenSeleccionada.detalle || []).map((d) => (
                    <li key={d.id} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      {d.producto?.imagen ? (
                        <img src={d.producto.imagen} alt="" style={{ width: 36, height: 36, borderRadius: 8, objectFit: 'cover' }} />
                      ) : (
                        <span style={{ width: 36, height: 36, borderRadius: 8, background: '#eef0f3', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>🍽️</span>
                      )}
                      <span style={{ flex: 1 }}>{d.producto?.nombre || `#${d.producto_id}`} <small className="mini">x{d.cantidad}</small></span>
                      <span>${d.importe}</span>
                      {!d.enviado_comanda && <span className="tag ambar">por enviar</span>}
                      {d.enviado_comanda && <span className="tag verde">enviado</span>}
                      {ordenesDeMesa(seleccionada.id).length > 1 && (
                        <button className="secondary" title="Pasar a otra cuenta de la misma mesa"
                          style={{ padding: '0.2rem 0.5rem' }}
                          onClick={() => { setMoverAbierto(d.id); setMoverDestino(null) }}
                        >⇄</button>
                      )}
                      <button className="danger" title="Quitar producto" style={{ padding: '0.2rem 0.5rem' }} onClick={() => quitarProducto(d.id)}>✖</button>
                    </li>
                  ))}
                  {Number(ordenSeleccionada.descuento) > 0 && (
                    <li style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', background: '#fff7e8' }}>
                      <span style={{ width: 36, height: 36, borderRadius: 8, background: '#fdeecb', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>🏷️</span>
                      <span style={{ flex: 1 }}>Descuento</span>
                      <span>−${ordenSeleccionada.descuento}</span>
                      <button className="danger" title="Quitar descuento" style={{ padding: '0.2rem 0.5rem' }} onClick={() => quitarAjuste('desc')}>✖</button>
                    </li>
                  )}
                  {Number(ordenSeleccionada.propina) > 0 && (
                    <li style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', background: '#eafff0' }}>
                      <span style={{ width: 36, height: 36, borderRadius: 8, background: '#d3f6dd', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>+</span>
                      <span style={{ flex: 1 }}>Propina</span>
                      <span>+${ordenSeleccionada.propina}</span>
                      <button className="danger" title="Quitar propina" style={{ padding: '0.2rem 0.5rem' }} onClick={() => quitarAjuste('prop')}>✖</button>
                    </li>
                  )}
                  {(ordenSeleccionada.detalle || []).length === 0 && Number(ordenSeleccionada.descuento) <= 0 && Number(ordenSeleccionada.propina) <= 0 && <li className="mini">Sin productos aún.</li>}
                </ul>
                <div className="total-box" style={{ marginTop: '0.6rem' }}>
                  Subtotal ${ordenSeleccionada.subtotal}
                  {Number(ordenSeleccionada.descuento) > 0 && <> · Descuento −${ordenSeleccionada.descuento}</>}
                  {Number(ordenSeleccionada.propina) > 0 && <> · Propina +${ordenSeleccionada.propina}</>}
                  · IVA ${ordenSeleccionada.iva}
                  <br /><strong>TOTAL ${Number(ordenSeleccionada.total) || 0}</strong>
                </div>
                <div className="comanda-acciones" style={{ marginTop: '0.7rem' }}>
                  <button onClick={() => setAgregarAbierto(true)}>➕ Agregar</button>
                  <button className="secondary" onClick={() => setRecibo({ datos: datosRecibo(ordenSeleccionada, { mesa: seleccionada.nombre, tiquete: config.tiquete, facturacion: config.facturacion }), imprimio: null })}>🧾 Presentar recibo</button>
                  {hayPendientesComanda(ordenSeleccionada) && (
                    <button className="secondary" style={{ marginTop: '0.3rem' }} onClick={enviarComanda}>🍳 Enviar a cocina</button>
                  )}
                </div>
              </div>

              {/* Ajustes: descuento y propina */}
              <div className="card">
                <h3>💲 Descuento y propina</h3>
                <div className="form-row" style={{ alignItems: 'flex-end' }}>
                  <div>
                    <label>Descuento</label>
                    <div style={{ display: 'flex', gap: '0.3rem' }}>
                      <select value={ajuste.desc_tipo} onChange={(e) => setAjuste({ ...ajuste, desc_tipo: e.target.value })} style={{ width: 70 }}>
                        <option value="valor">$</option>
                        <option value="pct">%</option>
                      </select>
                      <input type="number" step="0.01" min="0" value={ajuste.desc_val} onChange={(e) => setAjuste({ ...ajuste, desc_val: e.target.value })} style={{ width: 90 }} placeholder="0.00" />
                    </div>
                  </div>
                  <div>
                    <label>Propina</label>
                    <div style={{ display: 'flex', gap: '0.3rem' }}>
                      <select value={ajuste.prop_tipo} onChange={(e) => setAjuste({ ...ajuste, prop_tipo: e.target.value })} style={{ width: 70 }}>
                        <option value="valor">$</option>
                        <option value="pct">%</option>
                      </select>
                      <input type="number" step="0.01" min="0" value={ajuste.prop_val} onChange={(e) => setAjuste({ ...ajuste, prop_val: e.target.value })} style={{ width: 90 }} placeholder="0.00" />
                    </div>
                  </div>
                  <button onClick={aplicarAjustes}>✓ Aplicar</button>
                </div>
              </div>

              {/* Cobrar */}
              <div className="card">
                <div className="panel-head">
                  <h3 style={{ margin: 0 }}>💵 Cobrar</h3>
                  <span className="mini">Cuenta única seleccionada — admite pagos divididos</span>
                </div>
                {pagos.map((p, i) => (
                  <div key={i} className="form-row" style={{ alignItems: 'flex-end' }}>
                    <div style={{ flex: 1 }}><label>Forma {pagos.length > 1 ? `${i + 1}` : 'de pago'}</label>
                      <select value={p.forma_pago_id} onChange={(e) => setPagos((prev) => prev.map((x, j) => (j === i ? { ...x, forma_pago_id: e.target.value } : x)))} style={{ width: '100%' }}>
                        <option value="">Seleccionar...</option>
                        {formas.map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}
                      </select>
                    </div>
                    <div><label>Monto</label><input type="number" step="0.01" min="0" value={p.monto} onChange={(e) => setPagos((prev) => prev.map((x, j) => (j === i ? { ...x, monto: e.target.value } : x)))} style={{ width: 120 }} placeholder="0.00" /></div>
                    {pagos.length > 1 && (
                      <button className="secondary" title="Quitar pago" style={{ padding: '0.2rem 0.6rem' }} onClick={() => setPagos((prev) => prev.filter((_, j) => j !== i))}>✖</button>
                    )}
                  </div>
                ))}
                <button className="secondary" style={{ marginTop: '0.4rem' }} onClick={() => setPagos((prev) => [...prev, { forma_pago_id: (formas[0]?.id || 1).toString(), monto: '' }])}>➕ Agregar pago</button>
                {(() => {
                  const totalC = Number(ordenSeleccionada.total) || 0
                  const recibidoC = pagos.reduce((s, p) => s + (Number(p.monto) || 0), 0)
                  const restanteC = totalC - recibidoC
                  const cambioC = recibidoC > totalC ? recibidoC - totalC : 0
                  return (
                    <div className="mini" style={{ marginTop: '0.4rem', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                      <span>Total: <strong>${totalC.toFixed(2)}</strong></span>
                      <span>Pagado: <strong>${recibidoC.toFixed(2)}</strong></span>
                      <span>{restanteC > 0.005
                        ? <span style={{ color: '#d64545', fontWeight: 700 }}>Falta: ${restanteC.toFixed(2)}</span>
                        : (cambioC > 0
                          ? <span style={{ color: '#1f9d55', fontWeight: 700 }}>Cambio: $${cambioC.toFixed(2)}</span>
                          : <span>Cambio: $0.00</span>)}
                      </span>
                    </div>
                  )
                })()}
                <button onClick={cobrarCuenta}>💵 Cobrar ${Number(ordenSeleccionada.total) || 0}</button>
              </div>
            </>
          )}

        </div>
      </div>
      </>
      )}

      {/* --- MODAL EDICIÓN MESA --- */}
      {editando && (
        <div className="modal-overlay" onClick={() => setEditando(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Editar «{editando.nombre}»</h3>
            <label>Nombre de la mesa</label>
            <input value={formMesa.nombre} onChange={(e) => setFormMesa({ ...formMesa, nombre: e.target.value })} />
            <div className="form-row" style={{ marginTop: '0.5rem' }}>
              <div><label>Tipo</label>
                <select value={formMesa.tipo} onChange={(e) => {
                  const t = e.target.value
                  const medidas = { cuadrada: [84, 58], redonda: [84, 84], rectangular: [132, 56], individual: [58, 38] }
                  const [ancho, alto] = medidas[t] || [84, 58]
                  setFormMesa({ ...formMesa, tipo: t, ancho, alto })
                }}>
                  <option value="cuadrada">Cuadrada</option>
                  <option value="redonda">Redonda</option>
                  <option value="rectangular">Rectangular</option>
                  <option value="individual">Individual</option>
                </select>
              </div>
              <div><label>Capacidad</label>
                <input type="number" min="1" value={formMesa.capacidad} onChange={(e) => setFormMesa({ ...formMesa, capacidad: Number(e.target.value) })} style={{ width: 80 }} />
              </div>
            </div>
            <div className="form-row" style={{ marginTop: '0.5rem' }}>
              <div><label>Ancho (px)</label>
                <input type="number" min="30" max="400" value={formMesa.ancho} onChange={(e) => setFormMesa({ ...formMesa, ancho: Number(e.target.value) || formMesa.ancho })} style={{ width: 90 }} />
              </div>
              <div><label>Alto (px)</label>
                <input type="number" min="20" max="400" value={formMesa.alto} onChange={(e) => setFormMesa({ ...formMesa, alto: Number(e.target.value) || formMesa.alto })} style={{ width: 90 }} />
              </div>
            </div>
            <label style={{ marginTop: '0.4rem' }}>Imagen de la mesa</label>
            <SubirImagen valor={formMesa.imagen} onChange={(imagen) => setFormMesa({ ...formMesa, imagen })} placeholder={formMesa.nombre || 'mesa'} />
            <div className="modal-acciones" style={{ justifyContent: 'space-between' }}>
              <button className="danger" onClick={eliminarMesa}>🗑 Eliminar</button>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button className="secondary" onClick={() => setEditando(null)}>Cancelar</button>
                <button onClick={guardarMesa}>💾 Guardar</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL EDICIÓN ZONA --- */}
      {editandoZona && (
        <div className="modal-overlay" onClick={() => setEditandoZona(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Espacio «{editandoZona.nombre}»</h3>
            <label>Nombre del espacio</label>
            <input value={formZona.nombre} onChange={(e) => setFormZona({ ...formZona, nombre: e.target.value })} placeholder="Ej. Cocina, Barra, Terraza, Salón..." />
            <div className="form-row" style={{ marginTop: '0.5rem' }}>
              <div><label>Ancho (px)</label>
                <input type="number" min="60" value={formZona.ancho} onChange={(e) => setFormZona({ ...formZona, ancho: Number(e.target.value) || formZona.ancho })} style={{ width: 90 }} />
              </div>
              <div><label>Alto (px)</label>
                <input type="number" min="40" value={formZona.alto} onChange={(e) => setFormZona({ ...formZona, alto: Number(e.target.value) || formZona.alto })} style={{ width: 90 }} />
              </div>
            </div>
            <label style={{ marginTop: '0.4rem' }}>Color del espacio</label>
            <div className="zona-colores">
              {['#e8f0fb', '#e5f3e6', '#fdeeee', '#fdf3df', '#efe7f7', '#f0ece4', '#d9f2f2', '#f6eee0'].map((c) => (
                <button
                  key={c}
                  type="button"
                  className={formZona.color === c ? 'activo' : ''}
                  style={{ background: c }}
                  onClick={() => setFormZona({ ...formZona, color: c })}
                  aria-label={`Color ${c}`}
                />
              ))}
              <input type="color" value={formZona.color || '#e8f0fb'} onChange={(e) => setFormZona({ ...formZona, color: e.target.value })} title="Color personalizado" />
            </div>
            <div className="modal-acciones" style={{ justifyContent: 'space-between', marginTop: '0.7rem' }}>
              <button className="danger" onClick={eliminarZona}>🗑 Eliminar</button>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button className="secondary" onClick={() => setEditandoZona(null)}>Cancelar</button>
                <button onClick={guardarZona}>💾 Guardar</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL COMBINAR CUENTAS --- */}
      {combinarAbierto && seleccionada && (
        <div className="modal-overlay" onClick={() => setCombinarAbierto(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ width: 440 }}>
            <h3>🔀 Combinar cuentas de {seleccionada.nombre}</h3>
            <p className="mini">Une los productos de la cuenta origen dentro de la cuenta destino (misma mesa).</p>
            <label>Cuenta destino (donde quedan los productos)</label>
            <select value={combinaDestino || ''} onChange={(e) => setCombinaDestino(Number(e.target.value))} style={{ width: '100%', marginBottom: '0.6rem' }}>
              {ordenesDeMesa(seleccionada.id).map((c) => (
                <option key={c.id} value={c.id}>#{c.folio} · ${Number(c.total) || 0}</option>
              ))}
            </select>
            <label>Cuenta origen (se une a la otra y se cierra)</label>
            <select value={combinaOrigen || ''} onChange={(e) => setCombinaOrigen(Number(e.target.value))} style={{ width: '100%' }}>
              {ordenesDeMesa(seleccionada.id).map((c) => (
                <option key={c.id} value={c.id}>#{c.folio} · ${Number(c.total) || 0}</option>
              ))}
            </select>
            {combinaOrigen === combinaDestino && <p className="mini" style={{ color: '#d64545' }}>Origen y destino deben ser cuentas distintas.</p>}
            <div className="modal-acciones">
              <button className="secondary" onClick={() => setCombinarAbierto(false)}>Cancelar</button>
              <button onClick={combinarCuentas} disabled={!combinaOrigen || !combinaDestino || combinaOrigen === combinaDestino}>🔀 Combinar</button>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL PASAR PRODUCTO A OTRA CUENTA --- */}
      {moverAbierto && seleccionada && (
        <div className="modal-overlay" onClick={() => setMoverAbierto(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ width: 440 }}>
            <h3>⇄ Pasar producto a otra cuenta</h3>
            <p className="mini">Elige la cuenta de esta mesa donde quieres dejar el producto.</p>
            <label>Cuenta de destino</label>
            <select value={moverDestino || ''} onChange={(e) => setMoverDestino(Number(e.target.value))} style={{ width: '100%' }}>
              <option value="">Seleccionar cuenta...</option>
              {ordenesDeMesa(seleccionada.id).filter((c) => c.id !== ordenSeleccionada?.id).map((c) => (
                <option key={c.id} value={c.id}>#{c.folio} · ${Number(c.total) || 0}</option>
              ))}
            </select>
            <div className="modal-acciones">
              <button className="secondary" onClick={() => setMoverAbierto(null)}>Cancelar</button>
              <button onClick={procesarMoverProducto} disabled={!moverDestino}>⇄ Pasar producto</button>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL RECIBO / PREVIA IMPRESIÓN --- */}
      {recibo && (
        <div className="modal-overlay" onClick={() => setRecibo(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ width: 420 }}>
            <div className="panel-head">
              <h3 style={{ margin: 0 }}>🧾 {recibo.datos.tipo === 'cobro' ? 'Comprobante de pago' : 'Pre-orden'} #{recibo.datos.folio}</h3>
              <button className="secondary" style={{ padding: '0.2rem 0.6rem' }} onClick={() => setRecibo(null)}>✕</button>
            </div>
            <div
              className="recibo-preview"
              style={{ background: '#fff', border: '1px solid #ddd', borderRadius: 8, maxHeight: '60vh', overflow: 'auto', padding: 12 }}
              dangerouslySetInnerHTML={{ __html: htmlRecibo(recibo.datos) }}
            />
            <div className="modal-acciones" style={{ justifyContent: 'space-between', marginTop: '0.7rem' }}>
              <span className="mini">{recibo.imprimio ? '📤 Se envió a la impresora' : recibo.imprimio === false ? '⚠ No se pudo imprimir automáticamente' : ''}</span>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button className="secondary" onClick={() => setRecibo(null)}>Cerrar</button>
                <button onClick={async () => { setRecibo({ ...recibo, imprimio: await imprimirRecibo(recibo.datos, config.impresora.recibos || null) }) }}>🖨️ Imprimir</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {cancelarCuentaId && (
        <div className="modal-overlay" onClick={() => setCancelarCuentaId(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>🗑️ Cancelar cuenta</h3>
            <p className="mini">Indica el motivo. Quedará guardado en el historial.</p>
            <label>Motivo obligatorio</label>
            <textarea
              ref={cancelarInputRef}
              tabIndex={0}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => { e.stopPropagation(); e.currentTarget.focus() }}
              value={cancelarMotivo}
              onChange={(e) => setCancelarMotivo(e.target.value)}
              placeholder="Ej. Cuenta abierta por error"
              rows={3}
            />
            <div className="modal-acciones">
              <button className="secondary" onClick={() => setCancelarCuentaId(null)}>No cancelar</button>
              <button className="danger" onClick={confirmarCancelacion}>Cancelar cuenta</button>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL AGREGAR PRODUCTOS (táctil por categorías) --- */}
      <SelectorProductos
        abierto={agregarAbierto}
        productos={productos}
        onAgregar={(pid) => agregarProducto(pid)}
        onCerrar={() => setAgregarAbierto(false)}
      />

      {aviso && <div className="alerta">{aviso}</div>}
    </div>
  )
}
