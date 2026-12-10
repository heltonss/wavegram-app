import { useEffect, useRef } from 'react';
import {
  createBackgroundCache,
  drawProgressBar,
  drawSubtitle,
  drawVisualizer,
  findActiveCue,
} from './render/frame';
import {
  ASPECTS,
  type AspectKey,
  type ImageFit,
  type ProgressBarSettings,
  type SubtitleCue,
  type SubtitleSettings,
  type TextOverlaySettings,
  type TrimRange,
  type VisualizerSettings,
  type WatermarkSettings,
} from './types';
import { spectrumToBars } from './visualizers/bars';
import { timeDomainToWave } from './visualizers/wave';

interface Props {
  audioEl: HTMLAudioElement | null;
  analyser: AnalyserNode | null;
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
  duration: number;
  hasAudio: boolean;
}

export default function Preview({
  audioEl,
  analyser,
  image,
  logo,
  aspect,
  fit,
  settings,
  text,
  progressBar,
  watermark,
  subtitles,
  cues,
  trim,
  duration,
  hasAudio,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgCacheRef = useRef<HTMLCanvasElement | null>(null);
  const { width, height } = ASPECTS[aspect];

  // Recria o cache estático (fundo + marca d'água + texto) apenas quando algum desses itens muda.
  useEffect(() => {
    bgCacheRef.current = createBackgroundCache(width, height, image, fit, text, logo, watermark);
  }, [image, fit, text, logo, watermark, width, height]);

  const live = useRef({
    settings,
    analyser,
    width,
    height,
    progressBar,
    subtitles,
    cues,
    trim,
    duration,
    hasAudio,
  });
  live.current = {
    settings,
    analyser,
    width,
    height,
    progressBar,
    subtitles,
    cues,
    trim,
    duration,
    hasAudio,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let freq: Uint8Array<ArrayBuffer> | null = null;
    let timeData: Uint8Array<ArrayBuffer> | null = null;

    const frame = () => {
      const { settings, analyser, width, height, progressBar, subtitles, cues, trim, duration, hasAudio } =
        live.current;
      if (bgCacheRef.current && bgCacheRef.current.width === width && bgCacheRef.current.height === height) {
        ctx.drawImage(bgCacheRef.current, 0, 0);
      } else {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, width, height);
      }

      const active = Boolean(analyser && audioEl && !audioEl.paused);
      let values: number[];

      if (settings.style === 'wave') {
        if (active && analyser) {
          if (!timeData || timeData.length !== analyser.fftSize) {
            timeData = new Uint8Array(analyser.fftSize);
          }
          analyser.getByteTimeDomainData(timeData);
          values = timeDomainToWave(timeData, settings.barCount, settings.sensitivity);
        } else {
          values = new Array(settings.barCount)
            .fill(0)
            .map((_, i) => 0.16 * Math.sin((i / Math.max(1, settings.barCount - 1)) * Math.PI * 4));
        }
      } else if (active && analyser) {
        if (!freq || freq.length !== analyser.frequencyBinCount) {
          freq = new Uint8Array(analyser.frequencyBinCount);
        }
        analyser.getByteFrequencyData(freq);
        values = spectrumToBars(freq, settings.barCount, settings.sensitivity);
      } else {
        values = new Array(settings.barCount).fill(0).map((_, i) => 0.12 + 0.1 * Math.sin(i * 0.5));
      }

      drawVisualizer(ctx, width, height, values, settings);

      const currentTime = audioEl ? audioEl.currentTime : 0;

      if (progressBar.enabled) {
        const clipStart = trim.startSec;
        const clipEnd = trim.endSec ?? duration;
        const span = Math.max(0.001, clipEnd - clipStart);
        const prog = hasAudio && duration > 0 ? Math.max(0, Math.min(1, (currentTime - clipStart) / span)) : 0.35;
        drawProgressBar(ctx, width, height, prog, progressBar);
      }

      if (subtitles.enabled && cues.length > 0) {
        const activeCue = findActiveCue(cues, currentTime);
        if (activeCue) {
          drawSubtitle(ctx, width, height, activeCue.text, subtitles);
        }
      }

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [audioEl]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className="preview-canvas"
      style={{ aspectRatio: `${width} / ${height}` }}
    />
  );
}
