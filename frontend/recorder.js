/**
 * recorder.js — MediaRecorder wrapper with client-side WebM→WAV conversion.
 *
 * Chrome records as audio/webm;codecs=opus by default.
 * We convert to WAV client-side using AudioContext so the backend
 * receives a clean PCM WAV file without needing ffmpeg.
 */

class VoiceRecorder {
  /**
   * @param {object}   opts
   * @param {number}   opts.maxSeconds   - Auto-stop after N seconds (default 7)
   * @param {number}   opts.barSeconds   - Duration used for progress bar (default 7)
   * @param {Function} opts.onTick       - Called every second with (elapsed, barPct)
   * @param {Function} opts.onWaveform   - Called with Float32Array of audio level data
   */
  constructor(opts = {}) {
    this.maxSeconds  = opts.maxSeconds  || 7;
    this.barSeconds  = opts.barSeconds  || 7;
    this.onTick      = opts.onTick      || (() => {});
    this.onWaveform  = opts.onWaveform  || (() => {});

    this._chunks   = [];
    this._stream   = null;
    this._recorder = null;
    this._interval = null;
    this._elapsed  = 0;
    this._resolve  = null;

    // Web Audio for live waveform visualisation
    this._audioCtx   = null;
    this._analyser   = null;
    this._waveTimer  = null;
  }

  /** Start recording. Returns a Promise<Blob> (webm) resolved when stopped. */
  async start() {
    this._stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
      video: false,
    });

    // Set up analyser for live waveform
    this._audioCtx = new AudioContext();
    const src      = this._audioCtx.createMediaStreamSource(this._stream);
    this._analyser = this._audioCtx.createAnalyser();
    this._analyser.fftSize = 256;
    src.connect(this._analyser);

    this._waveTimer = setInterval(() => {
      const buf = new Float32Array(this._analyser.frequencyBinCount);
      this._analyser.getFloatTimeDomainData(buf);
      this.onWaveform(buf);
    }, 50);

    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';

    this._recorder = new MediaRecorder(this._stream, { mimeType });
    this._chunks   = [];
    this._elapsed  = 0;

    this._recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this._chunks.push(e.data);
    };

    this._recorder.start(100);

    this._interval = setInterval(() => {
      this._elapsed++;
      const pct = Math.min((this._elapsed / this.barSeconds) * 100, 100);
      this.onTick(this._elapsed, pct);
      if (this._elapsed >= this.maxSeconds) this.stop();
    }, 1000);

    return new Promise((resolve) => {
      this._recorder.onstop = () => {
        clearInterval(this._interval);
        clearInterval(this._waveTimer);
        this._stream.getTracks().forEach((t) => t.stop());
        if (this._audioCtx) this._audioCtx.close();
        const blob = new Blob(this._chunks, { type: this._recorder.mimeType });
        resolve(blob);
      };
    });
  }

  /** Stop recording early (also called automatically at maxSeconds). */
  stop() {
    clearInterval(this._interval);
    clearInterval(this._waveTimer);
    if (this._recorder && this._recorder.state !== 'inactive') {
      this._recorder.stop();
    }
  }

  /**
   * Convert a webm Blob to a WAV Blob using AudioContext.
   * @param {Blob} webmBlob
   * @returns {Promise<Blob>}
   */
  async toWavBlob(webmBlob) {
    const arrayBuf = await webmBlob.arrayBuffer();
    const tmpCtx   = new AudioContext();
    const decoded  = await tmpCtx.decodeAudioData(arrayBuf);
    tmpCtx.close();
    const wavBuf = this._encodeWAV(decoded);
    return new Blob([wavBuf], { type: 'audio/wav' });
  }

  /**
   * Encode an AudioBuffer as a 16-bit mono PCM WAV ArrayBuffer.
   * @param {AudioBuffer} audioBuffer
   * @returns {ArrayBuffer}
   */
  _encodeWAV(audioBuffer) {
    const sampleRate  = audioBuffer.sampleRate;
    // Downmix to mono by averaging all channels
    const numChannels = audioBuffer.numberOfChannels;
    const length      = audioBuffer.length;
    const samples     = new Float32Array(length);

    for (let ch = 0; ch < numChannels; ch++) {
      const chData = audioBuffer.getChannelData(ch);
      for (let i = 0; i < length; i++) samples[i] += chData[i];
    }
    for (let i = 0; i < length; i++) samples[i] /= numChannels;

    const buffer = new ArrayBuffer(44 + length * 2);
    const view   = new DataView(buffer);

    const writeStr = (off, s) =>
      [...s].forEach((c, i) => view.setUint8(off + i, c.charCodeAt(0)));

    const clip = (v) => Math.max(-1, Math.min(1, v));

    writeStr(0, 'RIFF');
    view.setUint32(4,  36 + length * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);           // PCM chunk size
    view.setUint16(20, 1,  true);           // PCM format
    view.setUint16(22, 1,  true);           // 1 channel (mono)
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true); // byte rate
    view.setUint16(32, 2, true);            // block align
    view.setUint16(34, 16, true);           // 16-bit
    writeStr(36, 'data');
    view.setUint32(40, length * 2, true);

    for (let i = 0; i < length; i++) {
      view.setInt16(44 + i * 2, clip(samples[i]) * 0x7fff, true);
    }

    return buffer;
  }
}
