// The battle itself. No rendering and no browser APIs in here, so the same code
// runs in the game, in the tests and in the balance tool.
import { UNITS, FACTIONS, BUILDINGS, RULES, MAP, DAMAGE, TICK } from './data.js';
import { DOCTRINES, SPECS, PATHS, SPEC_COST, PATH_LEVELS, MUL } from './tech.js';

const G = MAP.grid;
const HASH = 4;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const dirOf = (team) => (team === 0 ? 1 : -1);

/** World position of a formation tile. Column 0 is the back, the last column the front. */
export function cellPos(team, col, row) {
  const x = -G.backX + (col + 0.5) * G.cell;
  const z = (row - (G.rows - 1) / 2) * G.cell;
  return { x: team === 0 ? x : -x, z };
}

const ADD = ['armor', 'range', 'splash', 'chain', 'healN', 'leech', 'block', 'thorns', 'pierce', 'regen', 'big', 'fortB', 'airB', 'heroB', 'lightB', 'bleed', 'burn', 'slow', 'toss', 'stunC', 'frenzy', 'guard', 'count', 'skHaste', 'auraArmor', 'auraDmg', 'auraHeal', 'fireZone', 'arc', 'lust', 'healP', 'spin', 'ultR'];

/** Folds a list of modifier sets into one. Keys in MUL multiply, the rest add. */
export function combine(list) {
  const m = {};
  for (const k of MUL) m[k] = 1;
  for (const k of ADD) m[k] = 0;
  for (const o of list) if (o) for (const [k, v] of Object.entries(o)) {
    if (!(k in m)) throw new Error(`Unknown modifier ${k}`);
    if (MUL.has(k)) m[k] *= v; else m[k] += v;
  }
  return m;
}

export class Sim {
  constructor({ factions = ['dawn', 'ember'], incomeMul = [1, 1], seed = 1 } = {}) {
    this.seed = seed >>> 0 || 1;
    this.time = 0;
    this.wave = 0;
    this.nextWave = RULES.firstWave;
    this.nextId = 1;
    this.units = [];
    this.projectiles = [];
    this.zones = [];
    this.pending = [];
    this.graves = []; // who fell where, for those who can bring them back
    this.tickN = 0;
    this.events = [];
    this.winner = -1;
    this.mid = { owner: -1, prog: 0 };
    this.teams = [0, 1].map((t) => ({
      team: t, faction: factions[t], gold: RULES.startGold, incomeMul: incomeMul[t],
      tier: 1, mines: 0, weapons: 0, armor: 0, doctrine: null, specs: {}, mods: {}, slots: [], nextSlot: 1,
      stats: { damage: {}, kills: 0, lost: 0, earned: 0, absorbed: 0 },
    }));
    this.structs = [];
    for (const t of [0, 1]) {
      this.structs.push(this.makeStruct('tower', t, MAP.towerX), this.makeStruct('inner', t, MAP.innerX), this.makeStruct('fort', t, MAP.fortX));
    }
    this.hash = new Map();
  }

