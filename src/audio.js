// All sound is synthesised, so there are no audio files to load.
export class Sound {
  constructor() { this.on = true; this.last = {}; this.listenX = 0; this.ctx = null; }

  /** Browsers only allow sound after a click, so the first click calls this. */
  start() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain(); this.master.gain.value = this.on ? 0.5 : 0;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 6;
    this.master.connect(comp).connect(c.destination);
    this.sfx = c.createGain(); this.sfx.connect(this.master);
    this.music = c.createGain(); this.music.gain.value = 0.34; this.music.connect(this.master);
    const n = (this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.nextBeat = c.currentTime + 0.2; this.beat = 0;
    this.timer = setInterval(() => this.score(), 120);
  }

  toggle() { this.on = !this.on; if (this.master) this.master.gain.setTargetAtTime(this.on ? 0.5 : 0, this.ctx.currentTime, 0.05); return this.on; }

  out(x, bus = this.sfx) {
    if (x === undefined) return bus;
    const off = x - this.listenX, g = this.ctx.createGain(), p = this.ctx.createStereoPanner?.();
    g.gain.value = Math.max(0, 1 - Math.abs(off) / 55);
    if (p) { p.pan.value = Math.max(-0.8, Math.min(0.8, off / 30)); g.connect(p).connect(bus); } else g.connect(bus);
    return g;
  }

  tone(o, dur, f0, f1, vol, type = 'sine', at = 0, attack = 0.005) {
    const c = this.ctx, t = c.currentTime + at, s = c.createOscillator(), g = c.createGain();
    s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(g).connect(o); s.start(t); s.stop(t + dur + 0.02);
  }

  hiss(o, dur, f0, f1, vol, type = 'bandpass', q = 1, at = 0, attack = 0.004) {
    const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(o); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }

  play(name, x) {
    if (!this.ctx || !this.on || !BANK[name]) return;
    const now = this.ctx.currentTime, gap = GAP[name] ?? 0.05;
    if (now - (this.last[name] ?? -1) < gap || (x !== undefined && Math.abs(x - this.listenX) > 50)) return;
    this.last[name] = now;
    BANK[name](this, this.out(x), 0.92 + Math.random() * 0.16);
  }

  /** A quiet war drum with slow chords underneath. */
  score() {
    const c = this.ctx;
    if (!this.on || c.state !== 'running') return;
    if (this.nextBeat < c.currentTime) this.nextBeat = c.currentTime + 0.05;
    while (this.nextBeat < c.currentTime + 0.3) {
      const at = this.nextBeat - c.currentTime, i = this.beat % 16, bar = Math.floor(this.beat / 16);
      if ('x..x..x.x..x.xx.'[i] === 'x') this.tone(this.music, 0.35, i ? 88 : 105, 42, i ? 0.35 : 0.6, 'sine', at);
      if (i === 4 || i === 12) this.hiss(this.music, 0.12, 900, 500, 0.12, 'bandpass', 1.2, at);
      if (i === 0) {
        const chord = [[73.4, 110, 146.8, 174.6], [58.3, 116.5, 146.8, 174.6], [65.4, 98, 130.8, 164.8], [55, 110, 130.8, 164.8]][bar % 4];
        for (const f of chord) { this.tone(this.music, 3.6, f, f, 0.075, 'triangle', at, 0.9); this.tone(this.music, 3.6, f * 1.004, f * 1.004, 0.03, 'sawtooth', at, 1.2); }
      }
      this.beat++; this.nextBeat += 0.225;
    }
  }
}

