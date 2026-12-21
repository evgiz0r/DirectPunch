// Small modelling kit: coloured primitives that merge into one flat-shaded part.
// Every vertex carries a colour and a mask (x: team colour, y: glow).
import * as THREE from 'three';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
const col = new THREE.Color();

function prim(geo, o = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  E.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ');
  const s = o.s ?? 1;
  M.compose(V.set(o.x || 0, o.y || 0, o.z || 0), Q.setFromEuler(E), Array.isArray(s) ? S.set(...s) : S.setScalar(s));
  g.applyMatrix4(M);
  return { pos: g.attributes.position.array, c: o.c ?? 0xffffff, t: o.t ? (o.t === true ? 1 : o.t) : 0, g: o.g || 0, flip: M.determinant() < 0, shade: o.shade ?? 0.1 };
}

export const box = (w, h, d, o) => prim(new THREE.BoxGeometry(w, h, d), o);
/** A box whose top is scaled: good for torsos, boots, helmets. */
export function tbox(w, h, d, tx, tz, o) {
  const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * tx); p.setZ(i, p.getZ(i) * tz); }
  return prim(g, o);
}
export const cyl = (rt, rb, h, seg, o) => prim(new THREE.CylinderGeometry(rt, rb, h, seg), o);
export const cone = (r, h, seg, o) => prim(new THREE.ConeGeometry(r, h, seg), o);
export const ball = (r, d, o) => prim(new THREE.IcosahedronGeometry(r, d), o);
export const torus = (r, tube, o, arc = Math.PI * 2, seg = 10) => prim(new THREE.TorusGeometry(r, tube, 4, seg, arc), o);
export const octa = (r, o) => prim(new THREE.OctahedronGeometry(r), o);
/** A flat polygon in the XY plane with a little thickness: blades, wings, fins. */
export function plate(pts, thick, o) {
  const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false });
  g.translate(0, 0, -thick / 2);
  return prim(g, o);
}

export function merge(prims) {
  let n = 0;
  prims = prims.flat(9).filter(Boolean);
  for (const p of prims) n += p.pos.length;
  const pos = new Float32Array(n), nor = new Float32Array(n), color = new Float32Array(n), mask = new Float32Array(n / 3 * 2);
  let k = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const p of prims) {
    col.set(p.c);
    for (let i = 0; i < p.pos.length; i += 9) {
      const q = p.pos, o1 = p.flip ? 6 : 3, o2 = p.flip ? 3 : 6;
      a.set(q[i], q[i + 1], q[i + 2]);
      b.set(q[i + o1], q[i + o1 + 1], q[i + o1 + 2]);
      c.set(q[i + o2], q[i + o2 + 1], q[i + o2 + 2]);
      const ax = [a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z];
      b.sub(a); c.sub(a); b.cross(c).normalize();
      // A little variation from face to face reads as hand-painted.
      const v = 1 + ((Math.abs(Math.sin(i * 12.9898 + k)) * 43758.5453 % 1) - 0.5) * p.shade * 2;
      for (let j = 0; j < 9; j += 3, k += 3) {
        pos.set(ax.slice(j, j + 3), k);
        nor[k] = b.x; nor[k + 1] = b.y; nor[k + 2] = b.z;
        color[k] = col.r * v; color[k + 1] = col.g * v; color[k + 2] = col.b * v;
        mask[k / 3 * 2] = p.t; mask[k / 3 * 2 + 1] = p.g;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('aMask', new THREE.BufferAttribute(mask, 2));
  return g;
}
