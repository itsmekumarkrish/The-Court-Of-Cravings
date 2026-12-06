const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('MyfoodcartWindowsPrinter', {
  platform: process.platform,
  listPrinters: () => ipcRenderer.invoke('printer:list'),
  printReceiptHtml: (payload) => ipcRenderer.invoke('printer:print-html', payload)
});
