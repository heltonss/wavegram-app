import type {
  ImageFit,
  ProgressBarSettings,
  SubtitleCue,
  SubtitleSettings,
  TextOverlaySettings,
  VisualizerSettings,
  WatermarkSettings,
} from '../types';
import { drawBars } from '../visualizers/bars';
import { drawCircle } from '../visualizers/circle';
import { drawDots } from '../visualizers/dots';
import { drawLine } from '../visualizers/line';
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

/** Desenha o logo / marca d'água estático em um dos cantos do quadro. */
export function drawWatermark(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  logo: HTMLImageElement | null,
  wm: WatermarkSettings,
): void {
  if (!logo || logo.width === 0 || logo.height === 0) return;

  const dw = w * wm.scale;
  const dh = dw * (logo.height / logo.width);
  const pad = Math.round(Math.min(w, h) * wm.margin);

  const isRight = wm.position === 'top-right' || wm.position === 'bottom-right';
  const isBottom = wm.position === 'bottom-left' || wm.position === 'bottom-right';
  const x = isRight ? w - dw - pad : pad;
  const y = isBottom ? h - dh - pad : pad;

  ctx.save();
  ctx.globalAlpha = wm.opacity;
  ctx.drawImage(logo, x, y, dw, dh);
  ctx.restore();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let line = words[0];
    for (let i = 1; i < words.length; i++) {
      const next = `${line} ${words[i]}`;
      if (ctx.measureText(next).width <= maxWidth) {
        line = next;
      } else {
        lines.push(line);
        line = words[i];
      }
    }
    lines.push(line);
  }
  return lines;
}

/** Desenha título e subtítulo estáticos sobre o fundo. */
export function drawTextOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  text: TextOverlaySettings,
): void {
  const hasTitle = text.title.trim().length > 0;
  const hasSub = text.subtitle.trim().length > 0;
  if (!hasTitle && !hasSub) return;

  const base = Math.min(w, h);
  const titleSize = Math.max(18, Math.round(base * 0.052 * text.fontScale));
  const subSize = Math.max(14, Math.round(base * 0.03 * text.fontScale));
  const maxW = w * 0.86;
  const x = text.align === 'left' ? w * 0.07 : text.align === 'right' ? w * 0.93 : w * 0.5;

  ctx.save();
  ctx.textAlign = text.align;
  ctx.textBaseline = 'top';
  ctx.fillStyle = text.color;

  if (text.shadow) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = Math.round(base * 0.016);
    ctx.shadowOffsetY = Math.round(base * 0.004);
  }

  let titleLines: string[] = [];
  let subLines: string[] = [];

  if (hasTitle) {
    ctx.font = `700 ${titleSize}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    titleLines = wrapLines(ctx, text.title, maxW);
  }
  if (hasSub) {
    ctx.font = `500 ${subSize}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    subLines = wrapLines(ctx, text.subtitle, maxW);
  }

  const titleLH = titleSize * 1.18;
  const subLH = subSize * 1.25;
  const gap = hasTitle && hasSub ? Math.round(base * 0.012) : 0;
  const totalH = titleLines.length * titleLH + gap + subLines.length * subLH;

  let y = Math.max(base * 0.03, Math.min(h - totalH - base * 0.03, h * text.positionY - totalH / 2));

  if (titleLines.length > 0) {
    ctx.font = `700 ${titleSize}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    for (const line of titleLines) {
      ctx.fillText(line, x, y);
      y += titleLH;
    }
    y += gap;
  }

  if (subLines.length > 0) {
    ctx.globalAlpha = 0.86;
    ctx.font = `500 ${subSize}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    for (const line of subLines) {
      ctx.fillText(line, x, y);
      y += subLH;
    }
  }

  ctx.restore();
}

/** Busca binária da legenda ativa no instante `timeSec` (em segundos do áudio original). */
export function findActiveCue(cues: SubtitleCue[], timeSec: number): SubtitleCue | null {
  let lo = 0;
  let hi = cues.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const cue = cues[mid];
    if (timeSec < cue.startSec) {
      hi = mid - 1;
    } else if (timeSec > cue.endSec) {
      lo = mid + 1;
    } else {
      return cue;
    }
  }
  return null;
}

