// the only thing the page gets from Windows: open a link in the real browser (Google sign-in hand-off)
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('InkboardDesktop', { platform: 'win', openExternal: url => ipcRenderer.send('open-external', String(url)) });
