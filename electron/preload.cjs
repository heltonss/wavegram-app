const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getPathForFile: (file) => webUtils.getPathForFile(file),
  getEncoders: () => ipcRenderer.invoke('export:get-encoders'),
  chooseSavePath: (defaultName, locale) => ipcRenderer.invoke('export:choose-save-path', defaultName, locale),
  chooseOutputFolder: (locale) => ipcRenderer.invoke('export:choose-folder', locale),
  startExport: (payload) => ipcRenderer.invoke('export:start', payload),
  nextAudioBatch: (count) => ipcRenderer.invoke('export:next-batch', count),
  writeExportFrame: (rgbaBytes) => ipcRenderer.invoke('export:write-frame', rgbaBytes),
  finishExport: () => ipcRenderer.invoke('export:finish'),
  cancelExport: () => ipcRenderer.invoke('export:cancel'),
  saveProject: (payload) => ipcRenderer.invoke('project:save', payload), // payload.locale
  openProject: (locale) => ipcRenderer.invoke('project:open', locale),
  importSrt: (locale) => ipcRenderer.invoke('subtitles:import-srt', locale),
  transcribeApi: (payload) => ipcRenderer.invoke('subtitles:transcribe-api', payload),
  transcribeLocal: (payload) => ipcRenderer.invoke('subtitles:transcribe-local', payload),
});
