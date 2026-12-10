import type { VisualizerSettings } from '../types';

/**
 * Desenha uma linha contínua suavizada acompanhando o espectro de frequências.
 */
export function drawLine(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  bars: number[],
  s: VisualizerSettings,
): void {
  if (bars.length < 2) return;

  const areaW = width * s.widthRatio;
  const areaH = height * s.heightRatio;
  const left = (width - areaW) / 2;
  const centerY = height * s.positionY;
  const baseLine = centerY + areaH / 2;
  const lineW = Math.max(2, (Math.min(width, height) / 1080) * (2 + s.barFill * 9));

  const xs = bars.map((_, i) => left + (i / (bars.length - 1)) * areaW);

  ctx.save();
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineWidth = lineW;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (s.mirrored) {
    const halfAmps = bars.map((v) => Math.max(2, (v * areaH) / 2));

    ctx.beginPath();
    ctx.moveTo(xs[0], centerY - halfAmps[0]);
    for (let i = 0; i < xs.length - 1; i++) {
      const mx = (xs[i] + xs[i + 1]) / 2;
      const my = centerY - (halfAmps[i] + halfAmps[i + 1]) / 2;
      ctx.quadraticCurveTo(xs[i], centerY - halfAmps[i], mx, my);
    }
    ctx.lineTo(xs[xs.length - 1], centerY - halfAmps[halfAmps.length - 1]);

    for (let i = xs.length - 1; i > 0; i--) {
      const mx = (xs[i] + xs[i - 1]) / 2;
      const my = centerY + (halfAmps[i] + halfAmps[i - 1]) / 2;
      ctx.quadraticCurveTo(xs[i], centerY + halfAmps[i], mx, my);
    }
    ctx.lineTo(xs[0], centerY + halfAmps[0]);
    ctx.closePath();

    ctx.globalAlpha = 0.25;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();
  } else {
    const ys = bars.map((v) => baseLine - v * areaH);

    ctx.beginPath();
    ctx.moveTo(xs[0], baseLine);
    ctx.lineTo(xs[0], ys[0]);
    for (let i = 0; i < xs.length - 1; i++) {
      const mx = (xs[i] + xs[i + 1]) / 2;
      const my = (ys[i] + ys[i + 1]) / 2;
      ctx.quadraticCurveTo(xs[i], ys[i], mx, my);
    }
    ctx.lineTo(xs[xs.length - 1], ys[ys.length - 1]);
    ctx.lineTo(xs[xs.length - 1], baseLine);
    ctx.closePath();

    ctx.globalAlpha = 0.22;
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(xs[0], ys[0]);
    for (let i = 0; i < xs.length - 1; i++) {
      const mx = (xs[i] + xs[i + 1]) / 2;
      const my = (ys[i] + ys[i + 1]) / 2;
      ctx.quadraticCurveTo(xs[i], ys[i], mx, my);
    }
    ctx.lineTo(xs[xs.length - 1], ys[ys.length - 1]);
    ctx.stroke();
  }

  ctx.restore();
}