  rand() {
    let t = (this.seed = (this.seed + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  emit(type, data) { this.events.push({ type, ...data }); }

  makeStruct(kind, team, x) {
    const def = BUILDINGS[kind];
    return {
      id: this.nextId++, b: true, kind, type: kind, def, team, x: -dirOf(team) * x, z: 0, y: 0,
      hp: def.hp, maxHp: def.hp, r: def.radius, cdT: 0, target: null, dead: false, owed: 0, wrath: 0,
    };
  }

  struct(team, kind) { return this.structs.find((s) => s.team === team && s.kind === kind); }

  // ------------------------------------------------------------ economy

  income(team) {
    const T = this.teams[team];
    return (RULES.baseIncome + T.mines * RULES.mineIncome + (this.mid.owner === team ? RULES.midIncome : 0)) * T.incomeMul;
  }

  heroSlots(team) { return this.teams[team].tier; }
  heroCount(team) { return this.teams[team].slots.filter((s) => UNITS[s.type].hero).length; }
  slotAt(team, col, row) { return this.teams[team].slots.find((s) => s.col === col && s.row === row); }

  /** Units this army can ever field: the common ones, plus the one its doctrine unlocks. */
  roster(team) {
    const T = this.teams[team], d = T.doctrine && DOCTRINES[T.faction][T.doctrine];
    return d ? [...FACTIONS[T.faction].units, d.unit] : FACTIONS[T.faction].units;
  }

  cost(team, type) { return Math.round(UNITS[type].cost * this.modsOf(team, type).cost / 5) * 5; }

  /** Why a unit cannot be bought right now, or '' when it can. */
  blocked(team, type) {
    const T = this.teams[team], u = UNITS[type];
    if (!u || u.faction !== T.faction) return 'Not in your army';
    if (u.doctrine && u.doctrine !== T.doctrine) return `Needs the ${DOCTRINES[T.faction][u.doctrine].name}`;
    if (u.hero) {
      if (T.slots.some((s) => s.type === type)) return 'Already in your army';
      if (this.heroCount(team) >= this.heroSlots(team)) return `Another hero needs Tier ${T.tier + 1}`;
    } else if (u.tier > T.tier) return `Needs Tier ${u.tier}`;
    if (T.slots.length >= G.cols * G.rows) return 'Your camp is full';
    if (T.gold < this.cost(team, type)) return 'Not enough gold';
    return '';
  }

  place(team, type, col, row) {
    if (this.blocked(team, type) || this.winner >= 0) return null;
    if (!(col >= 0 && col < G.cols && row >= 0 && row < G.rows) || this.slotAt(team, col, row)) return null;
    const T = this.teams[team];
    const paid = this.cost(team, type);
    T.gold -= paid;
    const slot = { id: T.nextSlot++, type, col, row, paid, fresh: true };
    if (UNITS[type].hero) slot.hero = { type, lvl: 1, xp: 0, path: -1, skillCd: 2, ultCd: 8, unit: null };
    T.slots.push(slot);
    this.emit('place', { team, slot, ...cellPos(team, col, row) });
    return slot;
  }

  move(team, id, col, row) {
    const s = this.teams[team].slots.find((q) => q.id === id);
    if (!s || !(col >= 0 && col < G.cols && row >= 0 && row < G.rows)) return false;
    const other = this.slotAt(team, col, row);
    if (other) { other.col = s.col; other.row = s.row; }
    s.col = col; s.row = row;
    return true;
  }

  sellValue(slot) { return Math.round(slot.paid * (slot.fresh ? 1 : RULES.sellBack)); }

  sell(team, id) {
    const T = this.teams[team], i = T.slots.findIndex((q) => q.id === id);
    if (i < 0) return 0;
    const [s] = T.slots.splice(i, 1);
    const v = this.sellValue(s);
    T.gold += v;
    this.emit('sell', { team, slot: s, gold: v, ...cellPos(team, s.col, s.row) });
    return v;
  }

  /** Cost of the next step of an upgrade, or null when it is maxed. */
  upgradeCost(team, kind) {
    const T = this.teams[team];
    if (kind === 'tier') return RULES.tierCosts[T.tier - 1] ?? null;
    if (kind === 'mine') return RULES.mineCosts[T.mines] ?? null;
    return RULES.upgradeCosts[T[kind]] ?? null;
  }

  upgradeBlocked(team, kind) {
    const T = this.teams[team], c = this.upgradeCost(team, kind);
    if (c === null) return 'Fully upgraded';
    if ((kind === 'weapons' || kind === 'armor') && T[kind] >= T.tier) return `Next level needs Tier ${T.tier + 1}`;
    if (T.gold < c) return 'Not enough gold';
    return '';
  }

  /** Going to Tier 2 also takes a doctrine, and there is no changing it later. */
  upgrade(team, kind, doctrine = null) {
    if (this.upgradeBlocked(team, kind) || this.winner >= 0) return false;
    const T = this.teams[team];
    if (kind === 'tier' && T.tier === 1) {
      if (!DOCTRINES[T.faction][doctrine]) return false;
      T.doctrine = doctrine;
    }
    T.gold -= this.upgradeCost(team, kind);
    if (kind === 'mine') T.mines++; else T[kind]++;
    if (kind === 'tier') this.refresh(team);
    this.emit('upgrade', { team, kind, level: kind === 'mine' ? T.mines : T[kind], doctrine });
    return true;
  }

  specCost(type) { return SPEC_COST[UNITS[type].tier]; }

  specBlocked(team, type) {
    const T = this.teams[team], u = UNITS[type];
    if (T.specs[type] !== undefined) return 'Already chosen';
    if (u.doctrine && u.doctrine !== T.doctrine) return `Needs the ${DOCTRINES[T.faction][u.doctrine].name}`;
    if (u.tier > T.tier) return `Needs Tier ${u.tier}`;
    if (T.gold < this.specCost(type)) return 'Not enough gold';
    return '';
  }

  /** Takes one of a unit's two rival upgrades, for good. */
  specialise(team, type, idx) {
    if (!SPECS[type]?.[idx] || this.specBlocked(team, type) || this.winner >= 0) return false;
    const T = this.teams[team];
    T.gold -= this.specCost(type);
    T.specs[type] = idx;
    this.refresh(team);
    this.emit('upgrade', { team, kind: 'spec', unit: type, idx });
    return true;
  }

  pathWaiting(slot) { return !!slot.hero && slot.hero.path < 0 && slot.hero.lvl >= PATH_LEVELS[0]; }

  /** Free, and for good. Stages the hero has already levelled past start working at once. */
  choosePath(team, slotId, idx) {
    const s = this.teams[team].slots.find((q) => q.id === slotId);
    if (!s || !this.pathWaiting(s) || !PATHS[s.type][idx]) return false;
    s.hero.path = idx;
    this.refresh(team);
    this.emit('path', { team, unit: s.type, idx, id: s.hero.unit?.id });
    return true;
  }

  // ------------------------------------------------------------ modifiers

  buildMods(team, type, hero) {
    const T = this.teams[team], u = UNITS[type], list = [u.base, SPECS[type]?.[T.specs[type]]?.mods];
    const d = T.doctrine && DOCTRINES[T.faction][T.doctrine];
    if (d) {
      const add = (o) => {
        if (!o) return;
        // Heroes who do not fight with magic only take the part that helps their skills.
        if (d.heroSkills && u.hero && u.atk !== 'magic') { const { dmg, rate, ...rest } = o; o = rest; }
        list.push(o);
      };
      if (d.who(u)) { add(d.mods); if (T.tier > 2) add(d.mods3); }
      if (u.fly) { add(d.fly); if (T.tier > 2) add(d.fly3); }
    }
    if (hero && hero.path >= 0) PATHS[type][hero.path].stages.forEach((q, i) => { if (hero.lvl >= PATH_LEVELS[i]) list.push(q.mods); });
    return combine(list);
  }

  modsOf(team, type) { return (this.teams[team].mods[type] ||= this.buildMods(team, type, null)); }

  maxHpOf(u) { return u.def.hp * u.m.hp * u.pow * (u.hero ? 1 + 0.11 * (u.hero.lvl - 1) : 1); }

  equip(u) {
    u.m = u.hero ? this.buildMods(u.team, u.type, u.hero) : this.modsOf(u.team, u.type);
    u.rng = u.def.range + u.m.range;
    const max = this.maxHpOf(u);
    if (max !== u.maxHp) { u.hp = Math.min(max, u.hp + Math.max(0, max - u.maxHp)); u.maxHp = max; }
  }

  /** A choice was made: everyone already on the field feels it too. */
  refresh(team) {
    this.teams[team].mods = {};
    for (const u of this.units) if (u.team === team && !u.dead) this.equip(u);
  }

  // ------------------------------------------------------------ waves

  spawnWave() {
    this.wave++;
    // Neither side always moves first.
    for (const T of this.wave & 1 ? this.teams : [...this.teams].reverse()) {
      for (const s of T.slots) {
        if (s.hero && s.hero.unit) continue; // still fighting
        const p = cellPos(T.team, s.col, s.row);
        const x = p.x + dirOf(T.team) * G.spawnShift;
        this.spawnUnit(s.type, T.team, x, p.z, s.hero);
        this.emit('spawn', { team: T.team, kind: s.type, x, z: p.z, fromX: p.x });
        s.fresh = false;
      }
    }
    this.emit('wave', { wave: this.wave });
  }

  /** `pow` scales health and damage, `owner` gets the credit for what a summoned creature does. */
  spawnUnit(type, team, x, z, hero = null, { pow = 1, owner = null } = {}) {
    const def = UNITS[type];
    const u = {
      id: this.nextId++, type, def, team, x, z, y: def.fly ? 4.2 : 0, r: def.radius, pow, owner,
      hp: 1, maxHp: 1, m: null, rng: def.range, yaw: dirOf(team) * Math.PI / 2, vx: 0, vz: 0,
      cdT: this.rand() * 0.4, atkT: -1, atkDur: 0, atkHit: 0, atkN: 0, fired: true,
      target: null, thinkT: this.rand() * 0.25, age: 0, life: hero ? Infinity : def.life || RULES.lifespan, dead: false,
      stunT: 0, slowT: 0, hasteT: 0, shieldT: 0, shield: 0, dotT: 0, dotDps: 0, dotSrc: null, dotKind: '',
      auraT: 0, aArm: 0, aDmg: 0, aHeal: 0,
      tossT: 0, tossDur: 0, kx: 0, kz: 0, spinT: 0, healT: 1, buffT: 3, sumT: 1.5, charged: !!def.charge, runT: 0,
      hero, cast: null,
    };
    this.equip(u);
    u.hp = u.maxHp;
    if (u.m.guard) { u.shield = u.maxHp * u.m.guard; u.shieldT = 1e6; }
    if (hero) hero.unit = u;
    this.units.push(u);
    return u;
  }

  summon(u, type, n, pow = 1) {
    const dir = dirOf(u.team);
    for (let i = 0; i < n; i++) {
      const x = clamp(u.x + dir * 1.8, -MAP.halfLen, MAP.halfLen), z = clamp(u.z + (i - (n - 1) / 2) * 1.6, -MAP.halfWid, MAP.halfWid);
      const c = this.spawnUnit(type, u.team, x, z, null, { pow, owner: u.type });
      this.emit('summon', { id: c.id, unit: type, team: u.team, x, z });
    }
  }

  // ------------------------------------------------------------ queries

  rehash() {
    this.hash.clear();
    for (const u of this.units) {
      const k = ((u.x + 200) / HASH | 0) * 1000 + ((u.z + 200) / HASH | 0);
      const a = this.hash.get(k);
      if (a) a.push(u); else this.hash.set(k, [u]);
    }
  }

  /** Calls fn(unit, distance) for living units near a point. */
  near(x, z, r, fn) {
    const x0 = (x - r + 200) / HASH | 0, x1 = (x + r + 200) / HASH | 0;
    const z0 = (z - r + 200) / HASH | 0, z1 = (z + r + 200) / HASH | 0;
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const a = this.hash.get(i * 1000 + j);
      if (!a) continue;
      for (const u of a) {
        if (u.dead) continue;
        const d = Math.hypot(u.x - x, u.z - z);
        if (d <= r) fn(u, d);
      }
    }
  }

  enemies(team, x, z, r, { air = true, structs = true } = {}) {
    const out = [];
    this.near(x, z, r + 1, (u, d) => {
      if (u.team !== team && d - u.r <= r && (air || !u.def.fly)) out.push(u);
    });
    if (structs) for (const s of this.structs) {
      if (s.team !== team && !s.dead && Math.hypot(s.x - x, s.z - z) - s.r <= r) out.push(s);
    }
    return out;
  }

  allies(team, x, z, r) {
    const out = [];
    this.near(x, z, r, (u) => { if (u.team === team) out.push(u); });
    return out;
  }

  gap(a, b) { return Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r; }

  canHit(def, t) { return !(t.def.fly && !def.hitAir); }

  /** The enemy unit with the most friends around it: where a big spell should land. */
  crowd(team, x, z, range, r) {
    let best = null, bestN = 0;
    for (const e of this.enemies(team, x, z, range)) {
      let n = e.b ? 1.5 : 0;
      this.near(e.x, e.z, r, (u) => { if (u.team !== team) n += u.hero ? 2.5 : 1; });
      if (n > bestN) { bestN = n; best = e; }
    }
    return { at: best, n: bestN };
  }

  // ------------------------------------------------------------ damage

  damageOf(src) {
    let d = src.def.dmg;
    if (!src.b) d *= (1 + RULES.weaponStep * this.teams[src.team].weapons) * src.m.dmg * src.pow;
    if (src.hero) d *= 1 + 0.09 * (src.hero.lvl - 1);
    return d;
  }

  hurt(src, t, amount, atk, { ranged = false, kind = 'hit', quiet = false } = {}) {
    if (t.dead || amount <= 0 || this.winner >= 0) return 0;
    let d = amount * DAMAGE[atk][t.def.armorType];
    const T = this.teams[t.team];
    const armor = t.def.armor + (t.b ? 0 : RULES.armorStep * T.armor + t.m.armor + t.aArm);
    d /= 1 + 0.06 * Math.max(0, armor);
    if (src && !src.b && !quiet) {
      const m = src.m;
      d *= 1 + src.aDmg + (t.b ? m.fortB : (t.def.big ? m.big : 0) + (t.def.fly ? m.airB : 0) + (t.hero ? m.heroB : 0) + (t.def.armorType === 'light' ? m.lightB : 0));
    }
    if (t.b) d *= 1 + 0.1 * Math.max(0, this.wave - 20) + 0.2 * Math.max(0, this.wave - 42); // long games crack open
    if (ranged && !t.b) d *= 1 - t.m.block;
    if (t.shield > 0) {
      const a = Math.min(t.shield, d);
      t.shield -= a; d -= a;
    }
    if (t.b) this.absorb(t, Math.min(d, t.hp));
    t.hp -= d;
    if (src) {
      const S = this.teams[src.team].stats.damage;
      const key = src.owner || src.type;
      S[key] = (S[key] || 0) + Math.min(d, d + Math.min(0, t.hp));
      if (!src.b && !src.dead) {
        const leech = src.m.leech + (src.leechT > 0 ? 0.25 : 0);
        if (leech) src.hp = Math.min(src.maxHp, src.hp + d * leech);
      }
    }
    if (!quiet) this.emit('hit', { id: t.id, x: t.x, y: t.y, z: t.z, b: !!t.b, dmg: d, atk, kind, fromX: src ? src.x : t.x, fromZ: src ? src.z : t.z });
    if (!t.b && t.m.thorns && src && !src.b && !src.dead && !ranged && !quiet && (kind === 'melee' || kind === 'slam')) this.hurt(t, src, d * t.m.thorns, 'normal', { quiet: true, kind: 'thorns' });
    if (t.dead) return d;
    if (t.hp <= 0) this.kill(t, src, kind);
    else if (t.kind === 'fort' && t.b && t.wrath < RULES.wrathAt.length && t.hp < t.maxHp * RULES.wrathAt[t.wrath]) { t.wrath++; this.wrath(t); }
    return d;
  }

  /** The side being hit is paid for it, which is what lets a losing side come back. */
  absorb(s, d) {
    const T = this.teams[s.team], g = d * RULES.siegeGold;
    T.gold += g; T.stats.absorbed += g; s.owed += g;
    if (s.owed >= 15) { this.emit('absorb', { team: s.team, kind: s.kind, x: s.x, z: s.z, gold: Math.round(s.owed) }); s.owed = 0; }
  }

  /** The fortress lashes out and clears the ground in front of it. */
  wrath(s) {
    this.emit('wrath', { team: s.team, x: s.x, z: s.z, r: RULES.wrathRange });
    this.pending.push({ t: 0.5, fn: () => {
      if (s.dead) return;
      for (const e of this.enemies(s.team, s.x, s.z, RULES.wrathRange, { structs: false })) {
        this.hurt(s, e, RULES.wrathDamage * (e.hero ? 0.5 : 1), 'normal', { ranged: true, kind: 'blast' });
        this.toss(e, 1.2, (e.x - s.x) * 0.5, (e.z - s.z) * 0.4);
      }
    } });
  }

  /** What a plain attack leaves behind besides damage. */
  afterHit(u, e) {
    if (u.b || e.b || e.dead) return;
    const m = u.m, w = this.teams[u.team].weapons;
    if (m.bleed) this.dot(e, u, m.bleed + 2 * w, 4, 'bleed');
    if (m.burn) this.dot(e, u, m.burn + 2 * w, 4, 'burn');
    if (m.slow) e.slowT = Math.max(e.slowT, e.hero ? m.slow * 0.6 : m.slow);
    if (m.stunC && this.rand() < m.stunC) this.stun(e, 1);
  }

  kill(t, src, kind) {
    t.dead = true; t.hp = 0;
    if (t.b) {
      this.emit('fall', { kind: t.kind, team: t.team, x: t.x, z: t.z, id: t.id });
      if (t.kind === 'fort') {
        this.winner = 1 - t.team;
        this.emit('win', { team: this.winner });
      } else this.teams[1 - t.team].gold += RULES.towerBounty;
      return;
    }
    this.teams[t.team].stats.lost++;
    this.teams[1 - t.team].stats.kills++;
    if (t.hero) t.hero.unit = null;
    else if (!t.def.summoned && !t.revived && kind !== 'fade') {
      this.graves.push({ type: t.type, team: t.team, x: t.x, z: t.z, t: this.time });
      const T = this.teams[t.team], doc = T.doctrine && DOCTRINES[T.faction][T.doctrine];
      if (doc?.raise && this.rand() < (T.tier > 2 ? doc.raise3 : doc.raise)) {
        this.pending.push({ t: 0.9, fn: () => {
          const c = this.spawnUnit('skeleton', t.team, t.x, t.z);
          this.emit('summon', { id: c.id, unit: 'skeleton', team: t.team, x: t.x, z: t.z });
        } });
      }
    }
    this.emit('death', { id: t.id, unit: t.type, team: t.team, hero: !!t.hero, x: t.x, y: t.y, z: t.z, kind, fromX: src ? src.x : t.x, fromZ: src ? src.z : t.z });
    // Heroes nearby share the experience.
    const heroes = this.units.filter((u) => u.hero && !u.dead && u.team !== t.team && Math.abs(u.x - t.x) < 16);
    const xp = (t.hero ? 260 : t.def.cost * 0.32) / Math.max(1, heroes.length);
    for (const h of heroes) this.gainXp(h, xp);
  }

  gainXp(u, xp) {
    const h = u.hero;
    if (h.lvl >= RULES.maxHeroLevel) return;
    h.xp += xp;
    while (h.lvl < RULES.maxHeroLevel && h.xp >= RULES.xpFor(h.lvl)) {
      h.xp -= RULES.xpFor(h.lvl);
      h.lvl++;
      this.equip(u);
      u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.2);
      this.emit('level', { id: u.id, unit: u.type, team: u.team, lvl: h.lvl, x: u.x, z: u.z });
    }
    if (h.lvl >= RULES.maxHeroLevel) h.xp = 0;
  }

  heal(t, amount) {
    if (t.dead) return;
    t.hp = Math.min(t.maxHp, t.hp + amount);
    this.emit('heal', { id: t.id, x: t.x, y: t.y, z: t.z, amount });
  }

  toss(t, dur, kx = 0, kz = 0) {
    if (t.b || t.def.fly || t.dead) return;
    const k = t.hero ? 0.5 : 1;
    if (t.tossT > 0) return;
    t.tossT = t.tossDur = dur * k;
    t.kx = kx * k; t.kz = kz * k;
    t.stunT = Math.max(t.stunT, dur * k + 0.25 * k);
    t.atkT = -1; t.fired = true;
  }

  stun(t, dur) {
    if (t.b || t.dead) return;
    t.stunT = Math.max(t.stunT, t.hero ? dur * 0.6 : dur);
    t.atkT = -1; t.fired = true;
  }

  dot(t, src, dps, dur, kind) {
    if (t.b || t.dead) return;
    t.dotDps = Math.max(dps, t.dotT > 0 ? t.dotDps : 0);
    t.dotT = dur; t.dotSrc = src; t.dotKind = kind;
  }

  splash(src, x, z, r, amount, atk, opts = {}) {
    const hit = this.enemies(src.team, x, z, r, { air: opts.air ?? true });
    for (const e of hit) this.hurt(src, e, amount, atk, opts);
    return hit;
  }

  shoot(src, t, dmg, atk, proj, speed, extra = {}) {
    const y = src.b ? (src.kind === 'fort' ? 8.5 : src.kind === 'inner' ? 7.6 : 6.2) : src.def.fly ? src.y + 0.4 : 1.3;
    this.projectiles.push({
      id: this.nextId++, src, team: src.team, target: t, x: src.x, z: src.z, y, sx: src.x, sy: y, sz: src.z,
      tx: t.x, tz: t.z, ty: t.def.fly ? t.y : 1, dmg, atk, kind: proj, speed, t: 0,
      dur: Math.max(0.08, Math.hypot(t.x - src.x, t.z - src.z) / speed), splash: 0, ...extra,
    });
    this.emit('shoot', { kind: proj, x: src.x, z: src.z, y });
  }

  // ------------------------------------------------------------ main step

  step() {
    const dt = TICK;
    this.time += dt;
    if (this.winner >= 0) { this.coast(dt); return; }

    for (const T of this.teams) {
      const g = this.income(T.team) * dt;
      T.gold += g; T.stats.earned += g;
    }
    this.nextWave -= dt;
    if (this.nextWave <= 0) { this.nextWave += RULES.waveEvery; this.spawnWave(); }

    this.rehash();
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      if ((p.t -= dt) <= 0) { this.pending.splice(i, 1); p.fn(); }
    }
    if (this.tickN++ % 10 === 0) {
      this.stepAuras();
      this.graves = this.graves.filter((g) => this.time - g.t < 15);
    }
    this.odd = !this.odd;
    const order = this.odd ? this.units : [...this.units].reverse();
    for (const u of order) if (!u.dead) this.stepUnit(u, dt);
    for (const s of this.structs) if (!s.dead) this.stepStruct(s, dt);
    this.stepProjectiles(dt);
    this.stepZones(dt);
    this.separate();
    this.stepMid(dt);
    this.units = this.units.filter((u) => !u.dead);
  }

