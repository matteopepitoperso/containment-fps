export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this._ambienceStarted = false;
    this._ambTimer = null;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;

    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 18;
    comp.ratio.value = 7;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;

    this.master.connect(comp);
    comp.connect(this.ctx.destination);

    const len = Math.floor(this.ctx.sampleRate * 0.8);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  get t() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  noise({ dur = 0.12, gain = 0.3, freq = 1800, type = 'lowpass', q = 0.8, delay = 0, rate = 1 } = {}) {
    if (!this.ctx) return;
    const t0 = this.t + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = rate;

    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  tone({ freq = 440, to = null, dur = 0.12, gain = 0.2, type = 'sine', delay = 0, attack = 0.004 } = {}) {
    if (!this.ctx) return;
    const t0 = this.t + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  // ---------------------------------------------------------------- weapons

  shot(kind = 'ar') {
    if (!this.ctx) return;
    const sniper = kind === 'sniper';
    const t0 = this.t;

    this.noise({
      dur: sniper ? 0.38 : 0.13,
      gain: sniper ? 0.6 : 0.34,
      freq: sniper ? 1100 : 2200,
      type: 'lowpass',
      rate: sniper ? 0.7 : 1,
    });
    this.noise({
      dur: sniper ? 0.1 : 0.035,
      gain: sniper ? 0.34 : 0.2,
      freq: sniper ? 3200 : 5200,
      type: 'highpass',
      delay: 0.006,
    });

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(sniper ? 130 : 170, t0);
    osc.frequency.exponentialRampToValueAtTime(sniper ? 32 : 52, t0 + 0.18);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(sniper ? 0.7 : 0.4, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (sniper ? 0.3 : 0.14));
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + 0.32);

    if (sniper) {
      // mechanical bolt clack
      this.noise({ dur: 0.05, gain: 0.14, freq: 2400, type: 'bandpass', q: 3, delay: 0.22 });
    }
  }

  enemyShot(distance = 10) {
    if (!this.ctx) return;
    const fall = Math.max(0.05, 1 - distance / 70);
    this.noise({ dur: 0.1, gain: 0.16 * fall, freq: 1400, type: 'lowpass', rate: 1.1 });
    this.tone({ freq: 120, to: 42, dur: 0.12, gain: 0.12 * fall, type: 'triangle' });
  }

  // a round going past the player's head: short filtered crack
  whizz(miss = 2, distance = 10) {
    if (!this.ctx) return;
    const t0 = this.t;
    if (t0 - (this._whizzAt || 0) < 0.05) return;
    this._whizzAt = t0;

    const near = Math.max(0.08, 1 - miss / 2.8);
    const far = Math.max(0.2, 1 - distance / 60);
    const peak = 0.26 * near * far;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 1.25 + Math.random() * 0.35;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 5;
    filter.frequency.setValueAtTime(3200, t0);
    filter.frequency.exponentialRampToValueAtTime(650, t0 + 0.11);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + 0.16);

    this.tone({ freq: 1800, to: 420, dur: 0.09, gain: 0.05 * near * far, type: 'sine' });
  }

  // boots on wet concrete, quiet and only close to the player
  botStep(distance = 10) {
    if (!this.ctx) return;
    const fall = Math.max(0, 1 - distance / 14);
    if (fall <= 0) return;
    this.noise({
      dur: 0.045,
      gain: 0.05 * fall,
      freq: 280 + Math.random() * 140,
      type: 'lowpass',
      rate: 0.8 + Math.random() * 0.4,
    });
    this.tone({ freq: 85 + Math.random() * 20, to: 46, dur: 0.06, gain: 0.03 * fall, type: 'sine' });
  }

  // body drop: a dull grunt, then the weight hitting the ground
  enemyDown(distance = 10) {
    if (!this.ctx) return;
    const fall = Math.max(0.1, 1 - distance / 40);
    this.noise({ dur: 0.2, gain: 0.14 * fall, freq: 520, type: 'lowpass', rate: 0.75 });
    this.tone({ freq: 150, to: 58, dur: 0.16, gain: 0.08 * fall, type: 'triangle' });
    this.noise({ dur: 0.1, gain: 0.08 * fall, freq: 900, type: 'bandpass', q: 2, delay: 0.28 });
  }

  hit(headshot) {
    if (!this.ctx) return;
    this.tone({ freq: headshot ? 1750 : 1050, dur: 0.06, gain: headshot ? 0.16 : 0.12, type: 'square', attack: 0.001 });
    this.tone({ freq: headshot ? 2500 : 1500, dur: 0.05, gain: 0.08, type: 'sine', delay: 0.012 });
    this.noise({ dur: 0.03, gain: 0.06, freq: 4000, type: 'highpass' });
    if (headshot) this.tone({ freq: 3200, dur: 0.09, gain: 0.05, type: 'sine', delay: 0.03 });
  }

  kill() {
    if (!this.ctx) return;
    this.tone({ freq: 620, to: 880, dur: 0.1, gain: 0.1, type: 'triangle' });
  }

  pickup() {
    if (!this.ctx) return;
    this.noise({ dur: 0.035, gain: 0.1, freq: 2200, type: 'bandpass', q: 4 });
    this.tone({ freq: 420, to: 620, dur: 0.08, gain: 0.06, type: 'triangle' });
  }

  empty() {
    if (!this.ctx) return;
    this.noise({ dur: 0.02, gain: 0.12, freq: 3200, type: 'bandpass', q: 6 });
    this.tone({ freq: 260, dur: 0.03, gain: 0.06, type: 'square' });
  }

  reload(duration = 2.1) {
    if (!this.ctx) return;
    this.noise({ dur: 0.04, gain: 0.12, freq: 2500, type: 'bandpass', q: 4 });
    this.noise({ dur: 0.05, gain: 0.13, freq: 1800, type: 'bandpass', q: 3, delay: duration * 0.35 });
    this.noise({ dur: 0.06, gain: 0.15, freq: 2600, type: 'bandpass', q: 3, delay: duration * 0.72 });
    this.tone({ freq: 320, to: 210, dur: 0.06, gain: 0.05, type: 'square', delay: duration * 0.72 });
  }

  equip() {
    if (!this.ctx) return;
    this.noise({ dur: 0.05, gain: 0.1, freq: 2200, type: 'bandpass', q: 3 });
    this.tone({ freq: 380, to: 520, dur: 0.07, gain: 0.06, type: 'triangle' });
  }

  // ---------------------------------------------------------------- player

  // A round lands: the punch of the plate, a fabric slap and a short ear ring.
  // No square wave, so it does not sound like a machine.
  damage() {
    if (!this.ctx) return;
    const pitch = 0.92 + Math.random() * 0.16;
    this.noise({ dur: 0.16, gain: 0.34, freq: 250 * pitch, type: 'lowpass', rate: 0.85 });
    this.noise({ dur: 0.08, gain: 0.16, freq: 1000, type: 'bandpass', q: 0.9, delay: 0.006 });
    this.tone({ freq: 128 * pitch, to: 46, dur: 0.24, gain: 0.34, type: 'sine' });
    this.tone({ freq: 70 * pitch, to: 38, dur: 0.34, gain: 0.2, type: 'triangle', delay: 0.008 });
    this.tone({ freq: 4300, to: 3300, dur: 0.5, gain: 0.014, type: 'sine', delay: 0.02 });
    this.noise({ dur: 0.3, gain: 0.045, freq: 650, type: 'bandpass', q: 1.3, delay: 0.08, rate: 0.7 });
  }

  death() {
    if (!this.ctx) return;
    this.noise({ dur: 0.8, gain: 0.3, freq: 300, type: 'lowpass' });
    this.tone({ freq: 220, to: 40, dur: 1.1, gain: 0.22, type: 'sine' });
  }

  footstep() {
    if (!this.ctx) return;
    this.noise({ dur: 0.055, gain: 0.045, freq: 380, type: 'lowpass', rate: 0.8 + Math.random() * 0.4 });
  }

  // ------------------------------------------------------------- killstreak

  uav() {
    if (!this.ctx) return;
    [0, 0.11, 0.22].forEach((delay, i) => {
      this.tone({ freq: 620 + i * 220, dur: 0.14, gain: 0.1, type: 'square', delay });
    });
    this.tone({ freq: 300, to: 600, dur: 0.5, gain: 0.05, type: 'sine', delay: 0.05 });
  }

  boost() {
    if (!this.ctx) return;
    this.tone({ freq: 300, to: 1250, dur: 0.4, gain: 0.12, type: 'sawtooth' });
    this.tone({ freq: 450, to: 1700, dur: 0.4, gain: 0.06, type: 'square', delay: 0.04 });
  }

  wave() {
    if (!this.ctx) return;
    this.tone({ freq: 440, dur: 0.12, gain: 0.08, type: 'triangle' });
    this.tone({ freq: 660, dur: 0.16, gain: 0.08, type: 'triangle', delay: 0.14 });
  }

  click() {
    if (!this.ctx) return;
    this.tone({ freq: 900, dur: 0.03, gain: 0.04, type: 'square' });
  }

  // ---------------------------------------------------------------- ambience

  // Quiet dockside bed: wind, sea wash and the odd distant sound.
  // Call once, after init() and resume().
  startAmbience() {
    if (!this.ctx || this._ambienceStarted) return;
    this._ambienceStarted = true;

    const len = Math.floor(this.ctx.sampleRate * 6);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    // wind: looping noise through a lowpass, gain pushed around by a slow LFO
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 380;
    windFilter.Q.value = 0.6;

    const windGain = this.ctx.createGain();
    windGain.gain.value = 0.05;

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.master);
    windSrc.start();

    const gust = this.ctx.createOscillator();
    gust.type = 'sine';
    gust.frequency.value = 0.08;
    const gustDepth = this.ctx.createGain();
    gustDepth.gain.value = 0.022;
    gust.connect(gustDepth);
    gustDepth.connect(windGain.gain);
    gust.start();

    // sea wash: the same noise, slower and band limited, with a long swell
    const seaSrc = this.ctx.createBufferSource();
    seaSrc.buffer = buf;
    seaSrc.loop = true;
    seaSrc.playbackRate.value = 0.7;

    const seaFilter = this.ctx.createBiquadFilter();
    seaFilter.type = 'bandpass';
    seaFilter.frequency.value = 900;
    seaFilter.Q.value = 0.8;

    const seaGain = this.ctx.createGain();
    seaGain.gain.value = 0.02;

    seaSrc.connect(seaFilter);
    seaFilter.connect(seaGain);
    seaGain.connect(this.master);
    seaSrc.start();

    const swell = this.ctx.createOscillator();
    swell.type = 'sine';
    swell.frequency.value = 0.045;
    const swellDepth = this.ctx.createGain();
    swellDepth.gain.value = 0.012;
    swell.connect(swellDepth);
    swellDepth.connect(seaGain.gain);
    swell.start();

    // distant events, one every 3 to 9 seconds
    const events = [
      () => this._ambienceClang(),
      () => this._ambienceHorn(),
      () => this._ambienceGull(),
    ];
    const schedule = () => {
      this._ambTimer = setTimeout(() => {
        if (!this.ctx) return;
        events[Math.floor(Math.random() * events.length)]();
        schedule();
      }, 3000 + Math.random() * 6000);
    };
    schedule();
  }

  _ambienceClang() {
    this.noise({ dur: 0.32, gain: 0.028, freq: 880, type: 'bandpass', q: 7, rate: 0.9 });
    this.tone({ freq: 235, to: 150, dur: 0.5, gain: 0.024, type: 'triangle' });
    this.tone({ freq: 520, to: 468, dur: 0.26, gain: 0.012, type: 'sine', delay: 0.015 });
  }

  _ambienceHorn() {
    this.tone({ freq: 108, to: 96, dur: 2, gain: 0.042, type: 'sine', attack: 0.35 });
    this.tone({ freq: 162, to: 144, dur: 2, gain: 0.018, type: 'sine', attack: 0.4 });
  }

  _ambienceGull() {
    const calls = 2 + Math.floor(Math.random() * 2);
    let delay = 0;
    for (let i = 0; i < calls; i++) {
      this.tone({
        freq: 1500 + Math.random() * 350,
        to: 1150 + Math.random() * 250,
        dur: 0.16,
        gain: 0.02,
        type: 'sine',
        delay,
        attack: 0.02,
      });
      delay += 0.18 + Math.random() * 0.1;
    }
  }
}
