export type AspectKey = '16:9' | '9:16';

export const ASPECTS: Record<AspectKey, { width: number; height: number; label: string }> = {
  '16:9': { width: 1920, height: 1080, label: 'YouTube (16:9)' },
  '9:16': { width: 1080, height: 1920, label: 'Shorts / Reels (9:16)' },
};

export type ImageFit = 'cover' | 'contain' | 'blur';

export type VisualizerStyle = 'bars' | 'wave';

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
  /** espessura relativa das barras ou da linha, 0.2 a 1 */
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
