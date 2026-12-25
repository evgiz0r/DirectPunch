// The battlefield: ground, props, camps and the shrine in the middle.
import * as THREE from 'three';
import { MAP } from '../data.js';
import { cellPos } from '../sim.js';
import { box, tbox, cyl, cone, ball, octa, torus, merge } from './geo.js';

const G = MAP.grid;
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}
const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3) * 0.15;
const step = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

function heightAt(x, z) {
  const back = step(12.5, 27, -z), front = step(13, 26, z), side = step(MAP.halfLen + 3, MAP.halfLen + 18, Math.abs(x));
  const n = fbm(x * 0.07 + 9, z * 0.07 + 4);
  return back * (1.2 + n * 11) - front * (2.5 + n * 7) + side * (3 + n * 9) * (1 - front) + (fbm(x * 0.35, z * 0.35) - 0.5) * 0.22 * (Math.abs(z) > 11 ? 1.6 : 0.5);
}

const PAL = {
  dawn: { lo: 0x567f38, hi: 0x86a548, road: 0xb79b6b, road2: 0x98805a, rock: 0x8d8c88, far: 0x7d9a5a },
  ember: { lo: 0x57454a, hi: 0x86604a, road: 0xa07a5e, road2: 0x7c5c4c, rock: 0x5d5158, far: 0x5c4038 },
};

function propMaterial(uniforms, sway) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aMask; varying float vGlow; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vGlow = aMask.y;
        #ifdef USE_INSTANCING
        { vec3 ip = instanceMatrix[3].xyz; float w = ${sway.toFixed(3)} * max(0.0, position.y);
          transformed.x += (sin(uTime*1.6 + ip.x*0.35 + ip.z*0.2) + 0.5*sin(uTime*3.7 + ip.x)) * w; transformed.z += cos(uTime*1.3 + ip.x*0.3) * w * 0.5; }
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow;');
  };
  return m;
}

const PROPS = {
  pine: () => [cyl(0.16, 0.24, 1.2, 6, { y: 0.5, c: 0x5a3f2a }), cone(1.35, 2.0, 7, { y: 1.8, c: 0x3d6b36 }), cone(1.08, 1.8, 7, { y: 2.8, ry: 0.4, c: 0x47783b }), cone(0.75, 1.6, 7, { y: 3.8, ry: 0.9, c: 0x548743 })],
  oak: () => [cyl(0.2, 0.32, 1.7, 6, { y: 0.8, c: 0x664730 }), ball(1.25, 1, { y: 2.5, c: 0x6d9a3c, s: [1.1, 0.85, 1.1] }), ball(0.85, 1, { x: 0.85, y: 2.15, z: 0.3, c: 0x7fab45 }), ball(0.8, 1, { x: -0.8, y: 2.25, z: -0.25, c: 0x5f8c36 }), ball(0.7, 1, { x: 0.1, y: 3.3, c: 0x8bb74c })],
  dead: () => [cyl(0.12, 0.3, 2.6, 6, { y: 1.2, rz: 0.08, c: 0x2e2425 }), cyl(0.05, 0.13, 1.6, 5, { x: 0.5, y: 2.5, rz: -0.9, c: 0x2e2425 }), cyl(0.04, 0.11, 1.4, 5, { x: -0.5, y: 2.3, z: 0.1, rz: 1.0, c: 0x352a2a }), cyl(0.03, 0.09, 1.3, 5, { x: 0.05, y: 3.0, z: 0.3, rx: 0.5, c: 0x2e2425 })],
  spire: () => [cone(0.75, 3.8, 5, { y: 1.7, rz: 0.12, c: 0x4a3b3e }), cone(0.5, 2.3, 5, { x: 0.7, y: 0.95, z: 0.25, rz: -0.25, c: 0x3f3336 }), cone(0.4, 1.7, 5, { x: -0.65, y: 0.7, z: 0.1, rz: 0.35, c: 0x54444a }), box(0.07, 1.1, 0.07, { x: 0.2, y: 1.3, z: 0.52, rx: -0.2, c: 0xff6a24, g: 2.2 })],
  rock: () => [ball(0.8, 0, { y: 0.3, c: 0x8d8a86, s: [1.2, 0.8, 1] }), ball(0.45, 0, { x: 0.8, y: 0.15, z: 0.3, c: 0x7d7a78 })],
  slag: () => [ball(0.8, 0, { y: 0.3, c: 0x4d4347, s: [1.2, 0.8, 1] }), ball(0.45, 0, { x: 0.8, y: 0.15, z: 0.3, c: 0x3d3438 })],
  crystal: () => [octa(0.5, { y: 0.7, s: [0.6, 1.9, 0.6], rz: 0.15, c: 0x79c9ff, g: 0.9 }), octa(0.35, { x: 0.45, y: 0.4, s: [0.6, 1.6, 0.6], rz: -0.4, c: 0x9fdcff, g: 0.9 })],
  grass: () => [0, 1, 2, 3, 4].map((i) => cone(0.05, 0.5 + (i % 3) * 0.16, 3, { x: Math.sin(i * 2.4) * 0.15, z: Math.cos(i * 2.4) * 0.15, y: 0.25, rz: Math.sin(i * 2.4) * 0.35, rx: -Math.cos(i * 2.4) * 0.35, c: i & 1 ? 0x8cb04a : 0x6f9a3c })),
  thorn: () => [0, 1, 2, 3].map((i) => cone(0.05, 0.5 + (i % 3) * 0.18, 3, { x: Math.sin(i * 2.4) * 0.15, z: Math.cos(i * 2.4) * 0.15, y: 0.22, rz: Math.sin(i * 2.4) * 0.5, rx: -Math.cos(i * 2.4) * 0.5, c: i & 1 ? 0x6b4436 : 0x8a5236 })),
  flower: () => [cyl(0.02, 0.02, 0.35, 3, { y: 0.17, c: 0x5f8c36 }), ball(0.1, 0, { y: 0.4, c: 0xf6d35b }), ball(0.08, 0, { x: 0.22, y: 0.28, z: 0.08, c: 0xf0f0f4 })],
  torch: () => [cyl(0.07, 0.11, 1.9, 5, { y: 0.95, c: 0x4b3425 }), cyl(0.24, 0.12, 0.3, 6, { y: 1.95, c: 0x3b3a42 }), ball(0.17, 0, { y: 2.12, c: 0xffb04a, g: 2.4 })],
  fence: () => [cyl(0.08, 0.1, 1, 5, { x: -0.9, y: 0.45, c: 0x664730 }), cyl(0.08, 0.1, 1, 5, { x: 0.9, y: 0.45, c: 0x664730 }), box(2, 0.09, 0.07, { y: 0.65, rz: 0.03, c: 0x7a5638 }), box(2, 0.09, 0.07, { y: 0.35, rz: -0.03, c: 0x7a5638 })],
  stake: () => [-0.7, 0, 0.7].map((x) => cone(0.14, 1.7, 5, { x, y: 0.6, rx: 0.5, c: 0x4a3628 })),
};

