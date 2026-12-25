// Every fighter and building, modelled in code. A model is a list of joints:
// { p: parent index, at: [x, y, z], geo }. Models face +Z; their right hand is at -X.
import { box, tbox, cyl, cone, ball, torus, octa, plate, merge } from './geo.js';

const STEEL = 0xaab4c2, DARK = 0x4a4f5c, GOLD = 0xe0ab3c, WOOD = 0x7a4f2c, WOOD2 = 0x5a3820, LEATHER = 0x6b4630,
  SKIN = 0xe3a981, GREEN = 0x6f9c45, GREEN2 = 0x587f38, BONE = 0xe6dcc0, CLOTH = 0xeae4d6, FUR = 0x6d625c, IRON = 0x3b3a42;
const T = 0xffffff;

// ------------------------------------------------------------ humanoids

const J = { hips: 0, torso: 1, head: 2, armR: 3, foreR: 4, armL: 5, foreL: 6, thighR: 7, shinR: 8, thighL: 9, shinL: 10, cape: 11 };

function biped(o) {
  const w = o.width ?? 1, bulk = o.bulk ?? 1, hip = 0.78, sh = 0.36 * w, th = 0.62;
  const skin = o.skin ?? SKIN, plateC = o.armor ?? STEEL, legC = o.legs ?? LEATHER, bootC = o.boots ?? DARK, sleeve = o.sleeve ?? plateC;
  const arm = (side) => [
    cyl(0.1 * bulk, 0.09 * bulk, 0.36, 6, { y: -0.16, c: o.bareArms ? skin : sleeve }),
    o.pads !== false && (o.padShape === 'spike'
      ? [ball(0.2 * bulk, 0, { y: 0.03, x: side * 0.04, c: plateC, s: [1.1, 0.8, 1.1] }), cone(0.06, 0.26, 5, { x: side * 0.12, y: 0.18, rz: -side * 0.5, c: BONE })]
      : [ball(0.2 * bulk, 1, { y: 0.02, x: side * 0.04, c: o.padTeam ? T : plateC, t: o.padTeam ? 0.95 : 0, s: [1.15, 0.8, 1.15] }), torus(0.17 * bulk, 0.025, { y: -0.04, x: side * 0.04, rx: Math.PI / 2, c: GOLD })]),
  ];
  const fore = () => [
    cyl(0.085 * bulk, 0.105 * bulk, 0.3, 6, { y: -0.15, c: o.bareArms ? skin : (o.gloves ?? LEATHER) }),
    cyl(0.115 * bulk, 0.1 * bulk, 0.12, 6, { y: -0.2, c: o.bracer ?? DARK }),
    ball(0.1 * bulk, 0, { y: -0.36, c: skin }),
  ];
  const thigh = () => [cyl(0.13 * bulk, 0.11 * bulk, 0.38, 6, { y: -0.17, c: legC })];
  const shin = () => [
    cyl(0.1 * bulk, 0.09 * bulk, 0.34, 6, { y: -0.16, c: bootC }),
    tbox(0.19 * bulk, 0.13, 0.33 * bulk, 0.85, 0.7, { y: -0.35, z: 0.05, c: bootC }),
    !o.robe && ball(0.09 * bulk, 0, { z: 0.06, y: 0, c: plateC }),
  ];
  const robe = o.robe && [
    cyl(0.24 * bulk, 0.46 * bulk, 0.68, 8, { y: -0.32, c: o.robe, t: o.robeTeam ? 0.9 : 0 }),
    cyl(0.465 * bulk, 0.475 * bulk, 0.07, 8, { y: -0.64, c: GOLD }),
    box(0.17, 0.62, 0.05, { y: -0.31, z: 0.36 * bulk, rx: -0.32, c: CLOTH }),
  ];
  const joints = [
    { p: -1, at: [0, hip, 0], geo: [
      tbox(0.42 * bulk * w, 0.2, 0.3 * bulk, 0.95, 0.95, { y: 0.02, c: legC }),
      cyl(0.25 * bulk, 0.26 * bulk, 0.08, 8, { y: 0.11, c: o.belt ?? WOOD2 }), box(0.1, 0.1, 0.05, { y: 0.11, z: 0.26 * bulk, c: GOLD }),
      robe || [box(0.24, 0.36, 0.05, { y: -0.12, z: 0.18 * bulk, c: T, t: 0.95 }), box(0.24, 0.32, 0.05, { y: -0.1, z: -0.18 * bulk, c: T, t: 0.95 })],
      o.hips] },
    { p: 0, at: [0, 0.12, 0], geo: [
      tbox(0.44 * w * bulk, th, 0.32 * bulk, 1.4, 1.15, { y: th / 2, c: o.bareChest ? skin : plateC }),
      !o.bareChest && box(0.26, 0.4, 0.04, { y: 0.32, z: 0.19 * bulk, c: T, t: 0.95 }),
      o.bareChest && [box(0.08, 0.74, 0.05, { y: 0.32, z: 0.19 * bulk, rz: 0.6, c: LEATHER })],
      cyl(0.13 * bulk, 0.16 * bulk, 0.12, 6, { y: th + 0.03, c: o.collar ?? (o.bareChest ? skin : GOLD) }),
      o.torso] },
    { p: 1, at: [0, th + 0.08, 0.02], geo: o.head },
    { p: 1, at: [-sh * 1.06 * bulk, th - 0.07, 0], geo: arm(-1) },
    { p: 3, at: [0, -0.32, 0], geo: [fore(), o.right] },
    { p: 1, at: [sh * 1.06 * bulk, th - 0.07, 0], geo: arm(1) },
    { p: 5, at: [0, -0.32, 0], geo: [fore(), o.left] },
    { p: 0, at: [-0.14 * bulk * w, 0, 0], geo: thigh() },
    { p: 7, at: [0, -0.37, 0], geo: shin() },
    { p: 0, at: [0.14 * bulk * w, 0, 0], geo: thigh() },
    { p: 9, at: [0, -0.37, 0], geo: shin() },
    { p: 1, at: [0, th - 0.02, -0.19 * bulk], geo: o.cape && [
      tbox(0.66 * bulk, o.cape, 0.05, 0.72, 1, { y: -o.cape / 2, c: T, t: 0.95 }), box(0.64 * bulk, 0.06, 0.06, { y: -o.cape + 0.03, c: GOLD })] },
  ];
  return { kind: 'biped', style: o.style, scale: o.scale ?? 1, height: (o.scale ?? 1) * 2.1, joints: finish(joints) };
}

function finish(joints) { return joints.map((j) => ({ p: j.p, at: j.at, geo: j.geo && [j.geo].flat(9).filter(Boolean).length ? merge([j.geo]) : null })); }

// ---- heads
const face = (skin) => [ball(0.21, 1, { y: 0.17, c: skin, s: [0.92, 1.08, 0.98] }), box(0.05, 0.06, 0.07, { y: 0.15, z: 0.2, c: skin }),
  box(0.05, 0.035, 0.02, { x: -0.075, y: 0.2, z: 0.193, c: 0x1c1a22, shade: 0 }), box(0.05, 0.035, 0.02, { x: 0.075, y: 0.2, z: 0.193, c: 0x1c1a22, shade: 0 })];
const helm = (c, plume) => [
  face(SKIN), cyl(0.2, 0.245, 0.24, 8, { y: 0.27, c }), ball(0.2, 1, { y: 0.38, c, s: [1, 0.7, 1] }), box(0.05, 0.24, 0.05, { y: 0.2, z: 0.225, c }),
  torus(0.235, 0.03, { y: 0.22, rx: Math.PI / 2, c: GOLD }),
  plume && [tbox(0.07, 0.3, 0.42, 1, 0.55, { y: 0.6, z: -0.06, c: T, t: 1 }), tbox(0.07, 0.26, 0.2, 1, 0.6, { y: 0.44, z: -0.28, rx: 0.5, c: T, t: 1 })]];
const hood = (skin, t = 0.95, c = T) => [face(skin), cone(0.31, 0.5, 7, { y: 0.34, z: -0.06, rx: -0.28, c, t }), torus(0.235, 0.055, { y: 0.17, z: 0.05, c, t }, Math.PI * 2, 9)];
const orcHead = (skin, extra) => [
  ball(0.225, 1, { y: 0.15, c: skin, s: [1.05, 0.95, 1] }), tbox(0.32, 0.16, 0.28, 0.85, 0.85, { y: 0.03, z: 0.08, c: skin }), box(0.34, 0.06, 0.1, { y: 0.25, z: 0.16, c: skin }),
  box(0.06, 0.035, 0.02, { x: -0.085, y: 0.19, z: 0.215, c: 0xffd34d, g: 1.2 }), box(0.06, 0.035, 0.02, { x: 0.085, y: 0.19, z: 0.215, c: 0xffd34d, g: 1.2 }),
  cone(0.035, 0.15, 5, { x: -0.1, y: 0.12, z: 0.23, c: BONE }), cone(0.035, 0.15, 5, { x: 0.1, y: 0.12, z: 0.23, c: BONE }),
  cone(0.06, 0.24, 4, { x: -0.27, y: 0.18, rz: 1.3, c: skin }), cone(0.06, 0.24, 4, { x: 0.27, y: 0.18, rz: -1.3, c: skin }), extra];
const horns = (s = 1, c = BONE) => [-1, 1].map((k) => [cone(0.075 * s, 0.3 * s, 6, { x: k * 0.27 * s, y: 0.36, rz: -k * 1.1, c }), cone(0.05 * s, 0.28 * s, 6, { x: k * 0.42 * s, y: 0.5 * s + 0.02, rz: -k * 0.15, c })]);
const beard = (c, s = 1) => tbox(0.24 * s, 0.34 * s, 0.14, 1.2, 1.3, { y: -0.08 * s, z: 0.15, c });

// ---- weapons, held at the hand; the business end points along +Z
const H = -0.38;
const sword = (l = 0.95, w = 0.11, blade = 0xdfe8f4, glow = 0) => [
  plate([[-w / 2, 0], [w / 2, 0], [w / 2, l * 0.82], [0, l], [-w / 2, l * 0.82]], 0.035, { y: H, z: 0.12, rx: Math.PI / 2, ry: Math.PI / 2, c: blade, g: glow }),
  box(0.06, 0.32, 0.06, { y: H, z: 0.12, c: GOLD }), cyl(0.028, 0.028, 0.22, 5, { y: H, z: 0, rx: Math.PI / 2, c: WOOD2 }), ball(0.05, 0, { y: H, z: -0.12, c: GOLD })];
