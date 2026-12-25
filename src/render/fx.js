// Everything that glows, bursts or fades: particles, shockwaves, decals,
// lightning, light pillars and flying weapons.
import * as THREE from 'three';
import { box, cone, cyl, octa, plate, ball, merge } from './geo.js';

const MAX = 7000;
const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const C = new THREE.Color(), V = new THREE.Vector3();
export const SHAPE = { glow: 0, spark: 1, smoke: 2, shard: 3, star: 4 };

const FLAT = { shock: 0, crack: 1, rune: 2, slash: 3, light: 4, frost: 5, cloud: 6 };

const flatFragment = `
  varying vec2 vUv; uniform int uMode; uniform float uK, uA, uT; uniform vec3 uC;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
  float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
  float fb(vec2 p){ return n(p)*.55+n(p*2.1)*.3+n(p*4.3)*.15; }
  void main(){
    vec2 p = vUv*2.-1.; float r = length(p), an = atan(p.y,p.x); vec3 col = vec3(0.); float a = 0.;
    if (r > 1.) discard;
    if (uMode==0) { float w = mix(.32,.05,uK), d = abs(r-uK*(1.-w)); float v = smoothstep(w,0.,d)*(1.-uK); v *= .75+.5*n(vec2(an*5.,uT*3.)); col = uC*v*uA; a = v*.25*uA; }
    else if (uMode==1) { float cr = abs(fb(p*3.2+uT)-.5); float ray = smoothstep(.06,.0,cr)*smoothstep(1.,.25,r); float burn = smoothstep(.95,.1,r+fb(p*5.)*.35);
      float hot = clamp(1.-uK*1.7,0.,1.); col = uC*ray*hot*2.2*uA; a = max(burn*.6, ray*.8)*uA*(1.-smoothstep(.65,1.,uK)); col += vec3(.02,.015,.015)*a; }
    else if (uMode==2) { float s = an+uT*.8, v = smoothstep(.03,0.,abs(r-.93))+smoothstep(.02,0.,abs(r-.8))+smoothstep(.02,0.,abs(r-.42));
      float poly = cos(floor(.5+s/2.094)*2.094-s)*r; v += smoothstep(.02,0.,abs(poly-.4)); float s2 = -an+uT*.5+.5; float poly2 = cos(floor(.5+s2/2.094)*2.094-s2)*r; v += smoothstep(.02,0.,abs(poly2-.4));
      v += step(.5,fract(s*3.8))*step(.83,r)*step(r,.9)*.7; v += .12*(1.-r); float f = smoothstep(0.,.12,uK)*(1.-smoothstep(.75,1.,uK)); col = uC*v*f*uA; a = v*f*.2; }
    else if (uMode==3) { float e = smoothstep(.55,.95,r)*smoothstep(1.,.95,r); float head = mix(2.4,-2.6,clamp(uK*1.6,0.,1.)); float tail = smoothstep(head+2.6,head,an)*step(head,an); float v = e*tail*(1.-uK); col = uC*v*uA*2.; a = v*.3; }
    else if (uMode==4) { float v = pow(max(0.,1.-r),2.)*(1.-uK); col = uC*v*uA; a = 0.; }
    else if (uMode==5) { float f = smoothstep(0.,.1,uK)*(1.-smoothstep(.8,1.,uK)); float cr = abs(fb(p*4.)-.5); float v = smoothstep(1.,.5,r+fb(p*6.)*.3); col = (uC*.16+vec3(.5,.75,1.)*smoothstep(.04,.0,cr)*.4)*v*f*uA; a = v*f*.4; }
    else { float f = smoothstep(0.,.12,uK)*(1.-smoothstep(.85,1.,uK)); float s = r*3.-uT*1.4; mat2 m = mat2(cos(s),-sin(s),sin(s),cos(s)); float v = fb(m*p*2.6+4.)*smoothstep(1.,.45,r); a = clamp(v*1.7,0.,1.)*f*.85; col = mix(vec3(.05,.05,.09),uC*.5,smoothstep(.45,.75,v))*a; }
    gl_FragColor = vec4(col, a);
  }`;