export function buildTerrain(scene, factions, uniforms) {
  const group = new THREE.Group();
  scene.add(group);
  const [L, R] = factions.map((f) => Object.fromEntries(Object.entries(PAL[f]).map(([k, v]) => [k, new THREE.Color(v)])));

  // Ground
  const flat = new THREE.PlaneGeometry(MAP.halfLen * 2 + 98, 100, 212, 84).rotateX(-Math.PI / 2).toNonIndexed();
  const p = flat.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), z = p.getZ(i);
    x += (hash(x, z) - 0.5) * 0.7; z += (hash(z, x) - 0.5) * 0.7;
    p.setXYZ(i, x, heightAt(x, z), z);
  }
  flat.computeVertexNormals();
  const cols = new Float32Array(p.count * 3), c = new THREE.Color(), a = new THREE.Color(), b = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, ny = flat.attributes.normal.getY(i);
    const n = fbm(x * 0.13, z * 0.13), side = step(-9, 9, x + (n - 0.5) * 16);
    const road = 1 - step(0.4, 0.75, Math.abs(z + Math.sin(x * 0.08) * 1.2) / (9 + n * 5));
    for (const [out, P] of [[a, L], [b, R]]) {
      out.copy(P.lo).lerp(P.hi, step(0.3, 0.7, n));
      out.lerp(c.copy(P.road).lerp(P.road2, fbm(x * 0.5, z * 0.5)), road * 0.95);
      if (ny < 0.8) out.lerp(P.rock, step(0.8, 0.6, ny));
    }
    c.copy(a).lerp(b, side).multiplyScalar(0.92 + hash(x, z) * 0.16);
    for (let j = 0; j < 3; j++) c.toArray(cols, (i + j) * 3);
  }
  flat.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const ground = new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  ground.receiveShadow = true;
  group.add(ground);

  // Props, scattered by biome
  const sway = propMaterial(uniforms, 0.02), softSway = propMaterial(uniforms, 0.11), still = propMaterial(uniforms, 0);
  const lists = {}, torches = [];
  const put = (kind, x, z, s = 1, ry = hash(x, z) * 6.28, y = heightAt(x, z)) => (lists[kind] ||= []).push([x, y, z, s, ry]);
  const biome = (x, z) => factions[step(-9, 9, x + (fbm(x * 0.13, z * 0.13) - 0.5) * 16) > 0.5 ? 1 : 0];
  let seed = 3;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 700; i++) {
    const x = (rnd() - 0.5) * (MAP.halfLen * 2 + 58), back = rnd() < 0.72, z = back ? -13.5 - rnd() * 30 : 14 + rnd() * 9, dawn = biome(x, z) === 'dawn', q = rnd();
    if (back) put(dawn ? (q < 0.55 ? 'pine' : q < 0.88 ? 'oak' : 'rock') : (q < 0.36 ? 'dead' : q < 0.72 ? 'spire' : 'slag'), x, z, 0.75 + rnd() * 0.75);
    else if (z > 17 || q < 0.4) put(dawn ? (q < 0.7 ? 'rock' : 'oak') : (q < 0.7 ? 'slag' : 'dead'), x, z, 0.45 + rnd() * 0.4);
  }
  for (let i = 0; i < 1750; i++) {
    const x = (rnd() - 0.5) * (MAP.halfLen * 2 + 18), z = (rnd() - 0.5) * 34;
    if (Math.abs(z) < 7.5 + rnd() * 5 || (Math.abs(x) > G.backX - G.cols * G.cell - 2 && Math.abs(z) < 11)) continue;
    const dawn = biome(x, z) === 'dawn';
    put(dawn ? (rnd() < 0.85 ? 'grass' : 'flower') : (rnd() < 0.9 ? 'thorn' : 'slag'), x, z, dawn || rnd() < 0.9 ? 0.8 + rnd() * 0.7 : 0.25);
  }
  for (let x = -70; x <= 70; x += 10) for (const z of [-12.4, 12.6]) {
    if (Math.abs(x) % 20 === 0) { put('torch', x, z, 1.1, 0); torches.push(new THREE.Vector3(x, heightAt(x, z) + 2.4, z)); } else put(biome(x, z) === 'dawn' ? 'fence' : 'stake', x, z, 1.1, z > 0 ? Math.PI : 0);
  }
  for (const [x, z] of [[-9, -14], [9, -15], [-5, -16.5], [6, 14], [-7, 14.5]]) put('crystal', x, z, 1.5);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const [kind, list] of Object.entries(lists)) {
    const mat = kind === 'grass' || kind === 'thorn' || kind === 'flower' ? softSway : kind === 'pine' || kind === 'oak' || kind === 'dead' ? sway : still;
    const mesh = new THREE.InstancedMesh(merge(PROPS[kind]()), mat, list.length);
    list.forEach(([x, y, z, s, ry], i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, y - 0.05, z), q.setFromAxisAngle(up, ry), new THREE.Vector3(s, s, s))));
    mesh.castShadow = !['grass', 'thorn', 'flower'].includes(kind); mesh.receiveShadow = true; mesh.frustumCulled = false;
    group.add(mesh);
  }

  // Shrine in the middle
  const shrine = new THREE.Mesh(merge([
    cyl(5.2, 5.5, 0.16, 24, { y: 0.03, c: 0x9a958e }), cyl(4.2, 4.2, 0.05, 24, { y: 0.13, c: 0x837e7a }), cyl(1.7, 1.7, 0.06, 12, { y: 0.15, c: 0xaaa49a }),
    [0, 1, 2, 3].map((i) => { const x = i < 2 ? -4.6 : 4.6, z = i % 2 ? 10.8 : -10.8; return [tbox(1.1, 0.5, 1.1, 0.85, 0.85, { x, z, y: 0.25, c: 0x8b8680 }), tbox(0.7, 2.7, 0.7, 0.75, 0.75, { x, z, y: 1.8, c: 0xa8a29a }), octa(0.34, { x, z, y: 3.6, c: 0xcfe4ff, g: 0.8 })]; }),
  ]), still);
  shrine.receiveShadow = shrine.castShadow = true;
  group.add(shrine);

  // Camps: a paved yard behind each fortress
  const tileGeo = new THREE.PlaneGeometry(G.cell * 0.92, G.cell * 0.92).rotateX(-Math.PI / 2);
  const tiles = [0, 1].map((team) => {
    const a0 = cellPos(team, 0, 0), a1 = cellPos(team, G.cols - 1, G.rows - 1), cx = (a0.x + a1.x) / 2;
    const slabs = [box(G.cols * G.cell + 1, 0.3, G.rows * G.cell + 1, { x: cx, y: 0.02, c: factions[team] === 'dawn' ? 0x8b8578 : 0x4b3f3e })];
    for (let col = 0; col < G.cols; col++) for (let row = 0; row < G.rows; row++) {
      const { x, z } = cellPos(team, col, row);
      slabs.push(box(G.cell * 0.94, 0.08, G.cell * 0.94, { x, z, y: 0.19, c: (col + row) % 2 ? (factions[team] === 'dawn' ? 0xa7a08f : 0x5d4e4b) : (factions[team] === 'dawn' ? 0x9b9484 : 0x554744) }));
    }
    const yard = new THREE.Mesh(merge(slabs), still);
    yard.receiveShadow = true;
    group.add(yard);
    const glow = new THREE.InstancedMesh(tileGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), G.cols * G.rows);
    for (let i = 0; i < G.cols * G.rows; i++) { const { x, z } = cellPos(team, i % G.cols, Math.floor(i / G.cols)); glow.setMatrixAt(i, m.makeTranslation(x, 0.27, z)); glow.setColorAt(i, new THREE.Color(0)); }
    glow.frustumCulled = false; glow.visible = false;
    group.add(glow);
    return glow;
  });

  return { group, torches, tiles, dispose() { scene.remove(group); group.traverse((o) => { o.geometry?.dispose(); }); } };
}
