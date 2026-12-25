// Starts the game, owns the camera and the clock, and connects input,
// simulation, pictures and sound.
import * as THREE from 'three';
import { EffectComposer } from '../vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from '../vendor/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from '../vendor/jsm/postprocessing/OutputPass.js';
import { Sim, cellPos } from './sim.js';
import { AI } from './ai.js';
import { View } from './render/view.js';
import { Crowd } from './render/crowd.js';
import { Sound } from './audio.js';
import { UI } from './ui.js';
import { UNITS, FACTIONS, MAP, RULES, TICK, DIFFICULTY } from './data.js';
import { DOCTRINES, SPECS, PATHS } from './tech.js';

const EDGE = MAP.halfLen - 4; // how far the camera may look
const G = MAP.grid, SPEEDS = [1, 2, 3], QUALITY = ['Low', 'Medium', 'High'];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));

class Game {
  constructor() {
    this.canvas = document.getElementById('view');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance', alpha: true });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, 1, 1, 260);
    this.sound = new Sound();
    this.ui = new UI(this);
    this.cam = { x: 0, z: 0, d: 34, tx: 0, tz: 0, td: 34 };
    this.speed = 1; this.paused = false; this.placing = null; this.follow = false; this.mode = 'menu'; this.acc = 0; this.slow = 0;
    this.portraits = this.makePortraits();
    this.lightUp();
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.26, 0.5, 1);
    // A safety net: the glow would spread one invalid pixel over the whole screen.
    this.composer.addPass(new ShaderPass({
      uniforms: { tDiffuse: { value: null } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; bvec3 bad = isnan(c); bvec3 inf = isinf(c); if (any(bad) || any(inf)) c = vec3(0.); gl_FragColor = vec4(clamp(c, 0., 8.), 1.); }',
    }));
    this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    this.quality = 2; this.autoQuality = true; this.slowFrames = 0;
    this.input();
    this.resize(); addEventListener('resize', () => this.resize());
    this.attract();
    this.ui.menu(this.portraits, (army, level) => this.start(army, level));
    this.last = performance.now();
    this.renderer.setAnimationLoop((t) => this.loop(t));
  }

  lightUp() {
    const s = this.scene, keep = (o) => { o.userData.keep = true; s.add(o); return o; };
    s.background = new THREE.Color(0xc9a58c); s.fog = new THREE.Fog(0xc9a58c, 58, 150);
    keep(new THREE.HemisphereLight(0xbcd0ff, 0x7a5a48, 1.35));
    const sun = (this.sun = keep(new THREE.DirectionalLight(0xffdcae, 3.3)));
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    const c = sun.shadow.camera; c.near = 1; c.far = 120;
    keep(sun.target);
  }

  /** Photographs each model once, for the cards. */
  makePortraits() {
    const r = this.renderer, size = 192, out = {}, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x6a4a40, 1.9)); const k = new THREE.DirectionalLight(0xffe2b8, 3.4); k.position.set(-3, 5, 6); scene.add(k); const b = new THREE.DirectionalLight(0x8ab4ff, 2); b.position.set(4, 3, -5); scene.add(b);
    const crowd = new Crowd(scene), m = new THREE.Matrix4();
    r.setPixelRatio(1); r.setSize(size, size, false); r.setClearColor(0, 0);
    const rest = { t: 0.6, seed: 2, mv: 0, phase: 0.8, run: 0, busy: 0, atk: -1, atkN: 0, cast: -1, spin: 0, stun: 0, air: 0, dead: 0, flinch: 0, side: 1, cheer: 0, gest: 0 };
    for (const [id, u] of Object.entries(UNITS)) {
      crowd.begin();
      const T = crowd.type(id).model;
      m.makeRotationY(T.kind === 'machine' || T.kind === 'flyer' ? 0.75 : 0.45);
      crowd.draw(id, m, rest, new THREE.Color(FACTIONS[u.faction || (id === 'turret' ? 'dawn' : 'ember')].color), [0, 0, 0, 0]); crowd.end();
      let [y, d] = { biped: T.scale > 1.35 && !u.hero ? [1.65, 5.2] : [1.72, 3.9], mounted: [1.75 * T.scale, 7.4 * T.scale], flyer: [0.35, 8 * Math.min(1, T.scale + 0.1)], machine: [0.75, 6.8] }[T.kind];
      if (id === 'sapper') { y = 1.75; d = 5.6; }
      cam.position.set(0, y + d * 0.1, d); cam.lookAt(0, y, 0);
      r.render(scene, cam); out[id] = this.canvas.toDataURL('image/png');
    }
    r.setClearColor(0, 1);
    return out;
  }

  // ------------------------------------------------------------ matches

  open(factions, incomeMul, team) {
    this.view?.dispose();
    this.sim = new Sim({ factions, incomeMul, seed: (Date.now() % 1e9) | 1 });
    this.view = new View(this.scene, factions, team);
    this.view.sound = (n, x) => { if (this.mode === 'play') this.sound.play(n, x); };
    this.view.text = (x, y, z, t, cls) => this.floatText(x, y, z, t, cls);
    this.view.fx.density = [0.4, 0.7, 1][this.quality];
    this.acc = 0; this.slow = 0; this.placing = null; this.ended = false; this.paused = false; this.ui.closePanel();
  }

  /** The battle that plays behind the menu. */
  attract() {
    this.mode = 'menu'; this.ui.hide();
    this.open(['dawn', 'ember'], [3.2, 3.2], -1);
    this.ais = [new AI(this.sim, 0, 'hard', 5), new AI(this.sim, 1, 'hard', 9)];
    this.sim.teams.forEach((T) => { T.gold = 5200; T.tier = 3; T.doctrine = Object.keys(DOCTRINES[T.faction])[Math.random() * 3 | 0]; });
    for (let i = 0; i < 60 / TICK; i++) { this.ais.forEach((a) => a.step(TICK * 8)); this.sim.step(); if (i % 5 === 0) this.sim.events.length = 0; }
    this.sim.events.length = 0;
    Object.assign(this.cam, { x: 0, z: 0, d: 27, tx: 0, tz: 0, td: 27 });
  }

  start(army, level) {
    this.sound.start(); this.sound.play('horn');
    const foe = army === 'dawn' ? 'ember' : 'dawn';
    this.open([army, foe], [1, DIFFICULTY[level].income], 0);
    this.ais = [new AI(this.sim, 1, level, (Date.now() % 1e6) + 1)];
    this.mode = 'play'; this.follow = false;
    const x = -MAP.fortX - 9;
    Object.assign(this.cam, { x: x + 16, z: 0, d: 58, tx: x, tz: 3, td: 45 });
    this.ui.begin(this.sim, DIFFICULTY[level].name); this.setSpeed(1);
    document.getElementById('pause').textContent = 'Pause';
    this.ui.banner('Build your camp', `First wave in ${Math.round(this.sim.nextWave)} seconds`);
  }

  // ------------------------------------------------------------ commands from the interface

  pick(type) {
    if (!this.playing()) return;
    if (type) {
      const why = this.sim.blocked(0, type);
      if (why) { this.ui.hint(why, 1.8, true); return; }
      if (this.placing === type) type = null;
    }
    this.placing = type; this.select(null); this.view.ghost = null; this.view.terrain.tiles[0].visible = !!type;
    this.canvas.classList.toggle('placing', !!type);
    if (type) { this.sound.play('click'); this.follow = false; const c = cellPos(0, 2.5, 4).x; if (Math.abs(this.cam.tx - c) > 13) { this.cam.tx = c + 6; this.cam.tz = 3; this.cam.td = Math.max(this.cam.td, 42); } this.hover(this.pointer); }
  }

  playing() { return this.mode === 'play' && this.sim.winner < 0; }
  upgrade(kind) {
    if (!this.playing()) return;
    if (kind === 'tier' && this.sim.teams[0].tier === 1) { this.ui.openDoctrines(); return; }
    const why = this.sim.upgradeBlocked(0, kind);
    if (why) { this.ui.hint(why, 1.8, true); return; }
    this.sim.upgrade(0, kind);
    if (kind === 'tier') this.ui.banner(`Tier ${this.sim.teams[0].tier}`, 'New units, a third hero, and your doctrine grows stronger');
  }

  takeDoctrine(id) {
    if (!this.playing() || !this.sim.upgrade(0, 'tier', id)) return;
    const d = DOCTRINES[this.sim.teams[0].faction][id];
    this.ui.closePanel(); this.ui.banner(d.name, `Tier 2 reached. ${UNITS[d.unit].name} unlocked`);
  }

  specialise(type, i) {
    if (!this.playing() || !this.sim.specialise(0, type, i)) return;
    this.ui.closePanel(); this.ui.hint(`${UNITS[type].name}: ${SPECS[type][i].name} learned`, 2.4);
  }

  takePath(slotId, i) {
    const s = this.sim.teams[0].slots.find((q) => q.id === slotId);
    if (!this.playing() || !this.sim.choosePath(0, slotId, i)) return;
    this.ui.closePanel(); this.ui.hint(`${UNITS[s.type].name} takes the path of the ${PATHS[s.type][i].name}`, 2.6);
  }

  select(slot) { this.picked = slot; if (this.view) this.view.selected = slot?.id ?? null; this.ui.selected(slot); }
  sellSelected() { if (this.picked && this.playing()) { const s = this.picked; this.select(null); this.sim.sell(0, s.id); } }
  togglePause() { if (!this.playing()) return; this.paused = !this.paused; document.getElementById('pause').textContent = this.paused ? 'Resume' : 'Pause'; this.ui.hint(this.paused ? 'Paused. You can still build.' : '', this.paused ? 0 : 0.01); }
  setSpeed(s) { this.speed = s; document.getElementById('speed').textContent = `${s}×`; }
  cycleSpeed(d = 0) { const i = SPEEDS.indexOf(this.speed); this.setSpeed(SPEEDS[d ? clamp(i + d, 0, 2) : (i + 1) % 3]); }
  cycleQuality() { this.autoQuality = false; this.setQuality((this.quality + 1) % 3); }
  lookAt(x) { this.follow = false; this.cam.tx = clamp(x, -EDGE, EDGE); this.cam.tz = 0; }
  viewWidth() { return this.cam.d * 0.65 * this.camera.aspect; }

  setQuality(q) {
    this.quality = q; document.getElementById('gfx').textContent = QUALITY[q];
    this.view.fx.density = [0.4, 0.7, 1][q]; this.sun.castShadow = q > 0; this.resize();
  }

  // ------------------------------------------------------------ mouse, touch and keys

  ground(e) {
    const r = this.canvas.getBoundingClientRect(), v = new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
    this.ray ||= new THREE.Raycaster(); this.ray.setFromCamera(v, this.camera);
    const { origin: o, direction: d } = this.ray.ray, k = -(o.y - 0.25) / d.y;
    return { x: o.x + d.x * k, z: o.z + d.z * k };
  }

  cellAt(e) {
    const p = this.ground(e), col = Math.floor((p.x + G.backX) / G.cell), row = Math.round(p.z / G.cell + (G.rows - 1) / 2);
    return col >= 0 && col < G.cols && row >= 0 && row < G.rows ? { col, row, ...cellPos(0, col, row) } : null;
  }

  hover(e) {
    if (!e || !this.playing()) return;
    const type = this.placing || this.moving?.type;
    const c = type && this.cellAt(e);
    this.view.ghost = c ? { type, team: 0, x: c.x, z: c.z, ok: this.moving ? true : !this.sim.slotAt(0, c.col, c.row) && !this.sim.blocked(0, type) } : null;
    const tiles = this.view.terrain.tiles[0], col = (this.tileColor ||= new THREE.Color());
    tiles.visible = !!type;
    if (type) { for (let i = 0; i < G.cols * G.rows; i++) { const cc = i % G.cols, r = Math.floor(i / G.cols), used = this.sim.slotAt(0, cc, r); tiles.setColorAt(i, col.set(used ? 0x3a1a10 : 0x57c06a).multiplyScalar(c && c.col === cc && c.row === r ? 1.9 : 0.75)); } tiles.instanceColor.needsUpdate = true; }
  }

  input() {
    const c = this.canvas, pts = new Map(); let start = null, pinch = 0;
    c.addEventListener('pointerdown', (e) => {
      this.sound.start(); c.setPointerCapture(e.pointerId); pts.set(e.pointerId, e); this.pointer = e;
      if (e.button === 2) { this.pick(null); this.select(null); return; }
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); start = null; this.moving = null; return; }
      const cell = this.playing() ? this.cellAt(e) : null, slot = cell && !this.placing ? this.sim.slotAt(0, cell.col, cell.row) : null;
      start = { x: e.clientX, y: e.clientY, cx: this.cam.tx, cz: this.cam.tz, moved: false, slot };
      this.hover(e);
    });
    c.addEventListener('pointermove', (e) => {
      this.pointer = e;
      if (pts.has(e.pointerId)) pts.set(e.pointerId, e);
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); this.zoom(pinch / Math.max(20, d)); pinch = d; return; }
      if (start && pts.size && this.mode === 'play') {
        if (!start.moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 7) { start.moved = true; if (start.slot) this.moving = start.slot; else { this.follow = false; c.classList.add('dragging'); } }
        if (start.moved && !start.slot) { const k = this.cam.d * 0.65 / c.clientHeight; this.cam.tx = clamp(start.cx - (e.clientX - start.x) * k, -EDGE, EDGE); this.cam.tz = clamp(start.cz - (e.clientY - start.y) * k * 1.3, -10, 12); this.cam.x = this.cam.tx; this.cam.z = this.cam.tz; }
      }
      this.hover(e);
    });
    const up = (e) => {
      pts.delete(e.pointerId); c.classList.remove('dragging');
      if (!start || e.type === 'pointercancel') { start = null; this.moving = null; return; }
      const s = start, cell = this.playing() ? this.cellAt(e) : null; start = null;
      if (this.moving) { const m = this.moving; this.moving = null; if (cell && this.sim.move(0, m.id, cell.col, cell.row)) this.sound.play('place'); this.view.ghost = null; this.view.terrain.tiles[0].visible = false; this.select(null); return; }
      if (s.moved || !this.playing()) return;
      if (this.placing) {
        if (!cell) return;
        const type = this.placing;
        if (this.sim.place(0, type, cell.col, cell.row)) { if (this.sim.blocked(0, type)) this.pick(null); } else this.ui.hint(this.sim.slotAt(0, cell.col, cell.row) ? 'That tile is taken' : this.sim.blocked(0, type), 1.5, true);
        this.hover(e); return;
      }
      this.select(s.slot && s.slot !== this.picked ? s.slot : null);
    };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('wheel', (e) => { e.preventDefault(); if (this.mode === 'play') this.zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0016)); }, { passive: false });
    this.held = {};
    addEventListener('keydown', (e) => { if (e.key.startsWith('Arrow')) { this.held[e.key] = 1; e.preventDefault(); } });
    addEventListener('keyup', (e) => { delete this.held[e.key]; }); addEventListener('blur', () => { this.held = {}; });
    document.addEventListener('visibilitychange', () => { this.last = performance.now(); });
  }

  zoom(k) { this.cam.td = clamp(this.cam.td * k, 13, 62); }

  // ------------------------------------------------------------ the frame

  resize() {
    const w = innerWidth, h = innerHeight, q = this.quality ?? 2, dpr = Math.min(devicePixelRatio || 1, [0.85, 1.25, 2][q]);
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(dpr); this.composer.setSize(w, h); this.bloom.setSize(w * dpr / 2, h * dpr / 2);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  loop(now) {
    const real = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    this.watchSpeed(real);
    this.advance(real);
  }

  /** Steps down the graphics once if this computer cannot keep up. */
  watchSpeed(dt) {
    if (!this.autoQuality || document.hidden) return;
    this.slowFrames = clamp(this.slowFrames + (dt > 1 / 32 ? dt : -dt * 1.5), 0, 4);
    if (this.slowFrames > 3 && this.quality > 0) { this.slowFrames = 0; this.setQuality(this.quality - 1); }
  }

  advance(real) {
    const { sim, view } = this;
    let rate = this.paused || this.ui.panelOpen ? 0 : this.speed;
    if (sim.winner >= 0) { this.slow += real; rate = this.slow < 3.2 ? 0.45 : 1; }
    const dt = real * rate;
    this.acc += dt;
    let n = 0;
    while (this.acc >= TICK && n++ < 8) {
      this.acc -= TICK;
      this.ais.forEach((a) => a.step(TICK)); sim.step();
      if (this.mode === 'play') this.announce(sim.events);
      view.tick(sim);
    }
    if (n >= 8) this.acc = 0;
    if (sim.events.length) view.tick(sim); // purchases made while paused
    this.moveCamera(real);
    view.frame(sim, real, clamp(this.acc / TICK, 0, 1), dt);
    const P = view.fx.pMat.uniforms.uScale; P.value = this.renderer.domElement.height / (2 * Math.tan(this.camera.fov * Math.PI / 360));
    if (this.mode === 'play') {
      if ((this.uiT = (this.uiT || 0) - real) <= 0) { this.ui.update(0.1); this.uiT = 0.1; }
      if (sim.winner >= 0 && this.slow > 4.2 && !this.ended) { this.ended = true; this.ui.finish(sim.winner === 0); }
    } else if (sim.winner >= 0 && this.slow > 5) this.attract();
    this.moveTexts(real);
    if (this.quality > 0) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }

  announce(events) {
    for (const e of events) {
      if (e.type === 'fall' && e.kind !== 'fort') {
        const name = e.kind === 'tower' ? 'watchtower' : 'bastion', S = this.sim.teams[0].stats;
        this.ui.banner(e.team ? `Enemy ${name} destroyed` : `Your ${name} has fallen`, e.team ? `You take ${RULES.towerBounty} gold` : `Holding out has earned you ${Math.round(S.absorbed)} gold so far`);
      } else if (e.type === 'wrath') this.ui.banner(e.team ? 'The enemy fortress strikes back' : 'Your fortress strikes back', e.team ? '' : 'Attackers around it are thrown off');
      else if (e.type === 'awake') this.ui.banner('The shrine awakens', 'Whoever holds it now burns the enemy fortress');
      else if (e.type === 'level' && e.team === 0 && e.lvl === 2) this.ui.hint(`${UNITS[e.unit].name} is ready to choose a path`, 4);
      else if (e.type === 'win') { this.pick(null); this.select(null); this.sound.play(e.team === 0 ? 'win' : 'lose'); this.cam.tx = e.team === 0 ? MAP.fortX : -MAP.fortX; this.cam.tz = 2; this.cam.td = 36; this.follow = false; this.placing = null; } else if (e.type === 'mid') this.ui.hint(e.team === 0 ? 'You hold the shrine: +2 gold per second' : 'The enemy holds the shrine', 2.6);
      else if (e.type === 'upgrade' && e.team === 1 && e.kind === 'tier') this.ui.banner(`Enemy reaches Tier ${e.level}`, e.doctrine ? `They follow the ${DOCTRINES[this.sim.teams[1].faction][e.doctrine].name}` : '');
      else if (e.type === 'wave' && e.wave % 5 === 0) this.ui.banner(`Wave ${e.wave}`);
    }
  }

  frontLine() {
    // The point where the two armies meet, not the middle of all units.
    let a = -1e9, b = 1e9;
    for (const u of this.sim.units) if (!u.def.fly) { if (u.team === 0) a = Math.max(a, u.x); else b = Math.min(b, u.x); }
    if (a < -1e8 && b > 1e8) return 0;
    return clamp(a < -1e8 ? b : b > 1e8 ? a : (a + b) / 2, -MAP.fortX - 4, MAP.fortX + 4);
  }

  moveCamera(dt) {
    const c = this.cam, h = this.held;
    if (this.mode === 'menu') { c.tx = this.frontLine() - 7; c.td = 25 + Math.sin(this.view.time * 0.13) * 4; } else if (this.follow) { c.tx = this.frontLine(); c.tz = 0; }
    const pan = dt * c.d * 0.8;
    if (h.ArrowLeft || h.ArrowRight || h.ArrowUp || h.ArrowDown) { this.follow = false; c.tx = clamp(c.tx + ((h.ArrowRight || 0) - (h.ArrowLeft || 0)) * pan, -EDGE, EDGE); c.tz = clamp(c.tz + ((h.ArrowDown || 0) - (h.ArrowUp || 0)) * pan, -10, 12); }
    c.x = damp(c.x, c.tx, this.mode === 'menu' ? 0.8 : 7, dt); c.z = damp(c.z, c.tz, 7, dt); c.d = damp(c.d, c.td, 6, dt);
    const portrait = this.camera.aspect < 1 ? 1.5 : 1, d = c.d * portrait, pitch = 0.62 + clamp((c.d - 13) / 49, 0, 1) * 0.36, yaw = this.mode === 'menu' ? Math.sin(this.view.time * 0.07) * 0.22 : 0;
    const s = this.view.fx.shake ** 2 * 1.3 * (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1), j = () => (Math.random() - 0.5) * s;
    this.camera.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * d + j(), Math.sin(pitch) * d + 1 + j(), c.z + Math.cos(yaw) * Math.cos(pitch) * d + j());
    this.camera.lookAt(c.x + j() * 0.4, 1, c.z);
    this.scene.fog.near = d + 26; this.scene.fog.far = d + 125;
    this.sound.listenX = c.x;
    const w = Math.max(26, Math.min(62, this.viewWidth() * 0.85)), q = this.sun.shadow.camera;
    if (Math.abs(q.right - w) > 3) { q.left = -w; q.right = w; q.top = w * 0.75; q.bottom = -w * 0.75; q.updateProjectionMatrix(); }
    // Move the light in whole steps, so shadow edges do not crawl.
    const sx = Math.round(c.x / 2) * 2; this.sun.position.set(sx - 24, 36, 20); this.sun.target.position.set(sx, 0, -2);
  }

  // ------------------------------------------------------------ floating words

  floatText(x, y, z, text, cls) {
    if (this.mode !== 'play') return;
    const e = document.createElement('span'); e.textContent = text; e.className = cls; document.getElementById('texts').append(e);
    (this.texts ||= []).push({ e, p: new THREE.Vector3(x, y, z), t: 0 });
  }

  moveTexts(dt) {
    const v = new THREE.Vector3();
    this.texts = (this.texts || []).filter((q) => {
      q.t += dt; q.p.y += dt * 1.1;
      if (q.t > 1.7 || this.mode !== 'play') { q.e.remove(); return false; }
      v.copy(q.p).project(this.camera);
      q.e.style.transform = `translate(${(v.x + 1) / 2 * innerWidth}px, ${(1 - v.y) / 2 * innerHeight}px) translate(-50%, -100%) scale(${Math.min(1, q.t * 7)})`; q.e.style.opacity = Math.min(1, (1.7 - q.t) * 2.5);
      return true;
    });
  }
}

try { window.game = new Game(); } catch (err) {
  console.error(err);
  document.getElementById('play').textContent = 'Could not start 3D graphics';
  document.getElementById('levelText').textContent = 'This browser has WebGL switched off or unavailable. Turn on hardware acceleration, or try Chrome, Edge, Firefox or Safari on another device.';
}
