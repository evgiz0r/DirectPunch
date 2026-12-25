// Procedural animation. Each function writes joint rotations (r) and offsets (o)
// for one moment, from a small description of what the unit is doing.
const PI = Math.PI, sin = Math.sin, cos = Math.cos;
const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const r = new Float32Array(20 * 3), o = new Float32Array(20 * 3);
export const pose = { r, o };

const set = (j, x, y, z) => { j *= 3; r[j] = x; r[j + 1] = y; r[j + 2] = z; };
const add = (j, x, y, z) => { j *= 3; r[j] += x; r[j + 1] += y; r[j + 2] += z; };
const mix = (j, x, y, z, w) => { if (w <= 0) return; j *= 3; r[j] += (x - r[j]) * w; r[j + 1] += (y - r[j + 1]) * w; r[j + 2] += (z - r[j + 2]) * w; };
const off = (j, x, y, z) => { j *= 3; o[j] += x; o[j + 1] += y; o[j + 2] += z; };

/** Splits an attack (0..1, landing at 0.42) into a wind-up weight and a strike weight. */
function swing(a) {
  if (a < 0) return [0, 0];
  if (a < 0.3) return [ease(a / 0.3), 0];
  if (a < 0.43) { const k = ease((a - 0.3) / 0.13); return [1 - k, k]; }
  if (a < 0.6) return [0, 1];
  return [0, 1 - ease((a - 0.6) / 0.4)];
}

const HIPS = 0, TORSO = 1, HEAD = 2, AR = 3, FR = 4, AL = 5, FL = 6, TR = 7, SR = 8, TL = 9, SL = 10, CAPE = 11;

const GUARD = { // resting arms: [upper right, fore right, upper left, fore left]
  sword: [[-0.35, 0, -0.18], [-1.0, 0, 0], [-0.5, 0.35, 0.2], [-1.15, 0, 0]],
  axe: [[-0.25, 0, -0.25], [-0.9, 0, 0], [0.05, 0, 0.3], [-0.55, 0, 0]],
  bigsword: [[-0.3, 0, -0.3], [-0.6, 0, 0], [0.1, 0, 0.3], [-0.6, 0, 0]],
  smash: [[-0.35, 0, -0.28], [-0.75, 0, 0], [0, 0, 0.35], [-0.5, 0, 0]],
  xbow: [[-0.75, -0.3, -0.05], [-0.75, 0, 0], [-0.95, 0.55, 0.1], [-0.6, 0, 0]],
  bow: [[-0.3, 0, -0.15], [-0.8, 0, 0], [-0.45, 0.1, 0.2], [-0.5, 0, 0]],
  throw: [[-0.2, 0, -0.2], [-1.2, 0, 0], [0.05, 0, 0.25], [-0.5, 0, 0]],
  pike: [[-0.45, 0, -0.2], [-1.0, 0, 0], [-0.75, -0.35, 0.05], [-1.05, 0, 0]],
  carry: [[-2.75, 0, -0.3], [-0.35, 0, 0], [-2.75, 0, 0.3], [-0.35, 0, 0]],
  staff: [[-0.55, 0, -0.18], [-0.95, 0, 0], [-0.1, 0, 0.22], [-0.7, 0, 0]],
};

