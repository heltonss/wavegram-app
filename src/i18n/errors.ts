import type { MessageKey } from './locales/en';

export const ERROR_PREFIX = 'WAVEGRAM_ERROR:';

export interface CodedErrorInfo {
  code: string;
  detail?: string;
}

/** Backend error code -> message key in the dictionaries. */
export const ERROR_KEY_BY_CODE: Record<string, MessageKey> = {
  ffmpegNotFound: 'errors.ffmpegNotFound',
  exportInProgress: 'errors.exportInProgress',
  ffmpegExited: 'errors.ffmpegExited',
  ffmpegDecoderExited: 'errors.ffmpegDecoderExited',
  ffmpegExtractFailed: 'errors.ffmpegExtractFailed',
  noActiveExport: 'errors.noActiveExport',
  ffmpegEndedUnexpectedly: 'errors.ffmpegEndedUnexpectedly',
  ffmpegEndedDuringWrite: 'errors.ffmpegEndedDuringWrite',
  electronOnly: 'errors.electronOnly',
  canvasContextFailed: 'errors.canvasContextFailed',
  bgSerializeFailed: 'errors.bgSerializeFailed',
  imageLoadFailed: 'errors.imageLoadFailed',
  apiKeyRequired: 'errors.apiKeyRequired',
  audioDurationUnknown: 'errors.audioDurationUnknown',
  apiStatus: 'errors.apiStatusOne',
  whisperModelRequired: 'errors.whisperModelRequired',
  whisperNotFound: 'errors.whisperNotFound',
  whisperCommandFailed: 'errors.whisperCommandFailed',
};

/** Create an Error carrying a translatable code (renderer-side throw sites). */
export function makeCodedError(code: string, detail?: string): Error {
  return new Error(`${ERROR_PREFIX}${JSON.stringify({ code, detail } satisfies CodedErrorInfo)}`);
}

/**
 * Electron's ipcRenderer.invoke rejection keeps the message but may wrap it
 * ("Error invoking remote method ...: Error: WAVEGRAM_ERROR:{...}"), so
 * search for the marker instead of assuming the message starts with it.
 */
export function parseCodedError(err: unknown): CodedErrorInfo | null {
  const message =
    err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const idx = message.indexOf(ERROR_PREFIX);
  if (idx < 0) return null;
  try {
    const parsed = JSON.parse(message.slice(idx + ERROR_PREFIX.length)) as CodedErrorInfo;
    if (parsed && typeof parsed.code === 'string') return parsed;
  } catch {
    // fall through
  }
  return null;
}

export function errorDetail(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}
