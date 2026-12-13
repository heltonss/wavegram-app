// Coded errors: the renderer translates `code` via src/i18n/errors.ts and
// appends the optional raw technical `detail` (FFmpeg stderr, HTTP body...).
const KNOWN_CODES = new Set([
  'ffmpegNotFound',
  'exportInProgress',
  'ffmpegExited',
  'ffmpegDecoderExited',
  'ffmpegExtractFailed',
  'noActiveExport',
  'ffmpegEndedUnexpectedly',
  'ffmpegEndedDuringWrite',
  'apiKeyRequired',
  'audioDurationUnknown',
  'apiStatus',
  'whisperModelRequired',
  'whisperNotFound',
  'whisperCommandFailed',
]);

function codedError(code, detail) {
  const err = new Error(detail ? `${code}: ${detail}` : code);
  err.code = code;
  // Kept separately: some call sites overwrite `.code` (e.g. execFile ENOENT).
  err.wavegramCode = code;
  err.detail = detail;
  return err;
}

function errorCodeOf(err) {
  if (!err) return null;
  const code = err.wavegramCode || err.code;
  return typeof code === 'string' && KNOWN_CODES.has(code) ? code : null;
}

function isCodedError(err) {
  return Boolean(errorCodeOf(err));
}

// ipcRenderer.invoke may drop custom Error properties, so encode code+detail
// into the message for the renderer to parse (see src/i18n/errors.ts).
const ERROR_PREFIX = 'WAVEGRAM_ERROR:';

function serializeForIpc(err) {
  if (isCodedError(err)) {
    return new Error(`${ERROR_PREFIX}${JSON.stringify({ code: errorCodeOf(err), detail: err.detail })}`);
  }
  return err;
}

async function handleIpc(fn) {
  try {
    return await fn();
  } catch (err) {
    throw serializeForIpc(err);
  }
}

module.exports = { codedError, isCodedError, serializeForIpc, handleIpc, KNOWN_CODES };
