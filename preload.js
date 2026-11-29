const { contextBridge, ipcRenderer } = require('electron');

const call = async (channel, ...args) =>
  JSON.parse(await ipcRenderer.invoke(channel, ...args));

contextBridge.exposeInMainWorld('api', {
  getHistory: () => call('get-history'),
  copyItem: (id) => ipcRenderer.send('copy-item', id),
  togglePin: (id) => call('toggle-pin', id),
  deleteItem: (id) => call('delete-item', id),
  hide: () => ipcRenderer.send('hide'),
  onRefresh: (cb) => ipcRenderer.on('refresh', cb),
});