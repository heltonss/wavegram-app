const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const path = require('path');
const { ExportManager } = require('./exporter.cjs');

const isDev = process.argv.includes('--dev');
const exportManager = new ExportManager();

function createWindow() {
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#14161a',
    title: 'Audiogram',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev) {
    win.loadURL('http://localhost:5173');
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  win.on('closed', () => {
    exportManager.cancel().catch(() => {});
  });
}

ipcMain.handle('export:choose-save-path', async (_event, defaultName) => {
  const res = await dialog.showSaveDialog({
    title: 'Exportar MP4',
    defaultPath: defaultName || 'audiogram.mp4',
    filters: [{ name: 'Vídeo MP4', extensions: ['mp4'] }],
  });
  return res.canceled ? null : res.filePath;
});

ipcMain.handle('export:start', (_event, payload) => exportManager.start(payload));
ipcMain.handle('export:next-batch', (_event, count) => exportManager.nextAudioBatch(count));
ipcMain.handle('export:write-frame', (_event, rgbaBytes) => exportManager.writeFrame(rgbaBytes));
ipcMain.handle('export:finish', () => exportManager.finish());
ipcMain.handle('export:cancel', () => exportManager.cancel());

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  exportManager.cancel().catch(() => {});
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
