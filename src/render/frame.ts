import type { ImageFit, VisualizerSettings } from '../types';
import { drawBars } from '../visualizers/bars';
import { drawWave } from '../visualizers/wave';

/** Desenha a camada de fundo (cor preta + imagem com ajuste cover, contain ou blur). */
export function drawBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  img: HTMLImageElement | null,
  fit: ImageFit,
): void {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  if (!img) return;

  if (fit === 'blur') {
    const coverScale = Math.max(w / img.width, h / img.height) * 1.08;
    const bw = img.width * coverScale;
    const bh = img.height * coverScale;
    ctx.save();
    ctx.filter = `blur(${Math.round(Math.min(w, h) * 0.025)}px)`;
    ctx.drawImage(img, (w - bw) / 2, (h - bh) / 2, bw, bh);
    ctx.restore();

    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(0, 0, w, h);
  }

  const scale =
    fit === 'cover' ? Math.max(w / img.width, h / img.height) : Math.min(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

/**
 * Cria um canvas cacheado do fundo para evitar recalcular `blur` e reescalar
 * a imagem em todos os quadros do preview ou da exportação.
 */
export function createBackgroundCache(
  w: number,
  h: number,
  img: HTMLImageElement | null,
  fit: ImageFit,
): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = off.getContext('2d');
  if (octx) {
    drawBackground(octx, w, h, img, fit);
  }
  return off;
}

/** Desenha o visualizador ativo com os valores já normalizados. */
export function drawVisualizer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  values: number[],
  settings: VisualizerSettings,
): void {
  if (settings.style === 'wave') {
    drawWave(ctx, width, height, values, settings);
  } else {
    drawBars(ctx, width, height, values, settings);
  }
}