export function biped(m, s) {
  r.fill(0); o.fill(0);
  const t = s.t, mv = s.mv, p = s.phase, c = cos(p), sn = sin(p), idle = 1 - mv;
  const breathe = sin(t * 2.1 + s.seed);
  const G = GUARD[m.style];
  const long = m.style === 'smash' ? 0.75 : 1;

  // Walk: legs swing, knees fold on the way forward, body bobs and twists.
  set(TR, -sn * 0.72 * mv * long, 0, -0.04); set(TL, sn * 0.72 * mv * long, 0, 0.04);
  set(SR, (Math.max(0, c) * 1.15 + 0.12) * mv, 0, 0); set(SL, (Math.max(0, -c) * 1.15 + 0.12) * mv, 0, 0);
  off(HIPS, 0, (Math.abs(c) * 0.085 - 0.05) * mv + breathe * 0.008 * idle, 0);
  set(HIPS, 0.06 * mv, sn * 0.13 * mv, c * 0.05 * mv);
  set(TORSO, 0.1 * mv + breathe * 0.02, -sn * 0.26 * mv, -c * 0.05 * mv);
  set(HEAD, -0.1 * mv + sin(t * 0.7 + s.seed * 3) * 0.05 * idle, sin(t * 0.5 + s.seed) * 0.3 * idle * (1 - s.busy) + sn * 0.12 * mv, 0);
  set(AR, G[0][0] + sn * 0.4 * mv + breathe * 0.03, G[0][1], G[0][2]); set(FR, G[1][0] - 0.1 * mv, 0, 0);
  set(AL, G[2][0] - sn * 0.4 * mv - breathe * 0.03, G[2][1], G[2][2]); set(FL, G[3][0], 0, 0);
  set(CAPE, 0.1 + mv * (0.55 + sin(p * 2) * 0.12) + sin(t * 1.7 + s.seed) * 0.05, 0, sin(t * 1.3 + s.seed) * 0.04);
  // Planted fighting stance.
  if (s.busy > 0) {
    mix(TR, 0.35, 0, -0.12, s.busy * idle); mix(TL, -0.45, 0, 0.12, s.busy * idle);
    mix(SR, 0.25, 0, 0, s.busy * idle); mix(SL, 0.45, 0, 0, s.busy * idle);
    off(HIPS, 0, -0.07 * s.busy * idle, 0);
  }

  const [w, k] = swing(s.atk);
  if (w || k) {
    const alt = s.atkN & 1;
    switch (m.style) {
      case 'sword':
      case 'bigsword':
      case 'axe':
        if (alt) { // overhead chop
          mix(AR, -2.75, 0, -0.35, w); mix(FR, -1.1, 0, 0, w); mix(TORSO, -0.22, -0.45, 0, w);
          mix(AR, -0.75, 0, 0.25, k); mix(FR, -0.25, 0, 0, k); mix(TORSO, 0.42, 0.4, 0, k);
        } else { // wide slash across the body
          mix(AR, -1.45, 0.2, -1.5, w); mix(FR, -0.8, 0, 0, w); mix(TORSO, 0, -0.85, 0, w);
          mix(AR, -1.3, 0, 0.75, k); mix(FR, -0.2, 0, 0, k); mix(TORSO, 0.2, 0.75, 0, k);
        }
        mix(AL, -0.3, 0, 0.7, k);
        off(HIPS, 0, -0.05 * k, 0.24 * k - 0.1 * w);
        mix(TL, -0.75, 0, 0.1, k); mix(TR, 0.55, 0, -0.1, k);
        break;
      case 'smash':
        mix(AR, -2.9, 0, 0.12, w); mix(FR, -0.75, 0, 0, w); mix(AL, -2.8, 0, -0.35, w); mix(FL, -0.8, 0, 0, w); mix(TORSO, -0.4, 0, 0, w);
        mix(AR, -0.75, 0, 0.2, k); mix(FR, -0.15, 0, 0, k); mix(AL, -0.75, 0, -0.3, k); mix(FL, -0.2, 0, 0, k); mix(TORSO, 0.75, 0, 0, k);
        off(HIPS, 0, 0.14 * w - 0.2 * k, 0.2 * k);
        mix(TR, -0.6, 0, -0.1, k); mix(SR, 1.0, 0, 0, k); mix(SL, 0.8, 0, 0, k);
        break;
      case 'pike': // draw back, then a long thrust
        mix(AR, 0.6, 0, -0.35, w); mix(FR, -0.75, 0, 0, w); mix(TORSO, 0.05, -0.5, 0, w);
        mix(AR, -0.85, 0, 0, k); mix(FR, 0.5, 0, 0, k); mix(TORSO, 0.3, 0.45, 0, k); mix(AL, -0.7, 0, 0.3, k);
        off(HIPS, 0, -0.08 * k, 0.42 * k - 0.14 * w); mix(TL, -0.95, 0, 0.05, k); mix(SL, 0.7, 0, 0, k); mix(TR, 0.65, 0, 0, k);
        break;
      case 'throw':
        mix(AR, -2.5, 0, -0.5, w); mix(FR, -1.5, 0, 0, w); mix(TORSO, -0.25, -0.75, 0, w); mix(AL, -1.4, 0, 0.1, w); mix(FL, -0.1, 0, 0, w);
        mix(AR, -1.0, 0, 0.25, k); mix(FR, -0.05, 0, 0, k); mix(TORSO, 0.4, 0.6, 0, k); mix(AL, 0.5, 0, 0.4, k);
        off(HIPS, 0, 0, -0.14 * w + 0.26 * k); mix(TL, -0.8, 0, 0, k); mix(TR, 0.6, 0, 0, k);
        break;
      case 'xbow': {
        const kick = s.atk >= 0.4 && s.atk < 0.6 ? 1 - (s.atk - 0.4) / 0.2 : 0;
        mix(AR, -1.45, -0.25, 0, w + k); mix(FR, -0.12, 0, 0, w + k); mix(AL, -1.4, 0.55, 0, w + k); mix(FL, -0.25, 0, 0, w + k); mix(TORSO, 0.05, -0.1, 0, w + k); mix(HEAD, 0.05, 0.1, -0.12, w + k);
        add(AR, -0.35 * kick, 0, 0); add(AL, -0.35 * kick, 0, 0); add(TORSO, -0.16 * kick, 0, 0);
        break;
      }
      case 'bow':
        mix(TORSO, 0, -1.0, 0, w + k); mix(HEAD, 0, 0.95, 0, w + k);
        mix(AL, -1.52, 0.95, 0, w + k); mix(FL, 0, 0, 0, w + k);
        mix(AR, -1.5, 0.5, -0.4, w); mix(FR, -2.2, 0, 0, w);
        mix(AR, -1.3, -0.4, -1.1, k); mix(FR, -1.1, 0, 0, k);
        break;
      case 'staff':
        mix(AR, -2.6, 0, -0.3, w); mix(FR, -0.5, 0, 0, w); mix(TORSO, -0.2, -0.3, 0, w); mix(AL, -0.9, 0, 0.6, w);
        mix(AR, -1.45, 0, 0.1, k); mix(FR, -0.1, 0, 0, k); mix(TORSO, 0.25, 0.3, 0, k); mix(AL, 0.4, 0, 0.6, k);
        off(HIPS, 0, 0, 0.14 * k);
        break;
    }
  }
  if (s.gest > 0) { // healing gesture
    const g = sin(s.gest * PI);
    mix(AR, -2.5, 0, -0.35, g); mix(FR, -0.3, 0, 0, g); mix(AL, -2.3, 0, 0.5, g); mix(FL, -0.4, 0, 0, g); mix(HEAD, -0.35, 0, 0, g);
  }
  if (s.cast >= 0) {
    const a = ease(s.cast / 0.35), b = ease((s.cast - 0.5) / 0.16) * (1 - ease((s.cast - 0.82) / 0.18)), up = a * (1 - ease((s.cast - 0.5) / 0.16));
    if (s.ult) off(HIPS, 0, up * 0.55, 0);
    mix(AR, -3.0, 0, -0.35, up); mix(FR, -0.25, 0, 0, up); mix(AL, -2.8, 0, 0.45, up); mix(FL, -0.3, 0, 0, up); mix(TORSO, -0.35, 0, 0, up); mix(HEAD, -0.4, 0, 0, up);
    if (s.ult) { mix(TR, 0.25, 0, -0.1, up); mix(TL, -0.35, 0, 0.1, up); mix(SR, 0.7, 0, 0, up); mix(SL, 0.5, 0, 0, up); }
    mix(AR, -0.95, 0, 0.1, b); mix(FR, -0.15, 0, 0, b); mix(AL, -1.0, 0, 0, b); mix(FL, -0.2, 0, 0, b); mix(TORSO, 0.55, 0, 0, b); mix(CAPE, 1.2, 0, 0, up);
    off(HIPS, 0, -0.16 * b, 0.1 * b); mix(TR, -0.6, 0, 0, b); mix(SR, 0.9, 0, 0, b);
  }
  if (s.spin > 0) {
    mix(AR, -1.5, 0, -1.45, 1); mix(FR, 0, 0, 0, 1); mix(AL, -0.2, 0, 1.4, 1); mix(FL, 0, 0, 0, 1); mix(CAPE, 1.5, 0, 0, 1); mix(TORSO, 0.1, 0, 0, 1);
    off(HIPS, 0, 0.08, 0);
  }
  flinch(s, TORSO, HEAD);
  if (s.stun > 0) {
    mix(HEAD, 0.45 + sin(t * 5) * 0.1, sin(t * 4) * 0.3, cos(t * 4) * 0.25, s.stun); mix(AR, 0.1, 0, -0.2, s.stun); mix(AL, 0.1, 0, 0.2, s.stun); mix(TORSO, 0.25, 0, sin(t * 4) * 0.08, s.stun);
  }
  if (s.air > 0) { // thrown into the air: flail
    const f = s.air;
    mix(AR, -2.2 + sin(t * 17) * 0.7, 0, -1.1, f); mix(AL, -2.0 + cos(t * 15) * 0.7, 0, 1.1, f); mix(TR, -0.6 + sin(t * 14) * 0.6, 0, -0.3, f); mix(TL, -0.3 - sin(t * 14) * 0.6, 0, 0.3, f); mix(SR, 0.9, 0, 0, f); mix(SL, 0.7, 0, 0, f); mix(CAPE, 1.6, 0, 0, f);
  }
  if (s.cheer > 0) {
    const h = Math.abs(sin(t * 6 + s.seed)), f = s.cheer;
    off(HIPS, 0, h * 0.22 * f, 0); mix(AR, -2.8 + h * 0.3, 0, -0.35, f); mix(FR, -0.3, 0, 0, f); mix(AL, -2.6 - h * 0.3, 0, 0.45, f); mix(FL, -0.5, 0, 0, f); mix(SR, 0.5 - h * 0.4, 0, 0, f); mix(SL, 0.5 - h * 0.4, 0, 0, f); mix(HEAD, -0.3, 0, 0, f);
  }
  if (s.dead > 0) {
    const f = ease(s.dead * 2.6);
    mix(AR, -1.9, 0, -1.2, f); mix(AL, -1.6, 0, 1.35, f); mix(FR, -0.4, 0, 0, f); mix(FL, -0.5, 0, 0, f); mix(TR, -0.35, 0, -0.25, f); mix(TL, 0.1, 0, 0.3, f); mix(SR, 0.6, 0, 0, f); mix(SL, 0.25, 0, 0, f); mix(HEAD, -0.35, 0.5, 0, f); mix(TORSO, -0.1, 0, 0.1, f); mix(CAPE, 0.05, 0, 0, f);
  }
}