const axeHead = (s, c, glow = 0) => plate([[0.02, -0.1 * s], [0.34 * s, -0.24 * s], [0.42 * s, 0], [0.34 * s, 0.26 * s], [0.02, 0.1 * s]], 0.05, { c, g: glow });
const orient = (prims, dx, y, z, flip) => prims.map((p) => { // from the XY plane to the plane of the swing
  for (let i = 0; i < p.pos.length; i += 3) {
    const [a, b, c] = [p.pos[i], p.pos[i + 1], p.pos[i + 2]];
    p.pos[i] = c + dx; p.pos[i + 1] = y - a * (flip ? -1 : 1); p.pos[i + 2] = z + b;
  }
  p.flip = !p.flip !== !flip ? false : true;
  return p;
});
const axe = (len = 0.8, s = 1, double = false, c = 0xb9c0c9, glow = 0) => [
  cyl(0.035, 0.04, len + 0.35, 6, { y: H, z: len / 2 - 0.1, rx: Math.PI / 2, c: WOOD }),
  orient([axeHead(s, c, glow)], 0, H, len - 0.05, false), double && orient([axeHead(s, c, glow)], 0, H, len - 0.05, true),
  cone(0.05, 0.16, 5, { y: H, z: len + 0.15, rx: Math.PI / 2, c })];
const staff = (gem, c = WOOD, claw = GOLD) => [
  cyl(0.032, 0.042, 1.75, 6, { y: H, z: 0.15, rx: Math.PI / 2, c }), octa(0.15, { y: H, z: 1.18, c: gem, g: 2.2 }),
  torus(0.17, 0.03, { y: H, z: 1.12, ry: Math.PI / 2, rx: 0, c: claw }, Math.PI * 1.5)];
const kite = (c = T, t = 0.95) => [
  plate([[-0.3, 0.32], [0, 0.4], [0.3, 0.32], [0.29, -0.12], [0, -0.55], [-0.29, -0.12]], 0.06, { y: H - 0.12, z: 0.02, rx: Math.PI / 2, c, t }),
  plate([[-0.07, 0.34], [0.07, 0.34], [0.07, -0.42], [-0.07, -0.42]], 0.04, { y: H - 0.17, z: 0.02, rx: Math.PI / 2, c: GOLD }),
  plate([[-0.27, 0.12], [0.27, 0.12], [0.27, 0], [-0.27, 0]], 0.04, { y: H - 0.17, z: 0.02, rx: Math.PI / 2, c: GOLD }), ball(0.09, 0, { y: H - 0.2, z: 0.08, c: STEEL })];
const roundShield = () => [cyl(0.36, 0.36, 0.06, 10, { y: H - 0.1, c: WOOD }), cyl(0.3, 0.3, 0.03, 10, { y: H - 0.15, c: T, t: 0.95 }), torus(0.36, 0.035, { y: H - 0.1, rx: Math.PI / 2, c: IRON }), cone(0.09, 0.2, 6, { y: H - 0.24, rx: Math.PI, c: STEEL })];
const bow = (c = WOOD, s = 1, glow = 0) => [
  torus(0.62 * s, 0.035, { y: H + 0.62 * s, ry: Math.PI / 2, rz: -Math.PI * 1.05, c, g: glow }, Math.PI * 1.1, 12),
  box(0.015, 0.015, 1.2 * s, { y: H + 0.72 * s, c: CLOTH, g: glow })];

// ------------------------------------------------------------ mounts

const Q = { body: 0, neck: 1, head: 2, tail: 3, leg: 4, torso: 12, rhead: 13, armR: 14, foreR: 15, armL: 16, foreL: 17 };

function mounted(o) {
  const c = o.coat, H0 = o.height ?? 1.12, lw = o.legW ?? 1, R = o.rider ?? {}; // no rider: a loose beast
  const up = (l) => [cyl(0.15 * lw, 0.1 * lw, 0.5, 6, { y: -0.2, c }), l];
  const low = [cyl(0.085 * lw, 0.07 * lw, 0.5, 6, { y: -0.22, c }), o.wolf ? tbox(0.19, 0.12, 0.27, 0.8, 0.6, { y: -0.47, z: 0.05, c }) : cyl(0.09 * lw, 0.12 * lw, 0.13, 6, { y: -0.47, c: 0x2c2624 })];
  const legs = [[-0.24 * lw ** 0.5, 0.55], [0.24 * lw ** 0.5, 0.55], [-0.24 * lw ** 0.5, -0.55], [0.24 * lw ** 0.5, -0.55]].flatMap(([x, z], i) => [
    { p: 0, at: [x, -0.1, z], geo: up() }, { p: Q.leg + i * 2, at: [0, -0.45, 0], geo: low.map((p) => ({ ...p, pos: p.pos.slice() })) }]);
  const joints = [
    { p: -1, at: [0, H0, 0], geo: o.body },
    { p: 0, at: [0, o.neckY ?? 0.22, 0.72], geo: o.neck },
    { p: 1, at: o.headAt, geo: o.head },
    { p: 0, at: [0, 0.12, -0.8], geo: o.tail },
    ...legs,
    { p: 0, at: [0, o.seat ?? 0.42, -0.08], geo: R.torso },
    { p: 12, at: [0, 0.68, 0.02], geo: R.head },
    { p: 12, at: [-0.4, 0.55, 0], geo: R.arm },
    { p: 14, at: [0, -0.32, 0], geo: R.right },
    { p: 12, at: [0.4, 0.55, 0], geo: R.arm2 ?? R.arm?.flat(9).filter(Boolean).map((p) => ({ ...p, pos: p.pos.slice() })) },
    { p: 16, at: [0, -0.32, 0], geo: R.left },
  ];
  return { kind: 'mounted', style: o.style, wolf: o.wolf, scale: o.scale ?? 1, height: (o.scale ?? 1) * 2.7, joints: finish(joints) };
}
const foreArm = (c, hand) => [cyl(0.085, 0.1, 0.3, 6, { y: -0.15, c }), ball(0.1, 0, { y: -0.36, c: hand })];

// ------------------------------------------------------------ flyers

function flyer(o) {
  return { kind: 'flyer', style: o.style, rider: !!o.rider, scale: o.scale ?? 1, height: (o.scale ?? 1) * 1.9, joints: finish([
    { p: -1, at: [0, 0, 0], geo: o.body },
    { p: 0, at: [0, 0.16, 0.72], geo: o.neck },
    { p: 1, at: o.headAt, geo: o.head },
    { p: 2, at: [0, -0.04, 0.1], geo: o.jaw },
    { p: 0, at: [0, 0.02, -0.8], geo: o.tail1 },
    { p: 4, at: [0, 0, -0.72], geo: o.tail2 },
    { p: 0, at: [-0.26, 0.22, 0.25], geo: o.wing1(-1) },
    { p: 6, at: [-1.05, 0, 0], geo: o.wing2(-1) },
    { p: 0, at: [0.26, 0.22, 0.25], geo: o.wing1(1) },
    { p: 8, at: [1.05, 0, 0], geo: o.wing2(1) },
    { p: 0, at: [0, -0.2, 0], geo: o.legs },
    { p: 0, at: [0, 0.34, 0], geo: o.rider?.torso },
    { p: 11, at: [0, 0.6, 0.02], geo: o.rider?.head },
    { p: 11, at: [-0.36, 0.48, 0], geo: o.rider?.arm },
    { p: 13, at: [0, -0.32, 0], geo: o.rider?.right },
  ]) };
}
/** Wing panel lying flat: x goes out along the wing, y of the shape goes backwards. */
const panel = (k, pts, thick, o) => plate(pts.map(([x, z]) => [x * k, z]), thick, { rx: Math.PI / 2, ...o });

// ------------------------------------------------------------ buildings (each joint is a chunk that can break off)

function tower(ember, inner = false) {
  const st = ember ? 0x5b4a47 : 0xb9b4a8, st2 = ember ? 0x453635 : 0x97938b, roof = T;
  const j = [
    { geo: [cyl(1.6, 1.95, 1.2, 8, { y: 0.6, c: st2 }), cyl(1.7, 1.7, 0.2, 8, { y: 1.25, c: st })] },
    { at: [0, 1.3, 0], geo: [cyl(1.15, 1.45, 1.7, 8, { y: 0.85, c: st }), box(0.6, 1, 0.2, { y: 0.5, z: 1.32, c: WOOD2 }), ember && [0, 1, 2, 3].map((i) => cone(0.16, 0.9, 5, { x: Math.cos(i * 1.57 + 0.8) * 1.45, z: Math.sin(i * 1.57 + 0.8) * 1.45, y: 1.1, rz: -Math.cos(i * 1.57 + 0.8) * 0.8, rx: Math.sin(i * 1.57 + 0.8) * 0.8, c: BONE }))] },
    { at: [0, 3, 0], geo: [cyl(1.1, 1.15, 1.5, 8, { y: 0.75, c: st2 }), [0, 1, 2, 3].map((i) => box(0.14, 0.5, 0.14, { x: Math.sin(i * 1.57) * 1.08, z: Math.cos(i * 1.57) * 1.08, y: 0.8, c: 0xffc56b, g: 1.6 }))] },
    { at: [0, 4.5, 0], geo: [cyl(1.6, 1.1, 0.6, 8, { y: 0.3, c: st }), [...Array(8)].map((_, i) => box(0.42, 0.45, 0.24, { x: Math.sin(i * 0.785) * 1.45, z: Math.cos(i * 0.785) * 1.45, ry: i * 0.785, y: 0.8, c: st2 }))] },
    { at: [0, 5.1, 0], geo: ember ? [0, 1, 2, 3].map((i) => [cyl(0.1, 0.14, 1.7, 5, { x: Math.sin(i * 1.57 + 0.78) * 0.95, z: Math.cos(i * 1.57 + 0.78) * 0.95, y: 0.8, rx: -Math.cos(i * 1.57 + 0.78) * 0.3, rz: Math.sin(i * 1.57 + 0.78) * 0.3, c: BONE })]) : [[0, 1, 2, 3].map((i) => cyl(0.09, 0.09, 1.5, 5, { x: Math.sin(i * 1.57 + 0.78) * 1.05, z: Math.cos(i * 1.57 + 0.78) * 1.05, y: 0.75, c: WOOD })), cone(1.7, 1.5, 8, { y: 2.2, c: roof, t: 0.95 }), ball(0.16, 0, { y: 3.02, c: GOLD })] },
    { at: [0, 6.1, 0], geo: [octa(0.42, { c: ember ? 0xff7a3c : 0x7cc4ff, g: 2.4, s: [0.8, 1.3, 0.8] })], spin: true },
  ];
  // The inner bastion is the same tower grown up: taller, with buttresses and lit braziers.
  if (inner) j[0].geo.push([0, 1, 2, 3].map((i) => { const x = Math.sin(i * 1.57 + 0.785) * 1.85, z = Math.cos(i * 1.57 + 0.785) * 1.85; return [tbox(0.75, 3, 0.75, 0.6, 0.6, { x, z, y: 1.5, c: st }), cyl(0.36, 0.22, 0.24, 6, { x, z, y: 3.1, c: IRON }), octa(0.22, { x, z, y: 3.4, c: ember ? 0xff7a3c : 0xffd27a, g: 2.2 }), box(0.3, 1.1, 0.05, { x: x * 1.16, z: z * 1.16, ry: i * 1.57 + 0.785, y: 1.7, c: T, t: 0.95 })]; }));
  return { kind: 'building', scale: inner ? 1.22 : 1, height: inner ? 10.5 : 8.6, joints: finish(j.map((q) => ({ p: -1, at: q.at ?? [0, 0, 0], geo: q.geo }))), spin: [5], flag: [] };
}

