/**
 * Bidirectional 16kHz PCM mic capture, 24kHz PCM gapless playback engine,
 * and subtle cinematic digital pulse synthesizer with automatic voice ducking.
 */
export class AudioEngine {
  constructor({ onMicChunk, onError } = {}) {
    this.onMicChunk = onMicChunk || (() => {});
    this.onError = onError || ((e) => console.error(e));

    this.ctx = null;
    this.micStream = null;
    this.micSource = null;
    this.micProcessor = null;
    this.micSilentGain = null;
    this.micAnalyser = null;
    this._workletLoaded = false;
    this.micMuted = false;
    this.micActive = false;

    this.outAnalyser = null;
    this.outGain = null;
    this.nextPlayTime = 0;
    this.activeSources = new Set();

    // Ambient digital pulse engine (quiet bedrock + rhythmic synapse pulses, auto-ducks under Lina's voice)
    this.pulseEnabled = true;
    this.pulseBaseVolume = 0.16; // User-scaled 0..1 -> kept strictly gentle compared to Lina's voice (1.0)
    this.pulseMasterGain = null;
    this.droneOscA = null;
    this.droneOscB = null;
    this.pulseTimer = null;
    this.currentPhase = 'idle';

    this._micFreqData = new Uint8Array(64);
    this._outFreqData = new Uint8Array(64);
  }

