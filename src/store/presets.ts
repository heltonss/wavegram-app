import {
  DEFAULT_PROGRESS_BAR,
  DEFAULT_SETTINGS,
  DEFAULT_TEXT_SETTINGS,
  type WaveGramPreset,
} from '../types';

const STORAGE_KEY = 'wavegram.presets.v1';

export const BUILTIN_PRESETS: WaveGramPreset[] = [
  {
    id: 'builtin-youtube-16-9',
    name: 'YouTube Podcast (16:9)',
    nameKey: 'presets.nameYoutube',
    builtIn: true,
    aspect: '16:9',
    fit: 'cover',
    settings: { ...DEFAULT_SETTINGS },
    text: { ...DEFAULT_TEXT_SETTINGS },
    progressBar: { ...DEFAULT_PROGRESS_BAR, enabled: false },
  },
  {
    id: 'builtin-shorts-9-16',
    name: 'Shorts / Corte (9:16)',
    nameKey: 'presets.nameShorts',
    builtIn: true,
    aspect: '9:16',
    fit: 'blur',
    settings: {
      ...DEFAULT_SETTINGS,
      style: 'bars',
      barCount: 40,
      positionY: 0.78,
      widthRatio: 0.82,
      heightRatio: 0.18,
    },
    text: {
      ...DEFAULT_TEXT_SETTINGS,
      positionY: 0.14,
      fontScale: 1.05,
    },
    progressBar: {
      ...DEFAULT_PROGRESS_BAR,
      enabled: true,
      positionY: 0.94,
      widthRatio: 0.84,
      thickness: 10,
    },
  },
  {
    id: 'builtin-square-circle',
    name: 'Quadrado Circular (1:1)',
    nameKey: 'presets.nameSquare',
    builtIn: true,
    aspect: '1:1',
    fit: 'blur',
    settings: {
      ...DEFAULT_SETTINGS,
      style: 'circle',
      barCount: 48,
      positionY: 0.56,
      widthRatio: 0.68,
      heightRatio: 0.48,
      barFill: 0.65,
      mirrored: true,
    },
    text: {
      ...DEFAULT_TEXT_SETTINGS,
      positionY: 0.12,
      fontScale: 0.95,
    },
    progressBar: {
      ...DEFAULT_PROGRESS_BAR,
      enabled: true,
      positionY: 0.94,
      widthRatio: 0.82,
      thickness: 8,
    },
  },
];

export function loadSavedPresets(): WaveGramPreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...BUILTIN_PRESETS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...BUILTIN_PRESETS];
    const custom = parsed.filter((p): p is WaveGramPreset => Boolean(p && p.id && p.name && !p.builtIn));
    return [...BUILTIN_PRESETS, ...custom];
  } catch {
    return [...BUILTIN_PRESETS];
  }
}

export function saveCustomPreset(preset: Omit<WaveGramPreset, 'id' | 'builtIn'>): {
  presets: WaveGramPreset[];
  created: WaveGramPreset;
} {
  const created: WaveGramPreset = {
    ...preset,
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    builtIn: false,
  };
  const existingCustom = loadSavedPresets().filter((p) => !p.builtIn);
  const nextCustom = [...existingCustom, created];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(nextCustom));
  return { presets: [...BUILTIN_PRESETS, ...nextCustom], created };
}

export function deleteCustomPreset(id: string): WaveGramPreset[] {
  const existingCustom = loadSavedPresets().filter((p) => !p.builtIn && p.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(existingCustom));
  return [...BUILTIN_PRESETS, ...existingCustom];
}
