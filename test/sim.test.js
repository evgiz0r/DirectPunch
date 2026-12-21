import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, cellPos } from '../src/sim.js';
import { AI } from '../src/ai.js';
import { UNITS, FACTIONS, RULES, TICK } from '../src/data.js';

const run = (sim, secs, each) => { for (let i = 0; i < secs / TICK; i++) { each?.(); sim.step(); sim.events.length = 0; } };
const rich = (o) => { const s = new Sim(o); s.teams.forEach((t) => { t.gold = 1e5; }); return s; };

test('placing costs gold, respects tiles and tiers', () => {
  const s = new Sim();
  assert.ok(s.place(0, 'footman', 5, 4));
  assert.equal(s.teams[0].gold, RULES.startGold - UNITS.footman.cost);
  assert.equal(s.place(0, 'footman', 5, 4), null, 'tile taken');
  assert.equal(s.place(0, 'footman', 6, 4), null, 'outside the camp');
  assert.equal(s.place(0, 'cleric', 4, 4), null, 'needs tier 2');
  assert.equal(s.place(0, 'grunt', 4, 4), null, 'other army');
  assert.equal(s.teams[0].gold, RULES.startGold - UNITS.footman.cost);
});

test('selling refunds in full before the first march and partly after', () => {
  const s = new Sim();
  const a = s.place(0, 'footman', 5, 4);
  assert.equal(s.sell(0, a.id), 100);
  const b = s.place(0, 'footman', 5, 4);
  run(s, RULES.firstWave + 0.1);
  assert.equal(s.sell(0, b.id), 75);
  assert.equal(s.teams[0].slots.length, 0);
});

test('the camp marches out every wave and stays in place', () => {
  const s = rich();
  s.place(0, 'footman', 5, 4); s.place(0, 'crossbow', 1, 4);
  run(s, RULES.firstWave + 0.1);
  assert.equal(s.units.length, 2);
  run(s, 5);
  assert.ok(s.units.every((u) => u.x > cellPos(0, 0, 0).x + 20));
  assert.equal(s.teams[0].slots.length, 2);
});

test('hero slots follow tiers, and a living hero is not copied', () => {
  const s = rich();
  assert.ok(s.place(0, 'aldric', 5, 4));
  assert.match(s.blocked(0, 'wren'), /Tier 2/);
  s.upgrade(0, 'tier');
  assert.ok(s.place(0, 'wren', 1, 4));
  assert.equal(s.blocked(0, 'wren'), 'Already in your army');
  run(s, RULES.firstWave + RULES.waveEvery + 1);
  assert.equal(s.units.filter((u) => u.type === 'aldric').length, 1);
});

test('a fallen hero keeps its level and returns', () => {
  const s = rich();
  const slot = s.place(0, 'aldric', 5, 4);
  run(s, RULES.firstWave + 0.1);
  s.gainXp(slot.hero.unit, 3000);
  const lvl = slot.hero.lvl;
  assert.ok(lvl > 3);
  s.kill(slot.hero.unit, null, 'hit');
  assert.equal(slot.hero.unit, null);
  run(s, RULES.waveEvery);
  assert.equal(slot.hero.unit.hero.lvl, lvl);
});

test('melee cannot hit flyers, ranged can', () => {
  const s = new Sim();
  assert.equal(s.canHit(UNITS.footman, { def: UNITS.drake }), false);
  assert.equal(s.canHit(UNITS.crossbow, { def: UNITS.drake }), true);
});

test('holding the middle pays, and level caps follow tiers', () => {
  const s = rich({ incomeMul: [1, 1] });
  const base = s.income(0);
  s.spawnUnit('footman', 0, -6, 0);
  run(s, 4);
  assert.equal(s.mid.owner, 0);
  assert.equal(s.income(0), base + RULES.midIncome);
  assert.ok(s.upgrade(0, 'weapons'));
  assert.match(s.upgradeBlocked(0, 'weapons'), /Tier 2/);
});

test('every unit and hero can fight, and every spell works', () => {
  for (const [mine, foe] of [['dawn', 'ember'], ['ember', 'dawn']]) {
    const s = rich({ factions: [mine, foe], seed: 4 });
    s.teams.forEach((T, t) => { T.tier = 3; for (const u of FACTIONS[T.faction].units) T.masteries[u] = true; for (const h of FACTIONS[T.faction].heroes) s.place(t, h, 4, FACTIONS[T.faction].heroes.indexOf(h) * 3); });
    s.teams.forEach((T) => T.slots.forEach((q) => { q.hero.lvl = 10; q.hero.ultCd = 0; }));
    const cast = new Set();
    s.nextWave = 0.01;
    for (let i = 0; i < 90 / TICK && s.winner < 0; i++) {
      if (i % 160 === 1) for (const t of [0, 1]) FACTIONS[s.teams[t].faction].units.forEach((u, k) => { for (let n = 0; n < 2; n++) s.spawnUnit(u, t, (t ? 1 : -1) * (10 + n * 2), k * 3 - 8); });
      s.step();
      for (const e of s.events) if (e.type === 'cast') cast.add(e.skill);
      s.events.length = 0;
      for (const u of s.units) assert.ok(Number.isFinite(u.x + u.z + u.hp), `${u.type} went out of bounds`);
    }
    for (const t of [0, 1]) for (const h of FACTIONS[s.teams[t].faction].heroes) for (const k of ['skill', 'ult']) assert.ok(cast.has(UNITS[h][k].id), `${h} never cast ${UNITS[h][k].name}`);
  }
});

test('a computer match ends with a winner', () => {
  const s = new Sim({ seed: 11 });
  const ais = [new AI(s, 0, 'hard', 3), new AI(s, 1, 'normal', 8)];
  for (let i = 0; i < 2700 / TICK && s.winner < 0; i++) { ais.forEach((a) => a.step(TICK)); s.step(); s.events.length = 0; }
  assert.ok(s.winner >= 0);
  assert.ok(s.time > 240, 'not over in the first minutes');
});
