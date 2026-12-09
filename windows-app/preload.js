const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('MyfoodcartWindowsPrinter', {
  platform: process.platform,
  listPrinters: () => ipcRenderer.invoke('printer:list'),
  printReceiptHtml: (payload) => ipcRenderer.invoke('printer:print-html', payload),
  scanLanPrinters: () => ipcRenderer.invoke('printer:scan-lan'),
  testLanPrinterIp: (ip) => ipcRenderer.invoke('printer:test-ip', ip),
  printRawEscPosIp: (payload) => ipcRenderer.invoke('printer:print-raw-ip', payload)
});
