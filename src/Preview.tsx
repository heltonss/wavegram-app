import { useEffect, useRef } from 'react';
import { createBackgroundCache, drawVisualizer } from './render/frame';
import { ASPECTS, type AspectKey, type ImageFit, type VisualizerSettings } from './types';
import { spectrumToBars } from './visualizers/bars';
import { timeDomainToWave } from './visualizers/wave';

interface Props {
  audioEl: HTMLAudioElement | null;
  analyser: AnalyserNode | null;
  image: HTMLImageElement | null;
  aspect: AspectKey;
  fit: ImageFit;
  settings: VisualizerSettings;
}

export default function Preview({ audioEl, analyser, image, aspect, fit, settings }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgCacheRef = useRef<HTMLCanvasElement | null>(null);
  const { width, height } = ASPECTS[aspect];

  // Recria o cache do fundo apenas quando imagem, ajuste ou resolução mudam.
  useEffect(() => {
    bgCacheRef.current = createBackgroundCache(width, height, image, fit);
  }, [image, fit, width, height]);

  // Mantém os valores mais recentes acessíveis ao loop sem recriá-lo a cada mudança.
  const live = useRef({ settings, analyser, width, height });
  live.current = { settings, analyser, width, height };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let freq: Uint8Array<ArrayBuffer> | null = null;
    let timeData: Uint8Array<ArrayBuffer> | null = null;

    const frame = () => {
      const { settings, analyser, width, height } = live.current;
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
        // sem áudio tocando: barras baixas e estáticas para o usuário ver o estilo
        values = new Array(settings.barCount).fill(0).map((_, i) => 0.12 + 0.1 * Math.sin(i * 0.5));
      }

      drawVisualizer(ctx, width, height, values, settings);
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