  coast(dt) {
    for (const u of this.units) { u.vx = u.vz = 0; u.atkT = -1; u.cast = null; u.spinT = 0; u.tossT = Math.max(0, u.tossT - dt); }
    this.projectiles.length = 0; this.zones.length = 0; this.pending.length = 0;
  }

  stepMid(dt) {
    const n = [0, 0];
    for (const u of this.units) if (!u.dead && Math.abs(u.x) < MAP.midR) n[u.team]++;
    const m = this.mid, late = this.wave - RULES.shrineWave;
    if (late >= 0 && !this.awake) { this.awake = true; this.emit('awake', {}); }
    if (late >= 0 && m.owner >= 0) {
      const f = this.struct(1 - m.owner, 'fort');
      f.hp -= (12 + 6 * late) * dt;
      if (f.hp <= 0) { this.kill(f, null, 'hit'); return; }
    }
    const push = n[0] && !n[1] ? 1 : n[1] && !n[0] ? -1 : 0;
    if (!push) return;
    m.prog = clamp(m.prog + push * dt * 0.4, -1, 1);
    const owner = m.prog >= 1 ? 0 : m.prog <= -1 ? 1 : m.owner;
    if (owner !== m.owner) { m.owner = owner; this.emit('mid', { team: owner }); }
  }

