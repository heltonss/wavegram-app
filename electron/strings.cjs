// UI strings for native dialogs, keyed by locale (renderer passes its locale via IPC).
const DIALOG_STRINGS = {
  en: {
    exportMp4Title: 'Export MP4',
    mp4Filter: 'MP4 Video',
    chooseFolderTitle: 'Choose batch output folder',
    saveProjectTitle: 'Save project',
    projectFilter: 'WaveGram Project',
    openProjectTitle: 'Open project',
    importSrtTitle: 'Import subtitles (.srt)',
    srtFilter: 'SRT Subtitles',
    defaultProjectBase: 'project',
  },
  'pt-BR': {
    exportMp4Title: 'Exportar MP4',
    mp4Filter: 'Vídeo MP4',
    chooseFolderTitle: 'Escolher pasta de saída do lote',
    saveProjectTitle: 'Salvar projeto',
    projectFilter: 'Projeto WaveGram',
    openProjectTitle: 'Abrir projeto',
    importSrtTitle: 'Importar legendas (.srt)',
    srtFilter: 'Legendas SRT',
    defaultProjectBase: 'projeto',
  },
};

function dialogStrings(locale) {
  return DIALOG_STRINGS[locale] || DIALOG_STRINGS.en;
}

module.exports = { dialogStrings };
