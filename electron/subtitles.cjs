const { execFile, spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { probeAudioDuration } = require('./audioStream.cjs');

function parseSrtTimestamp(ts) {
  const m = /(\d+):(\d+):(\d+)[,.](\d+)/.exec(ts.trim());
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, '0')) / 1000;
}

/** Faz parse de conteúdo .srt para lista ordenada de cues. */
function parseSrt(content, offsetSec = 0) {
  const blocks = content.replace(/\r\n/g, '\n').trim().split(/\n\s*\n/);
  const cues = [];
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) continue;
    const timeLineIdx = lines[0].includes('-->') ? 0 : 1;
    const timeLine = lines[timeLineIdx];
    if (!timeLine || !timeLine.includes('-->')) continue;
    const [rawStart, rawEnd] = timeLine.split('-->');
    const text = lines.slice(timeLineIdx + 1).join(' ').trim();
    if (!text) continue;
    const startSec = parseSrtTimestamp(rawStart) + offsetSec;
    const endSec = parseSrtTimestamp(rawEnd) + offsetSec;
    if (endSec > startSec) {
      cues.push({ startSec, endSec, text });
    }
  }
  cues.sort((a, b) => a.startSec - b.startSec);
  return cues;
}

function runFfmpegExtract(ffmpegPath, args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpegPath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (d) => {
      stderr += d.toString('utf8');
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim().split('\n').slice(-4).join('\n') || `FFmpeg exited ${code}`));
    });
  });
}

function runCommand(cmd, args) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        const wrapped = new Error((stderr || stdout || err.message).trim());
        wrapped.code = err.code;
        reject(wrapped);
      } else {
        resolve({ stdout, stderr });
      }
    });
  });
}

/** Quebra segmentos muito longos em blocos de até ~10 palavras para leitura confortável. */
function splitLongSegment(startSec, endSec, rawText) {
  const words = rawText.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 10 || endSec <= startSec) {
    return words.length ? [{ startSec, endSec, text: words.join(' ') }] : [];
  }
  const chunks = [];
  const chunkCount = Math.ceil(words.length / 9);
  const perChunk = Math.ceil(words.length / chunkCount);
  const span = endSec - startSec;
  for (let i = 0; i < words.length; i += perChunk) {
    const slice = words.slice(i, i + perChunk);
    const ratioA = i / words.length;
    const ratioB = Math.min(1, (i + slice.length) / words.length);
    chunks.push({
      startSec: startSec + span * ratioA,
      endSec: startSec + span * ratioB,
      text: slice.join(' '),
    });
  }
  return chunks;
}

/**
 * Transcreve via API compatível com OpenAI Whisper (`/v1/audio/transcriptions`).
 * Segmenta áudios longos em blocos de 30 min (mono 16 kHz 32 kbps ≈ 7 MB/bloco) para respeitar limite de 25 MB.
 */