  /** Twice a second. The strongest aura counts; auras do not add up. */
  stepAuras() {
    for (const u of this.units) { u.aArm = u.aDmg = u.aHeal = 0; }
    for (const u of this.units) {
      const m = u.m;
      if (u.dead || !(m.auraArmor || m.auraDmg || m.auraHeal)) continue;
      this.near(u.x, u.z, u.hero ? 8 : 6, (a) => {
        if (a.team !== u.team) return;
        a.aArm = Math.max(a.aArm, m.auraArmor); a.aDmg = Math.max(a.aDmg, m.auraDmg); a.aHeal = Math.max(a.aHeal, m.auraHeal);
      });
    }
  }

  haste(u) {
    let h = 1;
    if (u.hasteT > 0) h *= u.hastePow || 1.35;
    if (u.slowT > 0) h *= 0.55;
    return h;
  }

  stepUnit(u, dt) {
    const d = u.def;
    u.age += dt;
    if (u.age > u.life) { this.kill(u, null, 'fade'); this.teams[1 - u.team].stats.kills--; return; }
    for (const k of ['stunT', 'slowT', 'hasteT', 'shieldT', 'leechT']) if (u[k] > 0) u[k] -= dt;
    if (u.shieldT <= 0) u.shield = 0;
    if (u.dotT > 0) {
      u.dotT -= dt;
      this.hurt(u.dotSrc, u, u.dotDps * dt, 'normal', { kind: u.dotKind, quiet: true });
      if (u.dead) return;
    }
    if (u.m.regen || u.aHeal) u.hp = Math.min(u.maxHp, u.hp + (u.m.regen * u.maxHp + u.aHeal) * dt);
    if (u.hero) { u.hero.skillCd -= dt; u.hero.ultCd -= dt; }
    if (u.tossT > 0) {
      u.tossT -= dt;
      u.x = clamp(u.x + u.kx * dt, -MAP.halfLen, MAP.halfLen);
      u.z = clamp(u.z + u.kz * dt, -MAP.halfWid, MAP.halfWid);
    }
    u.vx = u.vz = 0;
    if (u.stunT > 0) { u.runT = 0; return; }
    const haste = this.haste(u);
    const swing = haste * (u.hp < u.maxHp / 2 ? 1 + u.m.frenzy : 1);
    u.cdT -= dt * swing;

    if (u.cast) { this.stepCast(u, dt); return; }
    if (u.spinT > 0) this.stepSpin(u, dt);

    // Finish a swing that has started.
    if (u.atkT >= 0) {
      u.atkT += dt * swing;
      if (!u.fired && u.atkT >= u.atkHit) { u.fired = true; this.strike(u); }
      if (u.atkT >= u.atkDur) u.atkT = -1;
      if (u.target && !u.target.dead) this.face(u, u.target, dt);
      u.runT = 0;
      return;
    }

    u.thinkT -= dt;
    if (u.thinkT <= 0 || (u.target && (u.target.dead))) {
      u.thinkT = 0.25;
      u.target = this.acquire(u);
      if (u.hero && this.tryCast(u)) return;
    }
    if (d.heal) this.stepHealer(u, dt);
    if (u.m.lust) this.stepBloodlust(u, dt);
    if (d.summon && (u.sumT -= dt) <= 0 && u.target) {
      u.sumT = d.summonCd; u.gestT = this.time;
      this.summon(u, d.summon, 1 + u.m.count, 1 + 0.12 * this.teams[u.team].weapons);
    }

    const t = u.target;
    let tx, tz, speed = d.speed * u.m.speed * haste;
    if (t) {
      const g = this.gap(u, t);
      if (g <= u.rng && u.spinT <= 0) {
        this.face(u, t, dt);
        if (u.cdT <= 0) this.beginAttack(u);
        return;
      }
      if (u.spinT > 0 && g < 0.6) return;
      tx = t.x; tz = t.z;
      if (d.charge && u.charged) speed *= 1.45;
    } else {
      tx = u.x + dirOf(u.team) * 10;
      const fx = dirOf(u.team) * MAP.fortX;
      if (Math.abs(fx - u.x) < 14) { tx = fx; tz = 0; } else tz = u.z * 0.97;
    }
    if (!d.speed) return;
    const dx = tx - u.x, dz = tz - u.z, l = Math.hypot(dx, dz) || 1;
    let mx = dx / l, mz = dz / l;
    // Step around friends who are busy fighting in front of us.
    if (!d.fly) {
      let side = 0;
      this.near(u.x + mx * (u.r + 0.8), u.z + mz * (u.r + 0.8), u.r + 0.9, (o) => {
        if (o === u || o.team !== u.team || o.def.fly || (o.vx || o.vz)) return;
        const c = mx * (o.z - u.z) - mz * (o.x - u.x);
        side += c > 0 || (c === 0 && u.id & 1) ? -1 : 1;
      });
      if (side) {
        const s = Math.sign(side) * 0.95;
        const ax = mx - mz * s, az = mz + mx * s, al = Math.hypot(ax, az);
        mx = ax / al; mz = az / al;
      }
    }
    u.vx = mx * speed; u.vz = mz * speed;
    u.runT += dt;
    u.x = clamp(u.x + u.vx * dt, -MAP.halfLen, MAP.halfLen);
    u.z = clamp(u.z + u.vz * dt, -MAP.halfWid, MAP.halfWid);
    this.turn(u, Math.atan2(u.vx, u.vz), dt);
  }

