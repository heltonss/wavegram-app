import { useCallback, useEffect, useRef, useState } from 'react';
import Preview from './Preview';
import wavegramLogoUrl from './assets/logo.svg';
import { exportWaveGramMp4 } from './render/exportVideo';
import { useTranslation, type Locale } from './i18n';
import { ERROR_KEY_BY_CODE, makeCodedError, parseCodedError } from './i18n/errors';
import type { MessageKey } from './i18n/locales/en';
import { deleteCustomPreset, loadSavedPresets, saveCustomPreset } from './store/presets';
import {
  ASPECTS,
  DEFAULT_PROGRESS_BAR,
  DEFAULT_SETTINGS,
  DEFAULT_SUBTITLES,
  DEFAULT_TEXT_SETTINGS,
  DEFAULT_WATERMARK,
  type AspectKey,
  type WaveGramPreset,
  type BatchQueueItem,
  type EncoderOption,
  type ExportProgress,
  type ImageFit,
  type ProgressBarSettings,
  type SubtitleCue,
  type SubtitleSettings,
  type TextOverlaySettings,
  type TrimRange,
  type VisualizerSettings,
  type VisualizerStyle,
  type WatermarkPosition,
  type WatermarkSettings,
} from './types';

type StatusMessage = {
  kind: 'ok' | 'err';
  key: MessageKey;
  params?: Record<string, string | number>;
  detail?: string;
};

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

function bytesToImage(bytes: Uint8Array): Promise<{ img: HTMLImageElement; url: string }> {
  return new Promise((resolve, reject) => {
    const ab = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(ab).set(bytes);
    const blob = new Blob([ab]);
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(makeCodedError('imageLoadFailed'));
    };
    img.src = url;
  });
}

