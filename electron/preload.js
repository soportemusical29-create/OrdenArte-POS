const { contextBridge, ipcRenderer } = require('electron')

// texto: lineas ESC/POS en plano; html: solo referencia/vista previa.
contextBridge.exposeInMainWorld('ordenartePrint', (texto, html, deviceName) =>
  ipcRenderer.invoke('imprimir-recibo', texto, html, deviceName)
)

contextBridge.exposeInMainWorld('ordenarteUpdates', {
  check: (manifestUrl) => ipcRenderer.invoke('actualizaciones-comprobar', manifestUrl),
  install: (url) => ipcRenderer.invoke('actualizaciones-instalar', url),
})