function fort(ember) {
  const st = ember ? 0x5b4a47 : 0xc4beb0, st2 = ember ? 0x433433 : 0x9d988d;
  const crenel = (r, n, y) => [...Array(n)].map((_, i) => box(0.5, 0.55, 0.3, { x: Math.sin(i / n * 6.283) * r, z: Math.cos(i / n * 6.283) * r, ry: i / n * 6.283, y, c: st2 }));
  const turret = () => [cyl(0.95, 1.15, 4.6, 8, { y: 2.3, c: st }), cyl(1.2, 0.95, 0.5, 8, { y: 4.8, c: st2 }), crenel(1.05, 7, 5.2),
    box(0.16, 0.7, 0.16, { y: 3.6, z: 1, c: 0xffc56b, g: 1.5 }), box(0.16, 0.7, 0.16, { y: 3.6, x: 1, c: 0xffc56b, g: 1.5 }), box(0.16, 0.7, 0.16, { y: 3.6, x: -1, c: 0xffc56b, g: 1.5 })];
  const cap = () => ember ? [cone(1.0, 2.4, 6, { y: 1.1, c: 0x3a2c2c }), [0, 1, 2].map((i) => cone(0.16, 1.3, 5, { x: Math.sin(i * 2.1) * 0.85, z: Math.cos(i * 2.1) * 0.85, y: 0.5, rz: -Math.sin(i * 2.1) * 0.6, rx: Math.cos(i * 2.1) * 0.6, c: BONE }))]
    : [cone(1.35, 2.3, 8, { y: 1.1, c: T, t: 0.95 }), ball(0.17, 0, { y: 2.3, c: GOLD })];
  const banner = () => [cyl(0.05, 0.05, 1.8, 5, { y: 0.9, c: WOOD }), plate([[0, 1.7], [1.3, 1.5], [1.0, 1.25], [1.3, 0.95], [0, 0.85]], 0.05, { c: T, t: 1 })];
  const cs = [[2.4, 2.4], [-2.4, 2.4], [2.4, -2.4], [-2.4, -2.4]];
  const j = [
    { at: [0, 0, 0], geo: [cyl(3.7, 4.1, 0.7, 8, { y: 0.35, c: st2 }), box(4.8, 0.5, 4.8, { y: 0.8, c: st2 })] },
    ...cs.map(([x, z]) => ({ at: [x, 0.5, z], geo: turret() })),
    ...cs.map(([x, z]) => ({ at: [x, 5.6, z], geo: cap() })),
    { at: [0, 0.7, 0], geo: [box(4.4, 3.2, 4.4, { y: 1.6, c: st }), box(1.5, 2.2, 0.3, { y: 1.1, z: 2.2, c: WOOD2 }), torus(0.75, 0.14, { y: 2.1, z: 2.3, c: ember ? BONE : GOLD }, Math.PI), box(1.2, 1.6, 0.1, { x: 0, y: 1.4, z: -2.25, c: T, t: 0.95 }), box(0.1, 1.9, 1.3, { x: 2.24, y: 1.7, c: T, t: 0.95 }), box(0.1, 1.9, 1.3, { x: -2.24, y: 1.7, c: T, t: 0.95 })] },
    { at: [0, 3.9, 0], geo: [cyl(1.75, 2.1, 2.6, 8, { y: 1.3, c: st2 }), [0, 1, 2, 3].map((i) => box(0.3, 1.1, 0.3, { x: Math.sin(i * 1.57) * 1.8, z: Math.cos(i * 1.57) * 1.8, y: 1.4, c: 0xffc56b, g: 1.5 }))] },
    { at: [0, 6.5, 0], geo: [cyl(2.1, 1.7, 0.5, 8, { y: 0.25, c: st }), crenel(1.9, 9, 0.7)] },
    { at: [0, 7, 0], geo: ember ? [0, 1, 2, 3, 4].map((i) => cone(0.3, 2.8, 5, { x: Math.sin(i * 1.257) * 1.3, z: Math.cos(i * 1.257) * 1.3, y: 1.2, rz: Math.sin(i * 1.257) * 0.35, rx: -Math.cos(i * 1.257) * 0.35, c: BONE })) : [0, 1, 2, 3].map((i) => [cyl(0.14, 0.2, 1.9, 6, { x: Math.sin(i * 1.57 + 0.78) * 1.3, z: Math.cos(i * 1.57 + 0.78) * 1.3, y: 0.95, c: GOLD }), octa(0.22, { x: Math.sin(i * 1.57 + 0.78) * 1.3, z: Math.cos(i * 1.57 + 0.78) * 1.3, y: 2.1, c: GOLD })]) },
    { at: [0, 8.6, 0], geo: [octa(0.85, { c: ember ? 0xff6a2c : 0x6cbcff, g: 2.6, s: [0.8, 1.35, 0.8] }), torus(1.15, 0.06, { rx: 1.2, c: GOLD, g: 0.4 }, Math.PI * 2, 18)] },
    { at: [2.4, ember ? 7.6 : 7.8, 2.4], geo: banner() }, { at: [-2.4, ember ? 7.6 : 7.8, 2.4], geo: banner() },
  ];
  return { kind: 'building', scale: 1.15, height: 13, joints: finish(j.map((q) => ({ p: -1, at: q.at, geo: q.geo }))), spin: [13], flag: [14, 15] };
}

// ------------------------------------------------------------ the roster