  async ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    if (!this.outAnalyser) {
      this.outAnalyser = this.ctx.createAnalyser();
      this.outAnalyser.fftSize = 128;
      this.outAnalyser.smoothingTimeConstant = 0.65;
      this.outGain = this.ctx.createGain();
      this.outGain.gain.value = 1.0;
      this.outGain.connect(this.outAnalyser);
      this.outAnalyser.connect(this.ctx.destination);
      this._outFreqData = new Uint8Array(this.outAnalyser.frequencyBinCount);
    }
    if (!this.pulseMasterGain) {
      this.pulseMasterGain = this.ctx.createGain();
      this.pulseMasterGain.gain.value = this.pulseEnabled ? this._targetPulseGain() : 0.0;
      this.pulseMasterGain.connect(this.ctx.destination);
    }
    if (this.pulseEnabled && !this.pulseTimer) {
      this._startAmbientPulses();
    }
    return this.ctx;
  }

  _targetPulseGain() {
    if (!this.pulseEnabled) return 0.0;
    // Always keep background digital pulses markedly quieter than Lina's speech (1.0)
    const maxBed = 0.22 * clamp01(this.pulseBaseVolume);
    return this.isOutputPlaying() ? maxBed * 0.24 : maxBed;
  }

  setPulseEnabled(enabled) {
    this.pulseEnabled = Boolean(enabled);
    if (!this.pulseEnabled) {
      this._stopAmbientPulses();
    } else if (this.ctx) {
      this._startAmbientPulses();
    }
  }

  setPulseVolume(vol) {
    this.pulseBaseVolume = clamp01(Number(vol));
    this._updateDucking();
  }

  setPhase(phase) {
    this.currentPhase = phase || 'idle';
  }

  _updateDucking() {
    if (!this.ctx || !this.pulseMasterGain) return;
    const target = this._targetPulseGain();
    this.pulseMasterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
  }

  _startAmbientPulses() {
    if (!this.ctx || !this.pulseMasterGain || this.pulseTimer) return;

    // Subtle deep workstation core resonance (soft low-passed dual sine)
    try {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 135;
      const droneGain = this.ctx.createGain();
      droneGain.gain.value = 0.045;
      filter.connect(droneGain);
      droneGain.connect(this.pulseMasterGain);

      this.droneOscA = this.ctx.createOscillator();
      this.droneOscA.type = 'sine';
      this.droneOscA.frequency.value = 55.0; // Warm sub-harmonic A1

      this.droneOscB = this.ctx.createOscillator();
      this.droneOscB.type = 'triangle';
      this.droneOscB.frequency.value = 82.41; // Subtle fifth harmonic

      this.droneOscA.connect(filter);
      this.droneOscB.connect(filter);
      this.droneOscA.start();
      this.droneOscB.start();
      this._droneFilter = filter;
      this._droneGain = droneGain;
    } catch {
      // Ignore if AudioContext not ready
    }

    // Rhythmic digital neural heartbeat / telemetry pulse loop
    let step = 0;
    const scheduleNext = () => {
      if (!this.pulseEnabled || !this.ctx || !this.pulseMasterGain) return;
      this._triggerSingleDigitalPulse(step);
      step = (step + 1) % 8;

      const isActiveWork = this.currentPhase === 'thinking' || this.currentPhase === 'executing';
      const intervalMs = isActiveWork ? 420 : 880;
      this.pulseTimer = setTimeout(scheduleNext, intervalMs);
    };
    this.pulseTimer = setTimeout(scheduleNext, 350);
  }

  _triggerSingleDigitalPulse(step) {
    if (!this.ctx || !this.pulseMasterGain || this.ctx.state !== 'running') return;
    this._updateDucking();

    const now = this.ctx.currentTime;
    const isThinking = this.currentPhase === 'thinking' || this.currentPhase === 'executing';

    // Low heartbeat thump on downbeats (steps 0 and 4)
    if (step % 4 === 0) {
      const sub = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(92, now);
      sub.frequency.exponentialRampToValueAtTime(42, now + 0.16);
      subGain.gain.setValueAtTime(0.0001, now);
      subGain.gain.exponentialRampToValueAtTime(0.11, now + 0.015);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      sub.connect(subGain);
      subGain.connect(this.pulseMasterGain);
      sub.start(now);
      sub.stop(now + 0.26);
    }

    // Soft crystalline digital radar / synapse ping
    const pingFreqs = isThinking ? [660, 880, 987.77, 1174.66] : [440, 523.25, 659.25, 587.33];
    const freq = pingFreqs[step % pingFreqs.length];
    const ping = this.ctx.createOscillator();
    const pingGain = this.ctx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(freq, now + 0.04);

    const peak = isThinking ? 0.052 : (step % 2 === 0 ? 0.036 : 0.02);
    pingGain.gain.setValueAtTime(0.0001, now + 0.04);
    pingGain.gain.exponentialRampToValueAtTime(peak, now + 0.055);
    pingGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    ping.connect(pingGain);
    pingGain.connect(this.pulseMasterGain);
    ping.start(now + 0.04);
    ping.stop(now + 0.24);
  }

  _stopAmbientPulses() {
    if (this.pulseTimer) {
      clearTimeout(this.pulseTimer);
      this.pulseTimer = null;
    }
    for (const osc of [this.droneOscA, this.droneOscB]) {
      if (osc) {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // Ignore
        }
      }
    }
    this.droneOscA = null;
    this.droneOscB = null;
    this._updateDucking();
  }

  async startMic() {
    if (this.micActive) return true;
    try {
      const ctx = await this.ensureContext();
      this.micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

      this.micSource = ctx.createMediaStreamSource(this.micStream);
      this.micAnalyser = ctx.createAnalyser();
      this.micAnalyser.fftSize = 128;
      this.micAnalyser.smoothingTimeConstant = 0.72;
      this._micFreqData = new Uint8Array(this.micAnalyser.frequencyBinCount);
      this.micSource.connect(this.micAnalyser);

      if (!this._workletLoaded) {
        const workletCode = `
          class Pcm16kProcessor extends AudioWorkletProcessor {
            constructor() {
              super();
              this.buffer = [];
              this.inputSampleRate = sampleRate;
              this.targetSampleRate = 16000;
            }
            process(inputs) {
              const input = inputs[0];
              if (!input || !input[0]) return true;
              const channel = input[0];
              const ratio = this.inputSampleRate / this.targetSampleRate;
              for (let i = 0; i < channel.length; i += ratio) {
                const idx = Math.floor(i);
                const sample = Math.max(-1, Math.min(1, channel[idx]));
                this.buffer.push(sample < 0 ? sample * 0x8000 : sample * 0x7fff);
              }
              if (this.buffer.length >= 1600) {
                const chunk = new Int16Array(this.buffer.splice(0, 1600));
                this.port.postMessage(chunk.buffer, [chunk.buffer]);
              }
              return true;
            }
          }
          registerProcessor('pcm16k-processor', Pcm16kProcessor);
        `;

        const blob = new Blob([workletCode], { type: 'application/javascript' });
        const url = URL.createObjectURL(blob);
        try {
          await ctx.audioWorklet.addModule(url);
          this._workletLoaded = true;
        } finally {
          URL.revokeObjectURL(url);
        }
      }

      const workletNode = new AudioWorkletNode(ctx, 'pcm16k-processor');
      workletNode.port.onmessage = (ev) => {
        if (this.micMuted || !this.micActive) return;
        const b64 = arrayBufferToBase64(ev.data);
        this.onMicChunk(b64);
      };
      this.micSource.connect(workletNode);
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;
      workletNode.connect(silentGain);
      silentGain.connect(ctx.destination);
      this.micProcessor = workletNode;
      this.micSilentGain = silentGain;

      this.micActive = true;
      return true;
    } catch (err) {
      this.onError(err);
      return false;
    }
  }

  stopMic() {
    this.micActive = false;
    if (this.micProcessor) {
      try {
        this.micProcessor.port.onmessage = null;
        this.micProcessor.disconnect();
      } catch {
        // Ignore
      }
      this.micProcessor = null;
    }
    if (this.micSilentGain) {
      try {
        this.micSilentGain.disconnect();
      } catch {
        // Ignore
      }
      this.micSilentGain = null;
    }
    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {
        // Ignore
      }
      this.micSource = null;
    }
    if (this.micStream) {
      for (const track of this.micStream.getTracks()) {
        track.stop();
      }
      this.micStream = null;
    }
  }

  setMicMuted(muted) {
    this.micMuted = Boolean(muted);
  }

  async suspendForSleep() {
    this.stopMic();
    this.interruptOutput();
    if (this.ctx && this.ctx.state === 'running') {
      try {
        await this.ctx.suspend();
      } catch {
        // Ignore suspend failure
      }
    }
  }

  async resumeFromSleep() {
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // Ignore resume failure
      }
    }
    if (this.pulseEnabled && this.ctx && !this.pulseTimer) {
      this._startAmbientPulses();
    }
    this._updateDucking();
  }

  /**
   * Queue 24kHz Int16 mono PCM base64 audio from Gemini Live for gapless playback.
   */
  async enqueuePcm24k(base64Data) {
    if (!base64Data) return;
    const ctx = await this.ensureContext();
    const bytes = base64ToUint8Array(base64Data);
    const sampleCount = Math.floor(bytes.byteLength / 2);
    if (sampleCount === 0) return;

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const float32 = new Float32Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      float32[i] = view.getInt16(i * 2, true) / 32768.0;
    }

    const buffer = ctx.createBuffer(1, sampleCount, 24000);
    buffer.copyToChannel(float32, 0);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.outGain);

    const now = ctx.currentTime;
    if (this.nextPlayTime < now + 0.01) {
      this.nextPlayTime = now + 0.03;
    }
    src.start(this.nextPlayTime);
    this.nextPlayTime += buffer.duration;

    this.activeSources.add(src);
    this._updateDucking();
    src.onended = () => {
      this.activeSources.delete(src);
      this._updateDucking();
    };
  }

  interruptOutput() {
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // Ignore
      }
    }
    this.activeSources.clear();
    if (this.ctx) {
      this.nextPlayTime = this.ctx.currentTime;
    }
    this._updateDucking();
  }

  isOutputPlaying() {
    if (!this.ctx) return false;
    return this.activeSources.size > 0 || this.nextPlayTime > this.ctx.currentTime + 0.04;
  }

  getTelemetryLevels() {
    let micLevel = 0;
    let voiceLevel = 0;
    let voiceLow = 0;
    let voiceMid = 0;
    let voiceHigh = 0;

    if (this.micAnalyser && this.micActive && !this.micMuted) {
      this.micAnalyser.getByteFrequencyData(this._micFreqData);
      let sum = 0;
      for (let i = 0; i < this._micFreqData.length; i++) {
        sum += this._micFreqData[i];
      }
      micLevel = Math.min(1, (sum / this._micFreqData.length) / 96);
    }

    if (this.outAnalyser && this.isOutputPlaying()) {
      this.outAnalyser.getByteFrequencyData(this._outFreqData);
      const n = this._outFreqData.length;
      let total = 0;
      let low = 0;
      let mid = 0;
      let high = 0;
      const b1 = Math.floor(n * 0.2);
      const b2 = Math.floor(n * 0.6);

      for (let i = 0; i < n; i++) {
        const v = this._outFreqData[i] / 255;
        total += v;
        if (i < b1) low += v;
        else if (i < b2) mid += v;
        else high += v;
      }

      voiceLevel = Math.min(1, (total / n) * 2.4);
      voiceLow = Math.min(1, (low / Math.max(1, b1)) * 2.2);
      voiceMid = Math.min(1, (mid / Math.max(1, b2 - b1)) * 2.5);
      voiceHigh = Math.min(1, (high / Math.max(1, n - b2)) * 2.8);
    }

    return { micLevel, voiceLevel, voiceLow, voiceMid, voiceHigh };
  }

  async playCue(type = 'wake') {
    try {
      const ctx = await this.ensureContext();
      const now = ctx.currentTime;
      const freqs =
        type === 'wake'
          ? [440, 659.25, 880, 1318.5]
          : type === 'tool'
            ? [587.33, 880]
            : [320, 210];

      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type === 'abort' ? 'sawtooth' : 'sine';
        const start = now + idx * 0.065;
        osc.frequency.setValueAtTime(f, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.048, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.26);
      });
    } catch {
      // Ignore audio cue failures before gesture
    }
  }
}

function clamp01(v) {
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUint8Array(base64) {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