const GAP = { clash: 0.055, hit: 0.07, bow: 0.06, die: 0.09, thud: 0.08, thunder: 0.16, zap: 0.1, magic: 0.07, orb: 0.09, heal: 0.18, slam: 0.09, fire: 0.09, burn: 0.09, whoosh: 0.12, boom: 0.12 };
const BANK = {
  clash: (s, o, r) => { s.hiss(o, 0.07, 3200 * r, 1800, 0.13, 'bandpass', 4); s.tone(o, 0.12, 1900 * r, 1500 * r, 0.03, 'square'); },
  hit: (s, o, r) => s.hiss(o, 0.05, 1400 * r, 500, 0.12),
  thud: (s, o, r) => { s.tone(o, 0.14, 160 * r, 60, 0.22); s.hiss(o, 0.06, 700, 200, 0.12); },
  slam: (s, o, r) => { s.tone(o, 0.32, 120 * r, 34, 0.45); s.hiss(o, 0.2, 500, 120, 0.28, 'lowpass'); },
  boom: (s, o, r) => { s.tone(o, 0.9, 95 * r, 24, 0.8); s.hiss(o, 0.9, 1400, 60, 0.6, 'lowpass'); s.hiss(o, 0.15, 3000, 600, 0.2); },
  bow: (s, o, r) => { s.tone(o, 0.07, 420 * r, 160, 0.08, 'triangle'); s.hiss(o, 0.09, 2600 * r, 1200, 0.07); },
  heavybow: (s, o, r) => { s.tone(o, 0.16, 210 * r, 70, 0.25, 'triangle'); s.hiss(o, 0.18, 1800, 500, 0.14); },
  throw: (s, o, r) => s.hiss(o, 0.14, 900 * r, 2000, 0.07),
  whoosh: (s, o, r) => s.hiss(o, 0.24, 500 * r, 1700, 0.18, 'bandpass', 1.5),
  magic: (s, o, r) => s.tone(o, 0.16, 720 * r, 1100 * r, 0.05, 'triangle'),
  orb: (s, o, r) => s.tone(o, 0.14, 520 * r, 240, 0.06, 'triangle'),
  fire: (s, o, r) => s.hiss(o, 0.4, 500 * r, 1300, 0.16, 'bandpass', 0.7, 0, 0.06),
  burn: (s, o, r) => { s.hiss(o, 0.35, 900 * r, 180, 0.22, 'lowpass'); s.tone(o, 0.2, 130, 50, 0.16); },
  zap: (s, o, r) => { s.tone(o, 0.12, 1500 * r, 180, 0.06, 'sawtooth'); s.hiss(o, 0.1, 5200, 2600, 0.08, 'highpass'); },
  thunder: (s, o, r) => { s.hiss(o, 0.07, 6000, 3000, 0.2, 'highpass'); s.hiss(o, 0.7, 900 * r, 70, 0.42, 'lowpass'); s.tone(o, 0.4, 80, 30, 0.35); },
  heal: (s, o, r) => { s.tone(o, 0.35, 660 * r, 660 * r, 0.035); s.tone(o, 0.4, 990 * r, 990 * r, 0.03, 'sine', 0.07); },
  holy: (s, o) => [392, 494, 587, 784].forEach((f, i) => s.tone(o, 1, f, f, 0.08, 'triangle', i * 0.05)),
  ice: (s, o) => { for (let i = 0; i < 6; i++) s.tone(o, 0.22, 1700 + Math.random() * 1500, 1300, 0.04, 'sine', i * 0.07); s.hiss(o, 0.9, 5000, 2500, 0.09, 'highpass'); },
  charge: (s, o) => { s.tone(o, 0.6, 110, 440, 0.14, 'sawtooth', 0, 0.3); s.hiss(o, 0.6, 300, 3000, 0.13, 'bandpass', 1, 0, 0.4); },
  roar: (s, o) => { s.tone(o, 0.8, 150, 70, 0.28, 'sawtooth', 0, 0.08); s.tone(o, 0.8, 97, 52, 0.28, 'square', 0, 0.08); s.hiss(o, 0.7, 700, 300, 0.24); },
  hawk: (s, o) => { s.tone(o, 0.55, 2300, 1300, 0.09, 'sawtooth', 0, 0.04); s.hiss(o, 1, 600, 2400, 0.24, 'bandpass', 1, 0, 0.2); },
  die: (s, o, r) => { s.tone(o, 0.18, 230 * r, 80, 0.07, 'sawtooth'); s.hiss(o, 0.12, 500, 200, 0.08); },
  herodeath: (s, o) => { s.tone(o, 1.2, 330, 82, 0.2, 'sawtooth'); s.tone(o, 1.4, 165, 41, 0.25); },
  horn: (s, o) => { for (const [f, a] of [[146.8, 0], [220, 0.32]]) { s.tone(o, 0.75, f, f * 0.99, 0.1, 'sawtooth', a, 0.06); s.tone(o, 0.75, f * 1.005, f, 0.09, 'triangle', a, 0.06); } },
  place: (s, o, r) => { s.tone(o, 0.12, 190 * r, 80, 0.3); s.hiss(o, 0.06, 1200, 500, 0.14); },
  coin: (s, o) => { s.tone(o, 0.12, 1320, 1320, 0.07, 'square'); s.tone(o, 0.25, 1760, 1760, 0.06, 'square', 0.07); },
  upgrade: (s, o) => [294, 440, 587].forEach((f, i) => s.tone(o, 0.4, f, f, 0.1, 'triangle', i * 0.07)),
  tier: (s, o) => { [147, 220, 294, 370, 440].forEach((f, i) => { s.tone(o, 1.3, f, f, 0.1, 'sawtooth', i * 0.09, 0.05); }); s.tone(o, 1, 73, 36, 0.4); },
  level: (s, o) => [523, 659, 784, 1047].forEach((f, i) => s.tone(o, 0.35, f, f, 0.08, 'triangle', i * 0.06)),
  bad: (s, o) => { s.tone(o, 0.5, 220, 165, 0.14, 'sawtooth'); s.tone(o, 0.6, 147, 110, 0.12, 'sawtooth', 0.12); },
  no: (s, o) => s.tone(o, 0.12, 160, 120, 0.12, 'square'),
  win: (s, o) => [294, 370, 440, 587, 740, 880].forEach((f, i) => { s.tone(o, 1.8, f, f, 0.1, 'sawtooth', i * 0.14, 0.04); s.tone(o, 1.8, f / 2, f / 2, 0.1, 'triangle', i * 0.14); }),
  lose: (s, o) => [294, 277, 220, 175, 147].forEach((f, i) => s.tone(o, 1.6, f, f * 0.98, 0.12, 'sawtooth', i * 0.24, 0.05)),
  click: (s, o) => s.tone(o, 0.05, 620, 420, 0.08, 'triangle'),
};
