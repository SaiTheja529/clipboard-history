const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getHistory: () => ipcRenderer.invoke('get-history'),
  getImage: (id) => ipcRenderer.invoke('get-image', id),
  copyItem: (id) => ipcRenderer.send('copy-item', id),
  togglePin: (id) => ipcRenderer.invoke('toggle-pin', id),
  deleteItem: (id) => ipcRenderer.invoke('delete-item', id),
  hide: () => ipcRenderer.send('hide'),
  onRefresh: (cb) => ipcRenderer.on('refresh', cb),
});
