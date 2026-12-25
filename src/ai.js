// The computer opponent. It plays by the same rules as a person and only uses
// the same calls the interface uses: place, upgrade, specialise and choosePath.
import { DOCTRINES, SPECS, PATHS } from './tech.js';
import { UNITS, FACTIONS, RULES, MAP, DIFFICULTY, DAMAGE } from './data.js';

const G = MAP.grid;

export class AI {
  constructor(sim, team, difficulty = 'normal', seed = 7) {
    this.sim = sim; this.team = team;
    this.d = DIFFICULTY[difficulty];
    this.seed = seed; this.t = 1; this.goal = null;
  }

  rand() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }

  step(dt) {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = this.d.think;
    const { sim, team } = this;
    if (sim.winner >= 0) return;
    for (const s of sim.teams[team].slots) if (sim.pathWaiting(s)) sim.choosePath(team, s.id, this.rand() * PATHS[s.type].length | 0);
    if (!this.goal) this.goal = this.pick();
    const g = this.goal;
    if (!g) return;
    let done = false;
    if (g.unit) {
      const why = sim.blocked(team, g.unit);
      if (why === 'Not enough gold') return;
      if (!why) {
        const c = this.findCell(UNITS[g.unit]);
        if (c) sim.place(team, g.unit, c[0], c[1]);
      }
      done = true;
    } else {
      const why = g.spec ? sim.specBlocked(team, g.spec) : sim.upgradeBlocked(team, g.up);
      if (why === 'Not enough gold') return;
      if (!why) g.spec ? sim.specialise(team, g.spec, this.pickSpec(g.spec)) : sim.upgrade(team, g.up, this.pickDoctrine());
      done = true;
    }
    if (done) this.goal = null;
  }

  pick() {
    const { sim, team } = this;
    const T = sim.teams[team], F = FACTIONS[T.faction];
    const w = sim.wave + (sim.nextWave < 8 ? 0.7 : 0);
    const army = T.slots.filter((s) => !s.hero);
    const n = army.length;
    const foe = sim.teams[1 - team];
    const losing = sim.struct(team, 'tower').dead && !sim.struct(1 - team, 'tower').dead;

    if (n < 3) return { unit: n < 2 ? F.units[0] : F.units[2] };
    const heroes = sim.heroCount(team);
    if (heroes < sim.heroSlots(team) && w >= 1 + heroes * 1.5) {
      const left = F.heroes.filter((h) => !sim.blocked(team, h) || sim.blocked(team, h) === 'Not enough gold');
      if (left.length) return { unit: left[this.rand() * left.length | 0] };
    }
    const wantMines = Math.min(RULES.mineCosts.length, Math.floor(w * (losing ? 0.4 : 0.6)));
    if (T.mines < wantMines) return { up: 'mine' };
    if (T.tier === 1 && w >= 5 && n >= 6) return { up: 'tier' };
    if (T.tier === 2 && w >= 10 && n >= 11) return { up: 'tier' };
    const r = this.rand();
    if (n >= 7 && r < 0.2) {
      const kind = T.weapons <= T.armor ? 'weapons' : 'armor';
      if (T[kind] < 3 && T[kind] < T.tier) return { up: kind };
    }
    if (n >= 7 && r > 0.82) {
      const count = {};
      for (const s of army) count[s.type] = (count[s.type] || 0) + 1;
      const best = Object.keys(count).filter((k) => T.specs[k] === undefined && count[k] >= 3).sort((a, b) => count[b] - count[a])[0];
      if (best) return { spec: best };
    }
    if (n + heroes >= G.cols * G.rows - 3) {
      // Camp is full: trade the cheapest unit for something better.
      const cheap = army.filter((s) => UNITS[s.type].tier < T.tier).sort((a, b) => UNITS[a.type].cost - UNITS[b.type].cost)[0];
      if (!cheap) return null;
      sim.sell(team, cheap.id);
    }
    return { unit: this.pickUnit(F, T, foe) };
  }

  /** Leans towards the doctrine that fits what it already has. */
  pickDoctrine() {
    const T = this.sim.teams[this.team], D = DOCTRINES[T.faction];
    const score = (d) => this.rand() * 4 + T.slots.filter((s) => d.who(UNITS[s.type])).length * 0.3;
    return Object.keys(D).map((k) => [score(D[k]), k]).sort((a, b) => b[0] - a[0])[0][1];
  }

  /** Reads the enemy camp when it is smart enough to, and otherwise guesses. */
  pickSpec(type) {
    const foe = this.sim.teams[1 - this.team].slots.map((s) => UNITS[s.type]), n = Math.max(1, foe.length);
    const share = (f) => foe.filter(f).length / n;
    const val = (m) => this.rand() * (1.6 - this.d.smart) + (m.airB ? share((u) => u.fly) * 4 - 0.5 : 0) + (m.big ? share((u) => u.big) * 4 - 0.5 : 0)
      + (m.block ? share((u) => u.range > 3) * 2 - 0.6 : 0) + (m.lightB ? share((u) => u.armorType === 'light') * 2 - 0.6 : 0) + (m.fortB ? 0.1 : 0);
    const [a, b] = SPECS[type].map((q) => val(q.mods));
    return a >= b ? 0 : 1;
  }

  /** Scores each unit against what the enemy fields, and keeps the army mixed. */
  pickUnit(F, T, foe) {
    const open = this.sim.roster(this.team).filter((id) => UNITS[id].tier <= T.tier);
    const mine = {};
    let front = 0, total = 0;
    for (const s of T.slots) {
      const u = UNITS[s.type];
      mine[s.type] = (mine[s.type] || 0) + 1;
      total += u.cost;
      if (u.range < 2 && !u.suicide) front += u.cost;
    }
    const e = { light: 0, heavy: 0, air: 0, big: 0, all: 1 };
    for (const s of foe.slots) {
      const u = UNITS[s.type];
      e.all += u.cost; e[u.armorType] += u.cost;
      if (u.fly) e.air += u.cost;
      if (u.big) e.big += u.cost;
    }
    let best = open[0], bestS = -1;
    for (const id of open) {
      const u = UNITS[id];
      let s = 0.8 + this.rand() * (1.4 - this.d.smart * 0.7) + u.tier * 0.15;
      if (this.d.smart > 0.3) {
        s += this.d.smart * ((DAMAGE[u.atk].light * e.light + DAMAGE[u.atk].heavy * e.heavy) / e.all - 1);
        s += this.d.smart * (u.hitAir ? 1.6 : -0.5) * (e.air / e.all);
      }
      if (u.doctrine) s += 0.35;
      if (u.base?.big) s += e.big / e.all * 1.6 - 0.3;
      if (u.suicide) s += (mine[id] || 0) < T.slots.length * 0.15 ? 0 : -1.5;
      else if (u.range < 2) s += front / Math.max(1, total) < 0.45 ? 0.9 : -0.3;
      if (u.heal) s += (mine[id] || 0) < T.slots.length * 0.15 ? 0.4 : -1.5;
      if (u.atk === 'siege' && !u.suicide) s += (mine[id] || 0) < T.slots.length * 0.18 ? 0.2 : -1;
      s -= (mine[id] || 0) / Math.max(4, T.slots.length) * 0.8;
      if (s > bestS) { bestS = s; best = id; }
    }
    return best;
  }

  findCell(u) {
    // Melee fills from the front, long range from the back.
    const want = u.hero ? (u.range < 2 ? 4 : 2) : u.range < 2 ? 5 : u.range > 12 ? 0 : u.fly ? 3 : 2;
    let best = null, bestS = 1e9;
    for (let c = 0; c < G.cols; c++) for (let r = 0; r < G.rows; r++) {
      if (this.sim.slotAt(this.team, c, r)) continue;
      const s = Math.abs(c - want) * 2.2 + Math.abs(r - (G.rows - 1) / 2) * 0.8 + this.rand();
      if (s < bestS) { bestS = s; best = [c, r]; }
    }
    return best;
  }
}