/** Desenha uma legenda ativa centralizada com caixa semitransparente para legibilidade. */
export function drawSubtitle(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cueText: string,
  sub: SubtitleSettings,
): void {
  const trimmed = cueText.trim();
  if (!trimmed) return;

  const base = Math.min(w, h);
  const fontSize = Math.max(18, Math.round(base * 0.04 * sub.fontScale));
  const lineHeight = fontSize * 1.24;
  const maxW = w * 0.82;

  ctx.save();
  ctx.font = `700 ${fontSize}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  const lines = wrapLines(ctx, trimmed, maxW).slice(0, 4);
  if (lines.length === 0) {
    ctx.restore();
    return;
  }

  let widest = 0;
  for (const line of lines) {
    widest = Math.max(widest, ctx.measureText(line).width);
  }

  const padX = Math.round(fontSize * 0.55);
  const padY = Math.round(fontSize * 0.35);
  const boxW = Math.min(w * 0.92, widest + padX * 2);
  const boxH = lines.length * lineHeight + padY * 2 - (lineHeight - fontSize);
  const boxX = (w - boxW) / 2;
  const boxY = Math.max(base * 0.03, Math.min(h - boxH - base * 0.03, h * sub.positionY - boxH / 2));

  if (sub.bgOpacity > 0) {
    ctx.globalAlpha = sub.bgOpacity;
    ctx.fillStyle = sub.bgColor;
    fillRoundedRect(ctx, boxX, boxY, boxW, boxH, Math.round(fontSize * 0.3));
  }

  ctx.globalAlpha = 1;
  ctx.fillStyle = sub.color;
  let ty = boxY + padY;
  for (const line of lines) {
    ctx.fillText(line, w / 2, ty);
    ty += lineHeight;
  }

  ctx.restore();
}

/** Desenha a barra de progresso do episódio/trecho. */
export function drawProgressBar(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  progress01: number,
  bar: ProgressBarSettings,
): void {
  if (!bar.enabled) return;

  const p = Math.max(0, Math.min(1, progress01));
  const barW = w * bar.widthRatio;
  const barH = Math.max(4, Math.round((Math.min(w, h) / 1080) * bar.thickness));
  const x = (w - barW) / 2;
  const y = Math.max(0, Math.min(h - barH, h * bar.positionY - barH / 2));
  const r = bar.widthRatio >= 0.99 ? 0 : barH / 2;

  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  fillRoundedRect(ctx, x, y, barW, barH, r);

  const fillW = barW * p;
  if (fillW > 0.5) {
    ctx.fillStyle = bar.color;
    fillRoundedRect(ctx, x, y, Math.max(barH * 0.8, fillW), barH, r);
  }
  ctx.restore();
}

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (rad <= 0) {
    ctx.rect(x, y, w, h);
  } else {
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
  ctx.fill();
}

/**
 * Cria um canvas cacheado das camadas estáticas (fundo + marca d'água + título/subtítulo)
 * para evitar recalcular `blur` e quebra de texto em todos os quadros do preview ou da exportação.
 */
export function createBackgroundCache(
  w: number,
  h: number,
  img: HTMLImageElement | null,
  fit: ImageFit,
  text?: TextOverlaySettings,
  logo?: HTMLImageElement | null,
  watermark?: WatermarkSettings,
): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = off.getContext('2d');
  if (octx) {
    drawBackground(octx, w, h, img, fit);
    if (logo && watermark) {
      drawWatermark(octx, w, h, logo, watermark);
    }
    if (text) {
      drawTextOverlay(octx, w, h, text);
    }
  }
  return off;
}

const VISUALIZERS: Record<
  VisualizerSettings['style'],
  (ctx: CanvasRenderingContext2D, w: number, h: number, values: number[], s: VisualizerSettings) => void
> = {
  bars: drawBars,
  wave: drawWave,
  circle: drawCircle,
  line: drawLine,
  dots: drawDots,
};

/** Desenha o visualizador ativo com os valores já normalizados. */
export function drawVisualizer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  values: number[],
  settings: VisualizerSettings,
): void {
  VISUALIZERS[settings.style](ctx, width, height, values, settings);
}
