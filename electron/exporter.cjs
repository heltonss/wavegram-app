const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createPcmFrameReader, probeAudioDuration } = require('./audioStream.cjs');
const { detectAvailableEncoders, resolveEncoderArgs } = require('./encoders.cjs');
const { codedError } = require('./errors.cjs');

function resolveFfmpegPath() {
  const raw = require('ffmpeg-static');
  if (!raw) throw codedError('ffmpegNotFound', 'ffmpeg-static');
  const unpacked = raw.replace('app.asar', 'app.asar.unpacked');
  return fs.existsSync(unpacked) ? unpacked : raw;
}

class ExportManager {
  constructor() {
    this.active = null;
  }

  async getEncoders() {
    const ffmpegPath = resolveFfmpegPath();
    return detectAvailableEncoders(ffmpegPath);
  }

  async start({
    audioPath,
    bgPngBytes,
    box,
    fps = 30,
    style = 'bars',
    startSec = 0,
    endSec = null,
    encoder: encoderChoice = 'auto',
    outputPath,
  }) {
    if (this.active) {
      throw codedError('exportInProgress');
    }

    const ffmpegPath = resolveFfmpegPath();
    const availableEncoders = await detectAvailableEncoders(ffmpegPath);
    const { encoderId, args: videoCodecArgs } = resolveEncoderArgs(encoderChoice, availableEncoders);
    const probedDuration = await probeAudioDuration(ffmpegPath, audioPath);
    const safeStart = Math.max(0, Number(startSec) || 0);
    const safeEnd =
      endSec !== null && endSec !== undefined && Number.isFinite(Number(endSec))
        ? probedDuration
          ? Math.min(probedDuration, Number(endSec))
          : Number(endSec)
        : probedDuration;
    const clipDuration = safeEnd !== null ? Math.max(0.1, safeEnd - safeStart) : null;
    const totalFrames = clipDuration ? Math.max(1, Math.round(clipDuration * fps)) : null;

    const tempBgPath = path.join(os.tmpdir(), `wavegram-bg-${Date.now()}-${Math.random().toString(36).slice(2)}.png`);
    await fs.promises.writeFile(tempBgPath, Buffer.from(bgPngBytes));

    const reader = createPcmFrameReader(ffmpegPath, audioPath, {
      sampleRate: 44100,
      fps,
      fftSize: 2048,
      style,
      startSec: safeStart,
      durationSec: clipDuration,
    });

    const audioInputArgs = [];
    if (safeStart > 0) {
      audioInputArgs.push('-ss', String(safeStart));
    }
    if (clipDuration !== null) {
      audioInputArgs.push('-t', String(clipDuration));
    }
    audioInputArgs.push('-i', audioPath);

    const args = [
      '-y',
      '-i', tempBgPath,
      '-f', 'rawvideo',
      '-pix_fmt', 'rgba',
      '-s', `${box.w}x${box.h}`,
      '-r', String(fps),
      '-i', 'pipe:0',
      ...audioInputArgs,
      '-filter_complex', `[0:v]loop=loop=-1:size=1:start=0,fps=${fps}[bg];[bg][1:v]overlay=${box.x}:${box.y}:shortest=1,format=yuv420p[v]`,
      '-map', '[v]',
      '-map', '2:a:0',
      ...videoCodecArgs,
      '-c:a', 'aac',
      '-b:a', '192k',
      '-movflags', '+faststart',
      '-shortest',
      outputPath,
    ];

    const encoder = spawn(ffmpegPath, args, { stdio: ['pipe', 'ignore', 'pipe'] });
    let stderr = '';
    let encoderError = null;
    let encoderDone = false;

    const closePromise = new Promise((resolve, reject) => {
      encoder.on('error', (err) => {
        encoderError = codedError('ffmpegExited', err.message);
        encoderDone = true;
        reject(err);
      });
      encoder.on('close', (code) => {
        encoderDone = true;
        if (this.active?.canceled) {
          resolve({ canceled: true });
          return;
        }
        if (code === 0) {
          resolve({ outputPath });
        } else {
          const tail = stderr.trim().split('\n').slice(-6).join('\n');
          reject(codedError('ffmpegExited', tail || `exit code ${code}`));
        }
      });
    });

    encoder.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
      if (stderr.length > 16384) {
        stderr = stderr.slice(-16384);
      }
    });

    encoder.stdin.on('error', (err) => {
      if (!this.active?.canceled && err.code !== 'EPIPE') {
        encoderError = err;
      }
    });

    this.active = {
      reader,
      encoder,
      tempBgPath,
      outputPath,
      closePromise,
      canceled: false,
      get error() {
        return encoderError;
      },
      get done() {
        return encoderDone;
      },
    };

    return { totalFrames, durationSec: clipDuration, encoderId };
  }

  async nextAudioBatch(count = 20) {
    const job = this.active;
    if (!job) throw codedError('noActiveExport');
    if (job.canceled) return { done: true, frames: [] };
    if (job.error) throw job.error;
    return job.reader.readBatch(count);
  }

  writeFrame(rgbaBytes) {
    const job = this.active;
    if (!job) return Promise.reject(codedError('noActiveExport'));
    if (job.canceled) return Promise.resolve();
    if (job.error) return Promise.reject(job.error);
    if (job.done) return Promise.reject(codedError('ffmpegEndedUnexpectedly'));

    const buf = Buffer.isBuffer(rgbaBytes)
      ? rgbaBytes
      : Buffer.from(rgbaBytes.buffer, rgbaBytes.byteOffset, rgbaBytes.byteLength);

    return new Promise((resolve, reject) => {
      const ok = job.encoder.stdin.write(buf, (err) => {
        if (err && !job.canceled && err.code !== 'EPIPE') {
          reject(err);
        }
      });
      if (ok) {
        resolve();
      } else {
        const onDrain = () => {
          cleanup();
          resolve();
        };
        const onClose = () => {
          cleanup();
          if (job.canceled) resolve();
          else reject(job.error || codedError('ffmpegEndedDuringWrite'));
        };
        const cleanup = () => {
          job.encoder.stdin.off('drain', onDrain);
          job.encoder.off('close', onClose);
        };
        job.encoder.stdin.once('drain', onDrain);
        job.encoder.once('close', onClose);
      }
    });
  }

  async finish() {
    const job = this.active;
    if (!job) return { canceled: true };
    try {
      if (!job.encoder.stdin.writableEnded) {
        job.encoder.stdin.end();
      }
      const res = await job.closePromise;
      return res;
    } finally {
      await this.cleanupTemp(job);
      this.active = null;
    }
  }

  async cancel() {
    const job = this.active;
    if (!job) return;
    job.canceled = true;
    job.reader.destroy();
    if (!job.encoder.killed) {
      job.encoder.kill('SIGKILL');
    }
    try {
      await job.closePromise;
    } catch {
      // ignore aborted-process error
    }
    await this.cleanupTemp(job);
    try {
      await fs.promises.unlink(job.outputPath);
    } catch {
      // ignore if it did not exist yet
    }
    this.active = null;
  }

  async cleanupTemp(job) {
    try {
      await fs.promises.unlink(job.tempBgPath);
    } catch {
      // ignore
    }
  }
}

module.exports = { ExportManager };