function flinch(s, torso, head) {
  if (s.flinch <= 0) return;
  const f = s.flinch * s.flinch;
  add(torso, -0.28 * f, 0.22 * f * s.side, 0); add(head, -0.3 * f, 0, 0.15 * f * s.side);
}

export function mounted(m, s) {
  r.fill(0); o.fill(0);
  const t = s.t, mv = s.mv, p = s.phase * (m.wolf ? 0.85 : 0.8), idle = 1 - mv, b = sin(t * 1.8 + s.seed);
  const [w, k] = swing(s.atk);
  const LEG = 4, TO = 12, HE = 13, RA = 14, RF = 15, LA = 16, LF = 17;
  // Gallop: front pair and back pair out of step, the back arching between them.
  const ph = [0.4, 0, PI + 0.3, PI];
  for (let i = 0; i < 4; i++) {
    const a = sin(p + ph[i]), c = cos(p + ph[i]), front = i < 2 ? 1 : -1;
    set(LEG + i * 2, -a * 0.95 * mv + (m.wolf ? -0.12 * front : 0), 0, 0);
    set(LEG + i * 2 + 1, Math.max(0, c) * 1.3 * mv * (front > 0 ? 1 : -0.8) + (m.wolf ? 0.2 * front : 0), 0, 0);
  }
  off(0, 0, Math.abs(sin(p)) * 0.2 * mv + b * 0.012 * idle, 0);
  set(0, sin(p + 0.6) * 0.16 * mv, 0, 0);
  set(1, -sin(p) * 0.16 * mv + (m.wolf ? 0.05 : 0.1) + sin(t * 0.9 + s.seed) * 0.08 * idle, sin(t * 0.6 + s.seed) * 0.25 * idle * (1 - s.busy), 0);
  set(2, m.wolf ? 0.05 : 0.05 + sin(p) * 0.1 * mv, 0, 0);
  set(3, 0.2 + mv * 0.75 + sin(p) * 0.2 * mv, sin(t * 2.4 + s.seed) * 0.3, 0);
  set(TO, 0.12 * mv - sin(p + 0.6) * 0.14 * mv, 0, 0); set(HE, -0.1 * mv, 0, 0);
  if (m.style === 'lance') { set(RA, -0.5 - 0.35 * mv, 0, -0.25); set(RF, -1.0 + 0.15 * mv, 0, 0); const lower = mv * s.run; mix(RA, 0.35, 0, -0.28, lower); mix(RF, -0.42, 0, 0, lower); }
  else { set(RA, -0.4, 0, -0.35); set(RF, -0.9, 0, 0); }
  set(LA, -0.6, 0.3, 0.2); set(LF, -1.1, 0, 0);
  if (w || k) {
    if (m.style === 'lance') { // rear up, then thrust down
      add(0, -0.42 * w + 0.12 * k, 0, 0); off(0, 0, 0.2 * w, 0.35 * k);
      add(LEG, -0.7 * w, 0, 0); add(LEG + 2, -0.9 * w, 0, 0); add(LEG + 1, 1.2 * w, 0, 0); add(LEG + 3, 1.4 * w, 0, 0);
      mix(RA, 0.9, 0, -0.35, w); mix(RF, -1.0, 0, 0, w); mix(RA, -0.75, 0, -0.1, k); mix(RF, 0.45, 0, 0, k); mix(TO, 0.35, 0.35, 0, k);
    } else { // wolf lunges and bites while the rider chops
      add(0, -0.25 * w + 0.12 * k, 0, 0); off(0, 0, 0.14 * k, -0.2 * w + 0.55 * k);
      add(1, -0.4 * w + 0.4 * k, 0, (s.atkN & 1 ? 0.5 : -0.5) * k); add(LEG, -0.8 * k, 0, 0); add(LEG + 2, -0.6 * k, 0, 0); add(LEG + 4, 0.6 * k, 0, 0); add(LEG + 6, 0.6 * k, 0, 0);
      mix(RA, -2.7, 0, -0.4, w); mix(RF, -0.9, 0, 0, w); mix(RA, -0.6, 0, 0.1, k); mix(RF, -0.2, 0, 0, k); mix(TO, 0.4, 0.3, 0, k);
    }
  }
  flinch(s, TO, 1);
  if (s.stun > 0) { mix(1, 0.7, 0, sin(t * 4) * 0.15, s.stun); mix(HE, 0.4, 0, 0, s.stun); }
  if (s.air > 0) for (let i = 0; i < 4; i++) mix(LEG + i * 2, sin(t * 15 + i * 2) * 0.9, 0, 0, s.air);
  if (s.cheer > 0) { const h = Math.abs(sin(t * 4 + s.seed)); add(0, -0.35 * h, 0, 0); add(LEG, -0.8 * h, 0, 0); add(LEG + 2, -0.8 * h, 0, 0); mix(RA, -2.7, 0, -0.3, 1); mix(RF, -0.2, 0, 0, 1); }
  if (s.dead > 0) { const f = ease(s.dead * 2.4); mix(1, 0.3, 0.4, 0.3, f); for (let i = 0; i < 4; i++) { mix(LEG + i * 2, (i < 2 ? -0.7 : 0.6), 0, 0, f); mix(LEG + i * 2 + 1, i < 2 ? 0.9 : -0.6, 0, 0, f); } mix(TO, 0.5, 0, 0.4, f); mix(RA, -1.6, 0, -1.2, f); mix(LA, -1.4, 0, 1.2, f); }
}