  face(u, t, dt) { this.turn(u, Math.atan2(t.x - u.x, t.z - u.z), dt); }

  turn(u, want, dt) {
    let a = want - u.yaw;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    u.yaw += clamp(a, -11 * dt, 11 * dt);
  }

  acquire(u) {
    const d = u.def, sight = Math.max(u.rng + 2, 10);
    let best = null, bestS = Infinity;
    this.near(u.x, u.z, sight, (e, dist) => {
      if (e.team === u.team || !this.canHit(d, e)) return;
      let s = dist - e.r;
      if (e === u.target) s -= 1.5;
      if (d.atk === 'siege') s += 1;
      if (s < bestS) { bestS = s; best = e; }
    });
    for (const e of this.structs) {
      if (e.team === u.team || e.dead) continue;
      let s = this.gap(u, e);
      if (s > sight) continue;
      s += d.atk === 'siege' && d.range > 5 ? -5 : 2.5;
      if (s < bestS) { bestS = s; best = e; }
    }
    return best;
  }

  beginAttack(u) {
    const cd = u.def.cd / u.m.rate;
    u.cdT = cd * (0.95 + this.rand() * 0.1);
    u.atkDur = Math.min(0.9, cd * 0.8);
    u.atkHit = u.atkDur * 0.42;
    u.atkT = 0; u.fired = false; u.atkN++;
    this.emit('swing', { id: u.id, kind: u.type });
  }

  strike(u) {
    const t = u.target, d = u.def;
    if (!t || t.dead) return;
    let dmg = this.damageOf(u);
    if (d.chain) { this.chain(u, t, dmg, d.chain + u.m.chain, 5, 'chain'); return; }
    if (d.proj) {
      this.shoot(u, t, dmg, d.atk, d.proj, d.projSpeed, { splash: (d.splash || 0) + u.m.splash, unit: u.type, basic: true });
      return;
    }
    if (this.gap(u, t) > u.rng + 1.2) return;
    if (d.suicide) {
      const r = d.splash + u.m.splash;
      this.emit('explode', { x: u.x, z: u.z, r });
      for (const e of this.splash(u, u.x, u.z, r, dmg, d.atk, { air: false, kind: 'blast' })) this.afterHit(u, e);
      this.kill(u, null, 'blast');
      return;
    }
    if (d.charge && u.charged) {
      u.charged = false;
      dmg *= d.charge;
      this.emit('charge', { x: t.x, z: t.z });
      if (u.m.toss) this.toss(t, u.m.toss, (t.x - u.x) * 1.5, (t.z - u.z) * 1.5);
    }
    const r = (d.splash || 0) + u.m.splash;
    if (r) {
      const k = dirOf(u.team);
      this.emit(d.splash ? 'slam' : 'sweep', { x: t.x, z: t.z, r });
      for (const e of this.splash(u, t.x, t.z, r, dmg, d.atk, { air: false, kind: d.splash ? 'slam' : 'melee' })) {
        this.afterHit(u, e);
        if (u.m.toss && !d.charge && e.def.radius < 0.8) this.toss(e, u.m.toss, k * 2.5, (e.z - t.z));
      }
      return;
    }
    this.hurt(u, t, dmg, d.atk, { kind: 'melee' });
    this.afterHit(u, t);
  }

