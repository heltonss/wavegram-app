import type {
  AudiogramProjectData,
  EncoderOption,
  ExportResult,
  SubtitleCue,
  VisualizerStyle,
} from './types';

export interface ExportBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface OpenedProjectPayload {
  filePath: string;
  project: AudiogramProjectData;
  audioExists: boolean;
  imageBytes: Uint8Array | null;
  logoBytes: Uint8Array | null;
}

export interface ElectronAPI {
  getPathForFile: (file: File) => string;
  getEncoders: () => Promise<EncoderOption[]>;
  chooseSavePath: (defaultName: string) => Promise<string | null>;
  chooseOutputFolder: () => Promise<string | null>;
  startExport: (payload: {
    audioPath: string;
    bgPngBytes: Uint8Array;
    box: ExportBox;
    fps: number;
    style: VisualizerStyle;
    startSec: number;
    endSec: number | null;
    encoder: string;
    outputPath: string;
  }) => Promise<{ totalFrames: number | null; durationSec: number | null; encoderId: string }>;
  nextAudioBatch: (count: number) => Promise<{ done: boolean; frames: Array<Uint8Array | Float32Array> }>;
  writeExportFrame: (rgbaBytes: Uint8ClampedArray) => Promise<void>;
  finishExport: () => Promise<ExportResult>;
  cancelExport: () => Promise<void>;
  saveProject: (payload: { filePath: string | null; data: AudiogramProjectData }) => Promise<string | null>;
  openProject: () => Promise<OpenedProjectPayload | null>;
  importSrt: () => Promise<SubtitleCue[] | null>;
  transcribeApi: (payload: {
    audioPath: string;
    startSec: number;
    endSec: number | null;
    apiUrl: string;
    apiKey: string;
    model: string;
    language: string;
  }) => Promise<SubtitleCue[]>;
  transcribeLocal: (payload: {
    audioPath: string;
    startSec: number;
    endSec: number | null;
    binaryPath: string;
    model: string;
    language: string;
  }) => Promise<SubtitleCue[]>;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
