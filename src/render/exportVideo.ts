import type { ExportBox } from '../electron';
import {
  ASPECTS,
  type AspectKey,
  type ExportProgress,
  type ExportResult,
  type ImageFit,
  type ProgressBarSettings,
  type SubtitleCue,
  type SubtitleSettings,
  type TextOverlaySettings,
  type TrimRange,
  type VisualizerSettings,
  type WatermarkSettings,
} from '../types';
import { spectrumToBars } from '../visualizers/bars';
import { makeCodedError } from '../i18n/errors';
import type { Locale } from '../i18n';
import { pcmToWave } from '../visualizers/wave';
import { createBackgroundCache, drawProgressBar, drawSubtitle, drawVisualizer, findActiveCue } from './frame';

export function computeAnimatedBox(
  width: number,
  height: number,
  s: VisualizerSettings,
  progressBar: ProgressBarSettings,
  subtitles: SubtitleSettings,
  hasCues: boolean,
): ExportBox {
  const areaW = width * s.widthRatio;
  const areaH = height * s.heightRatio;
  const left = (width - areaW) / 2;
  const centerY = height * s.positionY;
  const pad = Math.ceil(Math.max(72, Math.min(width, height) * 0.06));

  let minX = Math.max(0, Math.min(width - 2, Math.floor(left - pad)));
  let minY = Math.max(0, Math.min(height - 2, Math.floor(centerY - areaH / 2 - pad)));
  let maxX = Math.max(minX + 2, Math.min(width, Math.ceil(left + areaW + pad)));
  let maxY = Math.max(minY + 2, Math.min(height, Math.ceil(centerY + areaH / 2 + pad)));

  if (progressBar.enabled) {
    const barW = width * progressBar.widthRatio;
    const barH = Math.max(4, Math.round((Math.min(width, height) / 1080) * progressBar.thickness));
    const bx = Math.max(0, Math.floor((width - barW) / 2) - 8);
    const by = Math.max(0, Math.floor(height * progressBar.positionY - barH / 2) - 8);
    const bRight = Math.min(width, Math.ceil((width + barW) / 2) + 8);
    const bBottom = Math.min(height, Math.ceil(height * progressBar.positionY + barH / 2) + 8);

    minX = Math.min(minX, bx);
    minY = Math.min(minY, by);
    maxX = Math.max(maxX, bRight);
    maxY = Math.max(maxY, bBottom);
  }

  if (subtitles.enabled && hasCues) {
    const base = Math.min(width, height);
    const halfMaxH = Math.ceil(base * 0.14 * subtitles.fontScale + base * 0.05);
    const sx = Math.floor(width * 0.03);
    const sRight = Math.ceil(width * 0.97);
    const sy = Math.max(0, Math.floor(height * subtitles.positionY - halfMaxH));
    const sBottom = Math.min(height, Math.ceil(height * subtitles.positionY + halfMaxH));

    minX = Math.min(minX, sx);
    minY = Math.min(minY, sy);
    maxX = Math.max(maxX, sRight);
    maxY = Math.max(maxY, sBottom);
  }

  let w = maxX - minX;
  let h = maxY - minY;
  if (w % 2 !== 0 && w > 2) w -= 1;
  if (h % 2 !== 0 && h > 2) h -= 1;

  return { x: minX, y: minY, w, h };
}

function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) {
        reject(makeCodedError('bgSerializeFailed'));
        return;
      }
      const ab = await blob.arrayBuffer();
      resolve(new Uint8Array(ab));
    }, 'image/png');
  });
}

