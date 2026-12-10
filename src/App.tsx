import { useCallback, useEffect, useRef, useState } from 'react';
import Preview from './Preview';
import { exportAudiogramMp4 } from './render/exportVideo';
import {
  ASPECTS,
  DEFAULT_SETTINGS,
  type AspectKey,
  type ExportProgress,
  type ImageFit,
  type VisualizerSettings,
  type VisualizerStyle,
} from './types';

function formatTime(sec: number): string {
  if (!isFinite(sec) || sec < 0) return '0:00';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? h + ':' : ''}${mm}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);
  const [audioName, setAudioName] = useState('');
  const [audioPath, setAudioPath] = useState('');
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [imageName, setImageName] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [aspect, setAspect] = useState<AspectKey>('16:9');
  const [fit, setFit] = useState<ImageFit>('cover');
  const [settings, setSettings] = useState<VisualizerSettings>(DEFAULT_SETTINGS);

  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [exportStatus, setExportStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const patch = useCallback(
    <K extends keyof VisualizerSettings>(key: K, value: VisualizerSettings[K]) =>
      setSettings((prev) => ({ ...prev, [key]: value })),
    [],
  );

  // Cria o elemento <audio> uma única vez. Streaming nativo: não decodifica o arquivo todo,
  // então áudios de 1h+ funcionam sem estourar memória.
  useEffect(() => {
    const el = new Audio();
    el.preload = 'metadata';
    el.addEventListener('timeupdate', () => setTime(el.currentTime));
    el.addEventListener('loadedmetadata', () => setDuration(el.duration));
    el.addEventListener('play', () => setPlaying(true));
    el.addEventListener('pause', () => setPlaying(false));
    el.addEventListener('ended', () => setPlaying(false));
    audioRef.current = el;
    setAudioEl(el);
    return () => {
      el.pause();
      ctxRef.current?.close();
    };
  }, []);

  const ensureAnalyser = useCallback(() => {
    const el = audioRef.current;
    if (!el || ctxRef.current) return;
    const ctx = new AudioContext();
    const node = ctx.createAnalyser();
    node.fftSize = 2048;
    node.smoothingTimeConstant = 0.78;
    const src = ctx.createMediaElementSource(el);
    src.connect(node);
    node.connect(ctx.destination);
    ctxRef.current = ctx;
    sourceRef.current = src;
    setAnalyser(node);
  }, []);

  const onPickAudio = (file: File | undefined) => {
    const el = audioRef.current;
    if (!file || !el) return;
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    const url = URL.createObjectURL(file);
    const diskPath =
      window.electronAPI?.getPathForFile(file) || (file as unknown as { path?: string }).path || '';
    setAudioUrl(url);
    setAudioName(file.name);
    setAudioPath(diskPath);
    setTime(0);
    setExportStatus(null);
    el.src = url;
    el.load();
  };

  const onPickImage = (file: File | undefined) => {
    if (!file) return;
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setImage(img);
      setImageName(file.name);
      setImageUrl(url);
    };
    img.src = url;
  };

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el || !audioUrl) return;
    ensureAnalyser();
    await ctxRef.current?.resume();
    if (el.paused) await el.play();
    else el.pause();
  };

  const seek = (value: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = value;
    setTime(value);
  };

  const startExport = async () => {
    if (!audioPath || exporting) return;
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setExporting(true);
    setExportStatus(null);
    setProgress({
      phase: 'preparing',
      frame: 0,
      totalFrames: Math.max(1, Math.round(duration * 30)),
      percent: 0,
      elapsedSec: 0,
      etaSec: null,
    });

    try {
      const res = await exportAudiogramMp4({
        audioPath,
        audioName,
        fallbackDurationSec: duration || 1,
        image,
        aspect,
        fit,
        settings,
        fps: 30,
        signal: controller.signal,
        onProgress: setProgress,
      });

      if (res.canceled) {
        setExportStatus({ kind: 'err', text: 'Exportação cancelada.' });
      } else if (res.outputPath) {
        setExportStatus({ kind: 'ok', text: `Salvo em: ${res.outputPath}` });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setExportStatus({ kind: 'err', text: `Erro na exportação: ${msg}` });
    } finally {
      abortRef.current = null;
      setExporting(false);
      setProgress(null);
    }
  };

  const cancelExport = () => {
    abortRef.current?.abort();
  };

  const { width, height } = ASPECTS[aspect];
  const canExport = Boolean(audioPath) && !exporting;

  return (
    <div className="app">
      <aside className="panel">
        <h1>Audiogram</h1>

        <section>
          <h2>1 · Áudio</h2>
          <label className={`file-btn ${exporting ? 'disabled' : ''}`}>
            {audioName || 'Escolher áudio…'}
            <input
              type="file"
              accept="audio/*"
              disabled={exporting}
              onChange={(e) => onPickAudio(e.target.files?.[0])}
              hidden
            />
          </label>
          {duration > 0 && <p className="hint">Duração do vídeo: {formatTime(duration)}</p>}
        </section>

        <section>
          <h2>2 · Imagem</h2>
          <label className={`file-btn ${exporting ? 'disabled' : ''}`}>
            {imageName || 'Escolher imagem…'}
            <input
              type="file"
              accept="image/*"
              disabled={exporting}
              onChange={(e) => onPickImage(e.target.files?.[0])}
              hidden
            />
          </label>
          <div className="row">
            <span>Ajuste</span>
            <select value={fit} disabled={exporting} onChange={(e) => setFit(e.target.value as ImageFit)}>
              <option value="cover">Preencher (cover)</option>
              <option value="contain">Conter (contain)</option>
              <option value="blur">Desfoque + conter (blur)</option>
            </select>
          </div>
        </section>

        <section>
          <h2>3 · Animação</h2>
          <div className="row">
            <span>Formato</span>
            <select value={aspect} disabled={exporting} onChange={(e) => setAspect(e.target.value as AspectKey)}>
              {Object.entries(ASPECTS).map(([key, v]) => (
                <option key={key} value={key}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
          <div className="row">
            <span>Estilo</span>
            <select
              value={settings.style}
              disabled={exporting}
              onChange={(e) => patch('style', e.target.value as VisualizerStyle)}
            >
              <option value="bars">Barras</option>
              <option value="wave">Onda</option>
            </select>
          </div>
          <div className="row">
            <span>Cor</span>
            <input
              type="color"
              value={settings.color}
              disabled={exporting}
              onChange={(e) => patch('color', e.target.value)}
            />
          </div>
          <Slider
            label={settings.style === 'wave' ? 'Pontos' : 'Barras'}
            min={16}
            max={96}
            step={1}
            disabled={exporting}
            value={settings.barCount}
            onChange={(v) => patch('barCount', v)}
          />
          <Slider
            label="Sensibilidade"
            min={0.5}
            max={3}
            step={0.1}
            disabled={exporting}
            value={settings.sensitivity}
            onChange={(v) => patch('sensitivity', v)}
          />
          <Slider
            label="Posição vertical"
            min={0.1}
            max={0.9}
            step={0.01}
            disabled={exporting}
            value={settings.positionY}
            onChange={(v) => patch('positionY', v)}
          />
          <Slider
            label="Largura"
            min={0.2}
            max={1}
            step={0.01}
            disabled={exporting}
            value={settings.widthRatio}
            onChange={(v) => patch('widthRatio', v)}
          />
          <Slider
            label="Altura"
            min={0.1}
            max={0.8}
            step={0.01}
            disabled={exporting}
            value={settings.heightRatio}
            onChange={(v) => patch('heightRatio', v)}
          />
          <Slider
            label="Espessura"
            min={0.2}
            max={1}
            step={0.05}
            disabled={exporting}
            value={settings.barFill}
            onChange={(v) => patch('barFill', v)}
          />
          <label className="row check">
            <span>Espelhado</span>
            <input
              type="checkbox"
              disabled={exporting}
              checked={settings.mirrored}
              onChange={(e) => patch('mirrored', e.target.checked)}
            />
          </label>
        </section>

        {!exporting ? (
          <button
            className="export-btn"
            disabled={!canExport}
            onClick={startExport}
            title={!audioPath ? 'Escolha um arquivo de áudio para exportar' : 'Exportar vídeo MP4 (H.264 + AAC)'}
          >
            Exportar MP4
          </button>
        ) : (
          <div className="export-progress">
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${progress?.percent ?? 0}%` }} />
            </div>
            <p className="hint">
              {progress?.phase === 'preparing' && 'Preparando FFmpeg…'}
              {progress?.phase === 'rendering' &&
                `${Math.round(progress.percent)}% · Quadro ${progress.frame}/${progress.totalFrames}`}
              {progress?.phase === 'finalizing' && 'Finalizando arquivo MP4…'}
            </p>
            {progress && (
              <p className="hint">
                Decorrido: {formatTime(progress.elapsedSec)}
                {progress.etaSec !== null ? ` · Restante: ~${formatTime(progress.etaSec)}` : ''}
              </p>
            )}
            <button className="cancel-btn" onClick={cancelExport}>
              Cancelar exportação
            </button>
          </div>
        )}

        {exportStatus && (
          <p className={`export-status ${exportStatus.kind}`}>{exportStatus.text}</p>
        )}
      </aside>

      <main className="stage">
        <div className="canvas-wrap">
          <Preview audioEl={audioEl} analyser={analyser} image={image} aspect={aspect} fit={fit} settings={settings} />
        </div>
        <p className="hint">
          Quadro de saída: {width}×{height} · 30 fps
        </p>

        <div className="transport">
          <button onClick={togglePlay} disabled={!audioUrl || exporting}>
            {playing ? 'Pausar' : 'Tocar'}
          </button>
          <span className="time">{formatTime(time)}</span>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={time}
            onChange={(e) => seek(Number(e.target.value))}
            disabled={!audioUrl || exporting}
          />
          <span className="time">{formatTime(duration)}</span>
        </div>
      </main>
    </div>
  );
}

function Slider(props: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  disabled?: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <label className="row">
      <span>{props.label}</span>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        disabled={props.disabled}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
    </label>
  );
}