  chain(u, first, dmg, jumps, reach, kind) {
    const seen = new Set(), pts = [{ x: u.x, y: u.y + 1.6, z: u.z }];
    let t = first;
    for (let i = 0; i < jumps && t; i++) {
      seen.add(t);
      pts.push({ x: t.x, y: t.b ? 3 : t.y + 0.9, z: t.z });
      const at = t;
      this.hurt(u, t, dmg, 'magic', { ranged: true, kind: 'shock' });
      dmg *= 0.82;
      t = null;
      let best = reach;
      this.near(at.x, at.z, reach, (e, dist) => {
        if (e.team !== u.team && !seen.has(e) && dist < best) { best = dist; t = e; }
      });
    }
    this.emit('chain', { pts, kind });
  }

  stepHealer(u, dt) {
    u.healT -= dt;
    if (u.healT > 0) return;
    const hurt = this.allies(u.team, u.x, u.z, u.def.healRange)
      .filter((a) => a.hp < a.maxHp * 0.95)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
    if (!hurt.length) { u.healT = 0.3; return; }
    u.healT = u.def.healCd;
    u.gestT = this.time;
    const n = 1 + u.m.healN;
    const amount = u.def.heal * (1 + 0.1 * this.teams[u.team].weapons);
    for (const a of hurt.slice(0, n)) {
      this.emit('healbeam', { x: u.x, z: u.z, tx: a.x, tz: a.z, ty: a.y });
      this.heal(a, amount);
    }
  }

  stepBloodlust(u, dt) {
    u.buffT -= dt;
    if (u.buffT > 0) return;
    const a = this.allies(u.team, u.x, u.z, 8).find((q) => q !== u && q.hasteT <= 0 && q.target && !q.def.heal);
    if (!a) { u.buffT = 0.5; return; }
    u.buffT = 6;
    a.hasteT = 8; a.hastePow = 1.35;
    this.emit('buff', { x: a.x, z: a.z, y: a.y, kind: 'haste' });
  }

  stepStruct(s, dt) {
    s.cdT -= dt;
    if (s.cdT > 0) return;
    if (!s.target || s.target.dead || this.gap(s, s.target) > s.def.range) {
      s.target = null;
      let best = s.def.range;
      this.near(s.x, s.z, s.def.range + s.r + 1, (e) => {
        const g = this.gap(s, e);
        if (e.team !== s.team && g < best) { best = g; s.target = e; }
      });
    }
    if (!s.target) { s.cdT = 0.15; return; }
    s.cdT = s.def.cd;
    this.shoot(s, s.target, this.damageOf(s), s.def.atk, s.def.proj, s.def.projSpeed, { splash: s.def.splash || 0 });
  }

  // ------------------------------------------------------------ projectiles and zones

  stepProjectiles(dt) {
    const keep = [];
    for (const p of this.projectiles) {
      p.t += dt;
      if (p.seen) { if (this.stepHawk(p, dt)) keep.push(p); continue; }
      const t = p.target;
      if (t && !t.dead) { p.tx = t.x; p.tz = t.z; p.ty = t.b ? 2.5 : t.y + 1; }
      const k = Math.min(1, p.t / p.dur);
      p.x = p.sx + (p.tx - p.sx) * k;
      p.z = p.sz + (p.tz - p.sz) * k;
      const arc = ({ spear: 0.1, javelin: 0.1, hammer: 0.08 })[p.kind] ?? 0.03;
      p.y = p.sy + (p.ty - p.sy) * k + Math.sin(k * Math.PI) * arc * p.dur * p.speed;
      if (k < 1) { keep.push(p); continue; }
      this.land(p);
    }
    this.projectiles = keep;
  }

  land(p) {
    const { src, target: t } = p, team = p.team, o = { ranged: true, kind: p.kind };
    this.emit('impact', { kind: p.kind, x: p.tx, y: p.ty, z: p.tz, r: p.splash });
    let hit;
    if (p.splash) hit = this.splash(src, p.tx, p.tz, p.splash, p.dmg, p.atk, { ...o, air: p.unit !== 'ballista' });
    else {
      hit = t && !t.dead ? [t] : [];
      if (hit.length) this.hurt(src, t, p.dmg, p.atk, o);
    }
    if (!p.basic) return;
    const m = src.m;
    for (const e of hit) this.afterHit(src, e);
    if (m.pierce) {
      const dx = p.tx - p.sx, dz = p.tz - p.sz, l = Math.hypot(dx, dz) || 1;
      const next = this.enemies(team, p.tx + dx / l * 1.8, p.tz + dz / l * 1.8, 1.4).find((e) => e !== t);
      if (next) this.hurt(src, next, p.dmg * m.pierce, p.atk, o);
    }
    if (m.fireZone) this.addZone({ kind: 'fire', src, x: p.tx, z: p.tz, r: 2.4, dps: 22, dur: 3.5 });
    if (m.arc && t) {
      const more = this.enemies(team, p.tx, p.tz, 4.5, { structs: false }).filter((e) => !hit.includes(e)).slice(0, m.arc);
      for (const e of more) {
        this.emit('chain', { pts: [{ x: p.tx, y: p.ty, z: p.tz }, { x: e.x, y: e.y + 1, z: e.z }], kind: 'chain' });
        this.hurt(src, e, p.dmg * 0.6, 'magic', { ranged: true, kind: 'shock' });
      }
    }
  }

  stepHawk(p, dt) {
    p.x += p.dir * p.speed * dt;
    for (const e of this.enemies(p.team, p.x, p.z, p.r, { air: p.kind === 'hawk' })) {
      if (p.seen.has(e)) continue;
      p.seen.add(e);
      this.hurt(p.src, e, p.dmg, p.atk, { ranged: true, kind: 'hawk' });
      this.toss(e, 0.5, p.dir * 3, (e.z - p.z) * 0.8);
    }
    return p.t < p.dur;
  }

  addZone(z) {
    const zone = { id: this.nextId++, t: 0, tick: 0, team: z.src.team, ...z };
    this.zones.push(zone);
    this.emit('zone', { zone });
    return zone;
  }

