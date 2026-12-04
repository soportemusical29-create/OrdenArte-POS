const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron')
const path = require('path')
const fs = require('fs')
const os = require('os')
const { spawn } = require('child_process')

function rutaIndex() {
  // En desarrolo (npm start): ../frontend/dist/index.html
  const dev = path.join(__dirname, '..', 'frontend', 'dist', 'index.html')
  if (fs.existsSync(dev)) return dev
  // En app empaquetada: resources/frontend/index.html
  return path.join(process.resourcesPath, 'frontend', 'index.html')
}

function crearVentana() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 700,
    title: 'OrdenArte — Sistema de Restaurante',
    backgroundColor: '#e8eaed',
    autoHideMenuBar: true,
    icon: getIcon(),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.js'),
    },
  })

  win.loadFile(rutaIndex())
}

function versionMayor(a, b) {
  const pa = String(a || '0').replace(/^v/i, '').split('.').map((x) => Number.parseInt(x, 10) || 0)
  const pb = String(b || '0').replace(/^v/i, '').split('.').map((x) => Number.parseInt(x, 10) || 0)
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0)
  }
  return false
}

const URL_ACTUALIZACIONES = 'https://api.github.com/repos/soportemusical29-create/OrdenArte-POS/releases/latest'

async function consultarActualizacion(manifestUrl = URL_ACTUALIZACIONES) {
  if (!manifestUrl) return { ok: false, configurado: false, mensaje: 'Servidor de actualizaciones no configurado.' }
  try {
    const respuesta = await fetch(String(manifestUrl), { signal: AbortSignal.timeout(8000) })
    if (respuesta.status === 404) return { ok: true, configurado: true, disponible: false, mensaje: 'No hay actualizaciones publicadas.' }
    if (!respuesta.ok) return { ok: false, configurado: true, mensaje: `Servidor respondió HTTP ${respuesta.status}.` }
    const manifest = await respuesta.json()
    const github = Array.isArray(manifest.assets)
      ? manifest.assets.find((x) => /\.exe$/i.test(x.name || ''))
      : null
    const version = manifest.version || manifest.tag_name
    const url = manifest.url || github?.browser_download_url
    const actual = app.getVersion()
    return {
      ok: true,
      configurado: true,
      disponible: versionMayor(version, actual),
      actual,
      version,
      notas: manifest.notas || manifest.notes || '',
      url,
    }
  } catch (e) {
    return { ok: false, configurado: true, mensaje: 'No se pudo consultar el servidor de actualizaciones.' }
  }
}

async function comprobarActualizacionAlIniciar() {
  const resultado = await consultarActualizacion()
  if (!resultado?.disponible || !resultado.url) return

  const respuesta = await dialog.showMessageBox({
    type: 'info',
    title: 'Actualización disponible',
    message: `Hay una nueva versión de OrdenArte: v${resultado.version}`,
    detail: resultado.notas || '¿Deseas descargar e instalar esta actualización ahora?',
    buttons: ['Sí, actualizar', 'Más tarde'],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
  })

  if (respuesta.response !== 0) return
  const instalacion = await instalarActualizacion(resultado.url)
  if (!instalacion.ok) {
    await dialog.showMessageBox({
      type: 'error',
      title: 'No se pudo actualizar',
      message: instalacion.mensaje || 'No se pudo instalar la actualización.',
    })
  }
}

ipcMain.handle('actualizaciones-comprobar', async (_event, manifestUrl) => {
  return consultarActualizacion(manifestUrl)
})

async function instalarActualizacion(url) {
  if (!url || !/^https?:\/\//i.test(String(url))) return { ok: false, mensaje: 'URL de actualización inválida.' }
  try {
    const respuesta = await fetch(String(url), { signal: AbortSignal.timeout(120000) })
    if (!respuesta.ok) return { ok: false, mensaje: `No se pudo descargar el instalador (HTTP ${respuesta.status}).` }
    const archivo = path.join(os.tmpdir(), `OrdenArte-actualizacion-${Date.now()}.exe`)
    fs.writeFileSync(archivo, Buffer.from(await respuesta.arrayBuffer()))
    const error = await shell.openPath(archivo)
    if (error) return { ok: false, mensaje: `No se pudo abrir el instalador: ${error}` }
    setTimeout(() => app.quit(), 500)
    return { ok: true }
  } catch (e) {
    return { ok: false, mensaje: `No se pudo instalar la actualización: ${e.message}` }
  }
}

ipcMain.handle('actualizaciones-instalar', async (_event, url) => {
  return instalarActualizacion(url)
})

// El HTML impreso por Chromium llega como PDF a las impresoras térmicas y sale
// en garabatos. Por eso los recibos se envían como bytes ESC/POS en crudo
// (winspool con datatype "raw"). El script se copia al temporal porque dentro
// de app.asar PowerShell no puede ejecutarlo directamente.
function rutaScriptRaw() {
  const origen = path.join(__dirname, 'imprimir_raw.ps1')
  const destino = path.join(os.tmpdir(), 'ordenarte_imprimir_raw.ps1')
  fs.writeFileSync(destino, fs.readFileSync(origen, 'utf8'), 'utf8')
  return destino
}

function enviarRaw(nombre, texto) {
  const archivo = path.join(
    os.tmpdir(),
    `ordenarte_ticket_${Date.now()}_${Math.random().toString(36).slice(2)}.bin`
  )
  // ESC @ (reset), ESC t 0 (tabla PC437), texto, 3 avances de línea y corte parcial.
  const contenido = '\u001B@\u001Bt\u0000' + String(texto || '') + '\n\n\n\u001DVB\u0000'
  fs.writeFileSync(archivo, Buffer.from(contenido, 'latin1'))

  const limpiar = () => { try { fs.unlinkSync(archivo) } catch (e) { /* ya se borro */ } }
  const args = [
    '-NoProfile', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass',
    '-File', rutaScriptRaw(), '-Printer', String(nombre || ''), '-Archivo', archivo,
  ]

  return new Promise((resolve) => {
    const child = spawn('powershell.exe', args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let out = ''
    let err = ''
    child.stdout.on('data', (d) => { out += d.toString() })
    child.stderr.on('data', (d) => { err += d.toString() })
    child.on('error', (e) => { limpiar(); resolve({ ok: false, error: String(e) }) })
    child.on('close', (code) => {
      limpiar()
      const ok = code === 0 && /OK/i.test(out)
      resolve({ ok, error: ok ? null : (err.trim() || out.trim() || `exit ${code}`) })
    })
  })
}

ipcMain.handle('imprimir-recibo', async (event, texto, html, deviceName) => {
  return enviarRaw(deviceName, texto)
})

function getIcon() {
  const ico = path.join(__dirname, 'assets', 'icon.ico')
  return fs.existsSync(ico) ? ico : undefined
}

app.whenReady().then(() => {
  crearVentana()
  setTimeout(() => comprobarActualizacionAlIniciar(), 1500)
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) crearVentana()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
