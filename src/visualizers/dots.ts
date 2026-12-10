import type { VisualizerSettings } from '../types';

/**
 * Desenha colunas de pontos estilo matriz LED reagindo ao espectro de áudio.
 */
export function drawDots(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  bars: number[],
  s: VisualizerSettings,
): void {
  if (bars.length === 0) return;

  const areaW = width * s.widthRatio;
  const areaH = height * s.heightRatio;
  const left = (width - areaW) / 2;
  const centerY = height * s.positionY;
  const slot = areaW / bars.length;
  const dotD = Math.max(3, Math.min(slot * s.barFill, areaH * 0.25));
  const dotR = dotD / 2;
  const stepY = dotD * 1.45;
  const maxRows = Math.max(1, Math.floor(areaH / stepY));

  ctx.save();
  ctx.fillStyle = s.color;

  for (let i = 0; i < bars.length; i++) {
    const cx = left + i * slot + slot / 2;
    const activeRows = Math.max(1, Math.round(bars[i] * maxRows));

    if (s.mirrored) {
      const halfRows = Math.max(1, Math.round((bars[i] * maxRows) / 2));
      ctx.beginPath();
      ctx.arc(cx, centerY, dotR, 0, Math.PI * 2);
      ctx.fill();

      for (let r = 1; r <= halfRows; r++) {
        const dy = r * stepY;
        if (dy + dotR > areaH / 2) break;
        ctx.beginPath();
        ctx.arc(cx, centerY - dy, dotR, 0, Math.PI * 2);
        ctx.arc(cx, centerY + dy, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const bottomY = centerY + areaH / 2 - dotR;
      for (let r = 0; r < activeRows; r++) {
        const cy = bottomY - r * stepY;
        if (cy - dotR < centerY - areaH / 2) break;
        ctx.beginPath();
        ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}
