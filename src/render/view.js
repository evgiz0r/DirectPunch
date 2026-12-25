// Turns the simulation into pictures: interpolates positions, picks the pose
// for each fighter and answers every battle event with effects.
import * as THREE from 'three';
import { UNITS, FACTIONS, MAP, TICK } from '../data.js';
import { cellPos, dirOf } from '../sim.js';
import { Crowd } from './crowd.js';
import { Fx, SHAPE, rand } from './fx.js';
import { buildTerrain } from './terrain.js';

const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), TIP = new THREE.Vector3();
const lerp = (a, b, k) => a + (b - a) * k;
const angle = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const MAXBARS = 500;

export class View {
  constructor(scene, factions, playerTeam = 0) {
    this.scene = scene; this.factions = factions; this.playerTeam = playerTeam;
    this.uniforms = { uTime: { value: 0 } };
    this.colors = factions.map((f) => new THREE.Color(FACTIONS[f].color));
    if (factions[0] === factions[1]) this.colors[1] = new THREE.Color(0xd8a02a);
    this.terrain = buildTerrain(scene, factions, this.uniforms);
    this.crowd = new Crowd(scene);
    this.fx = new Fx(scene);
    this.units = new Map(); this.corpses = []; this.shown = []; this.structs = {};
    this.time = 0; this.sound = () => {}; this.text = () => {}; this.ghost = null; this.selected = null;
    this.buildBars();
    this.midRing = new THREE.Mesh(new THREE.RingGeometry(4.35, 5, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
    this.midRing.position.y = 0.2; scene.add(this.midRing);
  }

  buildBars() {
    const g = new THREE.InstancedBufferGeometry();
    const q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    const at = (n, w) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAXBARS * w), w); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.bar = { pos: at('iPos', 4), col: at('iCol', 4), n: 0, geo: g };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      vertexShader: `attribute vec4 iPos, iCol; varying vec2 vUv; varying vec4 vCol; varying float vW;
        void main(){ vUv = uv; vCol = iCol; vW = iPos.w; vec4 c = modelViewMatrix*vec4(iPos.xyz,1.); float h = iPos.w > 2.2 ? .3 : .19; c.xy += position.xy*vec2(iPos.w, h); gl_Position = projectionMatrix*c; }`,
      fragmentShader: `varying vec2 vUv; varying vec4 vCol; varying float vW; void main(){ float h = vW > 2.2 ? .3 : .19; vec2 e = min(vUv,1.-vUv)*vec2(vW,h); float b = step(.035,min(e.x,e.y));
        float f = step(vUv.x, vCol.a); vec3 c = mix(vec3(.10,.09,.12), vCol.rgb*(.75+.5*vUv.y), f); gl_FragColor = vec4(mix(vec3(.02),c,b), .92); }`,
    }));
    m.frustumCulled = false; m.renderOrder = 20;
    this.barMesh = m; this.scene.add(m);
    // Coloured rings under heroes
    this.rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.82, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }), 32);
    this.rings.frustumCulled = false; this.rings.count = 0; this.rings.renderOrder = 2; this.rings.setColorAt(0, new THREE.Color());
    this.scene.add(this.rings);
  }

  addBar(x, y, z, w, frac, c) {
    const b = this.bar, i = b.n;
    if (i >= MAXBARS) return;
    b.n++;
    b.pos.array.set([x, y, z, w], i * 4); b.col.array.set([c.r, c.g, c.b, Math.max(0, frac)], i * 4);
  }

  addRing(x, z, r, c, y = 0.16) {
    const i = this.rings.count;
    if (i >= 32) return;
    this.rings.count++;
    this.rings.setMatrixAt(i, M.makeScale(r, 1, r).setPosition(x, y, z)); this.rings.setColorAt(i, c);
  }

  // ------------------------------------------------------------ after each simulation step

  tick(sim) {
    for (const u of sim.units) {
      let v = this.units.get(u.id);
      if (!v) { v = { x: u.x, z: u.z, yaw: u.yaw, px: u.x, pz: u.z, pyaw: u.yaw, mv: 0, phase: rand(6), seed: u.id * 1.7 % 6.28, flash: 0, flinch: 0, side: 1, busy: 0, run: 0, born: this.time, stun: 0, frost: 0, frenzy: 0, slashed: -1, spin: 0 }; this.units.set(u.id, v); }
      v.px = v.x; v.pz = v.z; v.pyaw = v.yaw; v.x = u.x; v.z = u.z; v.yaw = u.yaw; v.u = u; v.seen = sim.time;
    }
    for (const e of sim.events) this.event(e, sim);
    sim.events.length = 0;
    for (const [id, v] of this.units) if (v.seen !== sim.time) this.units.delete(id);
  }

  // ------------------------------------------------------------ every frame

  frame(sim, dt, alpha, simDt) {
    this.time += dt; this.uniforms.uTime.value = this.time;
    const { crowd, fx } = this;
    crowd.begin(); this.bar.n = 0; this.rings.count = 0;
    for (const v of this.units.values()) this.drawUnit(v, simDt, alpha, sim);
    this.drawCorpses(simDt);
    this.drawCamps(sim, dt);
    this.drawStructs(sim, dt);
    if (this.ghost) this.drawGhost(this.ghost);
    crowd.end();
    fx.drawMissiles(sim.projectiles, alpha, simDt);
    this.zones(sim, simDt);
    this.ambient(dt);
    fx.update(simDt || dt * 0.0001);
    const b = this.bar;
    b.geo.instanceCount = b.n;
    for (const a of [b.pos, b.col]) { a.clearUpdateRanges(); a.addUpdateRange(0, b.n * 4); a.needsUpdate = true; }
    this.rings.instanceMatrix.needsUpdate = true; this.rings.instanceColor.needsUpdate = true;
    const m = sim.mid, c = this.midRing.material.color.set(0x8d8a96);
    if (m.prog) c.lerp(this.colors[m.prog > 0 ? 0 : 1], Math.abs(m.prog));
    if (m.owner >= 0) c.multiplyScalar(1.3 + Math.sin(this.time * 3) * 0.25);
  }

  drawUnit(v, dt, alpha, sim) {
    const u = v.u, T = this.crowd.type(u.type).model, k = 1 - Math.exp(-dt * 11);
    const moving = u.vx || u.vz;
    v.mv += ((moving ? 1 : 0) - v.mv) * k;
    v.busy += ((u.target && !moving ? 1 : 0) - v.busy) * k;
    v.run += ((u.runT > 0.9 && u.def.charge && u.charged ? 1 : 0) - v.run) * k;
    v.stun += ((u.stunT > 0 && u.tossT <= 0 ? 1 : 0) - v.stun) * k;
    v.frost += ((u.slowT > 0 ? 1 : 0) - v.frost) * k; v.frenzy += ((u.hasteT > 0 ? 1 : 0) - v.frenzy) * k;
    v.flash = Math.max(0, v.flash - dt * 5); v.flinch = Math.max(0, v.flinch - dt * 4.5);
    const speed = Math.hypot(u.vx, u.vz);
    v.phase += dt * speed * (T.kind === 'machine' ? 2.2 : 2.55 / Math.max(0.9, T.scale * 0.95));
    const x = lerp(v.px, v.x, alpha), z = lerp(v.pz, v.z, alpha);
    let yaw = angle(v.pyaw, v.yaw, alpha), y = u.y, tilt = 0;
    const atk = u.atkT >= 0 ? Math.min(1, (u.atkT + alpha * TICK) / u.atkDur) : -1;
    if (u.spinT > 0) { v.spin += dt * 17; yaw += v.spin; }
    let air = 0;
    if (u.tossT > 0) { const q = 1 - u.tossT / u.tossDur; air = Math.sin(q * Math.PI); y += air * (0.9 + u.tossDur * 1.9); tilt = -air * 1.25; }
    const born = Math.min(1, (this.time - v.born) / 0.5);
    if (u.def.fly) y += Math.sin(this.time * 1.4 + v.seed) * 0.25 - (1 - born) * 3;
    const st = {
      t: this.time, seed: v.seed, mv: v.mv, phase: v.phase, run: v.run, busy: v.busy, atk, atkN: u.atkN, cast: u.cast ? Math.min(1, u.cast.t / u.cast.dur) : -1, ult: u.cast?.ult,
      spin: u.spinT > 0 ? 1 : 0, stun: v.stun, air, dead: 0, flinch: v.flinch, side: v.side, cheer: sim.winner === u.team ? 1 : 0,
      gest: u.gestT !== undefined && sim.time - u.gestT < 0.7 ? (sim.time - u.gestT) / 0.7 : 0,
    };
    const lvl = u.hero ? 1 + 0.02 * u.hero.lvl : 1;
    M.compose(P.set(x, y, z), Q.setFromAxisAngle(Y, yaw).multiply(Q2.setFromAxisAngle(X, tilt)), S.setScalar(T.scale * lvl * (0.6 + 0.4 * born)));
    this.crowd.draw(u.type, M, st, this.colors[u.team], [v.flash * 0.2, (1 - born) * 0.9, v.frenzy, v.frost], TIP);
    v.y = y;
    // Weapon arcs
    if (atk > 0.3 && v.slashed !== u.atkN && T.kind !== 'machine' && u.def.range < 2 && T.style !== 'pike' && T.style !== 'carry') {
      v.slashed = u.atkN;
      const big = u.def.splash || u.m.splash ? 2.4 : T.kind === 'mounted' ? 1.8 : 1.35 * T.scale;
      if (T.style !== 'lance') this.fx.flat('slash', x + Math.sin(yaw) * 0.5, y + 1.15 * T.scale, z + Math.cos(yaw) * 0.5, big, u.hero ? (u.team === 0 ? 0xffe9b0 : 0xffb08a) : 0xffffff, 0.24, { alpha: u.hero ? 1.6 : 0.7, euler: u.atkN & 1 ? [0, yaw + Math.PI / 2, -0.6] : [-Math.PI / 2 + 0.25, 0, yaw - Math.PI / 2] });
    }
    if (u.cast && dt > 0) {
      const c = CASTC[u.type];
      for (let i = 0; i < 3; i++) this.fx.p(TIP.x + rand(-1, 1), TIP.y + rand(-1, 1), TIP.z + rand(-1, 1), 0, 1, 0, c, rand(0.25, 0.6), 0.35, { bright: 2 });
    }
    if (u.hasteT > 0 && Math.random() < dt * 5) this.fx.p(x + rand(-0.4, 0.4), y + 0.4, z + rand(-0.4, 0.4), 0, 2, 0, 0xff5a3a, 0.35, 0.5, { bright: 1.3 });
    if (u.dotT > 0 && Math.random() < dt * 9) this.fx.p(x + rand(-0.4, 0.4), y + rand(0.5, 1.5), z + rand(-0.4, 0.4), 0, u.dotKind === 'burn' ? 2.4 : 0, 0, u.dotKind === 'burn' ? 0xff8a3a : 0xc0262a, u.dotKind === 'burn' ? 0.5 : 0.22, 0.45, u.dotKind === 'burn' ? { bright: 1.6 } : { shape: 3, grav: 9, solid: 1 });
    if (u.stunT > 0 && u.tossT <= 0 && Math.random() < dt * 10) this.fx.p(x + Math.sin(this.time * 6) * 0.5, y + T.height + 0.2, z + Math.cos(this.time * 6) * 0.5, 0, 0, 0, 0xffe27a, 0.35, 0.35, { shape: SHAPE.star, bright: 1.6 });
    if (moving && !u.def.fly && Math.random() < dt * speed * 0.35) this.fx.p(x, 0.15, z, 0, 0.5, 0, 0xb09a7a, 0.6, 0.6, { shape: 2, solid: 0.8, alpha: 0.22, end: 1.8 });

    const f = u.hp / u.maxHp;
    if (u.hero) { this.addBar(x, y + T.height + 0.75, z, 2.3, f, this.hpColor(f, u.team)); this.addRing(x, z, u.r * 1.7, this.colors[u.team]); } else if (f < 0.995) this.addBar(x, y + T.height + 0.4, z, 1.15, f, this.hpColor(f, u.team));
    if (u.shield > 0) this.addRing(x, z, u.r * 1.5, GOLD, 0.5 + Math.sin(this.time * 3) * 0.3);
  }

  hpColor(f, team) { return this.playerTeam < 0 ? this.colors[team] : HP(f, team === this.playerTeam); }

  drawCorpses(dt) {
    this.corpses = this.corpses.filter((c) => {
      c.t += dt;
      const T = this.crowd.type(c.type).model;
      c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt; c.vy -= 17 * dt;
      if (c.y <= c.floor) {
        if (c.vy < -3 && !c.landed) { c.landed = true; this.fx.burst(c.x, 0.2, c.z, c.big ? 12 : 4, 0xa08a6c, { shape: 2, solid: 0.8, alpha: 0.4, size: c.big ? 1.5 : 0.8, speed: 2.5, up: 0.6, end: 1.7, drag: 3 }); if (c.big) this.fx.shake = Math.max(this.fx.shake, 0.2); }
        c.y = c.floor; c.vy = 0; const f = Math.exp(-dt * 7); c.vx *= f; c.vz *= f; c.tum *= f;
      }
      c.rot += c.tum * dt;
      const fall = Math.min(1, c.t * 2.6), e = fall * fall;
      const roll = T.kind === 'biped' ? -Math.PI / 2 * e * 0.96 : 0, side = T.kind === 'mounted' || T.kind === 'flyer' ? Math.PI / 2 * e * c.side * 0.85 : 0;
      M.compose(P.set(c.x, c.y + (T.kind === 'biped' ? 0.16 * T.scale * e : T.kind === 'mounted' ? 0.35 * e : 0), c.z), Q.setFromAxisAngle(Y, c.yaw).multiply(Q2.setFromAxisAngle(X, roll + c.rot)).multiply(Q2.setFromAxisAngle(P2.set(0, 0, 1), side)), S.setScalar(T.scale));
      const diss = Math.max(0, (c.t - 1.4) / 1.1);
      this.crowd.draw(c.type, M, { ...REST, t: this.time * 0.2, seed: c.seed, dead: Math.min(1, c.t * 1.2) }, this.colors[c.team], [Math.max(0, 0.7 - c.t * 5), diss, 0, 0]);
      if (diss > 0 && Math.random() < dt * 22) this.fx.p(c.x + rand(-0.7, 0.7), 0.3, c.z + rand(-0.7, 0.7), 0, rand(1, 2.5), 0, this.colors[c.team], rand(0.15, 0.35), rand(0.5, 1), { bright: 1.7 });
      return diss < 1;
    });
  }

  drawCamps(sim, dt) {
    for (const T of sim.teams) for (const s of T.slots) {
      const away = s.hero?.unit;
      const p = cellPos(T.team, s.col, s.row), T2 = this.crowd.type(s.type).model;
      s.vx = s.vx === undefined ? p.x : lerp(s.vx, p.x, 1 - Math.exp(-dt * 14)); s.vz = s.vz === undefined ? p.z : lerp(s.vz, p.z, 1 - Math.exp(-dt * 14));
      s.pop = Math.min(1, (s.pop ?? 0) + dt * 3.5);
      const pop = 1 + Math.sin(s.pop * Math.PI) * 0.28, sel = this.selected === s.id && T.team === this.playerTeam;
      M.compose(P.set(s.vx, 0.24 + (T2.kind === 'flyer' ? 1.5 + Math.sin(this.time * 1.5 + s.id) * 0.15 : 0) + (sel ? 0.25 + Math.sin(this.time * 6) * 0.08 : 0), s.vz), Q.setFromAxisAngle(Y, dirOf(T.team) * Math.PI / 2), S.set(1, pop, 1).multiplyScalar(T2.scale * 0.9 * Math.min(1, s.pop * 2)));
      this.crowd.draw(s.type, M, { ...REST, t: this.time, seed: s.id * 1.3 }, this.colors[T.team], [sel ? 0.18 : 0, away ? 0.62 : 0, 0, 0]);
      if (s.hero) this.addRing(p.x, p.z, 1, this.colors[T.team], 0.29);
      if (sel) this.addRing(p.x, p.z, 1.1, WHITE, 0.3);
    }
  }

  drawGhost(g) {
    const T = this.crowd.type(g.type).model;
    M.compose(P.set(g.x, 0.25 + (T.kind === 'flyer' ? 1.5 : 0), g.z), Q.setFromAxisAngle(Y, dirOf(g.team) * Math.PI / 2), S.setScalar(T.scale * 0.95));
    this.crowd.draw(g.type, M, { ...REST, t: this.time, seed: 1 }, g.ok ? this.colors[g.team] : RED, [0.12 + Math.sin(this.time * 6) * 0.06, 0.4, g.ok ? 0 : 1, 0]);
    this.addRing(g.x, g.z, 1.05, g.ok ? WHITE : RED, 0.3);
  }

  drawStructs(sim, dt) {
    for (const s of sim.structs) {
      const v = (this.structs[s.id] ||= { flinch: 0, flash: 0, dead: 0, smoke: 0 });
      v.flinch = Math.max(0, v.flinch - dt * 4); v.flash = Math.max(0, v.flash - dt * 6);
      if (s.dead) v.dead = Math.min(1.6, v.dead + dt * 0.5);
      if (v.dead < 1.3) {
        const id = `${s.kind}_${this.factions[s.team]}`, T = this.crowd.type(id).model;
        M.compose(P.set(s.x, 0, s.z), Q.setFromAxisAngle(Y, dirOf(s.team) * Math.PI / 2), S.setScalar(T.scale));
        // Structures of both teams can share a model when armies mirror each other.
        this.crowd.draw(id, M, { ...REST, t: this.time, flinch: v.flinch, dead: v.dead }, this.colors[s.team], [v.flash * 0.08, Math.max(0, (v.dead - 1) * 3.5), 0, 0]);
      }
      if (s.dead) continue;
      const f = s.hp / s.maxHp, big = s.kind === 'fort';
      if (f < 0.995) this.addBar(s.x, big ? 15.4 : s.kind === 'inner' ? 11.4 : 9.2, s.z, big ? 7 : 3.6, f, this.colors[s.team]);
      if (f < 0.7 && Math.random() < dt * (1 - f) * 26) {
        const a = v.smoke = (v.smoke + 2.4) % 6.28, r = big ? 2.4 : 1.1, h = big ? rand(2, 7) : rand(2, 4.6);
        this.fx.p(s.x + Math.cos(a) * r, h, s.z + Math.sin(a) * r, 0.5, rand(1.5, 3), 0, f < 0.4 && Math.random() < 0.65 ? 0xff7a2a : 0x3a3436, rand(1, 2), rand(0.7, 1.6), f < 0.4 && Math.random() < 0.65 ? { bright: 1.7 } : { shape: 2, solid: 1, alpha: 0.5, end: 2 });
      }
    }
  }

  zones(sim, dt) {
    if (!dt) return;
    const { fx } = this;
    for (const z of sim.zones) {
      if (z.kind === 'bombard') continue;
      const n = Math.max(1, Math.round(z.r * z.r * dt * 5 * fx.density));
      for (let i = 0; i < n; i++) {
        const a = rand(6.28), r = Math.sqrt(Math.random()) * z.r, x = z.x + Math.cos(a) * r, q = z.z + Math.sin(a) * r;
        if (z.kind === 'fire') fx.p(x, 0.2, q, rand(-0.3, 0.3), rand(1.5, 3.4), rand(-0.3, 0.3), [0xff6a1a, 0xffb03a, 0xff3a10][i % 3], rand(0.5, 1.1), rand(0.3, 0.65), { bright: 1.5 });
        else if (z.kind === 'ice' && i % 2 === 0) fx.p(x - 2.5, 9, q - 1, 5.5, -20, 2, i % 4 ? 0xc0e6ff : 0x6cb8ff, rand(0.35, 0.75), 0.42, { shape: SHAPE.shard, bright: 1.1, drag: 0 });
        else if (z.kind === 'ice') fx.p(x, 0.3, q, 0, rand(0.5, 2), 0, 0x9ccfff, rand(0.3, 0.7), 0.4, { alpha: 0.3 });
        else if (i % 3 === 0) fx.p(x, 8, q, 0, -17, 0, 0x7a9ad0, 0.22, 0.45, { drag: 0, bright: 1.2 });
      }
    }
  }

  ambient(dt) {
    if (dt <= 0) return;
    const { fx } = this;
    for (const t of this.terrain.torches) if (Math.random() < dt * 11 * fx.density) fx.p(t.x + rand(-0.1, 0.1), t.y, t.z + rand(-0.1, 0.1), rand(-0.2, 0.2), rand(1.2, 2.2), 0, Math.random() < 0.5 ? 0xff8a2a : 0xffc25a, rand(0.35, 0.7), rand(0.3, 0.6), { bright: 1.4 });
    if (Math.random() < dt * 9 * fx.density) {
      const x = rand(-MAP.halfLen, MAP.halfLen), f = this.factions[x > 0 ? 1 : 0];
      if (f === 'ember') fx.p(x, rand(0, 2), rand(-14, 14), rand(-0.4, 0.4), rand(0.6, 1.4), 0, 0xff8a3c, rand(0.1, 0.22), rand(2.5, 5), { bright: 2, drag: 0 });
      else fx.p(x, rand(0.5, 4), rand(-14, 14), rand(0.3, 0.9), rand(-0.1, 0.3), 0, 0xfff2c0, rand(0.1, 0.2), rand(3, 6), { bright: 1, drag: 0 });
    }
  }

  // ------------------------------------------------------------ battle events

  event(e, sim) {
    const { fx } = this, s = this.sound;
    switch (e.type) {
      case 'hit': {
        const v = e.b ? this.structs[e.id] : this.units.get(e.id);
        if (v) { if (this.time - (v.flashed ?? -1) > 0.5) { v.flash = 1; v.flashed = this.time; } v.flinch = Math.min(1, 0.45 + e.dmg / 90); v.side = Math.random() < 0.5 ? 1 : -1; }
        if (e.kind === 'melee') {
          const dx = Math.sign(e.x - e.fromX), y = e.b ? rand(1, 2.5) : e.y + 1.1, x = e.b ? e.x - dx * (e.id % 2 ? 2 : 1.6) : e.x - dx * 0.3;
          fx.burst(x, y, e.z, e.b ? 5 : 4, e.b ? 0xd8c8a8 : 0xffe0a0, { shape: 1, speed: 6, up: 1.5, size: 0.2, life: 0.28, grav: 12, bright: 1.6 });
          s('clash', e.x);
        } else if (e.kind === 'slam') s('thud', e.x); else if (e.kind === 'ice') { if (Math.random() < 0.3) fx.burst(e.x, e.y + 1, e.z, 2, 0xbfeaff, { shape: 3, size: 0.25, life: 0.35, grav: 8 }); }
        break;
      }
      case 'swing': break;
      case 'shoot':
        s(({ bolt: 'bow', arrow: 'bow', javelin: 'throw', spear: 'heavybow', hammer: 'throw', axe: 'throw', feather: 'bow', shell: 'fire', fire: 'fire', orb: 'orb' })[e.kind] || 'magic', e.x);
        if (e.kind === 'fire') fx.burst(e.x, e.y, e.z, 6, [0xff7a2a, 0xffc04a], { speed: 2, size: 0.7, life: 0.3, bright: 1.6 });
        break;
      case 'impact': this.impact(e); break;
      case 'chain': {
        const big = e.kind === 'big';
        fx.lightning(e.pts, big ? 0x86b8ff : 0x7fd8ff, big ? 0.2 : 0.09, big ? 0.42 : 0.24);
        if (big) fx.lightning(e.pts, 0xb39aff, 0.1, 0.36);
        e.pts.slice(1).forEach((p) => { fx.burst(p.x, p.y, p.z, big ? 9 : 4, [0x9ad8ff, 0xffffff], { shape: 1, size: 0.25, speed: big ? 7 : 4, life: 0.3, bright: 2 }); });
        fx.flash(e.pts[1].x, 3, e.pts[1].z, 0x8ac0ff, big ? 90 : 26, 0.25); s(big ? 'thunder' : 'zap', e.pts[1].x);
        break;
      }
      case 'slam':
        fx.flat('shock', e.x, 0.25, e.z, e.r * 1.5, 0xffd0a0, 0.45); fx.flat('crack', e.x, 0.17, e.z, e.r * 0.9, 0xff8a3a, 2.2, { alpha: 0.8 });
        fx.ringDust(e.x, e.z, e.r, 12, 0xa8937a); fx.shake = Math.max(fx.shake, 0.12); s('slam', e.x);
        break;
      case 'sweep': fx.flat('slash', e.x, 1.2, e.z, e.r * 1.3, 0xffe0c0, 0.28, { alpha: 0.9, euler: [-Math.PI / 2, 0, rand(6.28)] }); break;
      case 'explode':
        fx.burst(e.x, 0.7, e.z, 26, [0xff7a2a, 0xffc85a, 0xff4a1a], { speed: 7, up: 4, size: 0.9, life: 0.55, bright: 1.5, drag: 1.6 }); fx.burst(e.x, 0.8, e.z, 7, 0x4a4244, { shape: 2, solid: 1, speed: 3, up: 3, size: 1.6, life: 1.1, end: 2, alpha: 0.5, drag: 1.5 });
        fx.flat('shock', e.x, 0.3, e.z, e.r * 1.4, 0xff9a4a, 0.45); fx.flat('crack', e.x, 0.17, e.z, e.r * 0.8, 0xff6a1a, 3, { alpha: 0.7 }); fx.ringDust(e.x, e.z, e.r * 0.7, 8, 0x9a8a78); fx.shake = Math.max(fx.shake, 0.18); s('burn', e.x); s('slam', e.x);
        break;
      case 'shell': fx.shell(e.x, e.z, e.delay); break;
      case 'summon': {
        const c = e.holy ? 0xffe28a : SUMMONC[e.unit] || 0x7dff9a;
        fx.flat('rune', e.x, 0.26, e.z, 1.3, c, 0.9, { alpha: 0.9 }); fx.pillar(e.x, e.z, 0.6, 4.5, c, 0.7, 0.45); fx.burst(e.x, 0.3, e.z, 8, c, { speed: 1.6, up: 3, size: 0.35, life: 0.7, bright: 1.4 }); s('magic', e.x);
        break;
      }
      case 'revive': fx.flat('shock', e.x, 0.35, e.z, e.r, 0xffe28a, 1.1, { alpha: 1.3 }); fx.pillar(e.x, e.z, 2.6, 22, 0xffe28a, 1.6, 0.7); s('holy', e.x); break;
      case 'harvest':
        fx.flat('rune', e.x, 0.3, e.z, e.r, 0xff4a6a, 1.2, { alpha: 1.2 }); fx.flat('shock', e.x, 0.35, e.z, e.r * 1.2, 0xff4a6a, 0.7);
        for (const p of e.pts) { fx.beam({ x: p.x, y: 1, z: p.z }, { x: e.tx, y: 1.6, z: e.tz }, 0xff5a7a, 0.7); fx.burst(p.x, 1, p.z, 5, 0xff4a6a, { speed: 2, up: 2, size: 0.4, life: 0.6, bright: 1.3 }); }
        s('magic', e.x); s('boom', e.x);
        break;
      case 'stampede': { const p = sim.projectiles[sim.projectiles.length - 1]; if (p?.kind === 'stampede') fx.stampede(p); fx.shake = Math.max(fx.shake, 0.3); s('roar', e.x); break; }
      case 'absorb': if (e.team === this.playerTeam) this.text(e.x + rand(-1, 1), e.kind === 'fort' ? 9 : 7, e.z + 1.5, `+${e.gold}`, 'gold'); break;
      case 'wrath': {
        const f = dirOf(e.team), c = this.colors[e.team];
        fx.flat('rune', e.x, 0.35, e.z, 6, c, 1.2, { alpha: 1.3 }); fx.pillar(e.x, e.z, 3.5, 24, c, 1.4, 0.8); s('charge', e.x);
        this.later(0.5, () => { fx.flat('shock', e.x, 0.5, e.z, e.r * 1.15, c, 0.9, { alpha: 1.5 }); fx.flat('crack', e.x + f * 7, 0.18, e.z, 7, 0xff7a2a, 5); fx.ringDust(e.x, e.z, 9, 46, 0xa8937a, { end: 2.2 }); fx.burst(e.x + f * 6, 0.6, e.z, 50, [c, 0xffe0b0], { speed: 13, up: 5, size: 0.6, life: 0.9, grav: 6, bright: 1.4, spread: 2 }); fx.shake = 0.7; s('boom', e.x); });
        break;
      }
      case 'path': { const v = e.id && this.units.get(e.id), f = sim.struct(e.team, 'fort'), x = v ? v.x : f.x, z = v ? v.z : f.z; fx.pillar(x, z, 1.5, 12, CASTC[e.unit], 1.2, 1); fx.flat('rune', x, 0.3, z, 2.6, CASTC[e.unit], 1.2); if (e.team === this.playerTeam) s('tier'); break; }
      case 'charge': fx.flat('shock', e.x, 1.2, e.z, 2, 0xffffff, 0.3, { euler: [0, Math.PI / 2, 0] }); fx.burst(e.x, 1.2, e.z, 14, 0xffe0a0, { shape: 1, speed: 9, size: 0.3, life: 0.35, bright: 2, grav: 8 }); s('slam', e.x); break;
      case 'spin': fx.flat('slash', e.x, 1.3 + rand(-0.4, 0.5), e.z, 3, 0xff9a6a, 0.3, { alpha: 1.6, euler: [-Math.PI / 2 + rand(-0.2, 0.2), rand(-0.2, 0.2), rand(6.28)] }); fx.ringDust(e.x, e.z, 1.6, 4, 0xb09a7a, { alpha: 0.3 }); s('whoosh', e.x); break;
      case 'heal':
        for (let i = 0; i < 5; i++) fx.p(e.x + rand(-0.5, 0.5), e.y + rand(0.2, 1), e.z + rand(-0.5, 0.5), 0, rand(1.4, 2.6), 0, i & 1 ? 0xffe89a : 0xa8ffb0, rand(0.25, 0.45), rand(0.5, 0.9), { shape: i & 1 ? 4 : 0, bright: 1.5 });
        break;
      case 'healbeam': fx.beam({ x: e.x, y: 2.2, z: e.z }, { x: e.tx, y: e.ty + 1, z: e.tz }, 0xffe28a); s('heal', e.x); break;
      case 'buff': fx.flat('shock', e.x, e.y + 0.3, e.z, 1.6, 0xff4a2a, 0.5); fx.burst(e.x, e.y + 0.4, e.z, 10, 0xff4a2a, { speed: 1.2, up: 3, size: 0.35, life: 0.6, bright: 1.6 }); break;
      case 'death': this.death(e); break;
      case 'spawn': {
        const c = this.colors[e.team], hero = !!UNITS[e.kind].hero;
        fx.pillar(e.x, e.z, hero ? 1.3 : 0.75, hero ? 12 : 6, c, hero ? 1.2 : 0.8, hero ? 0.6 : 0.16);
        fx.pillar(e.fromX, e.z, 0.7, 4, c, 0.8, 0.14);
        fx.burst(e.x, 0.4, e.z, 5, c, { speed: 1.5, up: 3, size: 0.35, life: 0.7, bright: 1.6 });
        break;
      }
      case 'wave': s('horn'); break;
      case 'place': if (e.team === this.playerTeam) { fx.flat('shock', e.x, 0.32, e.z, 2, this.colors[e.team], 0.45); fx.ringDust(e.x, e.z, 0.8, 7, 0xb8a888, { alpha: 0.35 }); s('place'); } break;
      case 'sell': if (e.team === this.playerTeam) { fx.burst(e.x, 1, e.z, 16, 0xffd04a, { shape: 3, speed: 3, up: 4, size: 0.25, life: 0.8, grav: 12, bright: 1.4, spin: 9 }); this.text(e.x, 2.4, e.z, `+${e.gold}`, 'gold'); s('coin'); } break;
      case 'upgrade': {
        const f = sim.struct(e.team, 'fort'), c = this.colors[e.team];
        if (e.kind === 'tier') { fx.pillar(f.x, f.z, 4.5, 26, c, 1.8, 1.4); fx.flat('shock', f.x, 0.4, f.z, 12, c, 1); fx.burst(f.x, 8, f.z, 50, [c, 0xffffff], { speed: 9, up: 4, size: 0.5, life: 1.2, grav: 6, bright: 1.8 }); } else fx.burst(f.x, 9, f.z, 16, c, { speed: 4, up: 3, size: 0.45, life: 0.9, bright: 1.6 });
        if (e.team === this.playerTeam) s(e.kind === 'tier' ? 'tier' : 'upgrade');
        break;
      }
      case 'level': {
        fx.pillar(e.x, e.z, 1.4, 11, 0xffd86a, 1, 1.4); fx.flat('shock', e.x, 0.3, e.z, 3.4, 0xffd86a, 0.7);
        this.text(e.x, 4, e.z, `Level ${e.lvl}`, 'level');
        if (e.team === this.playerTeam) s('level');
        break;
      }
      case 'mid': fx.flat('shock', 0, 0.3, 0, 9, this.colors[e.team], 1); fx.pillar(0, 0, 4.4, 9, this.colors[e.team], 1.3, 0.8); s(e.team === this.playerTeam ? 'upgrade' : 'bad'); break;
      case 'cast':
        fx.flat('rune', e.x, 0.28, e.z, e.ult ? 3.2 : 1.9, CASTC[e.unit], e.ult ? 1.1 : 0.7, { alpha: 1.4 });
        if (e.ult) { this.text(e.x, 5, e.z, e.name, 'ult'); s('charge', e.x); fx.flash(e.x, 3, e.z, CASTC[e.unit], 50, 0.9); }
        break;
      case 'nova':
        fx.flat('shock', e.x, 0.35, e.z, e.r * 1.15, 0xffe08a, 0.6, { alpha: 1.6 }); fx.flat('light', e.x, 0.3, e.z, e.r, 0xffd070, 0.7); fx.pillar(e.x, e.z, 1.2, 8, 0xffe08a, 0.7);
        for (let i = 0; i < 34; i++) { const a = i / 34 * 6.28; fx.p(e.x, 1, e.z, Math.cos(a) * 11, rand(0, 2), Math.sin(a) * 11, 0xffe8a0, 0.55, 0.55, { drag: 2, bright: 1.8 }); }
        fx.flash(e.x, 3, e.z, 0xffd888, 90); s('holy', e.x);
        break;
      case 'dawnfall':
        fx.flat('rune', e.x, 0.3, e.z, e.r, 0xffd870, 1.4, { alpha: 1.6 });
        fx.pillar(e.x, e.z, e.r * 0.85, 40, 0xffc860, 1.5, 0.55); fx.pillar(e.x, e.z, e.r * 0.4, 44, 0xffe9b0, 1.2, 0.7);
        this.later(0.35, () => { fx.flat('shock', e.x, 0.4, e.z, e.r * 2, 0xffe6a0, 0.8, { alpha: 1.8 }); fx.burst(e.x, 0.6, e.z, 60, [0xffe08a, 0xffffff], { speed: 11, up: 6, size: 0.55, life: 1, grav: 8, bright: 2, spread: 2 }); fx.flat('crack', e.x, 0.18, e.z, e.r * 0.9, 0xffd060, 4); fx.flash(e.x, 5, e.z, 0xffd080, 90, 0.6); fx.shake = 0.6; });
        s('holy', e.x); s('boom', e.x);
        break;
      case 'comet': fx.comet(e.x, e.z, e.delay); s('fire', e.x); break;
      case 'cometHit': this.boom(e.x, e.z, e.r, 0xff8a3a); break;
      case 'eruption':
        this.boom(e.x, e.z, e.r, 0xff6a1a);
        for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28, r = e.r * (i % 2 ? 0.55 : 0.85); this.later(i % 2 * 0.09, () => fx.spike(e.x + Math.cos(a) * r, e.z + Math.sin(a) * r, i % 2 ? 1.1 : 0.8, 2.2)); }
        break;
      case 'spike': fx.spike(e.x, e.z, 0.7 + e.i * 0.09); fx.burst(e.x, 0.3, e.z, 7, 0x8a7462, { shape: 3, speed: 4, up: 5, size: 0.35, life: 0.7, grav: 16, solid: 1, spin: 8 }); fx.ringDust(e.x, e.z, 0.9, 4, 0xa8937a); fx.shake = Math.max(fx.shake, 0.15); s('slam', e.x); break;
      case 'frenzy': fx.flat('shock', e.x, 0.35, e.z, e.r * 1.1, 0xff3a1a, 0.8, { alpha: 1.8 }); fx.flat('rune', e.x, 0.3, e.z, e.r * 0.6, 0xff4a2a, 1.4); fx.pillar(e.x, e.z, 1.6, 12, 0xff4a2a, 1, 1.3); fx.shake = Math.max(fx.shake, 0.3); fx.flash(e.x, 3, e.z, 0xff4a2a, 130, 0.7); s('roar', e.x); break;
      case 'hawk': { const p = sim.projectiles[sim.projectiles.length - 1]; if (p?.kind === 'hawk') fx.hawk(p); s('hawk', e.x); break; }
      case 'bolt': fx.lightning([{ x: e.x + rand(-1.5, 1.5), y: 10, z: e.z - 1 }, { x: e.x, y: 0.2, z: e.z }], 0x9ab8ff, 0.22, 0.3); fx.flat('shock', e.x, 0.3, e.z, 2.2, 0x9ac8ff, 0.4); fx.flat('crack', e.x, 0.17, e.z, 1.2, 0x7aa8ff, 1.6, { alpha: 0.7 }); fx.burst(e.x, 0.4, e.z, 9, [0xbfe0ff, 0xffffff], { shape: 1, speed: 7, up: 3, size: 0.3, life: 0.35, bright: 2 }); fx.flash(e.x, 4, e.z, 0x9ac0ff, 110, 0.2); fx.shake = Math.max(fx.shake, 0.12); s('thunder', e.x); break;
      case 'zone': {
        const z = e.zone;
        if (z.kind === 'ice') { fx.flat('frost', z.x, 0.19, z.z, z.r * 1.15, 0x7cc8ff, z.dur + 0.4); s('ice', z.x); } else if (z.kind === 'storm') { fx.flat('cloud', z.x, 9.4, z.z, z.r * 1.35, 0x8aa0d8, z.dur + 0.5); fx.flat('rune', z.x, 0.25, z.z, z.r, 0x7aa8ff, z.dur, { alpha: 0.6 }); } else if (z.kind === 'bombard') fx.flat('rune', z.x, 0.25, z.z, z.r, 0xffb04a, z.dur + 0.4, { alpha: 0.6 }); else fx.flat('crack', z.x, 0.18, z.z, z.r * 1.1, 0xff6a1a, z.dur + 1.5);
        break;
      }
      case 'fall': {
        const big = e.kind === 'fort', c = this.colors[e.team];
        const n = big ? 7 : 3;
        for (let i = 0; i < n; i++) this.later(i * 0.22, () => { const a = i * 2.3, r = big ? 2.8 : 1; const x = e.x + Math.cos(a) * r, z = e.z + Math.sin(a) * r; fx.burst(x, big ? 2 + i : 1 + i, z, 26, [0xff8a3a, 0xffc85a, 0x4a4042], { speed: 9, up: 4, size: 1.1, life: 0.9, bright: 1.6, grav: 4 }); fx.burst(x, 2, z, 12, 0x6a5f5a, { shape: 2, solid: 1, speed: 5, up: 3, size: 2.6, life: 1.8, end: 2, alpha: 0.6, drag: 1.5 }); fx.flash(x, 4, z, 0xff9a4a, 200, 0.4); fx.shake = big ? 0.9 : 0.55; s('boom', e.x); });
        fx.flat('shock', e.x, 0.5, e.z, big ? 22 : 11, c, 1.3, { alpha: 1.6 }); fx.flat('crack', e.x, 0.2, e.z, big ? 7 : 3.4, 0xff7a2a, 30);
        fx.ringDust(e.x, e.z, big ? 7 : 3.5, 40, 0x9a8a78, { end: 2.4 });
        break;
      }
    }
  }

  later(t, fn) { this.fx.add(new THREE.Object3D(), Math.max(0.001, t), null, fn); }

  boom(x, z, r, color) {
    const { fx } = this;
    fx.flat('shock', x, 0.4, z, r * 1.7, color, 0.75, { alpha: 1.8 }); fx.flat('light', x, 0.5, z, r * 1.4, color, 0.6, { alpha: 0.9 }); fx.flat('crack', x, 0.18, z, r * 0.95, 0xff6a1a, 5.5);
    fx.burst(x, 0.8, z, 80, [0xff7a2a, 0xffc85a, 0xff4a1a], { speed: 13, up: 6, size: 1.2, life: 0.8, bright: 1.8, spread: 1.2, drag: 1.6 });
    fx.burst(x, 0.5, z, 26, 0x4a3c38, { shape: 3, speed: 9, up: 10, size: 0.5, life: 1.4, grav: 20, solid: 1, spin: 9 }); fx.burst(x, 1, z, 18, 0x4a4244, { shape: 2, solid: 1, speed: 5, up: 4, size: 2.4, life: 1.6, end: 2, alpha: 0.6, drag: 1.5 });
    fx.ringDust(x, z, r * 0.7, 26, 0x9a8a78); fx.flash(x, 4, z, color, 320, 0.7); fx.shake = 0.6; this.sound('boom', x);
  }

  impact(e) {
    const { fx } = this, y = Math.max(0.4, e.y);
    switch (e.kind) {
      case 'fire': fx.burst(e.x, y, e.z, 20, [0xff7a2a, 0xffc85a, 0xff3a10], { speed: 5, up: 2, size: 0.9, life: 0.45, bright: 1.7 }); fx.flat('shock', e.x, Math.max(0.25, y - 0.8), e.z, e.r * 1.2, 0xff8a3a, 0.4); fx.flash(e.x, 2, e.z, 0xff8a3a, 40, 0.3); this.sound('burn', e.x); break;
      case 'hammer': fx.burst(e.x, y, e.z, 12, [0x7cc4ff, 0xffffff], { shape: 1, speed: 7, size: 0.35, life: 0.35, bright: 2 }); fx.flat('shock', e.x, Math.max(0.25, y - 0.8), e.z, 2, 0x8ac8ff, 0.35); this.sound('thud', e.x); break;
      case 'spear': fx.burst(e.x, 0.6, e.z, 14, 0xa8937a, { shape: 3, speed: 5, up: 5, size: 0.35, life: 0.7, grav: 15, solid: 1, spin: 8 }); fx.flat('shock', e.x, 0.25, e.z, e.r * 1.3, 0xdfe8ff, 0.4); fx.ringDust(e.x, e.z, e.r * 0.8, 9, 0xa8937a); fx.shake = Math.max(fx.shake, 0.1); this.sound('slam', e.x); break;
      case 'frost': fx.burst(e.x, y, e.z, 10, [0xbfeaff, 0x7cc8ff], { shape: 3, speed: 4, up: 1, size: 0.35, life: 0.45, grav: 8, bright: 1.4, spin: 6 }); break;
      case 'spark': fx.burst(e.x, y, e.z, 10, [0x9ad8ff, 0xffffff], { shape: 1, speed: 6, size: 0.3, life: 0.3, bright: 2 }); break;
      case 'holy': fx.burst(e.x, y, e.z, 7, 0xffe28a, { shape: 4, speed: 3, size: 0.4, life: 0.4, bright: 1.6 }); break;
      case 'shell': fx.burst(e.x, y, e.z, 14, [0xff9a4a, 0xffd08a], { speed: 5, up: 2, size: 0.6, life: 0.4, bright: 1.5 }); fx.flat('shock', e.x, Math.max(0.25, y - 0.8), e.z, 1.6 + (e.r || 0), 0xffa85a, 0.35); this.sound('slam', e.x); break;
      case 'hex': fx.burst(e.x, y, e.z, 9, [0x7dff9a, 0xd0ffd8], { speed: 3, up: 1.5, size: 0.4, life: 0.45, bright: 1.3 }); break;
      case 'orb': fx.burst(e.x, y, e.z, 9, [0xffd08a, 0xffffff], { speed: 5, size: 0.5, life: 0.3, bright: 1.7 }); if (e.r) fx.flat('shock', e.x, 0.3, e.z, e.r * 1.2, 0xffd08a, 0.35); break;
      default: fx.burst(e.x, y, e.z, 3, 0xffe8c0, { shape: 1, speed: 4, size: 0.18, life: 0.22, bright: 1.4 }); this.sound('hit', e.x);
    }
  }

  death(e) {
    const v = this.units.get(e.id);
    if (!v) return;
    const dx = e.x - e.fromX, dz = e.z - e.fromZ, l = Math.hypot(dx, dz) || 1, blast = e.kind === 'blast' || e.kind === 'slam' || e.kind === 'hawk';
    const T = this.crowd.type(e.unit).model, big = T.scale > 1.3 || T.kind !== 'biped', f = e.kind === 'fade' ? 0 : (blast ? rand(4, 7) : rand(1.2, 2.6)) * (big ? 0.6 : 1);
    this.corpses.push({
      type: e.unit, team: e.team, x: e.x, y: v.y ?? e.y, z: e.z, yaw: f && T.kind === 'biped' ? Math.atan2(-dx, -dz) : v.yaw, vx: dx / l * f, vz: dz / l * f, vy: f ? (blast ? rand(6, 9) : rand(1, 2.4)) * (big ? 0.7 : 1) : 0,
      tum: blast && T.kind === 'biped' ? -Math.PI * 2 / 0.9 * 0 - rand(0, 1) : 0, rot: 0, floor: 0, t: 0, seed: v.seed, side: e.id & 1 ? 1 : -1, big,
    });
    if (this.corpses.length > 90) this.corpses.shift();
    this.fx.burst(e.x, e.y + 1, e.z, e.hero ? 40 : 6, this.colors[e.team], { speed: e.hero ? 8 : 3, up: 2, size: 0.4, life: e.hero ? 1.1 : 0.5, bright: 1.5 });
    if (e.hero) { this.fx.flat('shock', e.x, 0.4, e.z, 6, this.colors[e.team], 0.9, { alpha: 1.6 }); this.fx.pillar(e.x, e.z, 1.2, 16, this.colors[e.team], 1.4, 1.3); this.sound('herodeath', e.x); } else this.sound('die', e.x);
  }

  dispose() {
    this.fx.clear();
    this.terrain.dispose();
    // The whole scene is rebuilt for the next match.
    for (const o of [...this.scene.children]) if (!o.userData.keep) this.scene.remove(o);
  }
}

const P2 = new THREE.Vector3();
const REST = { mv: 0, phase: 0, run: 0, busy: 0, atk: -1, atkN: 0, cast: -1, ult: false, spin: 0, stun: 0, air: 0, dead: 0, flinch: 0, side: 1, cheer: 0, gest: 0 };
const WHITE = new THREE.Color(0xffffff), RED = new THREE.Color(0xff3a2a), GOLD = new THREE.Color(0xffd86a);
const FRIEND = new THREE.Color(0x4fd06a), HURT = new THREE.Color(0xf0c040), FOE = new THREE.Color(0xe8503c);
const HP = (f, mine) => (mine ? (f < 0.4 ? HURT : FRIEND) : FOE);
const CASTC = { aldric: 0xffd870, ysolde: 0x8fdcff, wren: 0x9ae8c0, gorrak: 0xff5a2a, zulmak: 0x8ab0ff, morga: 0xff8a2a, brannoc: 0xffb04a, maelis: 0xffe28a, vexa: 0xff5a7a, throk: 0xffa04a };
const SUMMONC = { skeleton: 0x7dff9a, direwolf: 0xffa04a, turret: 0x8ac8ff };
