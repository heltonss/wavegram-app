const { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol } = require('electron');

// No default File/Edit/View/Window/Help menu bar.
Menu.setApplicationMenu(null);
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { ExportManager } = require('./exporter.cjs');
const { parseSrt, transcribeWithApi, transcribeWithLocalWhisper } = require('./subtitles.cjs');
const { dialogStrings } = require('./strings.cjs');
const { handleIpc } = require('./errors.cjs');

const isDev = process.argv.includes('--dev');
const exportManager = new ExportManager();

function resolveFfmpegPath() {
  const raw = require('ffmpeg-static');
  const unpacked = raw.replace('app.asar', 'app.asar.unpacked');
  return fs.existsSync(unpacked) ? unpacked : raw;
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'wavegram-media',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
  },
]);

function createWindow() {
  const win = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#14161a',
    menuBarVisible: false,
    autoHideMenuBar: true,
    title: 'WaveGram',
    icon: path.join(__dirname, 'icon.png'),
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

ipcMain.handle('export:get-encoders', () => handleIpc(() => exportManager.getEncoders()));

ipcMain.handle('export:choose-save-path', (_event, defaultName, locale) =>
  handleIpc(async () => {
    const s = dialogStrings(locale);
    const res = await dialog.showSaveDialog({
      title: s.exportMp4Title,
      defaultPath: defaultName || 'wavegram.mp4',
      filters: [{ name: s.mp4Filter, extensions: ['mp4'] }],
    });
    return res.canceled ? null : res.filePath;
  }),
);

ipcMain.handle('export:choose-folder', (_event, locale) =>
  handleIpc(async () => {
    const s = dialogStrings(locale);
    const res = await dialog.showOpenDialog({
      title: s.chooseFolderTitle,
      properties: ['openDirectory', 'createDirectory'],
    });
    return res.canceled ? null : res.filePaths[0] || null;
  }),
);

ipcMain.handle('export:start', (_event, payload) => handleIpc(() => exportManager.start(payload)));
ipcMain.handle('export:next-batch', (_event, count) => handleIpc(() => exportManager.nextAudioBatch(count)));
ipcMain.handle('export:write-frame', (_event, rgbaBytes) => handleIpc(() => exportManager.writeFrame(rgbaBytes)));
ipcMain.handle('export:finish', () => handleIpc(() => exportManager.finish()));
ipcMain.handle('export:cancel', () => handleIpc(() => exportManager.cancel()));

ipcMain.handle('project:save', (_event, { filePath, data, locale }) =>
  handleIpc(async () => {
    const s = dialogStrings(locale);
    let target = filePath;
    if (!target) {
      const base = (data?.audioName || s.defaultProjectBase).replace(/\.[^.]+$/, '');
      const res = await dialog.showSaveDialog({
        title: s.saveProjectTitle,
        defaultPath: `${base}.wavegram.json`,
        filters: [{ name: s.projectFilter, extensions: ['json'] }],
      });
      if (res.canceled || !res.filePath) return null;
      target = res.filePath;
    }
    await fs.promises.writeFile(target, JSON.stringify(data, null, 2), 'utf8');
    return target;
  }),
);

ipcMain.handle('project:open', (_event, locale) =>
  handleIpc(async () => {
    const s = dialogStrings(locale);
    const res = await dialog.showOpenDialog({
      title: s.openProjectTitle,
      properties: ['openFile'],
      filters: [{ name: s.projectFilter, extensions: ['json'] }],
    });
    if (res.canceled || !res.filePaths[0]) return null;

    const filePath = res.filePaths[0];
    const raw = await fs.promises.readFile(filePath, 'utf8');
    const project = JSON.parse(raw);

    const readOptionalBytes = async (p) => {
      if (!p) return null;
      try {
        const buf = await fs.promises.readFile(p);
        return new Uint8Array(buf);
      } catch {
        return null;
      }
    };

    const audioExists = Boolean(project.audioPath && fs.existsSync(project.audioPath));
    const imageBytes = await readOptionalBytes(project.imagePath);
    const logoBytes = await readOptionalBytes(project.logoPath);

    return { filePath, project, audioExists, imageBytes, logoBytes };
  }),
);

ipcMain.handle('subtitles:import-srt', (_event, locale) =>
  handleIpc(async () => {
    const s = dialogStrings(locale);
    const res = await dialog.showOpenDialog({
      title: s.importSrtTitle,
      properties: ['openFile'],
      filters: [{ name: s.srtFilter, extensions: ['srt'] }],
    });
    if (res.canceled || !res.filePaths[0]) return null;
    const content = await fs.promises.readFile(res.filePaths[0], 'utf8');
    return parseSrt(content, 0);
  }),
);

ipcMain.handle('subtitles:transcribe-api', (_event, payload) =>
  handleIpc(() => transcribeWithApi(resolveFfmpegPath(), payload)),
);

ipcMain.handle('subtitles:transcribe-local', (_event, payload) =>
  handleIpc(() => transcribeWithLocalWhisper(resolveFfmpegPath(), payload)),
);

app.whenReady().then(() => {
  protocol.handle('wavegram-media', (request) => {
    const url = new URL(request.url);
    const filePath = url.searchParams.get('path');
    if (!filePath || !fs.existsSync(filePath)) {
      return new Response('Not found', { status: 404 });
    }
    return net.fetch(pathToFileURL(filePath).href, { headers: request.headers });
  });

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