// In these shaders, keep the base of every pow() at or above zero: at triangle edges the
// inputs overshoot slightly, and one broken pixel turns the whole screen black through the glow.
export class Fx {
  constructor(scene) {
    this.scene = scene;
    this.time = 0; this.shake = 0; this.items = []; this.pool = []; this.texts = [];
    this.density = 1;
    this.buildParticles();
    this.buildMissiles();
    this.plane = new THREE.PlaneGeometry(2, 2);
    this.tube = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0);
    this.lights = Array.from({ length: 3 }, () => { const l = new THREE.PointLight(0xffffff, 0, 22, 1.6); scene.add(l); return l; });
    this.rockGeo = merge([cone(0.5, 2.2, 5, { y: 0.8, c: 0x6d5b50 }), cone(0.3, 1.4, 5, { x: 0.45, y: 0.45, rz: -0.4, c: 0x5b4b43 }), cone(0.26, 1.2, 5, { x: -0.4, y: 0.4, rz: 0.5, c: 0x7a675a })]);
    this.rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    const wing = (k) => plate([[0, 0.5], [1.6, 0.9], [3.4, 0.3], [2.7, 0.05], [2.9, -0.5], [2.1, -0.35], [2.0, -1.0], [1.2, -0.7], [0, -0.9]].map(([x, y]) => [x * k, y]), 0.04, { rx: Math.PI / 2 });
    this.hawkGeo = [merge([ball(0.5, 1, { s: [0.8, 0.8, 2.4] }), ball(0.4, 1, { z: 1.4 }), cone(0.18, 0.6, 5, { z: 1.9, rx: Math.PI / 2 }), plate([[-0.3, 0], [0.3, 0], [0.8, -1.6], [0, -1.3], [-0.8, -1.6]], 0.04, { rx: Math.PI / 2, z: -1 })]), merge([wing(-1)]), merge([wing(1)])];
  }

  // ------------------------------------------------------------ particles

  buildParticles() {
    this.n = 0;
    this.P = { pos: new Float32Array(MAX * 3), vel: new Float32Array(MAX * 3), col: new Float32Array(MAX * 4), info: new Float32Array(MAX * 4), life: new Float32Array(MAX * 2), phys: new Float32Array(MAX * 3), size: new Float32Array(MAX * 2) };
    const g = (this.pGeo = new THREE.BufferGeometry());
    const at = (name, arr, n) => { const a = new THREE.BufferAttribute(arr, n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.pAttr = [at('position', this.P.pos, 3), at('aCol', this.P.col, 4), at('aInfo', this.P.info, 4)];
    this.pMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uScale: { value: 600 } },
      vertexShader: `attribute vec4 aCol, aInfo; varying vec4 vCol, vInfo; uniform float uScale;
        void main(){ vCol = aCol; vInfo = aInfo; vec4 mv = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mv; gl_PointSize = clamp(aInfo.x*uScale/-mv.z, 1., 420.); }`,
      fragmentShader: `varying vec4 vCol, vInfo;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec2 p = gl_PointCoord*2.-1.; float s=sin(vInfo.z), c=cos(vInfo.z); p = mat2(c,-s,s,c)*p; float r = length(p), k = vInfo.y, v;
          if (k < .5) v = pow(max(0.,1.-r),2.2);
          else if (k < 1.5) v = smoothstep(1.,.0,r)*smoothstep(1.,.2,r)*1.6;
          else if (k < 2.5) v = smoothstep(1.,.25,r+n(p*2.2+vInfo.z*9.)*.55)*.75;
          else if (k < 3.5) v = step(abs(p.x)*2.2+abs(p.y),.95);
          else v = max(0., 1.-abs(p.x*p.y)*26.-r)*1.5;
          v *= vCol.a; if (v < .004) discard; gl_FragColor = vec4(vCol.rgb*v, v*vInfo.w); }`,
    });
    const pts = new THREE.Points(g, this.pMat);
    pts.frustumCulled = false; pts.renderOrder = 5;
    this.scene.add(pts);
  }

  /** One particle. `solid` 0 adds light, 1 covers what is behind it. */
  p(x, y, z, vx, vy, vz, color, size, life, { shape = 0, grav = 0, drag = 1, end = 0, solid = 0, alpha = 1, bright = 1, spin = 0 } = {}) {
    if (this.n >= MAX) return;
    const i = this.n++, P = this.P;
    P.pos[i * 3] = x; P.pos[i * 3 + 1] = y; P.pos[i * 3 + 2] = z;
    P.vel[i * 3] = vx; P.vel[i * 3 + 1] = vy; P.vel[i * 3 + 2] = vz;
    C.set(color);
    P.col[i * 4] = C.r * bright; P.col[i * 4 + 1] = C.g * bright; P.col[i * 4 + 2] = C.b * bright; P.col[i * 4 + 3] = alpha;
    P.info[i * 4] = size; P.info[i * 4 + 1] = shape; P.info[i * 4 + 2] = rand(6.28); P.info[i * 4 + 3] = solid;
    P.life[i * 2] = life; P.life[i * 2 + 1] = life;
    P.phys[i * 3] = grav; P.phys[i * 3 + 1] = drag; P.phys[i * 3 + 2] = spin;
    P.size[i * 2] = size; P.size[i * 2 + 1] = end * size;
  }

  burst(x, y, z, n, color, { speed = 4, up = 2, size = 0.35, life = 0.5, spread = 0.2, ...o } = {}) {
    n = Math.max(1, Math.round(n * this.density));
    for (let i = 0; i < n; i++) {
      const a = rand(6.283), e = rand(-0.4, 1), s = speed * rand(0.35, 1), h = Math.sqrt(1 - e * e);
      this.p(x + rand(-spread, spread), y + rand(-spread, spread), z + rand(-spread, spread), Math.cos(a) * h * s, e * s * 0.6 + up, Math.sin(a) * h * s, Array.isArray(color) ? color[i % color.length] : color, size * rand(0.6, 1.3), life * rand(0.6, 1.25), o);
    }
  }

  ringDust(x, z, r, n, color, o = {}) {
    n = Math.round(n * this.density);
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + rand(0.3), s = r * rand(1.6, 2.6);
      this.p(x + Math.cos(a) * r * 0.3, 0.3, z + Math.sin(a) * r * 0.3, Math.cos(a) * s, rand(0.4, 1.8), Math.sin(a) * s, color, rand(0.9, 1.9), rand(0.5, 1), { shape: 2, solid: 0.9, drag: 3.2, end: 1.9, alpha: 0.55, ...o });
    }
  }

  stepParticles(dt) {
    const P = this.P;
    for (let i = 0; i < this.n; i++) {
      if ((P.life[i * 2] -= dt) <= 0) {
        const l = --this.n;
        if (i !== l) {
          for (const [a, w] of [[P.pos, 3], [P.vel, 3], [P.col, 4], [P.info, 4], [P.life, 2], [P.phys, 3], [P.size, 2]]) a.copyWithin(i * w, l * w, l * w + w);
          i--;
        }
        continue;
      }
      const j = i * 3, k = P.life[i * 2] / P.life[i * 2 + 1], d = Math.exp(-P.phys[j + 1] * dt);
      P.vel[j] *= d; P.vel[j + 2] *= d; P.vel[j + 1] = P.vel[j + 1] * d - P.phys[j] * dt;
      P.pos[j] += P.vel[j] * dt; P.pos[j + 1] += P.vel[j + 1] * dt; P.pos[j + 2] += P.vel[j + 2] * dt;
      if (P.pos[j + 1] < 0.08 && P.phys[j] > 0) { P.pos[j + 1] = 0.08; P.vel[j + 1] *= -0.35; P.vel[j] *= 0.6; P.vel[j + 2] *= 0.6; }
      P.info[i * 4] = P.size[i * 2] * k + P.size[i * 2 + 1] * (1 - k);
      P.info[i * 4 + 2] += P.phys[j + 2] * dt;
      if (k < 0.5) P.col[i * 4 + 3] *= Math.exp(-dt * 2.4 / Math.max(0.05, P.life[i * 2 + 1] * 0.5));
    }
    this.pGeo.setDrawRange(0, this.n);
    this.pAttr.forEach((a) => { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; });
  }

  // ------------------------------------------------------------ flat effects, pillars, meshes

  add(obj, dur, upd, done) {
    this.scene.add(obj);
    const it = { obj, t: 0, dur, upd, done };
    this.items.push(it);
    upd?.(0, it, 0);
    return it;
  }

  flat(mode, x, y, z, r, color, dur, { alpha = 1, euler, seed = rand(50) } = {}) {
    let m = this.pool.pop();
    if (!m) {
      m = new THREE.Mesh(this.plane, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { uMode: { value: 0 }, uK: { value: 0 }, uA: { value: 1 }, uT: { value: 0 }, uC: { value: new THREE.Color() } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: flatFragment,
      }));
    }
    const u = m.material.uniforms;
    u.uMode.value = FLAT[mode]; u.uC.value.set(color); u.uA.value = alpha; u.uT.value = seed;
    m.position.set(x, y, z); m.scale.setScalar(r); m.renderOrder = mode === 'crack' || mode === 'frost' ? 1 : 3;
    if (euler) m.rotation.set(...euler); else m.rotation.set(-Math.PI / 2, 0, 0);
    return this.add(m, dur, (k, it, dt) => { u.uK.value = k; if (mode !== 'crack') u.uT.value += dt; }, () => { this.pool.push(m); });
  }

  pillar(x, z, r, h, color, dur, alpha = 1) {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 }, uC: { value: new THREE.Color(color) }, uA: { value: alpha }, uT: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 vUv; uniform float uK,uA,uT; uniform vec3 uC; void main(){ float f=smoothstep(0.,.1,uK)*(1.-smoothstep(.45,1.,uK)); float s=.65+.35*sin(vUv.x*50.+sin(vUv.x*23.+uT*4.)*3.); gl_FragColor=vec4(uC*s*pow(max(0.,1.-vUv.y),1.3)*f*uA,1.); }',
    });
    const m = new THREE.Mesh(this.tube, mat);
    m.position.set(x, 0, z); m.renderOrder = 4;
    this.add(m, dur, (k, it, dt) => { mat.uniforms.uK.value = k; mat.uniforms.uT.value += dt; const w = r * (k < 0.15 ? 0.3 + k / 0.15 * 0.7 : 1 - (k - 0.15) * 0.5); m.scale.set(w, h, w); }, () => mat.dispose());
  }

  lightning(pts, color, width = 0.13, dur = 0.28) {
    const line = [];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), n = Math.max(3, Math.ceil(l / 0.7));
      for (let j = i === 1 ? 0 : 1; j <= n; j++) { const k = j / n, w = j === 0 || j === n ? 0 : 0.34; line.push(new THREE.Vector3(a.x + (b.x - a.x) * k + rand(-w, w), a.y + (b.y - a.y) * k + rand(-w, w) + Math.sin(k * Math.PI) * l * 0.06, a.z + (b.z - a.z) * k + rand(-w, w))); }
    }
    const g = new THREE.BufferGeometry(), pos = new Float32Array(line.length * 6), side = new Float32Array(line.length * 2), idx = [];
    const dir = new Float32Array(line.length * 6);
    line.forEach((p, i) => { const q = line[Math.min(i + 1, line.length - 1)], o = line[Math.max(0, i - 1)]; V.copy(q).sub(o).normalize(); for (let s = 0; s < 2; s++) { p.toArray(pos, (i * 2 + s) * 3); V.toArray(dir, (i * 2 + s) * 3); side[i * 2 + s] = s * 2 - 1; } if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); });
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3)); g.setAttribute('aSide', new THREE.BufferAttribute(side, 1)); g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(color) }, uA: { value: 1 }, uW: { value: width } },
      vertexShader: 'attribute vec3 aDir; attribute float aSide; varying float vS; uniform float uW; void main(){ vS=aSide; vec4 a=modelViewMatrix*vec4(position,1.); vec3 d=normalize((modelViewMatrix*vec4(aDir,0.)).xyz); vec2 n=normalize(vec2(-d.y,d.x)+1e-4); a.xy+=n*aSide*uW*2.4; gl_Position=projectionMatrix*a; }',
      fragmentShader: 'varying float vS; uniform vec3 uC; uniform float uA; void main(){ float s=abs(vS); float core=smoothstep(.35,.05,s); gl_FragColor=vec4((uC*pow(max(0.,1.-s),1.6)*2.2+vec3(core)*2.5)*uA,1.); }' });
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 6;
    this.add(m, dur, (k) => { mat.uniforms.uA.value = 0.7 * (1 - k); }, () => { g.dispose(); mat.dispose(); });
  }

  beam(a, b, color, dur = 0.45) {
    const n = Math.round(22 * this.density);
    for (let i = 0; i < n; i++) { const k = i / n; this.p(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k + Math.sin(k * Math.PI) * 1.4, a.z + (b.z - a.z) * k, rand(-0.2, 0.2), rand(0.2, 0.8), rand(-0.2, 0.2), color, rand(0.2, 0.42), dur * rand(0.6, 1.3), { bright: 1.5 }); }
  }

  flash(x, y, z, color, power = 60, dur = 0.35) {
    power = Math.min(45, power * 0.3); dur = Math.max(0.45, dur); // a warm swell, not a strobe
    if (this.time - (this.lastFlash ?? -1) < 0.3 && power < 25) return;
    this.lastFlash = this.time;
    const l = this.lights.reduce((a, b) => ((a.userData.v || 0) <= (b.userData.v || 0) ? a : b));
    l.position.set(x, y, z); l.color.set(color); l.userData.t = 0; l.userData.v = l.userData.p = power; l.userData.d = dur;
  }

  spike(x, z, s, dur = 1.7) {
    const m = new THREE.Mesh(this.rockGeo, this.rockMat);
    m.castShadow = true; m.rotation.y = rand(6.28);
    this.add(m, dur, (k) => { const up = k < 0.07 ? k / 0.07 : k > 0.72 ? 1 - (k - 0.72) / 0.28 : 1; m.position.set(x, -2.2 * s * (1 - up), z); m.scale.setScalar(s); });
  }

  hawk(proj) {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x8fd8ff).multiplyScalar(1.5), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const g = new THREE.Group(); const [b, l, r] = this.hawkGeo.map((q) => new THREE.Mesh(q, mat));
    g.add(b, l, r); g.rotation.y = proj.dir * Math.PI / 2; g.scale.setScalar(1.7);
    this.add(g, proj.dur + 0.3, (k, it, dt) => {
      const t = it.t; const flap = Math.sin(t * 13) * 0.55; l.rotation.z = -flap; r.rotation.z = flap;
      g.position.set(proj.x, 2.6 - Math.min(1, t * 3) * 0.7 + Math.max(0, t - proj.dur + 0.3) * 10, proj.z); mat.opacity = 0.55 * Math.min(1, (1 - k) * 5);
      if (dt) for (let i = 0; i < 6 * this.density; i++) this.p(proj.x + rand(-1, 1), rand(0.3, 3), proj.z + rand(-4, 4), proj.dir * 6, rand(1), 0, i & 1 ? 0x8fd8ff : 0xffffff, rand(0.2, 0.6), rand(0.3, 0.7), { shape: i & 1 ? 0 : 3, bright: 1.3, spin: 4 });
    }, () => mat.dispose());
  }

  /** Ghostly beasts running down the lane. */
  stampede(proj) {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa04a).multiplyScalar(1.2), transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false });
    this.beastGeo ||= merge([ball(0.7, 1, { y: 1.2, s: [0.8, 0.85, 1.7] }), ball(0.6, 1, { y: 1.5, z: 0.7 }), ball(0.4, 1, { y: 1.35, z: 1.5 }), cone(0.13, 0.7, 5, { x: -0.3, y: 1.8, z: 1.6, rx: 0.8 }), cone(0.13, 0.7, 5, { x: 0.3, y: 1.8, z: 1.6, rx: 0.8 }),
      [[-0.35, 0.8], [0.35, 0.8], [-0.35, -0.8], [0.35, -0.8]].map(([x, z]) => cyl(0.12, 0.09, 0.9, 5, { x, z, y: 0.45, rx: z > 0 ? -0.4 : 0.4 }))]);
    const g = new THREE.Group(), herd = [[0, 0], [-1.8, 2.4], [-2.2, -2.2], [-4.2, 1], [-4.6, -3.4], [-5, 3.8]].map(([x, z]) => { const m = new THREE.Mesh(this.beastGeo, mat); m.position.set(z, 0, x); m.userData.p = rand(6); g.add(m); return m; });
    g.rotation.y = proj.dir * Math.PI / 2;
    this.add(g, proj.dur + 0.2, (k, it, dt) => {
      g.position.set(proj.x, 0, proj.z); mat.opacity = 0.42 * Math.min(1, (1 - k) * 5, k * 8 + 0.1);
      for (const m of herd) { const a = it.t * 13 + m.userData.p; m.position.y = Math.abs(Math.sin(a)) * 0.6; m.rotation.x = Math.cos(a) * 0.2; }
      if (dt) for (let i = 0; i < 4 * this.density; i++) this.p(proj.x - proj.dir * rand(5), 0.3, proj.z + rand(-4, 4), -proj.dir * rand(2), rand(0.5, 2), 0, i & 1 ? 0xb09a7a : 0xffa85a, i & 1 ? rand(1, 1.8) : 0.4, rand(0.4, 0.8), i & 1 ? { shape: 2, solid: 0.8, alpha: 0.4, end: 1.8 } : { bright: 1.3 });
    }, () => mat.dispose());
  }

  /** A shell dropping from high up, landing after `delay`. */
  shell(x, z, delay) {
    this.shellGeo ||= merge([ball(0.34, 1, { c: 0x2f2c34, s: [1, 1, 1.4] })]);
    const m = new THREE.Mesh(this.shellGeo, this.rockMat);
    this.flat('rune', x, 0.24, z, 1.8, 0xffb04a, delay + 0.1, { alpha: 0.7 });
    this.add(m, delay, (k, it, dt) => { const q = 1 - k; m.position.set(x - q * 5, 0.4 + q * 17, z + q * 1.5); m.rotation.x = Math.PI / 2; if (dt) this.p(m.position.x, m.position.y, m.position.z, 0, 1, 0, 0x8a8288, 0.7, 0.4, { shape: 2, solid: 0.7, alpha: 0.4, end: 1.6 }); });
  }

  comet(x, z, delay) {
    const m = new THREE.Mesh(merge([ball(1.5, 1, { c: 0x3a2a30, shade: 0.4 })]), new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xff5a1a, emissiveIntensity: 1.6 }));
    this.flat('rune', x, 0.3, z, 5.5, 0xff8a3c, delay + 0.2, { alpha: 1.3 });
    this.add(m, delay, (k) => {
      const q = 1 - k; m.position.set(x - q * 16, 0.5 + q * 30, z - q * 10); m.rotation.set(k * 9, k * 6, 0);
      for (let i = 0; i < 7; i++) this.p(m.position.x + rand(-0.9, 0.9), m.position.y + rand(-0.9, 0.9), m.position.z + rand(-0.9, 0.9), rand(-1, 1), rand(1, 3), rand(-1, 1), [0xff7a2a, 0xffc04a, 0x5a4a50][i % 3], rand(1, 2.4), rand(0.3, 0.7), i % 3 === 2 ? { shape: 2, solid: 0.8, alpha: 0.6, end: 1.6 } : { bright: 2 });
    });
  }

  // ------------------------------------------------------------ flying weapons

  buildMissiles() {
    const shaft = (l, c, tip, fl) => [cyl(0.035, 0.035, l, 5, { rx: Math.PI / 2, c }), cone(0.09, 0.28, 5, { z: l / 2 + 0.1, rx: Math.PI / 2, c: tip }), box(0.2, 0.02, 0.26, { z: -l / 2 + 0.1, c: fl }), box(0.02, 0.2, 0.26, { z: -l / 2 + 0.1, c: fl })];
    const defs = {
      bolt: shaft(0.7, 0x5a3820, 0xe6ecf5, 0x9cc4ff), arrow: shaft(1, 0x8a6a3a, 0xfff0c0, 0xffe08a), javelin: shaft(1.6, 0x7a4f2c, 0xd0d6dc, 0xff8a5a), spear: shaft(2.1, 0x9a7040, 0xf0f4fa, 0xb8d2ff),
      hammer: [box(0.36, 0.36, 0.6, { c: 0xbfd6f2 }), cyl(0.05, 0.05, 0.8, 5, { y: -0.5, c: 0x7a4f2c })], orb: [octa(0.3, { c: 0xffffff })],
      shell: [ball(0.24, 1, { c: 0x3b3a42 }), octa(0.12, { z: -0.24, c: 0xffa04a })], feather: [plate([[-0.09, -0.3], [0.09, -0.3], [0.05, 0.3], [0, 0.45], [-0.05, 0.3]], 0.02, { rx: Math.PI / 2, c: 0xf0e6d0 })],
      axe: [cyl(0.04, 0.05, 0.9, 5, { c: 0x7a4f2c }), plate([[0, 0.1], [0.42, 0], [0.46, 0.3], [0.38, 0.56], [0, 0.4]], 0.05, { ry: Math.PI / 2, c: 0xe0c07a }), plate([[0, 0.1], [-0.42, 0], [-0.46, 0.3], [-0.38, 0.56], [0, 0.4]], 0.05, { ry: Math.PI / 2, c: 0xe0c07a })],
    };
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.6 });
    this.missiles = Object.fromEntries(Object.entries(defs).map(([k, g]) => { const m = new THREE.InstancedMesh(merge([g]), mat, 160); m.frustumCulled = false; m.count = 0; this.scene.add(m); return [k, m]; }));
  }

  drawMissiles(list, alpha, tick) {
    for (const k in this.missiles) this.missiles[k].count = 0;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), d = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), Z = new THREE.Vector3(0, 0, 1);
    for (const p of list) {
      if (p.seen) continue;
      const v = (p.view ||= { x: p.sx, y: p.sy, z: p.sz, px: p.sx, py: p.sy, pz: p.sz, k: -1 });
      if (v.k !== p.t) { v.px = v.x; v.py = v.y; v.pz = v.z; v.x = p.x; v.y = p.y; v.z = p.z; v.k = p.t; }
      const x = v.px + (v.x - v.px) * alpha, y = v.py + (v.y - v.py) * alpha, z = v.pz + (v.z - v.pz) * alpha;
      const mesh = this.missiles[p.kind];
      if (mesh && mesh.count < 160 && p.kind !== 'orb') {
        d.set(v.x - v.px, v.y - v.py, v.z - v.pz); if (d.lengthSq() < 1e-6) d.set(p.tx - p.sx, 0, p.tz - p.sz); q.setFromUnitVectors(Z, d.normalize());
        if (p.kind === 'hammer' || p.kind === 'axe') q.multiply(new THREE.Quaternion().setFromAxisAngle(d.set(1, 0, 0), p.t * 18));
        mesh.setMatrixAt(mesh.count++, m.compose(V.set(x, y, z), q, s));
      }
      const T = TRAIL[p.kind];
      if (T && tick > 0) for (let i = 0; i < T.n; i++) { const k = i / T.n; this.p(x - (v.x - v.px) * k * 0.5 + rand(-T.j, T.j), y - (v.y - v.py) * k * 0.5 + rand(-T.j, T.j), z - (v.z - v.pz) * k * 0.5 + rand(-T.j, T.j), 0, T.up || 0, 0, T.c[i % T.c.length], T.s * rand(0.7, 1.2), T.l, { bright: T.b }); }
    }
    for (const k in this.missiles) this.missiles[k].instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------

  update(dt) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 1.7);
    this.stepParticles(dt);
    for (const l of this.lights) { const u = l.userData; if (u.v > 0) { u.v = Math.max(0, u.v - u.p * dt / u.d); u.t += dt; l.intensity = u.v * Math.min(1, u.t / 0.12); } else l.intensity = 0; }
    const now = this.items, keep = [];
    this.items = keep; // effects that start others while finishing push onto the new list
    for (const it of now) {
      it.t += dt;
      if (it.t >= it.dur) { this.scene.remove(it.obj); it.done?.(); continue; }
      it.upd?.(it.t / it.dur, it, dt);
      keep.push(it);
    }
  }

  clear() { for (const it of this.items) this.scene.remove(it.obj); this.items = []; this.n = 0; this.shake = 0; }
}

