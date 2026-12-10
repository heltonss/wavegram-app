import type { VisualizerSettings } from '../types';

/**
 * Reduz o espectro (Uint8Array do AnalyserNode, 0-255) para `count` valores 0-1,
 * agrupando em escala logarítmica para que graves e agudos apareçam de forma equilibrada.
 */
export function spectrumToBars(freq: Uint8Array, count: number, sensitivity: number): number[] {
  const bars: number[] = new Array(count).fill(0);
  // ignora o bin 0 (DC) e o topo extremo, que quase nunca tem energia útil
  const minBin = 1;
  const maxBin = Math.max(minBin + 1, Math.floor(freq.length * 0.75));
  const logMin = Math.log(minBin);
  const logMax = Math.log(maxBin);

  for (let i = 0; i < count; i++) {
    const start = Math.floor(Math.exp(logMin + ((logMax - logMin) * i) / count));
    const end = Math.max(start + 1, Math.floor(Math.exp(logMin + ((logMax - logMin) * (i + 1)) / count)));
    let sum = 0;
    let n = 0;
    for (let b = start; b < end && b < freq.length; b++) {
      sum += freq[b];
      n++;
    }
    const avg = n ? sum / n / 255 : 0;
    bars[i] = Math.min(1, Math.pow(avg, 1.4) * sensitivity);
  }
  return bars;
}

/** Desenha as barras no canvas. Pensado para ser reutilizado igualmente no preview e no export. */
export function drawBars(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  bars: number[],
  s: VisualizerSettings,
): void {
  const areaW = width * s.widthRatio;
  const areaH = height * s.heightRatio;
  const left = (width - areaW) / 2;
  const centerY = height * s.positionY;
  const slot = areaW / bars.length;
  const barW = Math.max(2, slot * s.barFill);

  ctx.fillStyle = s.color;

  for (let i = 0; i < bars.length; i++) {
    const h = Math.max(barW, bars[i] * areaH);
    const x = left + i * slot + (slot - barW) / 2;
    const y = s.mirrored ? centerY - h / 2 : centerY + areaH / 2 - h;
    roundRect(ctx, x, y, barW, h, barW / 2);
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
}
