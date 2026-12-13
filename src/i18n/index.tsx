import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { en, type MessageKey, type Messages } from './locales/en';
import { ptBR } from './locales/pt-BR';
import { ERROR_KEY_BY_CODE, errorDetail, parseCodedError } from './errors';

export type Locale = 'en' | 'pt-BR';

const STORAGE_KEY = 'wavegram.locale.v1';

const DICTIONARIES: Record<Locale, Record<keyof Messages, string>> = {
  en,
  'pt-BR': ptBR,
};

export function detectInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'pt-BR') return saved;
  } catch {
    // storage unavailable — fall through to system detection
  }
  const lang = typeof navigator !== 'undefined' ? navigator.language : '';
  return lang.toLowerCase().startsWith('pt') ? 'pt-BR' : 'en';
}

type Params = Record<string, string | number>;

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: MessageKey, params?: Params) => string;
  /** Localize an unknown thrown value, appending any raw technical detail. */
  localizeError: (err: unknown) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => detectInitialLocale());

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      // ignore
    }
  }, [locale]);

  const setLocale = useCallback((next: Locale) => setLocaleState(next), []);

  const value = useMemo<I18nContextValue>(() => {
    const dict = DICTIONARIES[locale];
    const t = (key: MessageKey, params?: Params): string => {
      let text: string = dict[key] ?? (en[key] as string) ?? key;
      if (params) {
        for (const [name, val] of Object.entries(params)) {
          text = text.split(`{${name}}`).join(String(val));
        }
      }
      return text;
    };
    const localizeError = (err: unknown): string => {
      const coded = parseCodedError(err);
      if (coded) {
        const key = ERROR_KEY_BY_CODE[coded.code];
        if (key) {
          const base = t(key, { detail: coded.detail ?? '', name: coded.detail ?? '' });
          return base;
        }
        return coded.detail || t('errors.generic');
      }
      const detail = errorDetail(err);
      return detail ? `${t('errors.generic')}: ${detail}` : t('errors.generic');
    };
    return { locale, setLocale, t, localizeError };
  }, [locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useTranslation(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useTranslation must be used within LocaleProvider');
  return ctx;
}