  stepZones(dt) {
    for (const z of this.zones) {
      z.t += dt; z.tick -= dt;
      if (z.tick > 0) continue;
      if (z.kind === 'storm') {
        z.tick = 0.28;
        const e = this.enemies(z.team, z.x, z.z, z.r);
        const t = e.length ? e[this.rand() * e.length | 0] : null;
        const a = this.rand() * 6.28, r = this.rand() * z.r;
        const x = t ? t.x : z.x + Math.cos(a) * r, zz = t ? t.z : z.z + Math.sin(a) * r;
        this.emit('bolt', { x, z: zz });
        for (const q of this.enemies(z.team, x, zz, 1.7)) { this.hurt(z.src, q, z.dmg, 'magic', { ranged: true, kind: 'shock' }); this.stun(q, 0.25); }
        continue;
      }
      if (z.kind === 'bombard') {
        z.tick = 0.4;
        const e = this.enemies(z.team, z.x, z.z, z.r);
        const t = e.length ? e[this.rand() * e.length | 0] : null, a = this.rand() * 6.28, r = Math.sqrt(this.rand()) * z.r;
        const x = t ? t.x : z.x + Math.cos(a) * r, zz = t ? t.z : z.z + Math.sin(a) * r;
        this.emit('shell', { x, z: zz, delay: 0.45 });
        this.pending.push({ t: 0.45, fn: () => {
          this.emit('explode', { x, z: zz, r: 2.4 });
          this.splash(z.src, x, zz, 2.4, z.dmg, 'siege', { ranged: true, kind: 'blast' });
        } });
        continue;
      }
      z.tick = 0.25;
      for (const e of this.enemies(z.team, z.x, z.z, z.r, { air: z.kind !== 'fire' })) {
        if (z.kind === 'ice' && !e.b) e.slowT = 1.2;
        this.hurt(z.src, e, z.dps * 0.25, 'magic', { ranged: true, kind: z.kind });
      }
    }
    this.zones = this.zones.filter((z) => z.t < z.dur);
  }

  // ------------------------------------------------------------ heroes

  power(u, ult = false) { return (1 + 0.15 * (u.hero.lvl - 1)) * (1 + 0.06 * this.teams[u.team].weapons) * u.m[ult ? 'ultP' : 'sk']; }

  tryCast(u) {
    const h = u.hero, d = u.def;
    if (u.spinT > 0) return false;
    if (h.lvl >= RULES.ultLevel && h.ultCd <= 0) {
      const late = h.ultCd < -8;
      const spec = { dawnfall: [9, 5], comet: [14, 5.5], hawk: [16, 5], frenzy: [8, 6], storm: [13, 5.5], eruption: [5.5, 6], bombard: [13, 5], revive: [14, 6], harvest: [10, 5], stampede: [13, 5] }[d.ult.id];
      const c = this.crowd(u.team, u.x, u.z, spec[0], spec[1]);
      const fallen = d.ult.id === 'revive' ? this.fallen(u).length : 9;
      if (c.at && fallen >= (late ? 3 : 5) && c.n >= (late ? 2 : fallen < 9 ? 1 : 5)) return this.beginCast(u, d.ult, c.at, true);
    }
    if (h.skillCd <= 0) {
      const id = d.skill.id;
      if (id === 'nova') {
        const wounded = this.allies(u.team, u.x, u.z, 5).filter((a) => a.hp < a.maxHp * 0.7).length;
        const foes = this.enemies(u.team, u.x, u.z, 5).length;
        if (wounded + foes >= 3 && foes) return this.beginCast(u, d.skill, u, false);
      } else if (id === 'mend') {
        if (this.wounded(u).length >= (h.skillCd < -4 ? 1 : 3)) return this.beginCast(u, d.skill, u, false);
      } else if (id === 'turret' || id === 'raise' || id === 'pack') {
        if (this.enemies(u.team, u.x, u.z, 13).length) return this.beginCast(u, d.skill, u, false);
      } else {
        const spec = { icefall: [11, 3.5, 3], fan: [11, 6, 3], bladestorm: [3, 3, 2], chain: [10, 5, 3], quake: [6, 3, 2] }[id];
        const c = this.crowd(u.team, u.x, u.z, spec[0], spec[1]);
        if (c.at && c.n >= (h.skillCd < -5 ? 1 : spec[2])) return this.beginCast(u, d.skill, c.at, false);
      }
    }
    return false;
  }

  wounded(u) {
    return this.allies(u.team, u.x, u.z, 11).filter((a) => a.hp < a.maxHp * 0.85).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
  }

  fallen(u) {
    return this.graves.filter((g) => g.team === u.team && Math.hypot(g.x - u.x, g.z - u.z) < 14).sort((a, b) => UNITS[b.type].cost - UNITS[a.type].cost);
  }

  beginCast(u, skill, at, ult) {
    const h = u.hero;
    if (ult) h.ultCd = skill.cd * u.m.ultCd; else h.skillCd = skill.cd * u.m.skCd;
    u.cast = { id: skill.id, t: 0, at: ult ? 0.6 : 0.35, dur: ult ? 1.05 : 0.65, fired: false, target: at, x: at.x, z: at.z, ult };
    u.atkT = -1; u.fired = true;
    this.emit('cast', { id: u.id, unit: u.type, team: u.team, skill: skill.id, name: skill.name, ult, x: u.x, z: u.z });
    return true;
  }

  stepCast(u, dt) {
    const c = u.cast;
    c.t += dt;
    if (!c.target.dead) { c.x = c.target.x; c.z = c.target.z; }
    if (c.target !== u) this.face(u, c, dt);
    if (!c.fired && c.t >= c.at) { c.fired = true; this.castEffect(u, c); }
    if (c.t >= c.dur) u.cast = null;
  }

