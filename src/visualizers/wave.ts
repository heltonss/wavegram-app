import type { VisualizerSettings } from '../types';

/**
 * Reduz os dados no domínio do tempo (`Uint8Array` do AnalyserNode, 0–255 centrado em 128)
 * para `count` amostras normalizadas (-1 a 1).
 */
export function timeDomainToWave(timeData: Uint8Array, count: number, sensitivity: number): number[] {
  const points: number[] = new Array(count).fill(0);
  const step = timeData.length / count;

  for (let i = 0; i < count; i++) {
    const start = Math.floor(i * step);
    const end = Math.max(start + 1, Math.floor((i + 1) * step));
    let sum = 0;
    let n = 0;
    for (let j = start; j < end && j < timeData.length; j++) {
      sum += (timeData[j] - 128) / 128;
      n++;
    }
    const avg = n ? sum / n : 0;
    const clamped = Math.max(-1, Math.min(1, avg * sensitivity * 1.6));
    points[i] = clamped;
  }

  return points;
}

/**
 * Converte amostras PCM (`Float32Array`, -1 a 1) para `count` pontos de onda normalizados.
 * Usado na exportação determinística para reproduzir o comportamento do `AnalyserNode`.
 */
export function pcmToWave(samples: Float32Array, count: number, sensitivity: number): number[] {
  const points: number[] = new Array(count).fill(0);
  const step = samples.length / count;

  for (let i = 0; i < count; i++) {
    const start = Math.floor(i * step);
    const end = Math.max(start + 1, Math.floor((i + 1) * step));
    let sum = 0;
    let n = 0;
    for (let j = start; j < end && j < samples.length; j++) {
      sum += samples[j];
      n++;
    }
    const avg = n ? sum / n : 0;
    points[i] = Math.max(-1, Math.min(1, avg * sensitivity * 1.6));
  }

  return points;
}

/**
 * Desenha o visualizador em estilo onda (linha contínua ou envelope espelhado).
 * Reutilizado igualmente no preview e na exportação.
 */
export function drawWave(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  points: number[],
  s: VisualizerSettings,
): void {
  if (points.length < 2) return;

  const areaW = width * s.widthRatio;
  const areaH = height * s.heightRatio;
  const left = (width - areaW) / 2;
  const centerY = height * s.positionY;
  const halfAmp = areaH / 2;
  const lineWidth = Math.max(2, (Math.min(width, height) / 1080) * (2 + s.barFill * 10));

  ctx.save();
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (s.mirrored) {
    // Envelope simétrico preenchido baseado na magnitude local
    const mags = points.map((v) => Math.max(0.02, Math.abs(v)));
    const xs = mags.map((_, i) => left + (i / (mags.length - 1)) * areaW);

    ctx.beginPath();
    ctx.moveTo(xs[0], centerY - mags[0] * halfAmp);
    for (let i = 0; i < xs.length - 1; i++) {
      const mx = (xs[i] + xs[i + 1]) / 2;
      const my = centerY - ((mags[i] + mags[i + 1]) / 2) * halfAmp;
      ctx.quadraticCurveTo(xs[i], centerY - mags[i] * halfAmp, mx, my);
    }
    ctx.lineTo(xs[xs.length - 1], centerY - mags[mags.length - 1] * halfAmp);

    for (let i = xs.length - 1; i > 0; i--) {
      const mx = (xs[i] + xs[i - 1]) / 2;
      const my = centerY + ((mags[i] + mags[i - 1]) / 2) * halfAmp;
      ctx.quadraticCurveTo(xs[i], centerY + mags[i] * halfAmp, mx, my);
    }
    ctx.lineTo(xs[0], centerY + mags[0] * halfAmp);
    ctx.closePath();

    ctx.globalAlpha = 0.35;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();
  } else {
    // Linha de onda suave no domínio do tempo
    const xs = points.map((_, i) => left + (i / (points.length - 1)) * areaW);
    const ys = points.map((v) => centerY + v * halfAmp);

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
