import type { ExportResult, VisualizerStyle } from './types';

export interface ExportBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ElectronAPI {
  getPathForFile: (file: File) => string;
  chooseSavePath: (defaultName: string) => Promise<string | null>;
  startExport: (payload: {
    audioPath: string;
    bgPngBytes: Uint8Array;
    box: ExportBox;
    fps: number;
    style: VisualizerStyle;
    startSec: number;
    endSec: number | null;
    outputPath: string;
  }) => Promise<{ totalFrames: number | null; durationSec: number | null }>;
  nextAudioBatch: (count: number) => Promise<{ done: boolean; frames: Array<Uint8Array | Float32Array> }>;
  writeExportFrame: (rgbaBytes: Uint8ClampedArray) => Promise<void>;
  finishExport: () => Promise<ExportResult>;
  cancelExport: () => Promise<void>;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