export function flyer(m, s) {
  r.fill(0); o.fill(0);
  const t = s.t, [w, k] = swing(s.atk);
  const f = t * (6.2 + s.mv * 1.8) + s.seed * 5, a = sin(f), lag = sin(f - 0.9);
  off(0, 0, -a * 0.13, 0);
  set(0, 0.1 * s.mv + sin(t * 1.1 + s.seed) * 0.03, 0, sin(t * 0.9 + s.seed) * 0.08);
  set(6, 0, 0, -(a * 0.62 + 0.12)); set(7, 0, 0, -(lag * 0.7 - 0.1));
  set(8, 0, 0, a * 0.62 + 0.12); set(9, 0, 0, lag * 0.7 - 0.1);
  set(1, -0.05 + a * 0.05, sin(t * 0.8 + s.seed) * 0.2 * (1 - s.busy), 0); set(2, 0.12 - a * 0.05, 0, 0);
  set(4, 0.1 + sin(t * 2 + s.seed) * 0.12, sin(t * 1.5 + s.seed) * 0.22, 0); set(5, sin(t * 2 + s.seed - 0.8) * 0.2, sin(t * 1.5 + s.seed - 0.9) * 0.35, 0);
  set(10, 0.35 * s.mv, 0, 0);
  set(13, -0.4, 0, -0.35); set(14, -0.9, 0, 0);
  if (w || k) {
    if (m.style === 'breath') { // neck coils back, then whips forward with the jaw open
      mix(1, -0.75, 0, 0, w); mix(2, 0.65, 0, 0, w); mix(1, 0.7, 0, 0, k); mix(2, 0.25, 0, 0, k); set(3, 0.75 * k + 0.2 * w, 0, 0);
      add(0, -0.25 * w + 0.2 * k, 0, 0); off(0, 0, 0.25 * w, 0.2 * k);
    } else {
      add(0, -0.25 * w + 0.15 * k, 0, 0);
      mix(13, -2.9, 0, -0.5, w); mix(14, -0.9, 0, 0, w); mix(13, -0.7, 0, 0.1, k); mix(14, -0.1, 0, 0, k); mix(11, -0.3, -0.5, 0, w); mix(11, 0.4, 0.5, 0, k);
    }
  }
  flinch(s, 0, 1);
  if (s.dead > 0) { const g = ease(s.dead * 3); mix(6, 0, 0.5, -1.0, g); mix(7, 0, 0.4, -0.7, g); mix(8, 0, -0.5, 1.0, g); mix(9, 0, -0.4, 0.7, g); mix(1, 0.8, 0.4, 0, g); }
}