export async function exportWaveGramMp4(params: {
  audioPath: string;
  audioName: string;
  fallbackDurationSec: number;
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
  locale?: Locale;
  explicitOutputPath?: string;
  fps?: number;
  signal?: AbortSignal;
  onProgress: (progress: ExportProgress) => void;
}): Promise<ExportResult> {
  const api = window.electronAPI;
  if (!api) {
    throw makeCodedError('electronOnly');
  }

  const fps = params.fps ?? 30;
  const baseName = params.audioName.replace(/\.[^.]+$/, '') || 'wavegram';
  const outputPath =
    params.explicitOutputPath ??
    (await api.chooseSavePath(`${baseName}-${params.aspect.replace(':', 'x')}.mp4`, params.locale));
  if (!outputPath) {
    return { canceled: true };
  }

  const { width, height } = ASPECTS[params.aspect];
  const hasCues = params.cues.length > 0;
  const box = computeAnimatedBox(width, height, params.settings, params.progressBar, params.subtitles, hasCues);

  const fallbackClipSec = Math.max(
    0.1,
    (params.trim.endSec ?? params.fallbackDurationSec) - params.trim.startSec,
  );

  params.onProgress({
    phase: 'preparing',
    frame: 0,
    totalFrames: Math.max(1, Math.round(fallbackClipSec * fps)),
    percent: 0,
    elapsedSec: 0,
    etaSec: null,
  });

  const bgCanvas = createBackgroundCache(
    width,
    height,
    params.image,
    params.fit,
    params.text,
    params.logo,
    params.watermark,
  );
  const bgPngBytes = await canvasToPngBytes(bgCanvas);

  const startedAt = performance.now();
  const { totalFrames: probedFrames } = await api.startExport({
    audioPath: params.audioPath,
    bgPngBytes,
    box,
    fps,
    style: params.settings.style,
    startSec: params.trim.startSec,
    endSec: params.trim.endSec,
    encoder: params.encoder,
    outputPath,
  });

  const totalFrames = probedFrames ?? Math.max(1, Math.round(fallbackClipSec * fps));

  const overlayCanvas = document.createElement('canvas');
  overlayCanvas.width = box.w;
  overlayCanvas.height = box.h;
  const ctx = overlayCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    await api.cancelExport();
    throw makeCodedError('canvasContextFailed');
  }

  let frameIndex = 0;
  let lastReportAt = 0;

  try {
    while (true) {
      if (params.signal?.aborted) {
        await api.cancelExport();
        return { canceled: true };
      }

      const batch = await api.nextAudioBatch(20);
      if (batch.done || batch.frames.length === 0) break;

      for (const rawAudio of batch.frames) {
        if (params.signal?.aborted) {
          await api.cancelExport();
          return { canceled: true };
        }

        const values =
          params.settings.style === 'wave'
            ? pcmToWave(rawAudio as Float32Array, params.settings.barCount, params.settings.sensitivity)
            : spectrumToBars(rawAudio as Uint8Array, params.settings.barCount, params.settings.sensitivity);

        ctx.clearRect(0, 0, box.w, box.h);
        ctx.save();
        ctx.translate(-box.x, -box.y);
        drawVisualizer(ctx, width, height, values, params.settings);
        if (params.progressBar.enabled) {
          const prog = frameIndex / Math.max(1, totalFrames - 1);
          drawProgressBar(ctx, width, height, prog, params.progressBar);
        }
        if (params.subtitles.enabled && hasCues) {
          const audioTimeSec = params.trim.startSec + frameIndex / fps;
          const cue = findActiveCue(params.cues, audioTimeSec);
          if (cue) {
            drawSubtitle(ctx, width, height, cue.text, params.subtitles);
          }
        }
        ctx.restore();

        const imgData = ctx.getImageData(0, 0, box.w, box.h);
        await api.writeExportFrame(imgData.data);

        frameIndex++;
        const now = performance.now();
        if (now - lastReportAt >= 120 || frameIndex === totalFrames) {
          lastReportAt = now;
          const elapsedSec = (now - startedAt) / 1000;
          const pct = Math.min(99, (frameIndex / Math.max(totalFrames, frameIndex)) * 100);
          const rate = frameIndex / Math.max(0.1, elapsedSec);
          const remaining = Math.max(0, totalFrames - frameIndex);
          const etaSec = rate > 0 && totalFrames > frameIndex ? remaining / rate : null;
          params.onProgress({
            phase: 'rendering',
            frame: frameIndex,
            totalFrames: Math.max(totalFrames, frameIndex),
            percent: pct,
            elapsedSec,
            etaSec,
          });
        }
      }
    }

    const elapsedSec = (performance.now() - startedAt) / 1000;
    params.onProgress({
      phase: 'finalizing',
      frame: frameIndex,
      totalFrames: Math.max(totalFrames, frameIndex),
      percent: 99,
      elapsedSec,
      etaSec: 0,
    });

    const res = await api.finishExport();
    if (!res.canceled) {
      params.onProgress({
        phase: 'finalizing',
        frame: frameIndex,
        totalFrames: frameIndex,
        percent: 100,
        elapsedSec: (performance.now() - startedAt) / 1000,
        etaSec: 0,
      });
    }
    return res;
  } catch (err) {
    await api.cancelExport().catch(() => {});
    throw err;
  }
}
