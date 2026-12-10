import { useCallback, useEffect, useRef, useState } from 'react';
import Preview from './Preview';
import { exportAudiogramMp4 } from './render/exportVideo';
import { deleteCustomPreset, loadSavedPresets, saveCustomPreset } from './store/presets';
import {
  ASPECTS,
  DEFAULT_PROGRESS_BAR,
  DEFAULT_SETTINGS,
  DEFAULT_TEXT_SETTINGS,
  type AspectKey,
  type AudiogramPreset,
  type ExportProgress,
  type ImageFit,
  type ProgressBarSettings,
  type TextOverlaySettings,
  type TrimRange,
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

function parseTimeInput(raw: string): number | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const parts = cleaned.split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

export default function App() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const trimRef = useRef<TrimRange>({ startSec: 0, endSec: null });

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
  const [text, setText] = useState<TextOverlaySettings>(DEFAULT_TEXT_SETTINGS);
  const [progressBar, setProgressBar] = useState<ProgressBarSettings>(DEFAULT_PROGRESS_BAR);
  const [trim, setTrim] = useState<TrimRange>({ startSec: 0, endSec: null });
  const [startInput, setStartInput] = useState('0:00');
  const [endInput, setEndInput] = useState('');

  const [presets, setPresets] = useState<AudiogramPreset[]>(() => loadSavedPresets());
  const [selectedPresetId, setSelectedPresetId] = useState<string>(presets[0]?.id ?? '');
  const [newPresetName, setNewPresetName] = useState('');

  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [exportStatus, setExportStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  trimRef.current = trim;

  const patch = useCallback(
    <K extends keyof VisualizerSettings>(key: K, value: VisualizerSettings[K]) =>
      setSettings((prev) => ({ ...prev, [key]: value })),
    [],
  );

  const patchText = useCallback(
    <K extends keyof TextOverlaySettings>(key: K, value: TextOverlaySettings[K]) =>
      setText((prev) => ({ ...prev, [key]: value })),
    [],
  );

  const patchBar = useCallback(
    <K extends keyof ProgressBarSettings>(key: K, value: ProgressBarSettings[K]) =>
      setProgressBar((prev) => ({ ...prev, [key]: value })),
    [],
  );

  // Cria o elemento <audio> uma única vez. Streaming nativo: não decodifica o arquivo todo,
  // então áudios de 1h+ funcionam sem estourar memória.
  useEffect(() => {
    const el = new Audio();
    el.preload = 'metadata';
    el.addEventListener('timeupdate', () => {
      const end = trimRef.current.endSec;
      if (end !== null && el.currentTime >= end && !el.paused) {
        el.pause();
        el.currentTime = end;
      }
      setTime(el.currentTime);
    });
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
    setTrim({ startSec: 0, endSec: null });
    setStartInput('0:00');
    setEndInput('');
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
    if (el.paused) {
      const end = trim.endSec;
      if (el.currentTime < trim.startSec || (end !== null && el.currentTime >= end)) {
        el.currentTime = trim.startSec;
        setTime(trim.startSec);
      }
      await el.play();
    } else {
      el.pause();
    }
  };

  const seek = (value: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = value;
    setTime(value);
  };

  const applyTrimStart = (raw: string) => {
    setStartInput(raw);
    const parsed = parseTimeInput(raw);
    if (parsed === null) return;
    const clamped = Math.max(0, Math.min(duration > 0 ? Math.max(0, duration - 0.5) : parsed, parsed));
    setTrim((prev) => ({
      startSec: clamped,
      endSec: prev.endSec !== null && prev.endSec <= clamped ? null : prev.endSec,
    }));
  };

  const applyTrimEnd = (raw: string) => {
    setEndInput(raw);
    if (!raw.trim()) {
      setTrim((prev) => ({ ...prev, endSec: null }));
      return;
    }
    const parsed = parseTimeInput(raw);
    if (parsed === null) return;
    const maxD = duration > 0 ? duration : parsed;
    const clamped = Math.min(maxD, Math.max(trim.startSec + 0.5, parsed));
    setTrim((prev) => ({ ...prev, endSec: clamped }));
  };

  const markStartFromPlayhead = () => {
    const t = Math.floor(time);
    setStartInput(formatTime(t));
    setTrim((prev) => ({
      startSec: t,
      endSec: prev.endSec !== null && prev.endSec <= t ? null : prev.endSec,
    }));
  };

  const markEndFromPlayhead = () => {
    const t = Math.max(trim.startSec + 1, Math.ceil(time));
    const capped = duration > 0 ? Math.min(duration, t) : t;
    setEndInput(formatTime(capped));
    setTrim((prev) => ({ ...prev, endSec: capped }));
  };

  const clearTrim = () => {
    setTrim({ startSec: 0, endSec: null });
    setStartInput('0:00');
    setEndInput('');
  };

  const applyPreset = (id: string) => {
    setSelectedPresetId(id);
    const found = presets.find((p) => p.id === id);
    if (!found) return;
    setAspect(found.aspect);
    setFit(found.fit);
    setSettings({ ...found.settings });
    setText((prev) => ({
      ...found.text,
      title: prev.title,
      subtitle: prev.subtitle,
    }));
    setProgressBar({ ...found.progressBar });
  };

  const onSavePreset = () => {
    const name = newPresetName.trim();
    if (!name) return;
    const { presets: next, created } = saveCustomPreset({
      name,
      aspect,
      fit,
      settings,
      text: { ...text, title: '', subtitle: '' },
      progressBar,
    });
    setPresets(next);
    setSelectedPresetId(created.id);
    setNewPresetName('');
  };

  const onDeletePreset = () => {
    const selected = presets.find((p) => p.id === selectedPresetId);
    if (!selected || selected.builtIn) return;
    const next = deleteCustomPreset(selected.id);
    setPresets(next);
    setSelectedPresetId(next[0]?.id ?? '');
  };

  const startExport = async () => {
    if (!audioPath || exporting) return;
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }

    const clipDur = Math.max(0.1, (trim.endSec ?? duration) - trim.startSec);
    const controller = new AbortController();
    abortRef.current = controller;
    setExporting(true);
    setExportStatus(null);
    setProgress({
      phase: 'preparing',
      frame: 0,
      totalFrames: Math.max(1, Math.round(clipDur * 30)),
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
        text,
        progressBar,
        trim,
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
  const effectiveEnd = trim.endSec ?? duration;
  const clipDuration = duration > 0 ? Math.max(0, effectiveEnd - trim.startSec) : 0;
  const selectedPreset = presets.find((p) => p.id === selectedPresetId);

  return (
    <div className="app">
      <aside className="panel">
        <h1>Audiogram</h1>

        <section>
          <h2>Presets</h2>
          <div className="row">
            <select value={selectedPresetId} disabled={exporting} onChange={(e) => applyPreset(e.target.value)}>
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            {selectedPreset && !selectedPreset.builtIn && (
              <button className="mini-btn danger" disabled={exporting} onClick={onDeletePreset} title="Excluir preset">
                ✕
              </button>
            )}
          </div>
          <div className="row">
            <input
              type="text"
              className="text-input"
              placeholder="Nome do novo preset…"
              value={newPresetName}
              disabled={exporting}
              onChange={(e) => setNewPresetName(e.target.value)}
            />
            <button className="mini-btn" disabled={exporting || !newPresetName.trim()} onClick={onSavePreset}>
              Salvar
            </button>
          </div>
        </section>

        <section>
          <h2>1 · Áudio & Corte</h2>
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
          {duration > 0 && (
            <>
              <p className="hint">
                Total: {formatTime(duration)} · Vídeo: {formatTime(clipDuration)}
              </p>
              <div className="trim-grid">
                <label>
                  <span>Início</span>
                  <div className="trim-input-wrap">
                    <input
                      type="text"
                      className="text-input"
                      value={startInput}
                      disabled={exporting}
                      onChange={(e) => applyTrimStart(e.target.value)}
                      placeholder="0:00"
                    />
                    <button
                      type="button"
                      className="mini-btn"
                      disabled={exporting}
                      onClick={markStartFromPlayhead}
                      title="Usar tempo atual do player"
                    >
                      Atual
                    </button>
                  </div>
                </label>
                <label>
                  <span>Fim</span>
                  <div className="trim-input-wrap">
                    <input
                      type="text"
                      className="text-input"
                      value={endInput}
                      disabled={exporting}
                      onChange={(e) => applyTrimEnd(e.target.value)}
                      placeholder={formatTime(duration)}
                    />
                    <button
                      type="button"
                      className="mini-btn"
                      disabled={exporting}
                      onClick={markEndFromPlayhead}
                      title="Usar tempo atual do player"
                    >
                      Atual
                    </button>
                  </div>
                </label>
              </div>
              {(trim.startSec > 0 || trim.endSec !== null) && (
                <button type="button" className="link-btn" disabled={exporting} onClick={clearTrim}>
                  Limpar corte (usar áudio completo)
                </button>
              )}
            </>
          )}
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
          <h2>3 · Texto & Progresso</h2>
          <input
            type="text"
            className="text-input full"
            placeholder="Título do episódio (opcional)"
            value={text.title}
            disabled={exporting}
            onChange={(e) => patchText('title', e.target.value)}
          />
          <input
            type="text"
            className="text-input full mt-8"
            placeholder="Subtítulo / Podcast (opcional)"
            value={text.subtitle}
            disabled={exporting}
            onChange={(e) => patchText('subtitle', e.target.value)}
          />
          {(text.title || text.subtitle) && (
            <>
              <div className="row">
                <span>Cor do texto</span>
                <input
                  type="color"
                  value={text.color}
                  disabled={exporting}
                  onChange={(e) => patchText('color', e.target.value)}
                />
              </div>
              <div className="row">
                <span>Alinhamento</span>
                <select
                  value={text.align}
                  disabled={exporting}
                  onChange={(e) => patchText('align', e.target.value as TextOverlaySettings['align'])}
                >
                  <option value="left">Esquerda</option>
                  <option value="center">Centro</option>
                  <option value="right">Direita</option>
                </select>
              </div>
              <Slider
                label="Posição Y"
                min={0.08}
                max={0.92}
                step={0.01}
                disabled={exporting}
                value={text.positionY}
                onChange={(v) => patchText('positionY', v)}
              />
              <Slider
                label="Tamanho"
                min={0.6}
                max={2}
                step={0.05}
                disabled={exporting}
                value={text.fontScale}
                onChange={(v) => patchText('fontScale', v)}
              />
              <label className="row check">
                <span>Sombra no texto</span>
                <input
                  type="checkbox"
                  disabled={exporting}
                  checked={text.shadow}
                  onChange={(e) => patchText('shadow', e.target.checked)}
                />
              </label>
            </>
          )}

          <label className="row check">
            <span>Barra de progresso</span>
            <input
              type="checkbox"
              disabled={exporting}
              checked={progressBar.enabled}
              onChange={(e) => patchBar('enabled', e.target.checked)}
            />
          </label>
          {progressBar.enabled && (
            <>
              <div className="row">
                <span>Cor da barra</span>
                <input
                  type="color"
                  value={progressBar.color}
                  disabled={exporting}
                  onChange={(e) => patchBar('color', e.target.value)}
                />
              </div>
              <Slider
                label="Posição Y"
                min={0.02}
                max={0.98}
                step={0.01}
                disabled={exporting}
                value={progressBar.positionY}
                onChange={(v) => patchBar('positionY', v)}
              />
              <Slider
                label="Largura"
                min={0.3}
                max={1}
                step={0.02}
                disabled={exporting}
                value={progressBar.widthRatio}
                onChange={(v) => patchBar('widthRatio', v)}
              />
              <Slider
                label="Espessura"
                min={4}
                max={24}
                step={1}
                disabled={exporting}
                value={progressBar.thickness}
                onChange={(v) => patchBar('thickness', v)}
              />
            </>
          )}
        </section>

        <section>
          <h2>4 · Animação</h2>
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
              <option value="circle">Círculo</option>
              <option value="line">Linha</option>
              <option value="dots">Pontos</option>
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
            label={settings.style === 'wave' || settings.style === 'line' ? 'Pontos' : 'Barras'}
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

        {exportStatus && <p className={`export-status ${exportStatus.kind}`}>{exportStatus.text}</p>}
      </aside>

      <main className="stage">
        <div className="canvas-wrap">
          <Preview
            audioEl={audioEl}
            analyser={analyser}
            image={image}
            aspect={aspect}
            fit={fit}
            settings={settings}
            text={text}
            progressBar={progressBar}
            trim={trim}
            duration={duration}
            hasAudio={Boolean(audioUrl)}
          />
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
