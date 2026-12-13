const { spawn } = require('child_process');
const { AudioSpectrumExtractor } = require('./fft.cjs');
const { codedError } = require('./errors.cjs');

/**
 * Descobre a duração real do arquivo de áudio usando `ffmpeg -i` (sem exigir ffprobe).
 */
function probeAudioDuration(ffmpegPath, audioPath) {
  return new Promise((resolve) => {
    const proc = spawn(ffmpegPath, ['-hide_banner', '-i', audioPath], {
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let stderr = '';
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });
    proc.on('error', () => resolve(null));
    proc.on('close', () => {
      const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(stderr);
      if (!m) return resolve(null);
      const sec = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
      resolve(Number.isFinite(sec) && sec > 0 ? sec : null);
    });
  });
}

/**
 * Decodifica o áudio em streaming contínuo (PCM mono float32 44.1 kHz) e entrega
 * lotes de quadros analisados com backpressure automático — seguro para áudios de 1h+.
 */
function createPcmFrameReader(
  ffmpegPath,
  audioPath,
  { sampleRate = 44100, fps = 30, fftSize = 2048, style = 'bars', startSec = 0, durationSec = null },
) {
  const decoderArgs = ['-v', 'error'];
  if (startSec > 0) {
    decoderArgs.push('-ss', String(startSec));
  }
  if (durationSec !== null && durationSec > 0) {
    decoderArgs.push('-t', String(durationSec));
  }
  decoderArgs.push('-i', audioPath, '-vn', '-ac', '1', '-ar', String(sampleRate), '-f', 'f32le', 'pipe:1');

  const proc = spawn(ffmpegPath, decoderArgs, { stdio: ['ignore', 'pipe', 'pipe'] });

  const extractor = style === 'wave' ? null : new AudioSpectrumExtractor(fftSize);
  const maxBufferedBytes = sampleRate * 4 * 2; // mantém no máximo ~2s de PCM em RAM

  // Pré-carrega meia janela de zeros para centrar o quadro t=0 no início do áudio.
  const halfWindow = fftSize >> 1;
  let pcmBuffer = Buffer.alloc(halfWindow * 4);
  let consumedFromAudioSamples = -halfWindow;
  let totalPcmBytes = 0;
  let sampleCursor = 0;
  let streamEnded = false;
  let streamError = null;
  let stderrText = '';
  let waiter = null;

  const notify = () => {
    if (waiter) {
      const fn = waiter;
      waiter = null;
      fn();
    }
  };

  proc.stderr.on('data', (d) => {
    stderrText += d.toString('utf8');
  });

  proc.stdout.on('data', (chunk) => {
    totalPcmBytes += chunk.length;
    pcmBuffer = pcmBuffer.length > 0 ? Buffer.concat([pcmBuffer, chunk]) : chunk;
    if (pcmBuffer.length > maxBufferedBytes) {
      proc.stdout.pause();
    }
    notify();
  });

  proc.stdout.on('end', () => {
    streamEnded = true;
    notify();
  });

  proc.on('error', (err) => {
    streamError = err;
    streamEnded = true;
    notify();
  });

  proc.on('close', (code) => {
    if (code !== 0 && code !== null && !proc.killed) {
      streamError = codedError('ffmpegDecoderExited', stderrText.trim() || `exit code ${code}`);
    }
    streamEnded = true;
    notify();
  });

  function waitForMore() {
    if (streamEnded || streamError) return Promise.resolve();
    return new Promise((resolve) => {
      waiter = resolve;
    });
  }

  async function readBatch(count) {
    const frames = [];
    const windowBytes = fftSize * 4;
    const samplesPerFrame = sampleRate / fps;

    while (frames.length < count) {
      if (streamError) throw streamError;

      // Verifica se o centro da próxima janela já atingiu o fim do áudio real
      const totalAudioSamples = Math.floor(totalPcmBytes / 4);
      if (streamEnded && consumedFromAudioSamples + halfWindow >= totalAudioSamples) {
        break;
      }

      if (pcmBuffer.length < windowBytes) {
        if (!streamEnded) {
          proc.stdout.resume();
          await waitForMore();
          continue;
        }
        // Fim do áudio: completa a última janela com zeros
        if (pcmBuffer.length === 0) break;
        const padded = Buffer.alloc(windowBytes);
        pcmBuffer.copy(padded, 0, 0, Math.min(pcmBuffer.length, windowBytes));
        const samples = new Float32Array(fftSize);
        for (let i = 0; i < fftSize; i++) {
          samples[i] = padded.readFloatLE(i * 4);
        }
        frames.push(extractor ? extractor.compute(samples) : samples);

        const nextCursor = sampleCursor + samplesPerFrame;
        const hopSamples = Math.round(nextCursor) - Math.round(sampleCursor);
        sampleCursor = nextCursor;
        consumedFromAudioSamples += hopSamples;
        const hopBytes = hopSamples * 4;
        pcmBuffer = hopBytes < pcmBuffer.length ? pcmBuffer.subarray(hopBytes) : Buffer.alloc(0);
        continue;
      }

      const samples = new Float32Array(fftSize);
      for (let i = 0; i < fftSize; i++) {
        samples[i] = pcmBuffer.readFloatLE(i * 4);
      }
      frames.push(extractor ? extractor.compute(samples) : samples);

      const nextCursor = sampleCursor + samplesPerFrame;
      const hopSamples = Math.round(nextCursor) - Math.round(sampleCursor);
      sampleCursor = nextCursor;
      consumedFromAudioSamples += hopSamples;

      const hopBytes = hopSamples * 4;
      pcmBuffer = pcmBuffer.subarray(hopBytes);
      if (pcmBuffer.length <= maxBufferedBytes / 2 && !streamEnded) {
        proc.stdout.resume();
      }
    }

    return {
      done: frames.length === 0 && streamEnded,
      frames,
    };
  }

  function destroy() {
    if (!proc.killed) {
      proc.kill('SIGKILL');
    }
  }

  return { readBatch, destroy };
}

module.exports = { probeAudioDuration, createPcmFrameReader };
