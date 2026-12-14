// A pentatonic melody floats over an eight-chord tide. All time values are seconds.
const HARMONY = [
  [38, 45, 54, 64], [35, 50, 57, 66], [31, 50, 59, 69], [33, 52, 59, 62],
  [40, 47, 54, 62], [35, 45, 54, 62], [31, 50, 57, 66], [33, 52, 59, 64],
];
const REEDS = [69, 74, 76, 71, 66, 69, 64, 62, 71, 76, 78, 74, 69, 66, 64, 69];
const hz = note => 440 * 2 ** ((note - 69) / 12);

export class TideScore {
  constructor() {
    this.enabled = false;
    this.day = 0;
    this.visibility = () => this._sync();
  }

  set(enabled) {
    if (!enabled && !this.ctx) return false;
    if (!this.ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return false;
      try {
        this._build(new Audio());
      } catch {
        this.dispose();
        return false;
      }
      document.addEventListener('visibilitychange', this.visibility);
    }
    this.enabled = Boolean(enabled);
    this._sync();
    return this.enabled;
  }

  setDay(mix = 0) {
    this.day = Math.max(0, Math.min(1, mix));
    if (this.ctx) this.tone.frequency.setTargetAtTime(1100 + 1650 * this.day, this.ctx.currentTime, .7);
  }

  _build(ctx) {
    this.ctx = ctx;
    this.bar = 0;
    this.next = 0;
    this.last = -1;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    this.tone = ctx.createBiquadFilter();
    this.tone.frequency.value = 1100 + 1650 * this.day;
    this.tone.Q.value = -.5;
    this.tone.connect(this.master);
    this.pad = ctx.createPeriodicWave(new Float32Array(6), new Float32Array([0, 1, .3, .11, .035, .023]));

    // A single stereo wash drives the shore and provides a diffuse room response.
    const noise = ctx.createBuffer(2, ctx.sampleRate * 6, ctx.sampleRate);
    const room = ctx.createBuffer(2, ctx.sampleRate * 3, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const surf = noise.getChannelData(c), ir = room.getChannelData(c);
      for (let i = 0; i < surf.length; i++) surf[i] = Math.random() * 2 - 1;
      for (let i = 0; i < ir.length; i++) ir[i] = surf[i] * (1 - i / ir.length) ** 4;
    }
    const wash = ctx.createBufferSource();
    wash.buffer = noise;
    wash.loop = true;
    const air = ctx.createBiquadFilter();
    air.type = 'highpass';
    air.frequency.value = 130;
    const tide = ctx.createGain();
    tide.gain.value = .067;
    wash.connect(air).connect(tide).connect(this.tone);
    const swell = ctx.createOscillator(), depth = ctx.createGain();
    swell.frequency.value = .086;
    depth.gain.value = .043;
    swell.connect(depth).connect(tide.gain);
    wash.start();
    swell.start();
    const space = ctx.createConvolver();
    space.buffer = room;
    const wet = ctx.createGain();
    wet.gain.value = .83;
    this.tone.connect(space).connect(wet).connect(this.master);
  }

  // Browser backgrounding and muting freeze the same transport after a short fade.
  _sync() {
    const ctx = this.ctx;
    clearTimeout(this.timer);
    const active = this.enabled && !document.hidden;
    this.master.gain.setTargetAtTime(active ? .68 : 0, ctx.currentTime, active ? .31 : .052);
    if (!active) {
      this.timer = setTimeout(() => ctx.suspend().catch(() => {}), 340);
      return;
    }
    ctx.resume().catch(() => {});
    this._schedule();
  }

  _schedule() {
    const time = this.ctx.currentTime;
    if (this.next <= time + .15) {
      const t = Math.max(time + .03, this.next);
      const i = this.bar++ % HARMONY.length;
      HARMONY[i].forEach((note, j) => {
        const volume = j === 0 ? .070 : .042;
        const start = t + j * .23;
        this._note(hz(note), start, volume, 2.8, 15, (j % 2 ? 1 : -1) * .14 * j);
        this._note(hz(note) * 1.002, start + .42, volume * .5, 3.5, 14, (j % 2 ? -1 : 1) * .19 * j);
      });
      this._pluck(REEDS[2 * i], t + .72, .056, -.36);
      this._pluck(REEDS[2 * i + 1], t + 4.6 + Math.random() * 2.1, .043, .42);
      this.next = t + 9.7;
    }
    this.timer = setTimeout(() => this._schedule(), Math.max(200, (this.next - time - .12) * 1000));
  }

  _note(freq, t, peak, attack, duration, pan) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator(), env = ctx.createGain();
    osc.frequency.value = freq;
    if (attack > 1) osc.setPeriodicWave(this.pad);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(peak, t + attack);
    if (attack > 1) env.gain.linearRampToValueAtTime(peak * .78, t + duration * .66);
    if (attack > 1) env.gain.linearRampToValueAtTime(0, t + duration);
    else env.gain.exponentialRampToValueAtTime(.00001, t + duration);
    osc.connect(env);
    if (ctx.createStereoPanner) {
      const stereo = ctx.createStereoPanner();
      stereo.pan.value = pan;
      env.connect(stereo).connect(this.tone);
    } else env.connect(this.tone);
    osc.start(t);
    osc.stop(t + duration + .01);
  }

  _pluck(note, t, volume, pan) {
    const root = hz(note);
    this._note(root, t, volume, .027, 5.5, pan);
    this._note(root * 2.003, t, volume * .35, .016, 2.6, pan);
    this._note(root * 3.011, t, volume * .16, .009, 1.46, pan);
  }

  chime(index = 0) {
    if (!this.enabled || document.hidden) return;
    const time = this.ctx.currentTime;
    if (time - this.last < .22) return;
    this.last = time;
    const i = Math.abs(Math.trunc(index) || 0) % REEDS.length;
    this._pluck(REEDS[i], time + .01, .055, Math.sin(i) * .33);
  }

  dispose() {
    clearTimeout(this.timer);
    document.removeEventListener('visibilitychange', this.visibility);
    this.enabled = false;
    this.ctx?.close().catch(() => {});
    this.ctx = this.master = this.tone = this.pad = null;
  }
}
