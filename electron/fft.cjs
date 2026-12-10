/**
 * Extrator de espectro por FFT radix-2 com janela de Blackman e suavização exponencial,
 * alinhado ao comportamento do AnalyserNode da Web Audio API.
 */
class AudioSpectrumExtractor {
  constructor(fftSize = 2048, smoothing = 0.78, minDb = -100, maxDb = -30) {
    if ((fftSize & (fftSize - 1)) !== 0) {
      throw new Error('fftSize must be a power of 2');
    }
    this.fftSize = fftSize;
    this.binCount = fftSize >> 1;
    this.smoothing = smoothing;
    this.minDb = minDb;
    this.maxDb = maxDb;

    this.window = new Float32Array(fftSize);
    for (let i = 0; i < fftSize; i++) {
      const x = (2 * Math.PI * i) / (fftSize - 1);
      this.window[i] = 0.42 - 0.5 * Math.cos(x) + 0.08 * Math.cos(2 * x);
    }

    this.re = new Float32Array(fftSize);
    this.im = new Float32Array(fftSize);
    this.smoothedMag = new Float32Array(this.binCount);

    // Pré-calcula tabela de bit-reversal
    this.bitRev = new Uint32Array(fftSize);
    const bits = Math.log2(fftSize);
    for (let i = 0; i < fftSize; i++) {
      let rev = 0;
      for (let b = 0; b < bits; b++) {
        rev = (rev << 1) | ((i >> b) & 1);
      }
      this.bitRev[i] = rev;
    }

    // Pré-calcula twiddle factors por estágio
    this.cosTable = new Float32Array(fftSize >> 1);
    this.sinTable = new Float32Array(fftSize >> 1);
    for (let i = 0; i < (fftSize >> 1); i++) {
      const angle = (-2 * Math.PI * i) / fftSize;
      this.cosTable[i] = Math.cos(angle);
      this.sinTable[i] = Math.sin(angle);
    }
  }

  /**
   * Recebe `fftSize` amostras PCM (-1..1) e devolve `Uint8Array(fftSize/2)` (0..255).
   */
  compute(samples) {
    const N = this.fftSize;
    const re = this.re;
    const im = this.im;

    for (let i = 0; i < N; i++) {
      const j = this.bitRev[i];
      re[j] = (samples[i] || 0) * this.window[i];
      im[j] = 0;
    }

    for (let size = 2; size <= N; size <<= 1) {
      const half = size >> 1;
      const step = N / size;
      for (let i = 0; i < N; i += size) {
        for (let j = 0; j < half; j++) {
          const tw = j * step;
          const cos = this.cosTable[tw];
          const sin = this.sinTable[tw];
          const evenIdx = i + j;
          const oddIdx = evenIdx + half;

          const tre = re[oddIdx] * cos - im[oddIdx] * sin;
          const tim = re[oddIdx] * sin + im[oddIdx] * cos;

          re[oddIdx] = re[evenIdx] - tre;
          im[oddIdx] = im[evenIdx] - tim;
          re[evenIdx] += tre;
          im[evenIdx] += tim;
        }
      }
    }

    const out = new Uint8Array(this.binCount);
    const dbRange = this.maxDb - this.minDb;
    const oneMinusAlpha = 1 - this.smoothing;
    // Normalização aproximando energia da janela Blackman para escala do AnalyserNode
    const scale = 2 / N;

    for (let k = 0; k < this.binCount; k++) {
      const mag = Math.hypot(re[k], im[k]) * scale;
      const prev = this.smoothedMag[k];
      const smoothed = this.smoothing * prev + oneMinusAlpha * mag;
      this.smoothedMag[k] = smoothed;

      const db = smoothed > 1e-12 ? 20 * Math.log10(smoothed) : this.minDb;
      const norm = (db - this.minDb) / dbRange;
      const byte = Math.round(Math.max(0, Math.min(1, norm)) * 255);
      out[k] = byte;
    }

    return out;
  }
}

module.exports = { AudioSpectrumExtractor };