export function machine(m, s) {
  r.fill(0); o.fill(0);
  const [w, k] = swing(s.atk);
  set(1, s.phase * 1.1, 0, 0); set(2, s.phase * 1.1, 0, 0);
  off(0, 0, Math.abs(sin(s.phase * 2.3)) * 0.035 * s.mv, 0);
  const loaded = s.atk < 0 ? 1 : s.atk < 0.42 ? 1 : ease((s.atk - 0.75) / 0.25);
  const draw = s.atk < 0 ? 0.6 : s.atk < 0.42 ? 0.6 + 0.4 * w : 0.6 * loaded;
  set(3, -0.18 - 0.1 * w, 0, 0);
  set(4, 0, 0.5 * draw, 0); set(5, 0, -0.5 * draw, 0);
  off(6, 0, 0, -0.35 * draw + (loaded < 0.05 ? -50 : 0));
  add(0, -0.14 * k, 0, 0); off(0, 0, 0, -0.28 * k);
  if (s.dead > 0) { const f = ease(s.dead * 3); set(0, 0.25 * f, 0, 0.3 * f); set(1, 0, 0, 0.7 * f); off(1, 0.4 * f, -0.1 * f, 0.4 * f); set(2, 0, 0, -0.5 * f); off(2, -0.5 * f, -0.1 * f, -0.3 * f); set(4, 0.5 * f, 0.9 * f, 0.4 * f); set(5, 0.6 * f, -0.9 * f, 0); }
}

