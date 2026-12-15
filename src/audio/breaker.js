// A four-bar ostinato under the sea. All timings use the audio clock, in seconds.
const ROOTS = [73.42, 73.42, 58.27, 65.41];
const BAR = 3.2;

export function createScore() {
  let ctx, master, noise, effects, timer;
  let enabled = false, disposed = false, bar = 0, next = 0;
  let lastCue = -1, lastTime = -1;

  function init() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    ctx = new Audio();
    noise = ctx.createBuffer(2, Math.ceil(4 * ctx.sampleRate), ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = noise.getChannelData(channel);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    master = ctx.createGain();
    master.gain.value = 0;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -12;
    limit.knee.value = 8;
    limit.ratio.value = 6;
    limit.attack.value = .003;
    limit.release.value = .18;
    master.connect(limit);
    limit.connect(ctx.destination);
    document.addEventListener('visibilitychange', sync);
  }

  // Each voice is finite. Muting the effects bus leaves the score undisturbed.
  function voice(bus, type, time, from, to, peak, attack, length, pan = 0) {
    const wash = type === 'wash';
    const source = wash ? ctx.createBufferSource() : ctx.createOscillator();
    const tone = wash ? ctx.createBiquadFilter() : source;
    if (wash) {
      source.buffer = noise;
      source.loop = true;
      tone.type = 'bandpass';
      tone.Q.value = .75;
      source.connect(tone);
    } else source.type = type;

    tone.frequency.setValueAtTime(from, time);
    tone.frequency.exponentialRampToValueAtTime(to, time + length * .72);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(peak, time + attack);
    env.gain.setTargetAtTime(0, time + attack, (length - attack) / 5);
    env.gain.setValueAtTime(0, time + length);
    tone.connect(env);
    if (pan && ctx.createStereoPanner) {
      const stereo = ctx.createStereoPanner();
      stereo.pan.setValueAtTime(pan, time);
      stereo.pan.linearRampToValueAtTime(-pan, time + length);
      env.connect(stereo);
      stereo.connect(bus);
    } else env.connect(bus);
    if (wash) source.start(time, Math.random() * noise.duration);
    else source.start(time);
    source.stop(time + length + .01);
  }

  function schedule() {
    const now = ctx.currentTime;
    if (next < now + .2) {
      const t = Math.max(next, now + .02);
      const root = ROOTS[bar];
      voice(master, 'wash', t, 340, 950, .046, 1.85, 4.7);
      voice(master, 'triangle', t, root, root, .117, .85, 4.35);
      voice(master, 'sine', t + .38, root * 1.499, root * 1.51, .06, 1.36, 3.9);
      voice(master, 'sine', t + 1.6, bar % 2 ? 220 : 293.66, 220, .021, .42, 2, .42);
      for (const beat of [0, .6, bar % 2 ? 2.8 : 2.2]) {
        voice(master, 'sine', t + beat, 111, 44, beat ? .098 : .17, .007, .49);
        voice(master, 'wash', t + beat, 970, 310, .065, .005, .13, -.2);
      }
      bar = (bar + 1) % ROOTS.length;
      next = t + BAR;
    }
    timer = setTimeout(schedule, Math.max(100, (next - now - .15) * 1000));
  }

  function cancel() {
    if (!effects) return;
    effects.gain.setTargetAtTime(0, ctx.currentTime, .012);
    effects = null;
    lastCue = -1;
  }

  function strike(cue) {
    if (!enabled || document.hidden || ![0, 1, 2].includes(cue)) return;
    const t = ctx.currentTime + .006;
    if (cue === lastCue && t - lastTime < .085) return;
    if (effects) cancel();
    effects = ctx.createGain();
    effects.connect(master);
    lastCue = cue;
    lastTime = t;
    if (cue === 0) {
      // A tightening pitch interval and a rising rush of air.
      voice(effects, 'triangle', t, 48, 146, .19, .53, 1.17);
      voice(effects, 'sine', t, 72, 148, .14, .54, 1.15);
      voice(effects, 'wash', t, 220, 1700, .24, .58, 1.09, .5);
    } else if (cue === 1) {
      voice(effects, 'wash', t, 2600, 270, .55, .068, .47, -.96);
      voice(effects, 'triangle', t, 248, 62, .15, .04, .38, -.46);
      voice(effects, 'wash', t + .09, 1400, 350, .22, .04, .39, .65);
    } else {
      // Dry snap, pitched drum, then a wide, receding wall of water.
      voice(effects, 'wash', t, 3200, 640, .58, .004, .24);
      voice(effects, 'triangle', t, 182, 53, .37, .006, .34);
      voice(effects, 'sine', t + .025, 73, 37, .43, .027, 1.48);
      voice(effects, 'sine', t + .04, 587, 580, .064, .012, 1.21, .58);
      voice(effects, 'wash', t + .07, 850, 210, .33, .064, 1.81, -.55);
    }
  }

  function sync() {
    clearTimeout(timer);
    const on = enabled && !document.hidden;
    master.gain.setTargetAtTime(on ? .74 : 0, ctx.currentTime, on ? .05 : .027);
    if (!on) {
      cancel();
      timer = setTimeout(() => ctx.suspend().catch(() => {}), 200);
      return;
    }
    ctx.resume().catch(() => {});
    schedule();
  }

  function start() {
    if (disposed) return false;
    try {
      if (!ctx) init();
      enabled = true;
      sync();
      return true;
    } catch {
      dispose();
      return false;
    }
  }

  function stop() {
    if (!enabled) return;
    enabled = false;
    sync();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    enabled = false;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', sync);
    if (ctx) ctx.close().catch(() => {});
    ctx = noise = master = effects = null;
  }

  return { start, stop, strike, cancel, dispose, get enabled() { return enabled; } };
}
