import type { ExportBox } from '../electron';
import { ASPECTS, type AspectKey, type ExportProgress, type ExportResult, type ImageFit, type VisualizerSettings } from '../types';
import { spectrumToBars } from '../visualizers/bars';
import { pcmToWave } from '../visualizers/wave';
import { createBackgroundCache, drawVisualizer } from './frame';

export function computeVisualizerBox(width: number, height: number, s: VisualizerSettings): ExportBox {
  const areaW = width * s.widthRatio;
  const areaH = height * s.heightRatio;
  const left = (width - areaW) / 2;
  const centerY = height * s.positionY;
  const pad = Math.ceil(Math.max(72, Math.min(width, height) * 0.06));

  const x = Math.max(0, Math.min(width - 2, Math.floor(left - pad)));
  const y = Math.max(0, Math.min(height - 2, Math.floor(centerY - areaH / 2 - pad)));
  const right = Math.max(x + 2, Math.min(width, Math.ceil(left + areaW + pad)));
  const bottom = Math.max(y + 2, Math.min(height, Math.ceil(centerY + areaH / 2 + pad)));

  let w = right - x;
  let h = bottom - y;
  if (w % 2 !== 0 && w > 2) w -= 1;
  if (h % 2 !== 0 && h > 2) h -= 1;

  return { x, y, w, h };
}

function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) {
        reject(new Error('Falha ao serializar imagem de fundo.'));
        return;
      }
      const ab = await blob.arrayBuffer();
      resolve(new Uint8Array(ab));
    }, 'image/png');
  });
}

export async function exportAudiogramMp4(params: {
  audioPath: string;
  audioName: string;
  fallbackDurationSec: number;
  image: HTMLImageElement | null;
  aspect: AspectKey;
  fit: ImageFit;
  settings: VisualizerSettings;
  fps?: number;
  signal?: AbortSignal;
  onProgress: (progress: ExportProgress) => void;
}): Promise<ExportResult> {
  const api = window.electronAPI;
  if (!api) {
    throw new Error('Exportação disponível apenas no aplicativo Electron.');
  }

  const fps = params.fps ?? 30;
  const baseName = params.audioName.replace(/\.[^.]+$/, '') || 'audiogram';
  const outputPath = await api.chooseSavePath(`${baseName}-${params.aspect.replace(':', 'x')}.mp4`);
  if (!outputPath) {
    return { canceled: true };
  }

  const { width, height } = ASPECTS[params.aspect];
  const box = computeVisualizerBox(width, height, params.settings);

  params.onProgress({
    phase: 'preparing',
    frame: 0,
    totalFrames: Math.max(1, Math.round(params.fallbackDurationSec * fps)),
    percent: 0,
    elapsedSec: 0,
    etaSec: null,
  });

  const bgCanvas = createBackgroundCache(width, height, params.image, params.fit);
  const bgPngBytes = await canvasToPngBytes(bgCanvas);

  const startedAt = performance.now();
  const { totalFrames: probedFrames } = await api.startExport({
    audioPath: params.audioPath,
    bgPngBytes,
    box,
    fps,
    style: params.settings.style,
    outputPath,
  });

  const totalFrames = probedFrames ?? Math.max(1, Math.round(params.fallbackDurationSec * fps));

  const overlayCanvas = document.createElement('canvas');
  overlayCanvas.width = box.w;
  overlayCanvas.height = box.h;
  const ctx = overlayCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    await api.cancelExport();
    throw new Error('Não foi possível criar contexto 2D para exportação.');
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