export const MODELS = {
  footman: () => biped({ style: 'sword', padTeam: true, head: helm(STEEL, true), right: sword(), left: kite(), scale: 1 }),
  crossbow: () => biped({
    style: 'xbow', armor: 0x7b5a3a, sleeve: CLOTH, legs: 0x4b4238, padTeam: true, head: hood(SKIN), cape: 0.55,
    right: [box(0.09, 0.62, 0.12, { y: H - 0.18, c: WOOD }), box(0.85, 0.07, 0.07, { y: H - 0.42, c: STEEL }), box(0.03, 0.4, 0.03, { x: 0.2, y: H - 0.24, rz: -0.95, c: BONE }), box(0.03, 0.4, 0.03, { x: -0.2, y: H - 0.24, rz: 0.95, c: BONE })],
    torso: [cyl(0.1, 0.09, 0.5, 6, { x: 0.12, y: 0.42, z: -0.25, rz: -0.4, c: WOOD2 })], scale: 0.96 }),
  cleric: () => biped({
    style: 'staff', armor: CLOTH, sleeve: CLOTH, robe: CLOTH, padTeam: true, cape: 0.8,
    head: [face(SKIN), tbox(0.34, 0.42, 0.22, 0.45, 0.8, { y: 0.5, c: CLOTH }), box(0.06, 0.3, 0.03, { y: 0.48, z: 0.11, c: GOLD }), cyl(0.225, 0.23, 0.08, 8, { y: 0.31, c: GOLD }), beard(0xd9d6cf, 0.8)],
    right: staff(0xffe08a, 0xd8c9a0), left: [box(0.24, 0.06, 0.3, { y: H, z: 0.1, c: 0x7c2c3a }), box(0.2, 0.03, 0.26, { y: H - 0.05, z: 0.1, c: CLOTH })], scale: 0.96 }),
  lancer: () => mounted({
    style: 'lance', coat: 0xd9d2c4, scale: 1.02, headAt: [0, 0.72, 0.34],
    body: [cyl(0.33, 0.33, 1.4, 8, { rx: Math.PI / 2, c: 0xd9d2c4 }), ball(0.37, 1, { z: 0.62, c: 0xd9d2c4 }), ball(0.38, 1, { z: -0.62, c: 0xd9d2c4 }),
      box(0.86, 0.62, 0.62, { y: -0.06, z: -0.1, c: T, t: 0.95 }), box(0.88, 0.07, 0.64, { y: -0.36, z: -0.1, c: GOLD }), tbox(0.42, 0.16, 0.6, 0.8, 0.9, { y: 0.36, z: -0.1, c: LEATHER }),
      [-1, 1].map((k) => [cyl(0.11, 0.1, 0.5, 6, { x: k * 0.42, y: 0.14, z: 0.05, rx: -0.35, c: STEEL }), tbox(0.17, 0.4, 0.2, 0.9, 0.9, { x: k * 0.47, y: -0.2, z: 0.1, c: STEEL })]),
      tbox(0.6, 0.5, 0.2, 0.8, 0.7, { z: 0.92, y: 0, c: STEEL })],
    neck: [cyl(0.17, 0.27, 0.95, 7, { y: 0.36, z: 0.14, rx: 0.4, c: 0xd9d2c4 }), box(0.07, 0.95, 0.18, { y: 0.42, z: -0.03, rx: 0.4, c: 0x6d5a48 })],
    head: [tbox(0.24, 0.6, 0.28, 0.75, 0.75, { y: 0.02, z: 0.2, rx: 1.95, c: 0xd9d2c4 }), tbox(0.27, 0.36, 0.1, 0.9, 0.9, { y: 0.13, z: 0.2, rx: 1.95, c: T, t: 0.95 }), cone(0.05, 0.42, 6, { y: 0.32, z: 0.24, rx: 0.7, c: GOLD }), cone(0.05, 0.17, 4, { x: -0.09, y: 0.2, z: -0.02, c: 0xd9d2c4 }), cone(0.05, 0.17, 4, { x: 0.09, y: 0.2, z: -0.02, c: 0xd9d2c4 })],
    tail: [tbox(0.12, 0.85, 0.16, 0.7, 0.7, { y: -0.36, z: -0.12, rx: 0.25, c: 0x6d5a48 })],
    rider: {
      torso: [tbox(0.44, 0.62, 0.32, 1.4, 1.1, { y: 0.31, c: STEEL }), box(0.26, 0.4, 0.04, { y: 0.32, z: 0.19, c: T, t: 0.95 }), cyl(0.13, 0.16, 0.1, 6, { y: 0.64, c: GOLD }), tbox(0.62, 0.8, 0.05, 0.75, 1, { y: 0.18, z: -0.24, rx: 0.2, c: T, t: 0.95 })],
      head: helm(0xc3ccd8, true),
      arm: [cyl(0.1, 0.09, 0.36, 6, { y: -0.16, c: STEEL }), ball(0.2, 1, { y: 0.02, c: T, t: 0.9, s: [1.1, 0.8, 1.1] })],
      right: [foreArm(STEEL, STEEL), cyl(0.05, 0.06, 1.5, 6, { y: H, z: 0.4, rx: Math.PI / 2, c: WOOD }), cone(0.1, 0.75, 6, { y: H, z: 1.5, rx: Math.PI / 2, c: 0xe6ecf5 }), cone(0.19, 0.24, 7, { y: H, z: 0.25, rx: -Math.PI / 2, c: GOLD }), box(0.03, 0.26, 0.5, { y: H - 0.12, z: 0.88, c: T, t: 1 })],
      left: [foreArm(STEEL, STEEL), kite()] } }),
  ballista: () => ({ kind: 'machine', style: 'ballista', scale: 1, height: 2.2, joints: finish([
    { p: -1, at: [0, 0.55, 0], geo: [box(0.95, 0.2, 1.7, { y: 0.1, c: WOOD }), box(0.2, 0.24, 2, { x: -0.42, y: 0.12, c: WOOD2 }), box(0.2, 0.24, 2, { x: 0.42, y: 0.12, c: WOOD2 }), tbox(0.5, 0.6, 0.5, 0.7, 0.7, { y: 0.48, c: WOOD2 }), box(0.85, 0.5, 0.07, { y: 0.36, z: 0.92, c: T, t: 0.95 }), box(0.9, 0.06, 0.09, { y: 0.62, z: 0.92, c: GOLD })] },
    { p: 0, at: [0, -0.08, 0.6], geo: [-1, 1].map((k) => [cyl(0.44, 0.44, 0.13, 10, { x: k * 0.62, rz: Math.PI / 2, c: WOOD }), cyl(0.15, 0.15, 0.17, 6, { x: k * 0.62, rz: Math.PI / 2, c: GOLD }), box(0.15, 0.8, 0.1, { x: k * 0.63, c: WOOD2 }), box(0.15, 0.1, 0.8, { x: k * 0.63, c: WOOD2 })]) },
    { p: 0, at: [0, -0.08, -0.6], geo: [-1, 1].map((k) => [cyl(0.44, 0.44, 0.13, 10, { x: k * 0.62, rz: Math.PI / 2, c: WOOD }), cyl(0.15, 0.15, 0.17, 6, { x: k * 0.62, rz: Math.PI / 2, c: GOLD }), box(0.15, 0.8, 0.1, { x: k * 0.63, c: WOOD2 }), box(0.15, 0.1, 0.8, { x: k * 0.63, c: WOOD2 })]) },
    { p: 0, at: [0, 0.86, 0], geo: [box(0.24, 0.16, 1.9, { z: 0.1, c: WOOD }), box(0.3, 0.26, 0.3, { z: 0.85, c: IRON })] },
    { p: 3, at: [-0.1, 0.04, 0.88], geo: [box(1.05, 0.13, 0.15, { x: -0.5, c: STEEL }), ball(0.1, 0, { x: -1.02, c: GOLD })] },
    { p: 3, at: [0.1, 0.04, 0.88], geo: [box(1.05, 0.13, 0.15, { x: 0.5, c: STEEL }), ball(0.1, 0, { x: 1.02, c: GOLD })] },
    { p: 3, at: [0, 0.14, 0], geo: [cyl(0.045, 0.045, 1.7, 5, { z: 0.35, rx: Math.PI / 2, c: 0xc9a36a }), cone(0.12, 0.36, 5, { z: 1.32, rx: Math.PI / 2, c: 0xe6ecf5 }), box(0.3, 0.02, 0.26, { z: -0.4, c: T, t: 1 })] },
  ]) }),
  gryphon: () => {
    const f = 0xb5803f, f2 = 0xe9dcc0, tip = 0x6a4726;
    return flyer({
      style: 'hammer', scale: 1.02, headAt: [0, 0.42, 0.34],
      body: [cyl(0.36, 0.28, 1.5, 8, { rx: Math.PI / 2, c: f }), ball(0.42, 1, { z: 0.6, c: f2 }), ball(0.32, 1, { z: -0.65, c: f }), box(0.72, 0.4, 0.5, { y: 0.06, z: -0.05, c: T, t: 0.95 }), [-1, 1].map((k) => tbox(0.17, 0.5, 0.22, 0.9, 0.9, { x: k * 0.42, y: 0.05, z: 0.1, rx: -0.3, c: LEATHER }))],
      neck: [cyl(0.24, 0.36, 0.62, 7, { y: 0.2, z: 0.14, rx: 0.6, c: f2 })],
      head: [ball(0.25, 1, { z: 0.02, c: f2 }), cone(0.13, 0.4, 5, { z: 0.35, y: -0.02, rx: 1.75, c: 0xf0a52e }), box(0.05, 0.06, 0.06, { x: -0.18, y: 0.07, z: 0.16, c: 0xffd34d, g: 1 }), box(0.05, 0.06, 0.06, { x: 0.18, y: 0.07, z: 0.16, c: 0xffd34d, g: 1 }), cone(0.07, 0.32, 4, { x: -0.13, y: 0.25, z: -0.1, rx: -0.6, c: f2 }), cone(0.07, 0.32, 4, { x: 0.13, y: 0.25, z: -0.1, rx: -0.6, c: f2 })],
      jaw: [cone(0.08, 0.24, 4, { z: 0.16, y: -0.06, rx: 1.5, c: 0xd48c22 })],
      tail1: [cyl(0.07, 0.1, 0.8, 5, { z: -0.36, rx: Math.PI / 2, c: f })], tail2: [cyl(0.05, 0.07, 0.4, 5, { z: -0.18, rx: Math.PI / 2, c: f }), ball(0.17, 0, { z: -0.42, c: tip, s: [1, 1, 1.5] })],
      wing1: (k) => [panel(k, [[0, 0.3], [1.1, 0.36], [1.1, -0.62], [0, -0.55]], 0.08, { c: f }), panel(k, [[0, 0.3], [1.1, 0.36], [1.1, 0.12], [0, 0.05]], 0.13, { c: f2 })],
      wing2: (k) => [panel(k, [[0, 0.36], [0.7, 0.3], [1.55, -0.25], [1.15, -0.32], [1.2, -0.66], [0.8, -0.55], [0.75, -0.9], [0.38, -0.65], [0, -0.62]], 0.06, { c: f2 }), panel(k, [[0.7, 0.3], [1.55, -0.25], [1.15, -0.32], [0.5, 0.02]], 0.08, { c: T, t: 0.7 })],
      legs: [[-1, 1].map((k) => [cyl(0.08, 0.06, 0.42, 5, { x: k * 0.2, y: -0.2, z: 0.5, rx: 0.5, c: 0xf0a52e }), cyl(0.12, 0.07, 0.42, 5, { x: k * 0.2, y: -0.12, z: -0.6, rx: 0.8, c: f })])],
      rider: {
        torso: [tbox(0.4, 0.56, 0.32, 1.4, 1.1, { y: 0.28, c: 0x7b5a3a }), box(0.24, 0.36, 0.04, { y: 0.3, z: 0.19, c: T, t: 0.95 })],
        head: [face(SKIN), beard(0xc5662a, 1.1), cyl(0.21, 0.24, 0.17, 8, { y: 0.31, c: STEEL }), ball(0.2, 1, { y: 0.38, c: STEEL, s: [1, 0.6, 1] }), cone(0.06, 0.3, 5, { x: -0.25, y: 0.42, rz: 0.6, c: BONE }), cone(0.06, 0.3, 5, { x: 0.25, y: 0.42, rz: -0.6, c: BONE })],
        arm: [cyl(0.11, 0.1, 0.34, 6, { y: -0.16, c: SKIN }), ball(0.18, 0, { c: STEEL })],
        right: [foreArm(LEATHER, SKIN), cyl(0.035, 0.035, 0.75, 5, { y: H, z: 0.25, rx: Math.PI / 2, c: WOOD }), box(0.24, 0.46, 0.24, { y: H, z: 0.62, c: 0xbfd6f2, g: 0.35 }), box(0.27, 0.08, 0.27, { y: H, z: 0.62, c: GOLD })] } });
  },

  grunt: () => biped({
    style: 'axe', skin: GREEN, bulk: 1.18, width: 1.08, bareArms: true, bareChest: true, legs: 0x54402f, boots: FUR, padShape: 'spike', armor: IRON, bracer: IRON,
    head: orcHead(GREEN, [tbox(0.09, 0.3, 0.26, 0.6, 0.7, { y: 0.44, z: -0.05, c: 0x1d1a1f }), box(0.08, 0.3, 0.1, { y: 0.24, z: -0.24, c: 0x1d1a1f })]), right: axe(0.78, 1.1), left: [], torso: box(0.6, 0.12, 0.42, { y: 0.52, c: FUR }), scale: 1.02 }),
  spear: () => biped({
    style: 'throw', skin: 0x86a852, bulk: 0.98, width: 1, bareArms: true, bareChest: true, legs: 0x6b4a30, pads: true, padTeam: true, boots: LEATHER,
    head: orcHead(0x86a852, [[-2, -1, 0, 1, 2].map((i) => tbox(0.07, 0.42, 0.04, 0.4, 1, { x: i * 0.1, y: 0.44 - Math.abs(i) * 0.04, z: -0.08, rz: -i * 0.28, c: T, t: 1 }))]),
    right: [cyl(0.028, 0.028, 1.7, 5, { y: H, z: 0.2, rx: Math.PI / 2, c: WOOD }), cone(0.075, 0.34, 4, { y: H, z: 1.2, rx: Math.PI / 2, c: 0xc6ccd2 }), box(0.03, 0.12, 0.1, { y: H - 0.08, z: 0.95, c: T, t: 1 })],
    torso: [cyl(0.12, 0.1, 0.6, 6, { y: 0.4, z: -0.25, rz: 0.5, c: LEATHER }), [-1, 0, 1].map((i) => cyl(0.02, 0.02, 1.1, 4, { x: -0.18 + i * 0.05, y: 0.6, z: -0.26, rz: 0.5 + i * 0.06, c: WOOD }))], scale: 0.98 }),
  shaman: () => biped({
    style: 'staff', skin: 0x5f8f55, bulk: 1, armor: 0x5b3a4a, sleeve: 0x5b3a4a, robe: 0x5b3a4a, padShape: 'spike', cape: 0.7,
    head: orcHead(0x5f8f55, [tbox(0.4, 0.26, 0.4, 0.8, 0.8, { y: 0.36, z: -0.05, c: FUR }), horns(0.9), beard(0xd9d6cf, 0.6)]),
    right: staff(0x7fe0ff, WOOD2, BONE), left: [], torso: [torus(0.22, 0.04, { y: 0.52, z: 0.08, rx: 1.2, c: BONE })], scale: 0.98 }),
  wolf: () => {
    const c = 0x57525c, c2 = 0x8b8490;
    return mounted({
      style: 'wolf', wolf: true, coat: c, scale: 1.02, height: 0.98, headAt: [0, 0.2, 0.42], neckY: 0.2,
      body: [cyl(0.34, 0.27, 1.4, 8, { rx: Math.PI / 2, c }), ball(0.45, 1, { z: 0.6, y: 0.05, c }), ball(0.31, 1, { z: -0.66, c }), [0, 1, 2, 3].map((i) => cone(0.13, 0.36, 4, { y: 0.38, z: 0.75 - i * 0.16, rx: -0.7, c: c2 })),
        tbox(0.44, 0.15, 0.5, 0.8, 0.9, { y: 0.32, z: -0.12, c: LEATHER }), box(0.76, 0.34, 0.4, { y: 0.02, z: -0.12, c: T, t: 0.95 }), [-1, 1].map((k) => [cyl(0.12, 0.1, 0.5, 6, { x: k * 0.42, y: 0.1, z: 0.05, rx: -0.5, c: 0x54402f }), tbox(0.17, 0.32, 0.22, 0.9, 0.9, { x: k * 0.45, y: -0.2, z: 0.16, c: FUR })])],
      neck: [cyl(0.24, 0.37, 0.6, 7, { y: 0.1, z: 0.18, rx: 1.0, c }), [0, 1].map((i) => cone(0.13, 0.34, 4, { y: 0.36, z: 0.2 - i * 0.2, rx: -0.6, c: c2 }))],
      head: [ball(0.26, 1, { c }), tbox(0.24, 0.42, 0.2, 0.7, 0.75, { z: 0.27, y: -0.03, rx: 1.6, c }), box(0.07, 0.06, 0.06, { z: 0.5, y: 0.03, c: 0x1a171c }), tbox(0.18, 0.34, 0.08, 0.7, 0.8, { z: 0.25, y: -0.17, rx: 1.85, c: c2 }), [-1, 1].map((k) => [cone(0.09, 0.28, 4, { x: k * 0.16, y: 0.28, z: -0.05, c }), box(0.06, 0.05, 0.04, { x: k * 0.14, y: 0.09, z: 0.22, c: 0xffb13d, g: 1.8 }), cone(0.03, 0.13, 4, { x: k * 0.07, y: -0.13, z: 0.42, rx: Math.PI, c: BONE })])],
      tail: [tbox(0.2, 0.75, 0.2, 0.6, 0.6, { y: -0.12, z: -0.32, rx: 1.1, c })],
      rider: {
        torso: [tbox(0.5, 0.6, 0.38, 1.4, 1.1, { y: 0.3, c: GREEN }), box(0.08, 0.7, 0.05, { y: 0.32, z: 0.22, rz: 0.6, c: LEATHER }), box(0.62, 0.12, 0.42, { y: 0.52, c: FUR })],
        head: orcHead(GREEN, [tbox(0.09, 0.34, 0.3, 0.6, 0.7, { y: 0.44, z: -0.05, c: T, t: 1 })]),
        arm: [cyl(0.12, 0.11, 0.36, 6, { y: -0.16, c: GREEN }), ball(0.19, 0, { c: IRON }), cone(0.05, 0.22, 5, { y: 0.2, c: BONE })],
        right: [foreArm(GREEN2, GREEN), axe(0.7, 0.95)], left: [foreArm(GREEN2, GREEN), roundShield()] } });
  },
  ogre: () => biped({
    style: 'smash', skin: 0xc79a63, bulk: 1.62, width: 1.02, bareArms: true, bareChest: true, legs: 0x5a4634, boots: FUR, padShape: 'spike', armor: IRON, bracer: IRON, scale: 1.42,
    torso: [ball(0.42, 1, { y: 0.2, z: 0.12, c: 0xd6ad78, s: [1, 0.95, 0.85] }), box(0.12, 0.9, 0.06, { y: 0.34, z: 0.38, rz: 0.7, c: LEATHER }), cyl(0.1, 0.1, 0.05, 8, { y: 0.34, z: 0.43, rx: 1.57, c: STEEL })],
    head: [ball(0.23, 1, { y: 0.1, c: 0xc79a63, s: [1.05, 1, 1] }), tbox(0.34, 0.17, 0.26, 0.8, 0.8, { y: -0.02, z: 0.1, c: 0xc79a63 }), box(0.32, 0.05, 0.1, { y: 0.2, z: 0.17, c: 0xa77d4b }), [-1, 1].map((k) => [box(0.05, 0.035, 0.02, { x: k * 0.08, y: 0.14, z: 0.215, c: 0xff5a2a, g: 1.3 }), cone(0.04, 0.16, 5, { x: k * 0.11, y: 0.08, z: 0.22, c: BONE })]), cone(0.08, 0.3, 6, { y: 0.4, c: BONE })],
    right: [cyl(0.05, 0.05, 1.3, 6, { y: H, z: 0.35, rx: Math.PI / 2, c: WOOD }), cyl(0.2, 0.17, 0.6, 7, { y: H, z: 0.95, rx: Math.PI / 2, c: WOOD2 }), cyl(0.225, 0.225, 0.1, 7, { y: H, z: 1.1, rx: Math.PI / 2, c: T, t: 0.8 }), [0, 1, 2, 3, 4].map((i) => cone(0.055, 0.2, 4, { x: Math.sin(i * 1.256) * 0.24, y: H + Math.cos(i * 1.256) * 0.24, z: 0.9, rz: -i * 1.256, c: STEEL }))] }),
  drake: () => {
    const c = 0x8c2f28, c2 = 0xd98a45, m = 0xc24a2c;
    return flyer({
      style: 'breath', scale: 1.06, headAt: [0, 0.62, 0.36],
      body: [cyl(0.38, 0.27, 1.5, 8, { rx: Math.PI / 2, c }), ball(0.42, 1, { z: 0.6, c }), ball(0.29, 1, { z: -0.7, c }), box(0.36, 0.14, 1.4, { y: -0.27, c: c2 }), [0, 1, 2, 3, 4].map((i) => cone(0.1, 0.34, 4, { y: 0.45, z: 0.7 - i * 0.34, rx: -0.5, c: BONE })), box(0.86, 0.12, 0.16, { z: 0.35, c: T, t: 0.95 })],
      neck: [cyl(0.16, 0.31, 0.85, 7, { y: 0.28, z: 0.15, rx: 0.5, c }), box(0.2, 0.72, 0.1, { y: 0.2, z: 0.34, rx: 0.5, c: c2 }), [0, 1].map((i) => cone(0.07, 0.24, 4, { y: 0.52 - i * 0.24, z: 0.02 - i * 0.12, rx: -0.9, c: BONE }))],
      head: [tbox(0.34, 0.5, 0.26, 0.6, 0.6, { z: 0.2, y: 0.03, rx: 1.6, c }), ball(0.21, 1, { c }), [-1, 1].map((k) => [cone(0.06, 0.45, 5, { x: k * 0.15, y: 0.2, z: -0.2, rx: -1.1, c: BONE }), box(0.05, 0.05, 0.08, { x: k * 0.16, y: 0.09, z: 0.12, c: 0xffd34d, g: 2 })])],
      jaw: [tbox(0.24, 0.4, 0.09, 0.6, 0.8, { z: 0.14, y: -0.1, rx: 1.7, c: c2 })],
      tail1: [cyl(0.13, 0.23, 0.8, 6, { z: -0.36, rx: Math.PI / 2, c }), cone(0.08, 0.24, 4, { y: 0.2, z: -0.3, rx: -0.6, c: BONE })],
      tail2: [cyl(0.05, 0.13, 0.8, 5, { z: -0.36, rx: Math.PI / 2, c }), plate([[0, -0.25], [0.24, 0], [0, 0.35], [-0.24, 0]], 0.05, { z: -0.82, rx: -Math.PI / 2, c: m })],
      wing1: (k) => [cyl(0.06, 0.09, 1.1, 5, { x: k * 0.53, z: 0.22, rz: Math.PI / 2, c }), panel(k, [[0, 0.22], [1.05, 0.24], [1.05, -0.8], [0.5, -0.55], [0, -0.7]], 0.04, { c: m })],
      wing2: (k) => [cyl(0.035, 0.06, 1.4, 5, { x: k * 0.62, z: 0.08, rz: Math.PI / 2, ry: k * 0.24, c }), panel(k, [[0, 0.24], [1.35, -0.12], [1.05, -0.45], [0.95, -0.95], [0.55, -0.65], [0.3, -1.05], [0, -0.8]], 0.035, { c: m }), cone(0.05, 0.25, 4, { x: 0, z: 0.34, rx: Math.PI / 2, c: BONE })],
      legs: [[-1, 1].map((k) => [cyl(0.12, 0.08, 0.42, 5, { x: k * 0.24, y: -0.14, z: -0.42, rx: 0.8, c }), cone(0.09, 0.2, 4, { x: k * 0.24, y: -0.32, z: -0.62, rx: 2.4, c: BONE })])] });
  },

  pikeman: () => biped({
    style: 'pike', armor: 0x8e98a6, sleeve: 0xc8bfa8, legs: 0x5a5148, padTeam: true, scale: 0.98,
    head: [face(SKIN), cyl(0.21, 0.23, 0.16, 8, { y: 0.31, c: STEEL }), cyl(0.38, 0.4, 0.04, 10, { y: 0.25, c: STEEL }), ball(0.2, 1, { y: 0.38, c: STEEL, s: [1, 0.6, 1] })],
    right: [cyl(0.032, 0.032, 2.9, 6, { y: H, z: 0.6, rx: Math.PI / 2, c: WOOD }), plate([[-0.08, 0], [0.08, 0], [0.05, 0.3], [0, 0.5], [-0.05, 0.3]], 0.04, { y: H, z: 2.0, rx: Math.PI / 2, ry: Math.PI / 2, c: 0xe6ecf5 }), box(0.03, 0.34, 0.42, { y: H - 0.16, z: 1.62, c: T, t: 1 })] }),
  templar: () => biped({
    style: 'smash', armor: 0xd5dbe4, sleeve: 0xd5dbe4, legs: 0x7c828e, boots: 0x9aa2b0, bulk: 1.3, width: 1.05, padTeam: true, cape: 0.95, scale: 1.16, gloves: STEEL, bracer: GOLD,
    head: [cyl(0.21, 0.23, 0.42, 8, { y: 0.2, c: 0xe4e9f0 }), cyl(0.15, 0.21, 0.08, 8, { y: 0.45, c: 0xe4e9f0 }), box(0.3, 0.04, 0.05, { y: 0.24, z: 0.2, c: 0x1c1a22 }), box(0.05, 0.36, 0.05, { y: 0.18, z: 0.215, c: GOLD }), [-1, 1].map((k) => plate([[0, 0], [k * 0.34, 0.3], [k * 0.2, 0.3], [0, 0.18]], 0.05, { x: k * 0.2, y: 0.3, c: GOLD }))],
    right: [cyl(0.045, 0.045, 1.5, 6, { y: H, z: 0.35, rx: Math.PI / 2, c: WOOD2 }), box(0.34, 0.66, 0.36, { y: H, z: 1.05, c: 0xc2ccd9 }), box(0.37, 0.12, 0.39, { y: H, z: 1.05, c: GOLD }), octa(0.12, { y: H, z: 1.3, c: 0xffe08a, g: 1.8 })] }),
  battlemage: () => biped({
    style: 'staff', armor: 0x4a3f86, sleeve: 0x4a3f86, robe: 0x4a3f86, padTeam: true, cape: 0.75, scale: 0.98,
    head: [face(SKIN), cyl(0.42, 0.44, 0.04, 9, { y: 0.32, c: 0x3a3170 }), cone(0.26, 0.62, 7, { y: 0.64, z: -0.05, rx: -0.2, c: 0x4a3f86 }), cyl(0.265, 0.27, 0.08, 8, { y: 0.38, c: T, t: 1 }), octa(0.06, { y: 0.4, z: 0.27, c: 0xffd27a, g: 1.6 })],
    right: staff(0xb79aff, 0x8d7550), left: [ball(0.11, 0, { y: H - 0.16, c: 0xb79aff, g: 2.2 })] }),
  falcon: () => {
    const f = 0x8a6a48, f2 = 0xf0e6d0, tip = 0x4d3826;
    return flyer({
      style: 'breath', scale: 0.8, headAt: [0, 0.2, 0.22],
      body: [cyl(0.3, 0.2, 1.3, 8, { rx: Math.PI / 2, c: f }), ball(0.34, 1, { z: 0.5, c: f2 }), box(0.56, 0.34, 0.22, { y: 0.03, z: 0.25, c: T, t: 0.95 }), box(0.58, 0.05, 0.24, { y: 0.2, z: 0.25, c: GOLD })],
      neck: [cyl(0.2, 0.27, 0.36, 7, { y: 0.08, z: 0.06, rx: 0.8, c: f2 })],
      head: [ball(0.23, 1, { c: f2 }), tbox(0.3, 0.12, 0.34, 0.8, 0.8, { y: 0.14, z: 0, c: f }), cone(0.09, 0.3, 5, { z: 0.29, y: -0.02, rx: 1.85, c: 0xf0a52e }), [-1, 1].map((k) => box(0.05, 0.06, 0.06, { x: k * 0.17, y: 0.05, z: 0.13, c: 0xffd34d, g: 1.2 }))],
      tail1: [plate([[-0.16, 0], [0.16, 0], [0.42, -0.95], [0.14, -0.85], [0, -1.02], [-0.14, -0.85], [-0.42, -0.95]], 0.05, { rx: Math.PI / 2, z: 0.15, c: f }), box(0.6, 0.06, 0.1, { z: -0.6, c: T, t: 0.9 })],
      wing1: (k) => [panel(k, [[0, 0.26], [1.1, 0.4], [1.1, -0.42], [0, -0.45]], 0.07, { c: f }), panel(k, [[0, 0.26], [1.1, 0.4], [1.1, 0.16], [0, 0.04]], 0.12, { c: f2 })],
      wing2: (k) => [panel(k, [[0, 0.4], [0.8, 0.2], [1.9, -0.6], [1.35, -0.5], [1.3, -0.85], [0.85, -0.6], [0.7, -0.85], [0.35, -0.5], [0, -0.42]], 0.05, { c: tip }), panel(k, [[0, 0.4], [0.8, 0.2], [1.9, -0.6], [0.7, -0.1], [0, 0.1]], 0.08, { c: f2 })],
      legs: [[-1, 1].map((k) => [cyl(0.05, 0.04, 0.32, 5, { x: k * 0.14, y: -0.14, z: 0.1, rx: 0.4, c: 0xf0a52e }), cone(0.07, 0.16, 4, { x: k * 0.14, y: -0.32, z: 0.05, rx: Math.PI, c: 0x2c2624 })])] });
  },

  sapper: () => biped({
    style: 'carry', skin: 0x7fb04a, bulk: 0.86, width: 0.9, bareArms: true, bareChest: true, legs: 0x5a4634, boots: LEATHER, pads: false, scale: 0.8,
    head: [ball(0.24, 1, { y: 0.17, c: 0x7fb04a, s: [1.1, 0.9, 1] }), [-1, 1].map((k) => [cone(0.09, 0.5, 4, { x: k * 0.38, y: 0.24, rz: -k * 1.25, c: 0x7fb04a }), cyl(0.085, 0.085, 0.06, 7, { x: k * 0.095, y: 0.22, z: 0.21, rx: Math.PI / 2, c: 0xffc04a, g: 0.9 })]), cone(0.05, 0.22, 5, { y: 0.13, z: 0.3, rx: 1.7, c: 0x6d9a3e }), cyl(0.2, 0.25, 0.14, 7, { y: 0.34, c: T, t: 0.9 })],
    torso: [cyl(0.36, 0.36, 0.86, 9, { y: 1.42, z: 0.1, rz: Math.PI / 2, c: 0x7a3a24 }), [-0.3, 0.3].map((x) => cyl(0.38, 0.38, 0.09, 9, { x, y: 1.42, z: 0.1, rz: Math.PI / 2, c: IRON })), cyl(0.03, 0.03, 0.3, 4, { y: 1.86, z: 0.1, rx: 0.4, c: BONE }), octa(0.1, { y: 2.02, z: 0.17, c: 0xffb04a, g: 2.6 }), box(0.3, 0.3, 0.04, { y: 1.42, z: 0.47, c: 0x1c1a22 }), ball(0.09, 0, { y: 1.45, z: 0.49, c: BONE })] }),
  berserker: () => biped({
    style: 'axe', skin: 0xa4513f, bulk: 1.24, width: 1.1, bareArms: true, bareChest: true, legs: 0x3d3440, boots: FUR, padShape: 'spike', armor: IRON, bracer: 0x7a1f1f, scale: 1.12,
    head: orcHead(0xa4513f, [[-2, -1, 0, 1, 2].map((i) => cone(0.05, 0.5, 4, { x: i * 0.02, y: 0.48 - Math.abs(i) * 0.03, z: -i * 0.09, rx: i * 0.25, c: T, t: 1 })), box(0.3, 0.05, 0.02, { y: 0.1, z: 0.235, c: 0xe8e2d8 })]),
    right: axe(0.72, 1.25, true, 0xc9ced6), left: axe(0.72, 1.25, true, 0xc9ced6), torso: [box(0.1, 0.5, 0.03, { x: 0.12, y: 0.36, z: 0.215, rz: 0.4, c: 0xe8e2d8 }), box(0.1, 0.5, 0.03, { x: -0.16, y: 0.36, z: 0.215, rz: 0.4, c: 0xe8e2d8 })] }),
  bonecaller: () => biped({
    style: 'staff', skin: 0x8f9c86, bulk: 0.92, armor: 0x2f3a34, sleeve: 0x2f3a34, robe: 0x2f3a34, padShape: 'spike', cape: 0.8, scale: 0.98,
    head: [ball(0.23, 1, { y: 0.2, c: BONE, s: [0.95, 1, 1] }), tbox(0.2, 0.14, 0.2, 1.1, 1.1, { y: 0.02, z: 0.08, c: BONE }), [-1, 1].map((k) => box(0.075, 0.07, 0.04, { x: k * 0.08, y: 0.2, z: 0.2, c: 0x7dff9a, g: 2.2 })), cone(0.33, 0.55, 7, { y: 0.36, z: -0.1, rx: -0.35, c: T, t: 0.9 })],
    right: [staff(0x7dff9a, BONE, BONE), ball(0.14, 0, { y: H, z: 1.0, c: BONE })], left: [], torso: [0, 1, 2].map((i) => box(0.36 - i * 0.05, 0.04, 0.05, { y: 0.5 - i * 0.12, z: 0.21, c: BONE })) }),
  rhino: () => {
    const c = 0x7b7470, c2 = 0x5c5654;
    return mounted({
      style: 'ram', coat: c, legW: 1.75, scale: 1.42, height: 1.06, seat: 0.62, headAt: [0, -0.02, 0.42], neckY: 0.05,
      body: [cyl(0.55, 0.52, 1.5, 9, { rx: Math.PI / 2, c }), ball(0.62, 1, { z: 0.55, y: 0.08, c }), ball(0.56, 1, { z: -0.65, c }), [0, 1, 2].map((i) => tbox(1.22, 0.62, 0.36, 0.75, 1, { y: 0.32, z: 0.55 - i * 0.48, c: i % 2 ? c2 : IRON })), box(1.18, 0.5, 0.5, { y: -0.02, z: -0.1, c: T, t: 0.95 }), [0, 1, 2].map((i) => cone(0.1, 0.36, 5, { y: 0.72, z: 0.55 - i * 0.55, rx: -0.4, c: BONE }))],
      neck: [cyl(0.34, 0.5, 0.6, 8, { z: 0.16, rx: Math.PI / 2, c })],
      head: [tbox(0.5, 0.8, 0.46, 0.7, 0.75, { z: 0.26, y: -0.06, rx: 1.75, c }), tbox(0.54, 0.4, 0.2, 0.8, 0.9, { z: 0.2, y: 0.18, rx: 1.75, c: IRON }), cone(0.14, 0.75, 6, { z: 0.66, y: 0.28, rx: 0.5, c: BONE }), cone(0.1, 0.36, 6, { z: 0.36, y: 0.34, rx: 0.2, c: BONE }), [-1, 1].map((k) => [cone(0.08, 0.24, 4, { x: k * 0.24, y: 0.26, z: -0.05, c }), box(0.05, 0.05, 0.06, { x: k * 0.23, y: 0.06, z: 0.24, c: 0xff7a2a, g: 1.8 })])],
      tail: [cyl(0.05, 0.03, 0.6, 5, { y: -0.2, z: -0.08, rx: 0.3, c: c2 })],
      rider: {
        torso: [tbox(0.46, 0.55, 0.34, 1.35, 1.1, { y: 0.28, c: GREEN }), box(0.56, 0.12, 0.4, { y: 0.5, c: FUR }), cyl(0.3, 0.24, 0.4, 8, { y: 0.12, z: 0.5, c: 0x7a3a24 }), cyl(0.31, 0.31, 0.05, 8, { y: 0.34, z: 0.5, c: CLOTH })],
        head: orcHead(GREEN, [horns(0.9), box(0.42, 0.09, 0.4, { y: 0.28, c: T, t: 1 })]),
        arm: [cyl(0.12, 0.11, 0.36, 6, { y: -0.16, c: GREEN }), ball(0.18, 0, { c: IRON })],
        right: [foreArm(GREEN2, GREEN), cyl(0.03, 0.03, 0.5, 5, { y: H, z: 0.2, rx: Math.PI / 2, c: WOOD }), ball(0.09, 0, { y: H, z: 0.46, c: BONE })], left: [foreArm(GREEN2, GREEN)] } });
  },

  skeleton: () => biped({
    style: 'sword', skin: BONE, bulk: 0.62, width: 1.35, bareArms: true, armor: 0x5a5148, legs: BONE, boots: BONE, gloves: BONE, pads: false, bareChest: true, belt: 0x3a322c, scale: 0.92,
    head: [ball(0.22, 1, { y: 0.2, c: BONE, s: [0.95, 1, 1] }), tbox(0.2, 0.13, 0.18, 1.1, 1.1, { y: 0.02, z: 0.08, c: BONE }), [-1, 1].map((k) => box(0.075, 0.07, 0.04, { x: k * 0.08, y: 0.2, z: 0.19, c: 0x7dff9a, g: 2.4 }))],
    torso: [0, 1, 2, 3].map((i) => box(0.5 - i * 0.05, 0.05, 0.3, { y: 0.52 - i * 0.12, z: 0.02, c: i % 2 ? 0xcfc4a4 : BONE })), right: sword(0.8, 0.1, 0x9aa08e), left: [cyl(0.26, 0.26, 0.05, 8, { y: H - 0.1, c: T, t: 0.8 })] }),
  direwolf: () => {
    const c = 0x3d3a48, c2 = 0x6d6880;
    return mounted({
      style: 'wolf', wolf: true, coat: c, scale: 0.94, height: 0.96, headAt: [0, 0.2, 0.42], neckY: 0.2,
      body: [cyl(0.33, 0.24, 1.4, 8, { rx: Math.PI / 2, c }), ball(0.46, 1, { z: 0.58, y: 0.06, c }), ball(0.3, 1, { z: -0.66, c }), [0, 1, 2, 3, 4, 5].map((i) => cone(0.13, 0.42, 4, { y: 0.4 - i * 0.015, z: 0.8 - i * 0.24, rx: -0.8, c: c2 })), torus(0.4, 0.05, { z: 0.72, y: 0.1, rx: 0.4, c: T, t: 1 })],
      neck: [cyl(0.24, 0.37, 0.6, 7, { y: 0.1, z: 0.18, rx: 1.0, c }), [0, 1].map((i) => cone(0.15, 0.4, 4, { y: 0.36, z: 0.2 - i * 0.2, rx: -0.6, c: c2 }))],
      head: [ball(0.26, 1, { c }), tbox(0.24, 0.42, 0.2, 0.7, 0.75, { z: 0.27, y: -0.03, rx: 1.6, c }), box(0.07, 0.06, 0.06, { z: 0.5, y: 0.03, c: 0x1a171c }), tbox(0.18, 0.34, 0.08, 0.7, 0.8, { z: 0.25, y: -0.17, rx: 1.85, c: c2 }), [-1, 1].map((k) => [cone(0.09, 0.3, 4, { x: k * 0.16, y: 0.28, z: -0.05, c }), box(0.06, 0.05, 0.04, { x: k * 0.14, y: 0.09, z: 0.22, c: 0xff5a3d, g: 2.2 }), cone(0.03, 0.14, 4, { x: k * 0.07, y: -0.13, z: 0.42, rx: Math.PI, c: BONE })])],
      tail: [tbox(0.22, 0.8, 0.22, 0.6, 0.6, { y: -0.12, z: -0.32, rx: 1.1, c })] });
  },
  turret: () => ({ kind: 'machine', style: 'turret', scale: 0.95, height: 1.9, joints: finish([
    { p: -1, at: [0, 0.55, 0], geo: [[0, 1, 2].map((i) => cyl(0.05, 0.08, 0.95, 5, { x: Math.sin(i * 2.094) * 0.36, z: Math.cos(i * 2.094) * 0.36, y: -0.15, rx: -Math.cos(i * 2.094) * 0.7, rz: Math.sin(i * 2.094) * 0.7, c: WOOD })), cyl(0.2, 0.26, 0.4, 8, { y: 0.15, c: IRON }), cyl(0.3, 0.3, 0.07, 8, { y: 0.34, c: GOLD })] },
    { p: 0, at: [0, 0, 0], geo: null }, { p: 0, at: [0, 0, 0], geo: null },
    { p: 0, at: [0, 0.55, 0], geo: [box(0.46, 0.42, 0.8, { c: STEEL }), box(0.5, 0.3, 0.3, { y: 0.02, z: -0.1, c: T, t: 0.95 }), cyl(0.1, 0.12, 0.8, 7, { z: 0.65, rx: Math.PI / 2, c: IRON }), cyl(0.14, 0.14, 0.1, 7, { z: 1.0, rx: Math.PI / 2, c: GOLD }), octa(0.13, { y: 0.32, z: -0.1, c: 0x7cc4ff, g: 2.2 })] },
    { p: 3, at: [-0.25, 0, 0.3], geo: [box(0.45, 0.07, 0.1, { x: -0.2, c: STEEL })] },
    { p: 3, at: [0.25, 0, 0.3], geo: [box(0.45, 0.07, 0.1, { x: 0.2, c: STEEL })] },
    { p: 3, at: [0, 0, 0], geo: null },
  ]) }),

  brannoc: () => biped({
    style: 'xbow', armor: 0x8a5a34, sleeve: 0x9a4a34, legs: 0x4b4238, boots: IRON, padTeam: true, bulk: 1.38, width: 1.06, scale: 1.12, gloves: IRON, bracer: GOLD,
    head: [face(SKIN), beard(0xb8481f, 1.35), tbox(0.14, 0.4, 0.1, 0.5, 1, { x: 0.13, y: -0.26, z: 0.2, c: 0xb8481f }), tbox(0.14, 0.4, 0.1, 0.5, 1, { x: -0.13, y: -0.26, z: 0.2, c: 0xb8481f }), cyl(0.21, 0.24, 0.2, 8, { y: 0.32, c: IRON }), ball(0.2, 1, { y: 0.42, c: IRON, s: [1, 0.6, 1] }), torus(0.235, 0.03, { y: 0.27, rx: Math.PI / 2, c: GOLD }), [-1, 1].map((k) => cyl(0.08, 0.08, 0.07, 8, { x: k * 0.1, y: 0.33, z: 0.24, rx: Math.PI / 2, c: 0x9fe0ff, g: 0.8 }))],
    right: [cyl(0.15, 0.13, 1.1, 8, { y: H - 0.35, c: IRON }), cyl(0.2, 0.2, 0.12, 8, { y: H - 0.88, c: GOLD }), cyl(0.18, 0.18, 0.08, 8, { y: H - 0.3, c: GOLD }), octa(0.1, { y: H + 0.02, z: 0.16, c: 0xff9a4a, g: 2 }), box(0.1, 0.3, 0.12, { y: H + 0.2, c: WOOD })],
    torso: [cyl(0.24, 0.24, 0.6, 8, { y: 0.36, z: -0.38, c: 0x8d5a2c }), cyl(0.26, 0.26, 0.07, 8, { y: 0.5, z: -0.38, c: IRON }), cyl(0.06, 0.06, 0.5, 6, { x: 0.14, y: 0.8, z: -0.42, c: IRON }), octa(0.09, { x: 0.14, y: 1.08, z: -0.42, c: 0xff9a4a, g: 2 })] }),
  maelis: () => biped({
    style: 'staff', armor: 0xf6f0e2, sleeve: 0xf6f0e2, robe: 0xf6f0e2, padTeam: true, bulk: 0.98, cape: 1.05, scale: 1.18, gloves: GOLD, bracer: GOLD,
    head: [face(0xb98058), ball(0.24, 1, { y: 0.24, z: -0.05, c: 0x3a2620, s: [1.02, 1, 1] }), tbox(0.3, 0.55, 0.12, 1.1, 1.1, { y: -0.06, z: -0.2, c: 0x3a2620 }), torus(0.225, 0.03, { y: 0.29, rx: Math.PI / 2 - 0.15, c: GOLD }), torus(0.4, 0.035, { y: 0.34, z: -0.24, c: 0xffe08a, g: 2 }, Math.PI * 2, 18), [0, 1, 2, 3, 4].map((i) => cone(0.035, 0.2, 4, { x: Math.sin((i - 2) * 0.6) * 0.5, y: 0.34 + Math.cos((i - 2) * 0.6) * 0.5, z: -0.24, rz: -(i - 2) * 0.6, c: 0xffe08a, g: 1.6 }))],
    right: [staff(0xffe9a0, 0xe8dcc0), torus(0.3, 0.03, { y: H, z: 1.18, ry: Math.PI / 2, c: GOLD, g: 0.6 }, Math.PI * 2, 14)], left: [ball(0.1, 0, { y: H - 0.16, c: 0xffe9a0, g: 2.2 })] }),
  vexa: () => biped({
    style: 'staff', skin: 0x9a8fae, bulk: 0.98, armor: 0x5a1a30, sleeve: 0x2d1c2a, robe: 0x5a1a30, padShape: 'spike', cape: 1.0, scale: 1.2, bracer: BONE,
    head: [face(0x9a8fae), ball(0.24, 1, { y: 0.24, z: -0.06, c: 0x17121c, s: [1.02, 1, 1] }), tbox(0.36, 0.75, 0.13, 1.1, 1.1, { y: -0.14, z: -0.22, c: 0x17121c }), [-1, 1].map((k) => [cone(0.03, 0.12, 5, { x: k * 0.08, y: 0.06, z: 0.2, c: BONE }), box(0.055, 0.04, 0.03, { x: k * 0.075, y: 0.2, z: 0.2, c: 0xff5a7a, g: 2.2 })]), [-2, -1, 0, 1, 2].map((i) => cone(0.045, 0.42 - Math.abs(i) * 0.06, 5, { x: i * 0.11, y: 0.5 - Math.abs(i) * 0.04, z: 0.04, rz: -i * 0.24, c: BONE })), box(0.42, 0.08, 0.36, { y: 0.31, c: 0x3a2a2c })],
    right: [cyl(0.032, 0.042, 1.75, 6, { y: H, z: 0.15, rx: Math.PI / 2, c: BONE }), ball(0.19, 1, { y: H, z: 1.12, c: BONE }), [-1, 1].map((k) => [box(0.05, 0.07, 0.06, { x: k * 0.08, y: H - 0.03, z: 1.28, c: 0xff5a7a, g: 2.4 }), cone(0.05, 0.34, 5, { x: k * 0.2, y: H + 0.12, z: 1.12, rz: -k * 0.7, c: 0x3a2a2c })])], left: [ball(0.11, 0, { y: H - 0.16, c: 0xff5a7a, g: 2.2 })] }),
  throk: () => biped({
    style: 'throw', skin: 0x9a6b3e, bulk: 1.26, width: 1.08, bareArms: true, bareChest: true, legs: 0x4a3a2c, boots: FUR, padShape: 'spike', armor: FUR, bracer: LEATHER, scale: 1.24, cape: 0.85,
    head: orcHead(0x9a6b3e, [ball(0.29, 1, { y: 0.3, z: -0.05, c: 0x4a4550, s: [1.05, 0.8, 1.1] }), tbox(0.24, 0.34, 0.2, 0.7, 0.75, { y: 0.4, z: 0.24, rx: 1.45, c: 0x4a4550 }), [-1, 1].map((k) => [cone(0.09, 0.28, 4, { x: k * 0.18, y: 0.58, z: -0.08, c: 0x4a4550 }), cone(0.028, 0.13, 4, { x: k * 0.09, y: 0.3, z: 0.36, rx: Math.PI, c: BONE })])]),
    right: axe(0.6, 1.3, true, 0xd9b46a, 0.25), left: [], torso: [[0, 1, 2, 3, 4].map((i) => cone(0.04, 0.17, 4, { x: -0.24 + i * 0.12, y: 0.42, z: 0.27, rx: Math.PI, c: BONE })), box(0.7, 0.16, 0.46, { y: 0.54, c: 0x4a4550 })] }),

  aldric: () => biped({
    style: 'sword', armor: 0xf0dfae, sleeve: 0xf0dfae, legs: 0x8a7a5a, boots: 0xc9a54e, padTeam: true, bulk: 1.12, cape: 1.05, scale: 1.24, gloves: GOLD, bracer: GOLD,
    head: [face(SKIN), beard(0xe0b25a, 0.7), ball(0.235, 1, { y: 0.24, z: -0.03, c: 0xe0b25a, s: [1, 0.95, 1] }), box(0.4, 0.09, 0.4, { y: 0.27, c: GOLD }), [-1, 0, 1].map((i) => cone(0.05, 0.24, 4, { x: i * 0.13, y: 0.42, z: 0.18, c: GOLD, g: 0.3 }))],
    right: sword(1.3, 0.17, 0xfff0b8, 1.1), left: kite(0xf6ead0, 0.35), torso: [octa(0.1, { y: 0.4, z: 0.24, c: 0xffe08a, g: 2 })] }),
  ysolde: () => biped({
    style: 'staff', armor: 0x3b5aa0, sleeve: 0xdce8f7, robe: 0x3b5aa0, padTeam: true, bulk: 0.96, cape: 1.0, scale: 1.18, gloves: 0xdce8f7,
    head: [face(0xf0c9ae), ball(0.24, 1, { y: 0.23, z: -0.05, c: 0xf2f4fa, s: [1.02, 1, 1] }), tbox(0.34, 0.62, 0.13, 1.1, 1.1, { y: -0.08, z: -0.2, c: 0xf2f4fa }), torus(0.22, 0.028, { y: 0.3, rx: Math.PI / 2 - 0.2, c: STEEL }), octa(0.07, { y: 0.35, z: 0.21, c: 0x9fe0ff, g: 2 }), [-1, 1].map((k) => cone(0.04, 0.34, 4, { x: k * 0.16, y: 0.5, rz: -k * 0.3, c: 0x9fe0ff, g: 0.8 }))],
    right: staff(0x9fe6ff, 0xcfd8e6, 0x9fe6ff), left: [octa(0.09, { y: H - 0.16, c: 0x9fe6ff, g: 2 })] }),
  wren: () => biped({
    style: 'bow', armor: 0x4d6b3c, sleeve: 0x7b5a3a, legs: 0x5a4634, padTeam: true, bulk: 0.96, cape: 0.95, scale: 1.16,
    head: [hood(0xd79a72, 0.0, 0x4d6b3c), tbox(0.05, 0.42, 0.12, 0.4, 0.6, { x: 0.2, y: 0.5, z: -0.1, rz: -0.4, rx: -0.4, c: T, t: 1 })],
    left: bow(0xd6a24a, 1.05, 0.25), right: [], torso: [cyl(0.11, 0.09, 0.62, 6, { x: -0.1, y: 0.42, z: -0.28, rz: 0.4, c: LEATHER }), [-1, 0, 1].map((i) => box(0.05, 0.16, 0.05, { x: -0.24 + i * 0.06, y: 0.78, z: -0.28, rz: 0.4, c: T, t: 1 }))] }),
  gorrak: () => biped({
    style: 'bigsword', skin: 0x7ba63f, bulk: 1.22, width: 1.08, bareArms: true, bareChest: true, legs: 0x3d3440, boots: IRON, padShape: 'spike', armor: 0x6a2a24, bracer: GOLD, scale: 1.25, cape: 0.75,
    head: orcHead(0x7ba63f, [cyl(0.05, 0.09, 0.26, 6, { y: 0.44, z: -0.08, rx: -0.3, c: GOLD }), tbox(0.12, 0.75, 0.1, 0.8, 1, { y: 0.24, z: -0.36, rx: 0.35, c: 0x1a171c }), box(0.44, 0.08, 0.42, { y: 0.28, c: T, t: 1 })]),
    right: [plate([[-0.09, 0], [0.12, 0], [0.2, 0.7], [0.18, 1.35], [-0.02, 1.65], [0, 1.2], [-0.09, 0.7]], 0.045, { y: H, z: 0.16, rx: Math.PI / 2, ry: Math.PI / 2, c: 0xffb38a, g: 0.7 }), box(0.08, 0.36, 0.08, { y: H, z: 0.14, c: GOLD }), cyl(0.035, 0.035, 0.5, 6, { y: H, z: -0.1, rx: Math.PI / 2, c: WOOD2 })],
    torso: [[0, 1, 2, 3, 4].map((i) => ball(0.075, 0, { x: -0.24 + i * 0.12, y: 0.5 - Math.abs(i - 2) * -0.03, z: 0.27, c: 0xb5702d }))] }),
  zulmak: () => biped({
    style: 'staff', skin: 0x4f93a0, bulk: 1.02, armor: 0x35304f, sleeve: 0x35304f, robe: 0x35304f, padShape: 'spike', cape: 0.95, scale: 1.2,
    head: orcHead(0x4f93a0, [horns(1.35, 0x3b3550), [-1, 0, 1].map((i) => tbox(0.09, 0.6, 0.05, 0.3, 1, { x: i * 0.12, y: 0.55, z: -0.1, rz: -i * 0.3, c: T, t: 1 })), beard(0xc8d4e8, 0.75)]),
    right: staff(0x9ad8ff, 0x3b3550, BONE), left: [ball(0.12, 0, { y: H - 0.16, c: 0x9ad8ff, g: 2.4 })], torso: [torus(0.24, 0.045, { y: 0.52, z: 0.08, rx: 1.2, c: BONE }), octa(0.09, { y: 0.36, z: 0.25, c: 0x9ad8ff, g: 2 })] }),
  morga: () => biped({
    style: 'smash', skin: 0x8a8f5a, bulk: 1.36, width: 1.05, armor: 0x5f5348, sleeve: 0x5f5348, legs: 0x4a4038, boots: 0x5f5348, padShape: 'spike', bracer: 0x6d5e50, scale: 1.32, cape: 0.7,
    head: orcHead(0x8a8f5a, [horns(1.15, 0x4a4038), tbox(0.42, 0.5, 0.12, 1, 1, { y: 0.02, z: -0.2, c: 0xb1432a }), box(0.42, 0.1, 0.42, { y: 0.3, c: 0x4a4038 })]),
    right: [cyl(0.05, 0.05, 1.5, 6, { y: H, z: 0.35, rx: Math.PI / 2, c: IRON }), tbox(0.5, 0.62, 0.5, 0.85, 0.85, { y: H, z: 1.05, c: 0x5b5148 }), [[-0.15, 0.1], [0.12, -0.12], [0.05, 0.2]].map(([a, b]) => [box(0.52, 0.06, 0.07, { y: H + a, z: 1.05 + b, c: 0xff7a2a, g: 2 }), box(0.07, 0.64, 0.06, { x: a, y: H, z: 1.05 + b, c: 0xff7a2a, g: 2 })])] }),
  inner_dawn: () => tower(false, true), inner_ember: () => tower(true, true),
  tower_dawn: () => tower(false), tower_ember: () => tower(true), fort_dawn: () => fort(false), fort_ember: () => fort(true),
};
