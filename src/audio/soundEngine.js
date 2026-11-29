// Generative Web Audio Engine for Waking & Dream Modes
// Features: 2.4s Stereo Convolution Reverb, Ping-Pong Delay,
// Waking Mode generative glass-harp & tactile UI ticks,
// Dream Mode 108 BPM chiptune-ambient arpeggio & bass progression.

export class DreamSoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.dry = null;
    this.wet = null;
    this.reverb = null;
    this.enabled = false;
    this.mode = 'waking'; // 'waking' | 'dream'

    this.schedulerId = null;
    this.step = 0;
    this.wakingTimer = null;
    this.chargeOsc = null;
    this.chargeGain = null;
  }

  _ensure() {
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();

    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.25;

    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0001;
    comp.connect(this.master);
    this.master.connect(this.ctx.destination);
    this.bus = comp;

    // Dry bus
    this.dry = this.ctx.createGain();
    this.dry.gain.value = 0.85;
    this.dry.connect(this.bus);

    // 2.4s Stereo Convolution Reverb (exponentially decaying lush air tail)
    this.reverb = this.ctx.createConvolver();
    const len = Math.floor(this.ctx.sampleRate * 2.4);
    const imp = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = imp.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.8);
      }
    }
    this.reverb.buffer = imp;

    this.wet = this.ctx.createGain();
    this.wet.gain.value = 0.42;
    this.reverb.connect(this.wet);
    this.wet.connect(this.bus);

    // Subtle stereo echo delay
    this.delay = this.ctx.createDelay(1.0);
    this.delay.delayTime.value = 0.278; // dotted-8th at 108 BPM
    const fb = this.ctx.createGain();
    fb.gain.value = 0.28;
    const dFilter = this.ctx.createBiquadFilter();
    dFilter.type = 'lowpass';
    dFilter.frequency.value = 2400;
    this.delay.connect(dFilter);
    dFilter.connect(fb);
    fb.connect(this.delay);
    dFilter.connect(this.reverb);
    dFilter.connect(this.dry);

    return true;
  }

  enable(on = true) {
    if (on) {
      if (!this._ensure()) return false;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.enabled = true;
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(0.75, t, 0.18);
      this._startMusicLoops();
    } else {
      this.enabled = false;
      this._stopMusicLoops();
      this.stopCharge();
      if (this.ctx && this.master) {
        const t = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(t);
        this.master.gain.setTargetAtTime(0.0001, t, 0.12);
      }
    }
    return this.enabled;
  }

  toggle() {
    return this.enable(!this.enabled);
  }

  setMode(mode) {
    if (this.mode === mode) return;
    this.mode = mode;
    if (this.enabled) {
      this._startMusicLoops();
    }
  }

  _stopMusicLoops() {
    if (this.schedulerId) {
      clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    if (this.wakingTimer) {
      clearTimeout(this.wakingTimer);
      this.wakingTimer = null;
    }
  }

  _startMusicLoops() {
    this._stopMusicLoops();
    if (!this.enabled || !this.ctx) return;

    if (this.mode === 'waking') {
      // Sparse, poetic generative glass-harp notes drifting into 2.4s reverb (no boring hum!)
      const wakingScale = [293.66, 329.63, 369.99, 440.0, 554.37, 587.33, 659.25, 880.0];
      let idx = 0;
      const scheduleNext = () => {
        if (!this.enabled || this.mode !== 'waking') return;
        const f1 = wakingScale[(idx + Math.floor(Math.random() * 3)) % wakingScale.length];
        const pan = (Math.random() * 2 - 1) * 0.45;
        this._voice(f1, 1.8, 'sine', 0.042, 0, null, { pan, wet: 0.75, delay: 0.35 });
        if (Math.random() < 0.45) {
          const f2 = wakingScale[(idx + 4) % wakingScale.length];
          this._voice(f2, 2.2, 'triangle', 0.024, 0.28, null, { pan: -pan, wet: 0.85, delay: 0.4 });
        }
        idx = (idx + 1) % wakingScale.length;
        this.wakingTimer = setTimeout(scheduleNext, 1900 + Math.random() * 2100);
      };
      this.wakingTimer = setTimeout(scheduleNext, 350);
    } else {
      // Dream Mode: 108 BPM (16th note = 138.8ms) lush chiptune-ambient sequencer
      // Progression: Bm9 -> Gmaj7 -> Dmaj9 -> A6
      const chords = [
        { bass: 61.74, arp: [246.94, 293.66, 369.99, 440.0, 554.37, 659.25] }, // Bm9
        { bass: 49.00, arp: [196.00, 246.94, 293.66, 369.99, 493.88, 587.33] }, // Gmaj7
        { bass: 73.42, arp: [293.66, 369.99, 440.0, 554.37, 659.25, 880.0] },  // Dmaj9
        { bass: 55.00, arp: [220.00, 277.18, 329.63, 440.0, 554.37, 659.25] }, // A6
      ];
      const arpPattern = [0, 2, 4, 3, 5, 2, 4, 1, 0, 3, 5, 4, 2, 5, 3, 1];
      this.step = 0;

      this.schedulerId = setInterval(() => {
        if (!this.enabled || this.mode !== 'dream' || !this.ctx) return;
        const bar = Math.floor(this.step / 16) % chords.length;
        const s16 = this.step % 16;
        const ch = chords[bar];

        // Warm pulsing sub-triangle bass on 1, 4, 7, 11, 14
        if (s16 === 0 || s16 === 6 || s16 === 10) {
          this._voice(ch.bass, 0.42, 'triangle', 0.085, 0, null, { pan: 0, wet: 0.2 });
        }

        // Sparkling crystal arpeggio
        const note = ch.arp[arpPattern[s16] % ch.arp.length];
        const pan = Math.sin(this.step * 0.45) * 0.55;
        this._voice(note, 0.24, s16 % 4 === 0 ? 'triangle' : 'sine', 0.048, 0, null, {
          pan,
          wet: 0.65,
          delay: 0.35,
        });

        // Subtle dreamy shimmer lead on downbeats of bars 2 & 4
        if (s16 === 0 && (bar === 1 || bar === 3)) {
          this._voice(ch.arp[4] * 2, 0.85, 'sine', 0.03, 0.02, null, {
            pan: -0.35,
            wet: 0.9,
            delay: 0.5,
          });
        }

        // Soft hi-hat noise breath on off-beats
        if (s16 % 4 === 2) {
          this._noiseTick(0.035, 0.014, 6500);
        }

        this.step++;
      }, 139);
    }
  }

  _voice(freq, dur = 0.22, type = 'sine', vol = 0.1, delaySec = 0, slideTo = null, opts = {}) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    let out = g;
    if (opts.pan && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, opts.pan));
      g.connect(p);
      out = p;
    }

    out.connect(this.dry);
    if (opts.wet) {
      const wg = this.ctx.createGain();
      wg.gain.value = opts.wet;
      out.connect(wg);
      wg.connect(this.reverb);
    }
    if (opts.delay) {
      const dg = this.ctx.createGain();
      dg.gain.value = opts.delay;
      out.connect(dg);
      dg.connect(this.delay);
    }

    osc.connect(g);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  _noiseTick(dur = 0.04, vol = 0.02, freq = 5000) {
    if (!this.enabled || !this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'highpass';
    filt.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = vol;
    src.connect(filt);
    filt.connect(g);
    g.connect(this.dry);
    g.connect(this.reverb);
    src.start();
  }

  playHover() {
    this._voice(880 + Math.random() * 240, 0.14, 'sine', 0.025, 0, null, {
      pan: (Math.random() - 0.5) * 0.5,
      wet: 0.5,
    });
  }

  playClick() {
    this._voice(587.33, 0.14, 'triangle', 0.055, 0, 880, { wet: 0.45, delay: 0.25 });
  }

  playShardCollect(combo = 1) {
    const scale = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51];
    const base = scale[combo % scale.length];
    this._voice(base, 0.28, 'sine', 0.09, 0, null, { wet: 0.6, delay: 0.35 });
    this._voice(base * 1.5, 0.34, 'triangle', 0.045, 0.04, null, { wet: 0.7 });
  }

  playHeart() {
    this._voice(440, 0.22, 'sine', 0.08, 0, null, { wet: 0.5 });
    this._voice(554.37, 0.26, 'sine', 0.08, 0.07, null, { wet: 0.5 });
    this._voice(659.25, 0.38, 'sine', 0.09, 0.14, null, { wet: 0.65, delay: 0.3 });
  }

  playHit() {
    this._voice(150, 0.32, 'sawtooth', 0.09, 0, 48, { wet: 0.3 });
    this._noiseTick(0.18, 0.08, 400);
  }

  playOverdriveReady() {
    [440, 554.37, 659.25, 880, 1108.73].forEach((f, i) => {
      this._voice(f, 0.38, 'triangle', 0.065, i * 0.05, null, { wet: 0.6, delay: 0.3 });
    });
  }

  playOverdriveBurst() {
    this._voice(220, 0.65, 'sawtooth', 0.09, 0, 880, { wet: 0.7 });
    this._voice(110, 0.85, 'sine', 0.14, 0, 55, { wet: 0.4 });
    [587.33, 739.99, 880.0, 1174.66, 1479.98].forEach((f, i) => {
      this._voice(f, 0.5, 'sine', 0.06, i * 0.035, null, { wet: 0.8, delay: 0.45 });
    });
  }

  playMemoryReclaimed() {
    const chord = [293.66, 369.99, 440.0, 554.37, 659.25, 880.0, 1174.66];
    chord.forEach((f, i) => {
      this._voice(f, 0.95, i % 2 === 0 ? 'sine' : 'triangle', 0.075, i * 0.065, null, {
        pan: (i - 3) * 0.2,
        wet: 0.85,
        delay: 0.4,
      });
    });
  }

  playPortalDive(entering = true) {
    if (entering) {
      this._voice(180, 1.15, 'sine', 0.12, 0, 540, { wet: 0.8 });
      this._voice(360, 1.2, 'triangle', 0.07, 0.08, 920, { wet: 0.9, delay: 0.4 });
    } else {
      this._voice(580, 0.9, 'sine', 0.1, 0, 220, { wet: 0.7 });
      this._voice(440, 0.9, 'triangle', 0.06, 0.06, 146.83, { wet: 0.8 });
    }
  }

  setCharge(amount) {
    if (!this.enabled || !this.ctx || amount <= 0.01) {
      this.stopCharge();
      return;
    }
    if (!this.chargeOsc) {
      this.chargeOsc = this.ctx.createOscillator();
      this.chargeGain = this.ctx.createGain();
      this.chargeOsc.type = 'sine';
      this.chargeOsc.frequency.value = 180;
      this.chargeGain.gain.value = 0.0001;
      this.chargeOsc.connect(this.chargeGain);
      this.chargeGain.connect(this.dry);
      this.chargeGain.connect(this.reverb);
      this.chargeOsc.start();
    }
    const t = this.ctx.currentTime;
    this.chargeOsc.frequency.setTargetAtTime(180 + amount * 560, t, 0.04);
    this.chargeGain.gain.setTargetAtTime(0.015 + amount * 0.09, t, 0.05);
  }

  stopCharge() {
    if (this.chargeOsc) {
      try {
        const t = this.ctx.currentTime;
        this.chargeGain.gain.setTargetAtTime(0.0001, t, 0.06);
        this.chargeOsc.stop(t + 0.12);
      } catch {}
      this.chargeOsc = null;
      this.chargeGain = null;
    }
  }
}