export default function App() {
  const { locale, setLocale, t } = useTranslation();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const batchAbortRef = useRef<boolean>(false);
  const trimRef = useRef<TrimRange>({ startSec: 0, endSec: null });

  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);
  const [audioName, setAudioName] = useState('');
  const [audioPath, setAudioPath] = useState('');
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [imageName, setImageName] = useState('');
  const [imagePath, setImagePath] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [logoName, setLogoName] = useState('');
  const [logoPath, setLogoPath] = useState('');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);

  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const [aspect, setAspect] = useState<AspectKey>('16:9');
  const [fit, setFit] = useState<ImageFit>('cover');
  const [settings, setSettings] = useState<VisualizerSettings>(DEFAULT_SETTINGS);
  const [text, setText] = useState<TextOverlaySettings>(DEFAULT_TEXT_SETTINGS);
  const [progressBar, setProgressBar] = useState<ProgressBarSettings>(DEFAULT_PROGRESS_BAR);
  const [watermark, setWatermark] = useState<WatermarkSettings>(DEFAULT_WATERMARK);
  const [subtitles, setSubtitles] = useState<SubtitleSettings>(DEFAULT_SUBTITLES);
  const [cues, setCues] = useState<SubtitleCue[]>([]);
  const [trim, setTrim] = useState<TrimRange>({ startSec: 0, endSec: null });
  const [startInput, setStartInput] = useState('0:00');
  const [endInput, setEndInput] = useState('');

  // Whisper / legendas automáticas
  const [showWhisper, setShowWhisper] = useState(false);
  const [whisperMode, setWhisperMode] = useState<'api' | 'local'>('api');
  const [whisperApiUrl, setWhisperApiUrl] = useState('https://api.openai.com/v1/audio/transcriptions');
  const [whisperApiKey, setWhisperApiKey] = useState('');
  const [whisperModel, setWhisperModel] = useState('whisper-1');
  const [whisperBin, setWhisperBin] = useState('whisper');
  const [whisperLang, setWhisperLang] = useState(() => (locale === 'pt-BR' ? 'pt' : 'en'));
  const [transcribing, setTranscribing] = useState(false);

  // Encoders GPU / CPU
  const [encoders, setEncoders] = useState<EncoderOption[]>([
    { id: 'libx264', label: 'CPU (libx264)', hardware: false },
  ]);
  const [encoder, setEncoder] = useState('auto');

  // Projetos
  const [projectFilePath, setProjectFilePath] = useState<string | null>(null);

  // Presets
  const [presets, setPresets] = useState<WaveGramPreset[]>(() => loadSavedPresets());
  const [selectedPresetId, setSelectedPresetId] = useState<string>(presets[0]?.id ?? '');
  const [newPresetName, setNewPresetName] = useState('');

  // Exportação simples & Fila em lote
  const [exporting, setExporting] = useState(false);
  const [runningBatch, setRunningBatch] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [exportStatus, setExportStatus] = useState<StatusMessage | null>(null);
  const [queue, setQueue] = useState<BatchQueueItem[]>([]);

  trimRef.current = trim;

  const busy = exporting || runningBatch || transcribing;

  const statusFromError = (fallbackKey: MessageKey, err: unknown): StatusMessage => {
    const coded = parseCodedError(err);
    if (coded) {
      const key = ERROR_KEY_BY_CODE[coded.code];
      if (key) {
        return {
          kind: 'err',
          key,
          params: { detail: coded.detail ?? '', name: coded.detail ?? '' },
          detail: coded.detail,
        };
      }
    }
    return {
      kind: 'err',
      key: fallbackKey,
      detail: err instanceof Error ? err.message : String(err),
    };
  };

  const renderStatus = (status: StatusMessage): string => {
    const base = t(status.key, status.params);
    return status.detail && !base.includes(status.detail) ? `${base}: ${status.detail}` : base;
  };

  const queueErrorText = (item: BatchQueueItem): string => {
    const codedKey = item.errorCode ? ERROR_KEY_BY_CODE[item.errorCode] : undefined;
    if (codedKey) {
      const base = t(codedKey, { detail: item.errorDetail ?? '', name: item.errorDetail ?? '' });
      return item.errorDetail && !base.includes(item.errorDetail)
        ? `${base}: ${item.errorDetail}`
        : base;
    }
    return item.error || t('errors.generic');
  };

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

  const patchWatermark = useCallback(
    <K extends keyof WatermarkSettings>(key: K, value: WatermarkSettings[K]) =>
      setWatermark((prev) => ({ ...prev, [key]: value })),
    [],
  );

  const patchSub = useCallback(
    <K extends keyof SubtitleSettings>(key: K, value: SubtitleSettings[K]) =>
      setSubtitles((prev) => ({ ...prev, [key]: value })),
    [],
  );

  useEffect(() => {
    window.electronAPI?.getEncoders().then((list) => {
      if (list && list.length > 0) setEncoders(list);
    }).catch(() => {});
  }, []);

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

  const getFilePath = (file: File): string =>
    window.electronAPI?.getPathForFile(file) || (file as unknown as { path?: string }).path || '';

  const onPickAudio = (file: File | undefined) => {
    const el = audioRef.current;
    if (!file || !el) return;
    if (audioUrl && audioUrl.startsWith('blob:')) URL.revokeObjectURL(audioUrl);
    const url = URL.createObjectURL(file);
    setAudioUrl(url);
    setAudioName(file.name);
    setAudioPath(getFilePath(file));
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
      setImagePath(getFilePath(file));
      setImageUrl(url);
    };
    img.src = url;
  };

  const onPickLogo = (file: File | undefined) => {
    if (!file) return;
    if (logoUrl) URL.revokeObjectURL(logoUrl);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setLogo(img);
      setLogoName(file.name);
      setLogoPath(getFilePath(file));
      setLogoUrl(url);
    };
    img.src = url;
  };

  const clearLogo = () => {
    if (logoUrl) URL.revokeObjectURL(logoUrl);
    setLogo(null);
    setLogoName('');
    setLogoPath('');
    setLogoUrl(null);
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

  // Salvar / abrir projeto (.wavegram.json)
  const onSaveProject = async (saveAs = false) => {
    const api = window.electronAPI;
    if (!api) return;
    try {
      const savedPath = await api.saveProject({
        locale,
        filePath: saveAs ? null : projectFilePath,
        data: {
          version: 1,
          audioPath,
          audioName,
          imagePath,
          imageName,
          logoPath,
          logoName,
          aspect,
          fit,
          settings,
          text,
          progressBar,
          watermark,
          subtitles,
          cues,
          trim,
          encoder,
        },
      });
      if (savedPath) {
        setProjectFilePath(savedPath);
        setExportStatus({ kind: 'ok', key: 'status.projectSaved', params: { path: savedPath } });
      }
    } catch (err) {
      setExportStatus(statusFromError('status.projectSaveError', err));
    }
  };

  const onOpenProject = async () => {
    const api = window.electronAPI;
    if (!api) return;
    try {
      const opened = await api.openProject(locale);
      if (!opened) return;
      const { filePath, project, audioExists, imageBytes, logoBytes } = opened;

      setProjectFilePath(filePath);
      setAspect(project.aspect ?? '16:9');
      setFit(project.fit ?? 'cover');
      setSettings(project.settings ?? DEFAULT_SETTINGS);
      setText(project.text ?? DEFAULT_TEXT_SETTINGS);
      setProgressBar(project.progressBar ?? DEFAULT_PROGRESS_BAR);
      setWatermark(project.watermark ?? DEFAULT_WATERMARK);
      setSubtitles(project.subtitles ?? DEFAULT_SUBTITLES);
      setCues(Array.isArray(project.cues) ? project.cues : []);
      const loadedTrim = project.trim ?? { startSec: 0, endSec: null };
      setTrim(loadedTrim);
      setStartInput(formatTime(loadedTrim.startSec));
      setEndInput(loadedTrim.endSec !== null ? formatTime(loadedTrim.endSec) : '');
      setEncoder(project.encoder ?? 'auto');

      if (imageUrl) URL.revokeObjectURL(imageUrl);
      if (imageBytes) {
        const loaded = await bytesToImage(imageBytes);
        setImage(loaded.img);
        setImageUrl(loaded.url);
        setImageName(project.imageName || (locale === 'pt-BR' ? 'imagem' : 'image'));
        setImagePath(project.imagePath || '');
      } else {
        setImage(null);
        setImageUrl(null);
        setImageName('');
        setImagePath('');
      }

      if (logoUrl) URL.revokeObjectURL(logoUrl);
      if (logoBytes) {
        const loadedLogo = await bytesToImage(logoBytes);
        setLogo(loadedLogo.img);
        setLogoUrl(loadedLogo.url);
        setLogoName(project.logoName || 'logo');
        setLogoPath(project.logoPath || '');
      } else {
        setLogo(null);
        setLogoUrl(null);
        setLogoName('');
        setLogoPath('');
      }

      const el = audioRef.current;
      if (audioUrl && audioUrl.startsWith('blob:')) URL.revokeObjectURL(audioUrl);
      if (el && audioExists && project.audioPath) {
        const mediaUrl = `wavegram-media://local?path=${encodeURIComponent(project.audioPath)}`;
        setAudioUrl(mediaUrl);
        setAudioPath(project.audioPath);
        setAudioName(project.audioName || (locale === 'pt-BR' ? 'áudio' : 'audio'));
        setTime(0);
        el.src = mediaUrl;
        el.load();
        setExportStatus({ kind: 'ok', key: 'status.projectOpened', params: { path: filePath } });
      } else {
        setAudioUrl(null);
        setAudioPath('');
        setAudioName('');
        setDuration(0);
        setExportStatus(
          project.audioPath
            ? { kind: 'err', key: 'status.projectOpenedAudioMissing', params: { path: project.audioPath } }
            : { kind: 'ok', key: 'status.projectOpened', params: { path: filePath } },
        );
      }
    } catch (err) {
      setExportStatus(statusFromError('status.projectOpenError', err));
    }
  };

  // Legendas (.srt / Whisper)
  const onImportSrt = async () => {
    const api = window.electronAPI;
    if (!api) return;
    try {
      const imported = await api.importSrt(locale);
      if (!imported) return;
      setCues(imported);
      patchSub('enabled', true);
      setExportStatus({
        kind: 'ok',
        key: imported.length === 1 ? 'status.subtitlesImportedOne' : 'status.subtitlesImportedOther',
        params: { count: imported.length },
      });
    } catch (err) {
      setExportStatus(statusFromError('status.srtImportError', err));
    }
  };

  const onTranscribeWhisper = async () => {
    const api = window.electronAPI;
    if (!api || !audioPath) return;
    setTranscribing(true);
    setExportStatus(null);
    try {
      const generated =
        whisperMode === 'api'
          ? await api.transcribeApi({
              audioPath,
              startSec: trim.startSec,
              endSec: trim.endSec,
              apiUrl: whisperApiUrl,
              apiKey: whisperApiKey,
              model: whisperModel,
              language: whisperLang,
            })
          : await api.transcribeLocal({
              audioPath,
              startSec: trim.startSec,
              endSec: trim.endSec,
              binaryPath: whisperBin,
              model: whisperModel === 'whisper-1' ? 'base' : whisperModel,
              language: whisperLang,
            });
      setCues(generated);
      patchSub('enabled', true);
      setShowWhisper(false);
      setExportStatus({
        kind: 'ok',
        key: generated.length === 1 ? 'status.whisperSuccessOne' : 'status.whisperSuccessOther',
        params: { count: generated.length },
      });
    } catch (err) {
      setExportStatus(statusFromError('status.transcriptionError', err));
    } finally {
      setTranscribing(false);
    }
  };

  // Exportação simples
  const startExport = async () => {
    if (!audioPath || busy) return;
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
      const res = await exportWaveGramMp4({
        audioPath,
        audioName,
        fallbackDurationSec: duration || 1,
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
        encoder,
        locale,
        fps: 30,
        signal: controller.signal,
        onProgress: setProgress,
      });

      if (res.canceled) {
        setExportStatus({ kind: 'err', key: 'status.exportCanceled' });
      } else if (res.outputPath) {
        setExportStatus({ kind: 'ok', key: 'status.exportedTo', params: { path: res.outputPath } });
      }
    } catch (err) {
      setExportStatus(statusFromError('status.exportError', err));
    } finally {
      abortRef.current = null;
      setExporting(false);
      setProgress(null);
    }
  };

  const cancelExport = () => {
    batchAbortRef.current = true;
    abortRef.current?.abort();
  };

  // Fila de exportação em lote
  const addToQueue = async () => {
    const api = window.electronAPI;
    if (!api || !audioPath) return;
    const baseName = audioName.replace(/\.[^.]+$/, '') || 'wavegram';
    const outPath = await api.chooseSavePath(`${baseName}-${aspect.replace(':', 'x')}.mp4`, locale);
    if (!outPath) return;

    const item: BatchQueueItem = {
      id: `job-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: text.title.trim() || audioName,
      audioPath,
      audioName,
      durationSec: duration || 1,
      image,
      logo,
      aspect,
      fit,
      settings: { ...settings },
      text: { ...text },
      progressBar: { ...progressBar },
      watermark: { ...watermark },
      subtitles: { ...subtitles },
      cues: [...cues],
      trim: { ...trim },
      encoder,
      outputPath: outPath,
      status: 'pending',
    };
    setQueue((prev) => [...prev, item]);
  };

  const runBatchQueue = async () => {
    if (busy) return;
    const pending = queue.filter((j) => j.status === 'pending');
    if (pending.length === 0) return;

    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }

    batchAbortRef.current = false;
    setRunningBatch(true);
    setExportStatus(null);

    try {
      for (const item of pending) {
        if (batchAbortRef.current) break;

        const controller = new AbortController();
        abortRef.current = controller;

        setQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: 'running', percent: 0 } : q)),
        );

        try {
          const res = await exportWaveGramMp4({
            audioPath: item.audioPath,
            audioName: item.audioName,
            fallbackDurationSec: item.durationSec,
            image: item.image,
            logo: item.logo,
            aspect: item.aspect,
            fit: item.fit,
            settings: item.settings,
            text: item.text,
            progressBar: item.progressBar,
            watermark: item.watermark,
            subtitles: item.subtitles,
            cues: item.cues,
            trim: item.trim,
            encoder: item.encoder,
            locale,
            explicitOutputPath: item.outputPath,
            fps: 30,
            signal: controller.signal,
            onProgress: (p) => {
              setProgress(p);
              setQueue((prev) =>
                prev.map((q) => (q.id === item.id ? { ...q, percent: Math.round(p.percent) } : q)),
              );
            },
          });

          setQueue((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? { ...q, status: res.canceled ? 'canceled' : 'done', percent: res.canceled ? q.percent : 100 }
                : q,
            ),
          );
        } catch (err) {
          const coded = parseCodedError(err);
          const msg = err instanceof Error ? err.message : String(err);
          setQueue((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? { ...q, status: 'error', error: msg, errorCode: coded?.code, errorDetail: coded?.detail }
                : q,
            ),
          );
        }
      }

      setExportStatus({
        kind: batchAbortRef.current ? 'err' : 'ok',
        key: batchAbortRef.current ? 'status.batchCanceled' : 'status.batchDone',
      });
    } finally {
      abortRef.current = null;
      setRunningBatch(false);
      setProgress(null);
    }
  };

  const { width, height } = ASPECTS[aspect];
  const canExport = Boolean(audioPath) && !busy;
  const effectiveEnd = trim.endSec ?? duration;
  const clipDuration = duration > 0 ? Math.max(0, effectiveEnd - trim.startSec) : 0;
  const selectedPreset = presets.find((p) => p.id === selectedPresetId);
  const pendingCount = queue.filter((q) => q.status === 'pending').length;

  return (
    <div className="app">
      <aside className="panel">
        <div className="panel-header">
          <div className="brand">
            <img className="brand-logo" src={wavegramLogoUrl} alt="" />
            <h1>WaveGram</h1>
          </div>
          <div className="proj-actions">
            <button className="mini-btn" disabled={busy} onClick={onOpenProject}>
              {t('common.open')}
            </button>
            <button className="mini-btn" disabled={busy} onClick={() => onSaveProject(false)}>
              {t('common.save')}
            </button>
          </div>
        </div>
        <div className="lang-row">
          <label htmlFor="ui-locale">Language</label>
          <select
            id="ui-locale"
            className="lang-select"
            value={locale}
            onChange={(e) => setLocale(e.target.value as Locale)}
          >
            <option value="en">English</option>
            <option value="pt-BR">Português (Brasil)</option>
          </select>
        </div>

        <section>
          <h2>{t('presets.title')}</h2>
          <div className="row">
            <select value={selectedPresetId} disabled={busy} onChange={(e) => applyPreset(e.target.value)}>
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nameKey ? t(p.nameKey) : p.name}
                </option>
              ))}
            </select>
            {selectedPreset && !selectedPreset.builtIn && (
              <button className="mini-btn danger" disabled={busy} onClick={onDeletePreset} title={t('common.deletePreset')}>
                ✕
              </button>
            )}
          </div>
          <div className="row">
            <input
              type="text"
              className="text-input"
              placeholder={t('presets.newNamePlaceholder')}
              value={newPresetName}
              disabled={busy}
              onChange={(e) => setNewPresetName(e.target.value)}
            />
            <button className="mini-btn" disabled={busy || !newPresetName.trim()} onClick={onSavePreset}>
              {t('common.save')}
            </button>
          </div>
        </section>

        <section>
          <h2>{t('audio.section')}</h2>
          <label className={`file-btn ${busy ? 'disabled' : ''}`}>
            {audioName || t('audio.choose')}
            <input
              type="file"
              accept="audio/*"
              disabled={busy}
              onChange={(e) => onPickAudio(e.target.files?.[0])}
              hidden
            />
          </label>
          {duration > 0 && (
            <>
              <p className="hint">
                {t('audio.totalVideo', { total: formatTime(duration), video: formatTime(clipDuration) })}
              </p>
              <div className="trim-grid">
                <label>
                  <span>{t('audio.start')}</span>
                  <div className="trim-input-wrap">
                    <input
                      type="text"
                      className="text-input"
                      value={startInput}
                      disabled={busy}
                      onChange={(e) => applyTrimStart(e.target.value)}
                      placeholder="0:00"
                    />
                    <button
                      type="button"
                      className="mini-btn"
                      disabled={busy}
                      onClick={markStartFromPlayhead}
                      title={t('audio.useCurrentTime')}
                    >
                      {t('audio.current')}
                    </button>
                  </div>
                </label>
                <label>
                  <span>{t('audio.end')}</span>
                  <div className="trim-input-wrap">
                    <input
                      type="text"
                      className="text-input"
                      value={endInput}
                      disabled={busy}
                      onChange={(e) => applyTrimEnd(e.target.value)}
                      placeholder={formatTime(duration)}
                    />
                    <button
                      type="button"
                      className="mini-btn"
                      disabled={busy}
                      onClick={markEndFromPlayhead}
                      title={t('audio.useCurrentTime')}
                    >
                      {t('audio.current')}
                    </button>
                  </div>
                </label>
              </div>
              {(trim.startSec > 0 || trim.endSec !== null) && (
                <button type="button" className="link-btn" disabled={busy} onClick={clearTrim}>
                  {t('audio.clearTrim')}
                </button>
              )}
            </>
          )}
        </section>

        <section>
          <h2>{t('image.section')}</h2>
          <label className={`file-btn ${busy ? 'disabled' : ''}`}>
            {imageName || t('image.chooseBackground')}
            <input
              type="file"
              accept="image/*"
              disabled={busy}
              onChange={(e) => onPickImage(e.target.files?.[0])}
              hidden
            />
          </label>
          <div className="row">
            <span>{t('image.fit')}</span>
            <select value={fit} disabled={busy} onChange={(e) => setFit(e.target.value as ImageFit)}>
              <option value="cover">{t('image.fitCover')}</option>
              <option value="contain">{t('image.fitContain')}</option>
              <option value="blur">{t('image.fitBlur')}</option>
            </select>
          </div>

          <div className="row mt-10">
            <label className={`file-btn compact ${busy ? 'disabled' : ''}`}>
              {logoName || t('image.logoWatermark')}
              <input
                type="file"
                accept="image/*"
                disabled={busy}
                onChange={(e) => onPickLogo(e.target.files?.[0])}
                hidden
              />
            </label>
            {logo && (
              <button className="mini-btn danger" disabled={busy} onClick={clearLogo} title={t('common.removeLogo')}>
                ✕
              </button>
            )}
          </div>
          {logo && (
            <>
              <div className="row">
                <span>{t('image.logoPosition')}</span>
                <select
                  value={watermark.position}
                  disabled={busy}
                  onChange={(e) => patchWatermark('position', e.target.value as WatermarkPosition)}
                >
                  <option value="top-left">{t('image.posTopLeft')}</option>
                  <option value="top-right">{t('image.posTopRight')}</option>
                  <option value="bottom-left">{t('image.posBottomLeft')}</option>
                  <option value="bottom-right">{t('image.posBottomRight')}</option>
                </select>
              </div>
              <Slider
                label={t('image.size')}
                min={0.05}
                max={0.35}
                step={0.01}
                disabled={busy}
                value={watermark.scale}
                onChange={(v) => patchWatermark('scale', v)}
              />
              <Slider
                label={t('image.opacity')}
                min={0.1}
                max={1}
                step={0.05}
                disabled={busy}
                value={watermark.opacity}
                onChange={(v) => patchWatermark('opacity', v)}
              />
            </>
          )}
        </section>

        <section>
          <h2>{t('text.section')}</h2>
          <input
            type="text"
            className="text-input full"
            placeholder={t('text.episodeTitlePlaceholder')}
            value={text.title}
            disabled={busy}
            onChange={(e) => patchText('title', e.target.value)}
          />
          <input
            type="text"
            className="text-input full mt-8"
            placeholder={t('text.subtitlePlaceholder')}
            value={text.subtitle}
            disabled={busy}
            onChange={(e) => patchText('subtitle', e.target.value)}
          />
          {(text.title || text.subtitle) && (
            <>
              <div className="row">
                <span>{t('text.textColor')}</span>
                <input
                  type="color"
                  value={text.color}
                  disabled={busy}
                  onChange={(e) => patchText('color', e.target.value)}
                />
              </div>
              <div className="row">
                <span>{t('text.alignment')}</span>
                <select
                  value={text.align}
                  disabled={busy}
                  onChange={(e) => patchText('align', e.target.value as TextOverlaySettings['align'])}
                >
                  <option value="left">{t('text.alignLeft')}</option>
                  <option value="center">{t('text.alignCenter')}</option>
                  <option value="right">{t('text.alignRight')}</option>
                </select>
              </div>
              <Slider
                label={t('text.positionY')}
                min={0.08}
                max={0.92}
                step={0.01}
                disabled={busy}
                value={text.positionY}
                onChange={(v) => patchText('positionY', v)}
              />
              <Slider
                label={t('text.size')}
                min={0.6}
                max={2}
                step={0.05}
                disabled={busy}
                value={text.fontScale}
                onChange={(v) => patchText('fontScale', v)}
              />
              <label className="row check">
                <span>{t('text.shadow')}</span>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={text.shadow}
                  onChange={(e) => patchText('shadow', e.target.checked)}
                />
              </label>
            </>
          )}

          <label className="row check">
            <span>{t('text.progressBar')}</span>
            <input
              type="checkbox"
              disabled={busy}
              checked={progressBar.enabled}
              onChange={(e) => patchBar('enabled', e.target.checked)}
            />
          </label>
          {progressBar.enabled && (
            <>
              <div className="row">
                <span>{t('text.barColor')}</span>
                <input
                  type="color"
                  value={progressBar.color}
                  disabled={busy}
                  onChange={(e) => patchBar('color', e.target.value)}
                />
              </div>
              <Slider
                label={t('text.positionY')}
                min={0.02}
                max={0.98}
                step={0.01}
                disabled={busy}
                value={progressBar.positionY}
                onChange={(v) => patchBar('positionY', v)}
              />
              <Slider
                label={t('text.width')}
                min={0.3}
                max={1}
                step={0.02}
                disabled={busy}
                value={progressBar.widthRatio}
                onChange={(v) => patchBar('widthRatio', v)}
              />
              <Slider
                label={t('text.thickness')}
                min={4}
                max={24}
                step={1}
                disabled={busy}
                value={progressBar.thickness}
                onChange={(v) => patchBar('thickness', v)}
              />
            </>
          )}
        </section>

        <section>
          <h2>{t('subtitles.section')}</h2>
          <div className="btn-pair">
            <button className="mini-btn" disabled={busy} onClick={onImportSrt}>
              {t('subtitles.importSrt')}
            </button>
            <button
              className="mini-btn"
              disabled={busy || !audioPath}
              onClick={() => setShowWhisper((v) => !v)}
            >
              {transcribing ? t('subtitles.transcribing') : t('subtitles.whisperAi')}
            </button>
          </div>

          {showWhisper && (
            <div className="sub-card">
              <div className="row">
                <span>{t('subtitles.mode')}</span>
                <select
                  value={whisperMode}
                  disabled={busy}
                  onChange={(e) => setWhisperMode(e.target.value as 'api' | 'local')}
                >
                  <option value="api">{t('subtitles.modeApi')}</option>
                  <option value="local">{t('subtitles.modeLocal')}</option>
                </select>
              </div>
              {whisperMode === 'api' ? (
                <>
                  <input
                    type="text"
                    className="text-input full mt-8"
                    placeholder={t('subtitles.apiUrlPlaceholder')}
                    value={whisperApiUrl}
                    disabled={busy}
                    onChange={(e) => setWhisperApiUrl(e.target.value)}
                  />
                  <input
                    type="password"
                    className="text-input full mt-8"
                    placeholder={t('subtitles.apiKeyPlaceholder')}
                    value={whisperApiKey}
                    disabled={busy}
                    onChange={(e) => setWhisperApiKey(e.target.value)}
                  />
                </>
              ) : (
                <input
                  type="text"
                  className="text-input full mt-8"
                  placeholder={t('subtitles.binaryPlaceholder')}
                  value={whisperBin}
                  disabled={busy}
                  onChange={(e) => setWhisperBin(e.target.value)}
                />
              )}
              <div className="trim-grid">
                <input
                  type="text"
                  className="text-input"
                  placeholder={t('subtitles.modelPlaceholder')}
                  value={whisperModel}
                  disabled={busy}
                  onChange={(e) => setWhisperModel(e.target.value)}
                />
                <input
                  type="text"
                  className="text-input"
                  placeholder={t('subtitles.languagePlaceholder')}
                  value={whisperLang}
                  disabled={busy}
                  onChange={(e) => setWhisperLang(e.target.value)}
                />
              </div>
              <button
                className="mini-btn full mt-8"
                disabled={busy || !audioPath}
                onClick={onTranscribeWhisper}
              >
                {transcribing ? t('subtitles.generating') : t('subtitles.generate')}
              </button>
            </div>
          )}

          {cues.length > 0 && (
            <>
              <div className="row">
                <span className="hint" style={{ margin: 0 }}>
                  {t(cues.length === 1 ? 'subtitles.loadedOne' : 'subtitles.loadedOther', { count: cues.length })}
                </span>
                <button className="link-btn" style={{ margin: 0 }} disabled={busy} onClick={() => setCues([])}>
                  {t('subtitles.clear')}
                </button>
              </div>
              <label className="row check">
                <span>{t('subtitles.show')}</span>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={subtitles.enabled}
                  onChange={(e) => patchSub('enabled', e.target.checked)}
                />
              </label>
              {subtitles.enabled && (
                <>
                  <div className="row">
                    <span>{t('subtitles.textBgColor')}</span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        type="color"
                        value={subtitles.color}
                        disabled={busy}
                        onChange={(e) => patchSub('color', e.target.value)}
                      />
                      <input
                        type="color"
                        value={subtitles.bgColor}
                        disabled={busy}
                        onChange={(e) => patchSub('bgColor', e.target.value)}
                      />
                    </div>
                  </div>
                  <Slider
                    label={t('text.positionY')}
                    min={0.1}
                    max={0.92}
                    step={0.01}
                    disabled={busy}
                    value={subtitles.positionY}
                    onChange={(v) => patchSub('positionY', v)}
                  />
                  <Slider
                    label={t('text.size')}
                    min={0.6}
                    max={1.8}
                    step={0.05}
                    disabled={busy}
                    value={subtitles.fontScale}
                    onChange={(v) => patchSub('fontScale', v)}
                  />
                  <Slider
                    label={t('subtitles.background')}
                    min={0}
                    max={1}
                    step={0.05}
                    disabled={busy}
                    value={subtitles.bgOpacity}
                    onChange={(v) => patchSub('bgOpacity', v)}
                  />
                </>
              )}
            </>
          )}
        </section>

        <section>
          <h2>{t('animation.section')}</h2>
          <div className="row">
            <span>{t('animation.format')}</span>
            <select value={aspect} disabled={busy} onChange={(e) => setAspect(e.target.value as AspectKey)}>
              {Object.entries(ASPECTS).map(([key, v]) => (
                <option key={key} value={key}>
                  {t(v.labelKey)}
                </option>
              ))}
            </select>
          </div>
          <div className="row">
            <span>{t('animation.style')}</span>
            <select
              value={settings.style}
              disabled={busy}
              onChange={(e) => patch('style', e.target.value as VisualizerStyle)}
            >
              <option value="bars">{t('animation.styleBars')}</option>
              <option value="wave">{t('animation.styleWave')}</option>
              <option value="circle">{t('animation.styleCircle')}</option>
              <option value="line">{t('animation.styleLine')}</option>
              <option value="dots">{t('animation.styleDots')}</option>
            </select>
          </div>
          <div className="row">
            <span>{t('animation.color')}</span>
            <input
              type="color"
              value={settings.color}
              disabled={busy}
              onChange={(e) => patch('color', e.target.value)}
            />
          </div>
          <Slider
            label={settings.style === 'wave' || settings.style === 'line' ? t('animation.points') : t('animation.bars')}
            min={16}
            max={96}
            step={1}
            disabled={busy}
            value={settings.barCount}
            onChange={(v) => patch('barCount', v)}
          />
          <Slider
            label={t('animation.sensitivity')}
            min={0.5}
            max={3}
            step={0.1}
            disabled={busy}
            value={settings.sensitivity}
            onChange={(v) => patch('sensitivity', v)}
          />
          <Slider
            label={t('animation.verticalPosition')}
            min={0.1}
            max={0.9}
            step={0.01}
            disabled={busy}
            value={settings.positionY}
            onChange={(v) => patch('positionY', v)}
          />
          <Slider
            label={t('text.width')}
            min={0.2}
            max={1}
            step={0.01}
            disabled={busy}
            value={settings.widthRatio}
            onChange={(v) => patch('widthRatio', v)}
          />
          <Slider
            label={t('animation.height')}
            min={0.1}
            max={0.8}
            step={0.01}
            disabled={busy}
            value={settings.heightRatio}
            onChange={(v) => patch('heightRatio', v)}
          />
          <Slider
            label={t('text.thickness')}
            min={0.2}
            max={1}
            step={0.05}
            disabled={busy}
            value={settings.barFill}
            onChange={(v) => patch('barFill', v)}
          />
          <label className="row check">
            <span>{t('animation.mirrored')}</span>
            <input
              type="checkbox"
              disabled={busy}
              checked={settings.mirrored}
              onChange={(e) => patch('mirrored', e.target.checked)}
            />
          </label>
        </section>

        <section>
          <h2>{t('export.section')}</h2>
          <div className="row">
            <span>{t('export.encoder')}</span>
            <select value={encoder} disabled={busy} onChange={(e) => setEncoder(e.target.value)}>
              <option value="auto">{t('export.encoderAuto')}</option>
              {encoders.map((enc) => (
                <option key={enc.id} value={enc.id}>
                  {enc.label}
                </option>
              ))}
            </select>
          </div>
        </section>

        {!(exporting || runningBatch) ? (
          <div className="btn-pair">
            <button
              className="export-btn"
              disabled={!canExport}
              onClick={startExport}
              title={!audioPath ? t('export.noAudioTitle') : t('export.exportTitle')}
            >
              {t('export.exportMp4')}
            </button>
            <button
              className="mini-btn"
              disabled={!canExport}
              onClick={addToQueue}
              title={t('export.addToQueueTitle')}
            >
              {t('export.addToQueue')}
            </button>
          </div>
        ) : (
          <div className="export-progress">
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${progress?.percent ?? 0}%` }} />
            </div>
            <p className="hint">
              {progress?.phase === 'preparing' && t('export.preparing')}
              {progress?.phase === 'rendering' &&
                t('export.rendering', {
                  percent: Math.round(progress.percent),
                  frame: progress.frame,
                  total: progress.totalFrames,
                })}
              {progress?.phase === 'finalizing' && t('export.finalizing')}
            </p>
            {progress && (
              <p className="hint">
                {t('export.elapsed', { time: formatTime(progress.elapsedSec) })}
                {progress.etaSec !== null ? ` · ${t('export.remaining', { time: formatTime(progress.etaSec) })}` : ''}
              </p>
            )}
            <button className="cancel-btn" onClick={cancelExport}>
              {t('export.cancel')}
            </button>
          </div>
        )}

        {queue.length > 0 && (
          <div className="queue-box">
            <div className="row" style={{ marginTop: 0 }}>
              <strong style={{ fontSize: 12 }}>{t('export.batchQueue', { count: queue.length })}</strong>
              <button
                className="link-btn"
                style={{ margin: 0 }}
                disabled={busy}
                onClick={() => setQueue((prev) => prev.filter((q) => q.status === 'pending' || q.status === 'running'))}
              >
                {t('export.clearFinished')}
              </button>
            </div>
            <ul className="queue-list">
              {queue.map((item) => (
                <li key={item.id} className="queue-item">
                  <div className="queue-meta">
                    <span className="queue-title">{item.label}</span>
                    <span className="hint" style={{ margin: 0 }}>
                      {item.aspect} ·{' '}
                      {item.status === 'pending' && t('export.statusPending')}
                      {item.status === 'running' && t('export.statusRunning', { percent: item.percent ?? 0 })}
                      {item.status === 'done' && t('export.statusDone')}
                      {item.status === 'canceled' && t('export.statusCanceled')}
                      {item.status === 'error' && t('export.statusError', { error: queueErrorText(item) })}
                    </span>
                  </div>
                  {item.status !== 'running' && (
                    <button
                      className="mini-btn danger"
                      disabled={busy}
                      onClick={() => setQueue((prev) => prev.filter((q) => q.id !== item.id))}
                    >
                      ✕
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {pendingCount > 0 && !runningBatch && (
              <button className="export-btn mt-8" disabled={busy} onClick={runBatchQueue}>
                {t('export.exportQueue', { count: pendingCount })}
              </button>
            )}
          </div>
        )}

        {exportStatus && <p className={`export-status ${exportStatus.kind}`}>{renderStatus(exportStatus)}</p>}
      </aside>

      <main className="stage">
        <div className="canvas-wrap">
          <Preview
            audioEl={audioEl}
            analyser={analyser}
            image={image}
            logo={logo}
            aspect={aspect}
            fit={fit}
            settings={settings}
            text={text}
            progressBar={progressBar}
            watermark={watermark}
            subtitles={subtitles}
            cues={cues}
            trim={trim}
            duration={duration}
            hasAudio={Boolean(audioUrl)}
          />
        </div>
        <p className="hint">
          {t('stage.outputFrame', { width, height })}
        </p>

        <div className="transport">
          <button onClick={togglePlay} disabled={!audioUrl || busy}>
            {playing ? t('stage.pause') : t('stage.play')}
          </button>
          <span className="time">{formatTime(time)}</span>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={time}
            onChange={(e) => seek(Number(e.target.value))}
            disabled={!audioUrl || busy}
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
