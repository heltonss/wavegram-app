import type { MessageKey } from './i18n/locales/en';

export type AspectKey = '16:9' | '9:16' | '1:1';

export const ASPECTS: Record<AspectKey, { width: number; height: number; labelKey: MessageKey }> = {
  '16:9': { width: 1920, height: 1080, labelKey: 'aspect.16x9' },
  '9:16': { width: 1080, height: 1920, labelKey: 'aspect.9x16' },
  '1:1': { width: 1080, height: 1080, labelKey: 'aspect.1x1' },
};

export type ImageFit = 'cover' | 'contain' | 'blur';

export type VisualizerStyle = 'bars' | 'wave' | 'circle' | 'line' | 'dots';

export interface VisualizerSettings {
  style: VisualizerStyle;
  color: string;
  barCount: number;
  /** 0.5 a 3 — multiplica a amplitude da animação */
  sensitivity: number;
  /** posição vertical do centro da animação, 0 (topo) a 1 (base) */
  positionY: number;
  /** largura da animação em relação ao quadro, 0.2 a 1 */
  widthRatio: number;
  /** altura máxima da animação em relação ao quadro, 0.1 a 0.8 */
  heightRatio: number;
  /** espessura relativa dos elementos, 0.2 a 1 */
  barFill: number;
  mirrored: boolean;
}

export const DEFAULT_SETTINGS: VisualizerSettings = {
  style: 'bars',
  color: '#ffffff',
  barCount: 48,
  sensitivity: 1.4,
  positionY: 0.8,
  widthRatio: 0.7,
  heightRatio: 0.28,
  barFill: 0.6,
  mirrored: true,
};

export interface TextOverlaySettings {
  title: string;
  subtitle: string;
  color: string;
  /** 0.08 (topo) a 0.92 (base) */
  positionY: number;
  /** escala 0.6 a 2.0 */
  fontScale: number;
  align: 'left' | 'center' | 'right';
  shadow: boolean;
}

export const DEFAULT_TEXT_SETTINGS: TextOverlaySettings = {
  title: '',
  subtitle: '',
  color: '#ffffff',
  positionY: 0.16,
  fontScale: 1,
  align: 'center',
  shadow: true,
};

export interface ProgressBarSettings {
  enabled: boolean;
  color: string;
  /** 0.02 (topo) a 0.98 (base) */
  positionY: number;
  /** 0.3 a 1 */
  widthRatio: number;
  /** espessura base (escala 1080p), 4 a 24 */
  thickness: number;
}

export const DEFAULT_PROGRESS_BAR: ProgressBarSettings = {
  enabled: false,
  color: '#5b8def',
  positionY: 0.94,
  widthRatio: 0.8,
  thickness: 8,
};

export type WatermarkPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export interface WatermarkSettings {
  position: WatermarkPosition;
  /** largura do logo relativa à largura do vídeo (0.05 a 0.35) */
  scale: number;
  /** opacidade 0.1 a 1 */
  opacity: number;
  /** margem proporcional ao menor lado do quadro (0.02 a 0.1) */
  margin: number;
}

export const DEFAULT_WATERMARK: WatermarkSettings = {
  position: 'top-right',
  scale: 0.12,
  opacity: 0.85,
  margin: 0.04,
};

export interface SubtitleCue {
  startSec: number;
  endSec: number;
  text: string;
}

export interface SubtitleSettings {
  enabled: boolean;
  color: string;
  bgColor: string;
  bgOpacity: number;
  positionY: number;
  fontScale: number;
}

export const DEFAULT_SUBTITLES: SubtitleSettings = {
  enabled: true,
  color: '#ffffff',
  bgColor: '#000000',
  bgOpacity: 0.65,
  positionY: 0.72,
  fontScale: 1,
};

export interface TrimRange {
  startSec: number;
  endSec: number | null;
}

export interface EncoderOption {
  id: string;
  label: string;
  hardware: boolean;
}

export interface WaveGramPreset {
  id: string;
  name: string;
  /** Built-in presets only: translated at display time (custom names are user data). */
  nameKey?: MessageKey;
  builtIn?: boolean;
  aspect: AspectKey;
  fit: ImageFit;
  settings: VisualizerSettings;
  text: TextOverlaySettings;
  progressBar: ProgressBarSettings;
}

export interface WaveGramProjectData {
  version: 1;
  audioPath: string;
  audioName: string;
  imagePath: string;
  imageName: string;
  logoPath: string;
  logoName: string;
  aspect: AspectKey;
  fit: ImageFit;
  settings: VisualizerSettings;
  text: TextOverlaySettings;
  progressBar: ProgressBarSettings;
  watermark: WatermarkSettings;
  subtitles: SubtitleSettings;
  cues: SubtitleCue[];
  trim: TrimRange;
  encoder: string;
}

export interface BatchQueueItem {
  id: string;
  label: string;
  audioPath: string;
  audioName: string;
  durationSec: number;
  image: HTMLImageElement | null;
  logo: HTMLImageElement | null;
  aspect: AspectKey;
  fit: ImageFit;
  settings: VisualizerSettings;
  text: TextOverlaySettings;
  progressBar: ProgressBarSettings;
  watermark: WatermarkSettings;
  subtitles: SubtitleSettings;
  cues: SubtitleCue[];
  trim: TrimRange;
  encoder: string;
  outputPath: string;
  status: 'pending' | 'running' | 'done' | 'error' | 'canceled';
  percent?: number;
  error?: string;
  errorCode?: string;
  errorDetail?: string;
}

export interface ExportProgress {
  phase: 'preparing' | 'rendering' | 'finalizing';
  frame: number;
  totalFrames: number;
  percent: number;
  elapsedSec: number;
  etaSec: number | null;
}

export interface ExportResult {
  canceled?: boolean;
  outputPath?: string;
}
