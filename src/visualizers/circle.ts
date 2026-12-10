import type { VisualizerSettings } from '../types';

/**
 * Desenha um visualizador circular radial ao redor do centro da área configurada.
 */
export function drawCircle(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  bars: number[],
  s: VisualizerSettings,
): void {
  if (bars.length === 0) return;

  const areaW = width * s.widthRatio;
  const areaH = height * s.heightRatio;
  const cx = width / 2;
  const cy = height * s.positionY;
  const maxR = Math.min(areaW, areaH) / 2;
  const baseR = maxR * 0.5;
  const maxLen = maxR * 0.46;

  // Quando espelhado, distribui as frequências simetricamente dos dois lados do círculo.
  const count = s.mirrored ? bars.length * 2 : bars.length;
  const circumference = 2 * Math.PI * baseR;
  const lineW = Math.max(2, Math.min(maxLen * 0.4, (circumference / count) * s.barFill * 0.85));

  ctx.save();
  ctx.strokeStyle = s.color;
  ctx.lineWidth = lineW;
  ctx.lineCap = 'round';

  // Anel base sutil
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = 1;
  for (let i = 0; i < count; i++) {
    const val = s.mirrored
      ? i < bars.length
        ? bars[i]
        : bars[count - 1 - i]
      : bars[i];
    const angle = -Math.PI / 2 + (i / count) * Math.PI * 2;
    const len = Math.max(lineW, val * maxLen);
    const rStart = s.mirrored ? baseR - len * 0.25 : baseR;
    const rEnd = s.mirrored ? baseR + len * 0.75 : baseR + len;

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * rStart, cy + Math.sin(angle) * rStart);
    ctx.lineTo(cx + Math.cos(angle) * rEnd, cy + Math.sin(angle) * rEnd);
    ctx.stroke();
  }

  ctx.restore();
}