const TRAIL = {
  shell: { n: 2, c: [0xffa04a, 0x8a8288], s: 0.4, l: 0.25, j: 0.06, b: 1 }, hex: { n: 4, c: [0x7dff9a, 0xd0ffd8, 0x3ac86a], s: 0.48, l: 0.28, j: 0.09, b: 1.3 }, axe: { n: 2, c: [0xffc87a], s: 0.35, l: 0.18, j: 0.1, b: 1 }, feather: { n: 1, c: [0xfff2d8], s: 0.2, l: 0.14, j: 0.03, b: 0.6 },
  bolt: { n: 1, c: [0x9cc4ff], s: 0.2, l: 0.14, j: 0.02, b: 0.7 }, arrow: { n: 3, c: [0xffe08a, 0xffb84a], s: 0.32, l: 0.22, j: 0.04, b: 1.4 }, javelin: { n: 1, c: [0xffa07a], s: 0.22, l: 0.16, j: 0.02, b: 0.7 },
  spear: { n: 2, c: [0xcfe0ff], s: 0.3, l: 0.22, j: 0.05, b: 0.8 }, hammer: { n: 3, c: [0x7cc4ff, 0xffffff], s: 0.4, l: 0.25, j: 0.12, b: 1.2 }, holy: { n: 3, c: [0xffe08a, 0xffffff], s: 0.42, l: 0.22, j: 0.05, b: 1.5 },
  frost: { n: 4, c: [0x8fdcff, 0xffffff, 0x5ab0ff], s: 0.5, l: 0.3, j: 0.08, b: 1.5 }, spark: { n: 4, c: [0x9ad0ff, 0xffffff, 0x8a7aff], s: 0.5, l: 0.2, j: 0.12, b: 1.6 }, fire: { n: 6, c: [0xff7a2a, 0xffc04a, 0xff4a1a], s: 0.85, l: 0.3, j: 0.16, b: 1.6, up: 1 }, orb: { n: 4, c: [0xffd08a, 0xffffff], s: 0.6, l: 0.2, j: 0.05, b: 1.6 },
};
export { rand };