async function transcribeWithApi(ffmpegPath, { audioPath, startSec = 0, endSec = null, apiUrl, apiKey, model, language }) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Informe a chave de API (API Key) para transcrição.');
  }
  const probed = await probeAudioDuration(ffmpegPath, audioPath);
  const safeStart = Math.max(0, Number(startSec) || 0);
  const safeEnd = endSec !== null && endSec !== undefined ? Number(endSec) : probed;
  if (!safeEnd || safeEnd <= safeStart) {
    throw new Error('Não foi possível determinar a duração do áudio para transcrição.');
  }

  const chunkDuration = 1800; // 30 minutos por envio
  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'audiogram-whisper-'));
  const allCues = [];

  try {
    let cursor = safeStart;
    let idx = 0;
    while (cursor < safeEnd - 0.1) {
      const segDur = Math.min(chunkDuration, safeEnd - cursor);
      const chunkFile = path.join(tmpDir, `chunk-${idx}.mp3`);
      await runFfmpegExtract(ffmpegPath, [
        '-y',
        '-ss', String(cursor),
        '-t', String(segDur),
        '-i', audioPath,
        '-vn',
        '-ac', '1',
        '-ar', '16000',
        '-b:a', '32k',
        chunkFile,
      ]);

      const audioBytes = await fs.promises.readFile(chunkFile);
      const form = new FormData();
      form.append('file', new Blob([audioBytes], { type: 'audio/mpeg' }), `chunk-${idx}.mp3`);
      form.append('model', model || 'whisper-1');
      form.append('response_format', 'verbose_json');
      if (language && language.trim()) {
        form.append('language', language.trim());
      }

      const resp = await fetch(apiUrl || 'https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey.trim()}`,
        },
        body: form,
      });

      if (!resp.ok) {
        const errBody = await resp.text().catch(() => '');
        throw new Error(`API retornou ${resp.status}: ${errBody.slice(0, 300)}`);
      }

      const data = await resp.json();
      if (Array.isArray(data.segments)) {
        for (const seg of data.segments) {
          const s = Number(seg.start) + cursor;
          const e = Number(seg.end) + cursor;
          allCues.push(...splitLongSegment(s, e, String(seg.text || '')));
        }
      } else if (typeof data.text === 'string' && data.text.trim()) {
        allCues.push(...splitLongSegment(cursor, cursor + segDur, data.text));
      }

      cursor += segDur;
      idx++;
    }
    return allCues;
  } finally {
    await fs.promises.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Transcreve usando Whisper CLI instalado localmente (`whisper` Python ou `whisper-cli` / `whisper.cpp`).
 */
async function transcribeWithLocalWhisper(
  ffmpegPath,
  { audioPath, startSec = 0, endSec = null, binaryPath, model, language },
) {
  const probed = await probeAudioDuration(ffmpegPath, audioPath);
  const safeStart = Math.max(0, Number(startSec) || 0);
  const safeEnd = endSec !== null && endSec !== undefined ? Number(endSec) : probed;
  const clipDur = safeEnd && safeEnd > safeStart ? safeEnd - safeStart : null;

  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'audiogram-local-whisper-'));
  const wavPath = path.join(tmpDir, 'input.wav');

  try {
    const extractArgs = ['-y'];
    if (safeStart > 0) extractArgs.push('-ss', String(safeStart));
    if (clipDur !== null) extractArgs.push('-t', String(clipDur));
    extractArgs.push('-i', audioPath, '-vn', '-ac', '1', '-ar', '16000', '-f', 'wav', wavPath);
    await runFfmpegExtract(ffmpegPath, extractArgs);

    const bin = (binaryPath || '').trim() || 'whisper';
    const isWhisperCpp = bin.includes('whisper-cli') || (model && model.endsWith('.bin'));

    if (isWhisperCpp) {
      if (!model || !model.trim()) {
        throw new Error('Informe o caminho do modelo .bin para o whisper.cpp.');
      }
      const outPrefix = path.join(tmpDir, 'out');
      const args = ['-m', model.trim(), '-f', wavPath, '-osrt', '-of', outPrefix];
      if (language && language.trim()) args.push('-l', language.trim());
      await runCommand(bin, args);
      const srt = await fs.promises.readFile(`${outPrefix}.srt`, 'utf8');
      return parseSrt(srt, safeStart);
    }

    const args = [wavPath, '--model', (model || 'base').trim(), '--output_format', 'srt', '--output_dir', tmpDir];
    if (language && language.trim()) args.push('--language', language.trim());
    await runCommand(bin, args);

    const srtPath = path.join(tmpDir, 'input.srt');
    const srt = await fs.promises.readFile(srtPath, 'utf8');
    return parseSrt(srt, safeStart);
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      throw new Error(
        `Executável "${(binaryPath || 'whisper').trim()}" não encontrado no sistema. Instale o Whisper CLI ou use o modo API.`,
      );
    }
    throw err;
  } finally {
    await fs.promises.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

module.exports = { parseSrt, transcribeWithApi, transcribeWithLocalWhisper };
