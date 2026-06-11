// ============ WebAudio synth: SFX + music, no assets ============

class AudioFX {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.muted = false;
    this._musicTimer = null;
    this._step = 0;
    this._nextT = 0;
    this._kind = null;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return true; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      // gentle limiter so explosions don't clip
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 8; comp.attack.value = 0.002; comp.release.value = 0.18;
      this.master.connect(comp); comp.connect(this.ctx.destination);
      this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = 0.9; this.sfxGain.connect(this.master);
      this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = 0.34; this.musicGain.connect(this.master);
      // shared noise buffer
      const len = this.ctx.sampleRate * 1.2;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return true;
    } catch (e) { console.warn('audio unavailable', e); return false; }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.ctx.currentTime, 0.02);
    return this.muted;
  }

  // ---- primitives ----
  _osc(type, f0, f1, dur, vol, { dest = null, slideExp = false, delay = 0 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    if (f1 != null) {
      if (slideExp) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      else o.frequency.linearRampToValueAtTime(Math.max(20, f1), t + dur);
    }
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.sfxGain);
    o.start(t); o.stop(t + dur + 0.02);
  }

  _noise(dur, vol, { f0 = 8000, f1 = 200, q = 0.8, type = 'lowpass', delay = 0, dest = null } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.6 + Math.random() * 0.8;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest || this.sfxGain);
    src.start(t); src.stop(t + dur + 0.02);
  }

  // ---- SFX ----
  ui() { this._osc('square', 880, 1320, 0.07, 0.12); }
  equip() { this._osc('square', 520, 780, 0.05, 0.1); this._osc('square', 1040, 1560, 0.06, 0.08, { delay: 0.05 }); }
  shot(kind) {
    if (kind === 'lance') { this._osc('sawtooth', 1400, 90, 0.3, 0.3, { slideExp: true }); this._noise(0.18, 0.18, { f0: 9000, f1: 800 }); }
    else if (kind === 'splitter') { this._noise(0.12, 0.26, { f0: 5200, f1: 600 }); this._osc('square', 420, 160, 0.12, 0.16, { slideExp: true }); }
    else if (kind === 'storm') { this._osc('sawtooth', 700, 1500, 0.16, 0.1); this._noise(0.12, 0.08, { f0: 4000, f1: 1500 }); }
    else { this._osc('square', 980, 240, 0.13, 0.2, { slideExp: true }); }
  }
  podShot() { this._osc('square', 1300, 500, 0.08, 0.1, { slideExp: true }); }
  bombThrow() { this._noise(0.25, 0.1, { f0: 1200, f1: 3500, type: 'bandpass' }); }
  podDeploy() { this._osc('triangle', 300, 900, 0.22, 0.14); }
  explosion(big = 1) {
    this._noise(0.55 * big, 0.55, { f0: 3000, f1: 60 });
    this._osc('sine', 130, 32, 0.5 * big, 0.5, { slideExp: true });
    this._osc('sawtooth', 220, 40, 0.32 * big, 0.18, { slideExp: true });
  }
  hit() { this._noise(0.07, 0.3, { f0: 6000, f1: 1200 }); this._osc('square', 320, 110, 0.08, 0.2, { slideExp: true }); }
  hurt() { this._noise(0.1, 0.32, { f0: 4000, f1: 500 }); this._osc('sawtooth', 240, 70, 0.14, 0.24, { slideExp: true }); }
  jump() { this._noise(0.14, 0.1, { f0: 900, f1: 3200, type: 'bandpass' }); }
  dash() { this._noise(0.2, 0.2, { f0: 600, f1: 5000, type: 'bandpass', q: 1.4 }); }
  land() { this._noise(0.09, 0.16, { f0: 800, f1: 120 }); }
  down() {
    this._osc('square', 520, 520, 0.12, 0.22); this._osc('square', 392, 392, 0.14, 0.22, { delay: 0.13 });
    this._osc('square', 262, 262, 0.3, 0.24, { delay: 0.27 });
    this._noise(0.4, 0.2, { f0: 2500, f1: 100 });
  }
  launch() { this._noise(0.7, 0.3, { f0: 400, f1: 6000, type: 'bandpass', q: 1.2 }); this._osc('sawtooth', 80, 700, 0.7, 0.16); }
  ready() { this._osc('square', 660, 660, 0.12, 0.18); }
  go() { this._osc('square', 660, 990, 0.4, 0.24); this._noise(0.3, 0.18, { f0: 3000, f1: 400 }); }
  win() {
    const n = [523, 659, 784, 1047];
    n.forEach((f, i) => this._osc('square', f, f, 0.34, 0.16, { delay: i * 0.12 }));
    this._osc('triangle', 262, 262, 1.0, 0.12, { delay: 0.36 });
  }
  lose() {
    const n = [392, 330, 262, 196];
    n.forEach((f, i) => this._osc('sawtooth', f, f * 0.97, 0.4, 0.13, { delay: i * 0.18 }));
  }

  // ---- music: tiny step sequencer ----
  playMusic(kind) {
    if (!this.ctx) return;
    this.stopMusic();
    this._kind = kind;
    this._step = 0;
    this._nextT = this.ctx.currentTime + 0.06;
    this._musicTimer = setInterval(() => this._schedule(), 40);
  }
  stopMusic() { if (this._musicTimer) { clearInterval(this._musicTimer); this._musicTimer = null; } }

  _schedule() {
    if (!this.ctx) return;
    const bpm = this._kind === 'battle' ? 132 : 92;
    const spb = 60 / bpm / 4; // 16th
    while (this._nextT < this.ctx.currentTime + 0.14) {
      this._playStep(this._step % 32, this._nextT);
      this._nextT += spb;
      this._step++;
    }
  }

  _playStep(s, t) {
    const delay = Math.max(0, t - this.ctx.currentTime);
    const M = { dest: this.musicGain, delay };
    if (this._kind === 'battle') {
      // kick
      if (s % 8 === 0 || s === 22) this._osc('sine', 140, 38, 0.22, 0.8, { ...M, slideExp: true });
      // snare
      if (s % 16 === 8) this._noise(0.14, 0.3, { f0: 3500, f1: 900, ...M });
      // hats
      if (s % 2 === 0) this._noise(0.04, s % 8 === 4 ? 0.14 : 0.08, { f0: 9000, f1: 7000, type: 'highpass', ...M });
      // bass line (A minor-ish drive)
      const bassSeq = [55, 55, 0, 55, 0, 82.4, 55, 0, 65.4, 0, 55, 55, 0, 49, 0, 73.4];
      const b = bassSeq[s % 16];
      if (b) this._osc('sawtooth', b, b, 0.16, 0.3, M);
      // arp sparkle every other bar
      if (Math.floor(s / 16) % 2 === 1 && s % 2 === 0) {
        const arp = [440, 523, 659, 880, 659, 523];
        this._osc('square', arp[(s / 2) % 6 | 0], null, 0.09, 0.05, M);
      }
    } else { // title pad
      if (s % 32 === 0) {
        [220, 277, 330, 415].forEach((f) => this._osc('triangle', f, f * 1.004, 2.0, 0.07, M));
      }
      if (s % 8 === 0) this._osc('sine', 110, 110, 0.8, 0.12, M);
      if (s % 4 === 2) this._noise(0.05, 0.03, { f0: 8000, f1: 6000, type: 'highpass', ...M });
    }
  }
}

export const audio = new AudioFX();
