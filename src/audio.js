// Procedural spatial Web Audio API synthesizer for Cinderline.

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.initialized = false;

    this.chugTimer = 0;
    this.chugPhase = 0;
    this.windGain = null;
    this.fireGain = null;
  }

  ensureInit() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.45;
      this.master.connect(this.ctx.destination);

      // Shared 2-second white noise buffer
      const sr = this.ctx.sampleRate;
      const len = sr * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, sr);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Subtle desolate ambient wind bed
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.noiseBuffer;
      windSrc.loop = true;
      const windFilter = this.ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 1.6;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.04;
      windSrc.connect(windFilter);
      windFilter.connect(this.windGain);
      this.windGain.connect(this.master);
      windSrc.start();

      // Continuous subtle firebox rumble
      const fireSrc = this.ctx.createBufferSource();
      fireSrc.buffer = this.noiseBuffer;
      fireSrc.loop = true;
      const fireFilter = this.ctx.createBiquadFilter();
      fireFilter.type = 'lowpass';
      fireFilter.frequency.value = 260;
      this.fireGain = this.ctx.createGain();
      this.fireGain.gain.value = 0.0;
      fireSrc.connect(fireFilter);
      fireFilter.connect(this.fireGain);
      this.fireGain.connect(this.master);
      fireSrc.start();

      this.initialized = true;
    } catch {
      // AudioContext blocked or unsupported
    }
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.45, this.ctx.currentTime, 0.04);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  gainByDistance(wx, wDist, px, pDist, maxDist = 90) {
    const dx = wx - px;
    const dz = wDist - pDist;
    const d = Math.hypot(dx, dz);
    if (d >= maxDist) return 0;
    const t = 1 - d / maxDist;
    return t * t;
  }

  updateContinuous(dt, train, player, paused) {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (paused) {
      this.fireGain?.gain.setTargetAtTime(0, now, 0.08);
      this.windGain?.gain.setTargetAtTime(0.01, now, 0.1);
      return;
    }

    const distToCab = Math.hypot(player.x, player.dist - train.dist);
    const cabProx = Math.max(0, 1 - distToCab / 35);
    const fireLevel = (train.boilerFuel > 0 ? 0.045 : 0.006) * cabProx;
    this.fireGain?.gain.setTargetAtTime(fireLevel, now, 0.12);

    const absSpeed = Math.abs(train.speed);
    this.windGain?.gain.setTargetAtTime(0.035 + Math.min(0.11, absSpeed * 0.0011), now, 0.12);

    // Steam chug cadence scales with train speed
    if (absSpeed > 1.2 && train.boilerFuel > 0) {
      const chugsPerSec = Math.min(11.5, 1.8 + absSpeed * 0.11);
      this.chugTimer += dt * chugsPerSec;
      if (this.chugTimer >= 1) {
        this.chugTimer -= Math.floor(this.chugTimer);
        this.chugPhase = (this.chugPhase + 1) % 4;
        const prox = this.gainByDistance(0, train.dist - 3, player.x, player.dist, 120);
        if (prox > 0.02) {
          this.playSteamChug(prox, absSpeed, this.chugPhase === 0 ? 1.15 : 0.85);
        }
      }
    }
  }

  playSteamChug(prox, speed, accent = 1) {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = Math.min(1100, 320 + speed * 8);
    filter.Q.value = 1.4;

    const g = this.ctx.createGain();
    const vol = Math.min(0.24, 0.11 * prox * accent);
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + 0.018);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(now, Math.random() * 0.8, 0.16);
  }

  playWhistle(prox = 1) {
    this.ensureInit();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = [293.66, 369.99, 440.0]; // D4 - F#4 - A4 heavy brass chord
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f * 0.985, now);
      osc.frequency.linearRampToValueAtTime(f, now + 0.09);
      osc.frequency.linearRampToValueAtTime(f * 0.99, now + 1.05);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1350;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(0.11 * prox, now + 0.08);
      g.gain.setValueAtTime(0.1 * prox, now + 0.72);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 1.15);

      osc.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 1.18);
    }

    // Steam release hiss
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1800;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.exponentialRampToValueAtTime(0.12 * prox, now + 0.06);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
      n.connect(hp);
      hp.connect(ng);
      ng.connect(this.master);
      n.start(now, 0, 1.12);
    }
  }

  playAirBrake() {
    this.ensureInit();
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2400, now);
    hp.frequency.exponentialRampToValueAtTime(950, now + 0.55);
    hp.Q.value = 0.9;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.28, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

    src.connect(hp);
    hp.connect(g);
    g.connect(this.master);
    src.start(now, 0, 0.6);
  }

  playThrottleClick() {
    this.ensureInit();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.06);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playFireboxStoke() {
    this.ensureInit();
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(620, now);
    lp.frequency.linearRampToValueAtTime(240, now + 0.5);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.32, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.master);
    src.start(now, 0, 0.56);
  }

  playWeld() {
    this.ensureInit();
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Clank
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.16);

    // Arc sizzle
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3400;
    bp.Q.value = 2.0;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.exponentialRampToValueAtTime(0.22, now + 0.04);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.master);
    src.start(now, 0.2, 0.36);
  }

  playGunshot(kind = 'revolver', gainScale = 1.0) {
    this.ensureInit();
    if (!this.ctx || !this.noiseBuffer || gainScale <= 0.01) return;
    const now = this.ctx.currentTime;

    const specs = {
      flintlock: { freq: 1100, dur: 0.24, punch: 150, vol: 0.36 },
      revolver: { freq: 1350, dur: 0.2, punch: 175, vol: 0.34 },
      blunderbuss: { freq: 720, dur: 0.38, punch: 110, vol: 0.45 },
      rifle: { freq: 1650, dur: 0.28, punch: 210, vol: 0.4 },
      steam_repeater: { freq: 1800, dur: 0.17, punch: 240, vol: 0.32 },
      gatling: { freq: 1450, dur: 0.12, punch: 190, vol: 0.22 },
    };
    const s = specs[kind] || specs.revolver;

    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(s.freq * 2.1, now);
    lp.frequency.exponentialRampToValueAtTime(240, now + s.dur);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(s.vol * gainScale, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + s.dur);
    n.connect(lp);
    lp.connect(ng);
    ng.connect(this.master);
    n.start(now, Math.random() * 0.4, s.dur + 0.02);

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(s.punch, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(s.vol * 0.9 * gainScale, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(og);
    og.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playMelee(hitType = 'swing') {
    this.ensureInit();
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    if (hitType === 'swing') {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(600, now);
      bp.frequency.exponentialRampToValueAtTime(260, now + 0.15);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      n.connect(bp);
      bp.connect(g);
      g.connect(this.master);
      n.start(now, 0, 0.17);
    } else if (hitType === 'metal') {
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.16);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.19);
    } else {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.1);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.3, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.12);
    }
  }

  playHitmarker(isHeadshot = false) {
    this.ensureInit();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = isHeadshot ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(isHeadshot ? 1480 : 880, now);
    osc.frequency.exponentialRampToValueAtTime(isHeadshot ? 1960 : 640, now + 0.055);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(isHeadshot ? 0.24 : 0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playReload() {
    this.ensureInit();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const offset of [0, 0.16]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(offset === 0 ? 520 : 760, now + offset);
      osc.frequency.exponentialRampToValueAtTime(240, now + offset + 0.05);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.15, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.06);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now + offset);
      osc.stop(now + offset + 0.07);
    }
  }

  playExplosion(gainScale = 1.0) {
    this.ensureInit();
    if (!this.ctx || !this.noiseBuffer || gainScale <= 0.01) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 0.55);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.5 * gainScale, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    osc.connect(og);
    og.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.62);

    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(920, now);
    lp.frequency.exponentialRampToValueAtTime(140, now + 0.75);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.45 * gainScale, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    n.connect(lp);
    lp.connect(ng);
    ng.connect(this.master);
    n.start(now, 0, 0.82);
  }

  playSmelt() {
    this.ensureInit();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playFireboxStoke();
    for (const [idx, freq] of [740, 987, 1318].entries()) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + 0.08 + idx * 0.055);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.16, now + 0.08 + idx * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.35 + idx * 0.055);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now + 0.08 + idx * 0.055);
      osc.stop(now + 0.4 + idx * 0.055);
    }
  }

  playBloodMoonHorn() {
    this.ensureInit();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const freq of [65.4, 98.0, 123.5]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 0.94, now + 2.2);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(0.16, now + 0.35);
      g.gain.exponentialRampToValueAtTime(0.001, now + 2.3);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 2.35);
    }
  }

  playCrank() {
    this.ensureInit();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.linearRampToValueAtTime(145, now + 0.14);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.18);
  }
}

export const sound = new SoundEngine();
