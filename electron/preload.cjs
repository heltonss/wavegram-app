const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getPathForFile: (file) => webUtils.getPathForFile(file),
  chooseSavePath: (defaultName) => ipcRenderer.invoke('export:choose-save-path', defaultName),
  startExport: (payload) => ipcRenderer.invoke('export:start', payload),
  nextAudioBatch: (count) => ipcRenderer.invoke('export:next-batch', count),
  writeExportFrame: (rgbaBytes) => ipcRenderer.invoke('export:write-frame', rgbaBytes),
  finishExport: () => ipcRenderer.invoke('export:finish'),
  cancelExport: () => ipcRenderer.invoke('export:cancel'),
});