export function building(m, s) {
  r.fill(0); o.fill(0);
  const t = s.t;
  for (const j of m.spin) { set(j, 0, t * 0.9, 0); off(j, 0, sin(t * 1.6) * 0.14, 0); }
  for (const j of m.flag) set(j, 0, sin(t * 2.2 + j) * 0.22 - 0.3, 0);
  const n = m.joints.length;
  if (s.dead > 0) {
    // Every chunk breaks away on its own path, from the top down.
    for (let j = 1; j < n; j++) {
      const at = m.joints[j].at, h = at[1], q = Math.max(0, s.dead * 3.2 - (1 - Math.min(1, h / 9)) * 0.7 - (j % 3) * 0.12);
      if (!q) { set(j, 0, 0, sin(t * 40 + j) * 0.02); continue; }
      const a = j * 2.4, sp = 1.6 + (j % 4) * 0.7, y = Math.max(-h + 0.2 - q * 0.25, 1.4 * q - 7 * q * q);
      off(j, cos(a) * sp * Math.min(q, 1.3), y, sin(a) * sp * Math.min(q, 1.3));
      const g = Math.min(q, 1.2); set(j, g * (1 + j % 3) * 0.7, 0, g * (1 - j % 2 * 2) * 1.1);
    }
  } else if (s.flinch > 0) for (let j = 1; j < n; j++) off(j, sin(t * 60 + j) * 0.03 * s.flinch, 0, cos(t * 53 + j) * 0.03 * s.flinch);
}

export const POSES = { biped, mounted, flyer, machine, building };
