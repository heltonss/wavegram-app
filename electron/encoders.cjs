const { execFile } = require('child_process');

const HARDWARE_CANDIDATES = [
  { id: 'h264_nvenc', label: 'GPU NVIDIA (NVENC)' },
  { id: 'h264_videotoolbox', label: 'GPU Apple (VideoToolbox)' },
  { id: 'h264_qsv', label: 'GPU Intel (QuickSync)' },
  { id: 'h264_amf', label: 'GPU AMD (AMF)' },
];

const ENCODER_ARGS = {
  libx264: ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20'],
  h264_nvenc: ['-c:v', 'h264_nvenc', '-preset', 'p4', '-cq', '21', '-b:v', '0'],
  h264_videotoolbox: ['-c:v', 'h264_videotoolbox', '-q:v', '65', '-allow_sw', '1'],
  h264_qsv: ['-c:v', 'h264_qsv', '-global_quality', '22'],
  h264_amf: ['-c:v', 'h264_amf', '-quality', 'speed', '-qp_i', '21', '-qp_p', '21'],
};

function runExec(cmd, args, timeout = 4000) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout }, (err, stdout, stderr) => {
      resolve({ ok: !err, stdout: stdout || '', stderr: stderr || '' });
    });
  });
}

let cachedEncoders = null;

/**
 * Detecta encoders H.264 disponíveis e realmente inicializáveis na máquina atual.
 */
async function detectAvailableEncoders(ffmpegPath) {
  if (cachedEncoders) return cachedEncoders;

  const listRes = await runExec(ffmpegPath, ['-hide_banner', '-encoders']);
  const listed = listRes.stdout;
  const detected = [];

  for (const cand of HARDWARE_CANDIDATES) {
    if (!listed.includes(cand.id)) continue;
    const probe = await runExec(ffmpegPath, [
      '-hide_banner',
      '-v', 'error',
      '-f', 'lavfi',
      '-i', 'color=c=black:s=128x128:d=0.04',
      '-frames:v', '1',
      '-pix_fmt', 'yuv420p',
      '-c:v', cand.id,
      '-f', 'null',
      '-',
    ]);
    if (probe.ok) {
      detected.push({ id: cand.id, label: cand.label, hardware: true });
    }
  }

  detected.push({ id: 'libx264', label: 'CPU (libx264)', hardware: false });
  cachedEncoders = detected;
  return detected;
}

function resolveEncoderArgs(encoderChoice, available) {
  let chosen = encoderChoice;
  if (!chosen || chosen === 'auto') {
    const hw = available.find((e) => e.hardware);
    chosen = hw ? hw.id : 'libx264';
  }
  if (!ENCODER_ARGS[chosen]) {
    chosen = 'libx264';
  }
  return { encoderId: chosen, args: ENCODER_ARGS[chosen] };
}

module.exports = { detectAvailableEncoders, resolveEncoderArgs };
