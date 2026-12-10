export type AspectKey = '16:9' | '9:16' | '1:1';

export const ASPECTS: Record<AspectKey, { width: number; height: number; label: string }> = {
  '16:9': { width: 1920, height: 1080, label: 'YouTube (16:9)' },
  '9:16': { width: 1080, height: 1920, label: 'Shorts / Reels (9:16)' },
  '1:1': { width: 1080, height: 1080, label: 'Quadrado (1:1)' },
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

export interface TrimRange {
  startSec: number;
  endSec: number | null;
}

export interface AudiogramPreset {
  id: string;
  name: string;
  builtIn?: boolean;
  aspect: AspectKey;
  fit: ImageFit;
  settings: VisualizerSettings;
  text: TextOverlaySettings;
  progressBar: ProgressBarSettings;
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