  castEffect(u, c) {
    const P = this.power(u, c.ult), m = u.m, team = u.team, dir = dirOf(team);
    switch (c.id) {
      case 'nova':
        this.emit('nova', { x: u.x, z: u.z, r: 5.5 });
        for (const a of this.allies(team, u.x, u.z, 5.5)) this.heal(a, 80 * P * (1 + m.healP));
        this.splash(u, u.x, u.z, 5.5, 55 * P, 'magic', { kind: 'holy' });
        break;
      case 'dawnfall':
        this.emit('dawnfall', { x: c.x, z: c.z, r: 5 });
        this.pending.push({ t: 0.35, fn: () => {
          for (const e of this.splash(u, c.x, c.z, 5, 240 * P, 'magic', { kind: 'holy' })) this.stun(e, 2);
          for (const a of this.allies(team, u.x, u.z, 8)) { a.shield = 130 * P; a.shieldT = 8; }
        } });
        break;
      case 'icefall':
        this.addZone({ kind: 'ice', src: u, x: c.x, z: c.z, r: 4.2 * m.skR, dps: 25 * P, dur: 4 });
        break;
      case 'comet':
        this.emit('comet', { x: c.x, z: c.z, r: 5.5, delay: 0.9 });
        this.pending.push({ t: 0.9, fn: () => {
          this.emit('cometHit', { x: c.x, z: c.z, r: 5.5 });
          for (const e of this.splash(u, c.x, c.z, 5.5, 290 * P, 'magic', { kind: 'blast' })) this.toss(e, 1, (e.x - c.x) * 0.9, (e.z - c.z) * 0.9);
          this.addZone({ kind: 'fire', src: u, x: c.x, z: c.z, r: 4, dps: 25 * P, dur: 3 });
        } });
        break;
      case 'fan': {
        const list = this.enemies(team, u.x, u.z, 12).sort((a, b) => this.gap(u, a) - this.gap(u, b)).slice(0, 7);
        for (const e of list) this.shoot(u, e, this.damageOf(u) * 1.25 * m.sk, 'pierce', 'arrow', 30, { unit: u.type, basic: true });
        break;
      }
      case 'hawk':
        this.emit('hawk', { x: u.x, z: c.z, dir });
        this.projectiles.push({
          id: this.nextId++, kind: 'hawk', src: u, team, x: u.x - dir * 4, z: c.z, y: 2, dir, speed: 24, t: 0, dur: 1.7, dmg: 175 * P, atk: 'pierce', r: 3.6, seen: new Set(),
        });
        break;
      case 'bladestorm':
        u.spinT = 3 + m.spin; u.spinTick = 0;
        break;
      case 'frenzy':
        this.emit('frenzy', { x: u.x, z: u.z, r: 9 });
        for (const a of this.allies(team, u.x, u.z, 9)) { a.hasteT = 8; a.hastePow = 1.6; a.leechT = 8; }
        break;
      case 'chain':
        if (!c.target.dead) this.chain(u, c.target, 105 * P, 6 + m.count, 6, 'big');
        break;
      case 'storm':
        this.addZone({ kind: 'storm', src: u, x: c.x, z: c.z, r: 5.5, dmg: 62 * P, dur: 6 });
        break;
      case 'turret':
        this.summon(u, 'turret', 1 + m.count, P);
        break;
      case 'raise':
        this.summon(u, 'skeleton', 3 + m.count, P);
        break;
      case 'pack':
        this.summon(u, 'direwolf', 2 + m.count, P);
        break;
      case 'bombard':
        this.addZone({ kind: 'bombard', src: u, x: c.x, z: c.z, r: 5, dmg: 62 * P, dur: 5 });
        break;
      case 'mend':
        u.gestT = this.time;
        for (const a of this.wounded(u).slice(0, 5)) {
          this.emit('healbeam', { x: u.x, z: u.z, tx: a.x, tz: a.z, ty: a.y });
          this.heal(a, 105 * P * (1 + m.healP));
          if (m.skHaste) { a.hasteT = Math.max(a.hasteT, m.skHaste); a.hastePow = Math.max(a.hasteT > 0 ? a.hastePow || 0 : 0, 1.3); }
        }
        break;
      case 'revive': {
        const list = this.fallen(u).slice(0, 6 + m.count);
        this.emit('revive', { x: u.x, z: u.z, r: 14 });
        this.graves = this.graves.filter((g) => !list.includes(g));
        for (const g of list) {
          const a = this.spawnUnit(g.type, team, g.x, g.z);
          a.revived = true; a.hp = a.maxHp * Math.min(1, 0.6 + 0.04 * u.hero.lvl); a.life = 75;
          this.emit('summon', { id: a.id, unit: g.type, team, x: g.x, z: g.z, holy: true });
        }
        break;
      }
      case 'harvest': {
        const r = 5.2 * (1 + m.ultR);
        const hit = this.splash(u, c.x, c.z, r, 210 * P, 'magic', { ranged: true, kind: 'hex' });
        this.emit('harvest', { x: c.x, z: c.z, r, tx: u.x, tz: u.z, pts: hit.slice(0, 14).map((e) => ({ x: e.x, z: e.z })) });
        for (const a of this.allies(team, u.x, u.z, 8)) this.heal(a, 22 * hit.length * P);
        break;
      }
      case 'stampede':
        this.emit('stampede', { x: u.x, z: c.z, dir });
        this.projectiles.push({
          id: this.nextId++, kind: 'stampede', src: u, team, x: u.x - dir * 5, z: c.z, y: 0, dir, speed: 17, t: 0, dur: 1.9, dmg: 165 * P, atk: 'normal', r: 4, seen: new Set(),
        });
        break;
      case 'quake': {
        const l = Math.hypot(c.x - u.x, c.z - u.z) || 1, dx = (c.x - u.x) / l, dz = (c.z - u.z) / l;
        const x0 = u.x, z0 = u.z, seen = new Set();
        for (let i = 1; i <= 6; i++) {
          const x = x0 + dx * i * 1.5, z = z0 + dz * i * 1.5;
          this.pending.push({ t: i * 0.06, fn: () => {
            this.emit('spike', { x, z, i });
            for (const e of this.enemies(team, x, z, 1.7, { air: false })) {
              if (seen.has(e)) continue;
              seen.add(e);
              this.hurt(u, e, 105 * P, 'normal', { kind: 'slam' });
              this.toss(e, 0.55); this.stun(e, 1.1);
            }
          } });
        }
        break;
      }
      case 'eruption': {
        const { x, z } = u;
        this.emit('eruption', { x, z, r: 6.5 });
        for (const e of this.splash(u, x, z, 6.5, 270 * P, 'siege', { air: false, kind: 'blast' })) this.toss(e, 1.1, (e.x - x) * 0.7, (e.z - z) * 0.7);
        this.addZone({ kind: 'fire', src: u, x, z, r: 5.5, dps: 28 * P, dur: 5 });
        break;
      }
    }
  }

  stepSpin(u, dt) {
    u.spinT -= dt;
    u.spinTick -= dt;
    if (u.spinTick > 0) return;
    u.spinTick = 0.3;
    this.emit('spin', { x: u.x, z: u.z });
    this.splash(u, u.x, u.z, 2.7 * u.m.skR, 46 * this.power(u), 'normal', { air: false, kind: 'melee' });
  }

  // ------------------------------------------------------------ bodies

  separate() {
    this.rehash();
    for (const u of this.units) {
      if (u.dead || u.tossT > 0) continue;
      this.near(u.x, u.z, u.r + 1.1, (o) => {
        if (o.id <= u.id || !!o.def.fly !== !!u.def.fly || o.tossT > 0) return;
        const min = (u.r + o.r) * 0.92;
        let dx = o.x - u.x, dz = o.z - u.z, d = Math.hypot(dx, dz);
        if (d >= min) return;
        if (d < 0.01) { dx = (u.id * 7 % 5) - 2.1; dz = (o.id * 3 % 5) - 1.9; d = Math.hypot(dx, dz); }
        const push = (min - d) * 0.4;
        // Someone mid-fight holds their ground; the one arriving gives way.
        const wu = (u.def.speed ? u.vx || u.vz ? 1 : 0.25 : 0.01) / (u.r * u.r), wo = (o.def.speed ? o.vx || o.vz ? 1 : 0.25 : 0.01) / (o.r * o.r), s = wu + wo;
        u.x -= dx / d * push * wu / s; u.z -= dz / d * push * wu / s;
        o.x += dx / d * push * wo / s; o.z += dz / d * push * wo / s;
      });
      if (!u.def.fly) for (const s of this.structs) {
        if (s.dead) continue;
        const dx = u.x - s.x, dz = u.z - s.z, min = s.r + u.r * 0.9, d = Math.hypot(dx, dz) || 0.01;
        if (d < min) {
          // Slide along the wall instead of stopping dead against it.
          const side = Math.abs(dz) < 0.3 ? (u.id & 1 ? 1 : -1) * 0.12 : 0;
          u.x = s.x + dx / d * min; u.z = s.z + dz / d * min + side;
        }
      }
      u.z = clamp(u.z, -MAP.halfWid, MAP.halfWid);
    }
  }
}
