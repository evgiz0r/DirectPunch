import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, cellPos } from '../src/sim.js';
import { AI } from '../src/ai.js';
import { DOCTRINES, SPECS, PATHS } from '../src/tech.js';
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
  assert.equal(s.upgrade(0, 'tier'), false, 'Tier 2 needs a doctrine');
  assert.ok(s.upgrade(0, 'tier', 'shield'));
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
  for (const [mine, foe, opt] of [['dawn', 'ember', 0], ['ember', 'dawn', 1]]) {
    const s = rich({ factions: [mine, foe], seed: 4 });
    s.teams.forEach((T, t) => {
      const F = FACTIONS[T.faction];
      T.tier = 3; T.doctrine = Object.keys(DOCTRINES[T.faction])[opt + 1];
      for (const u of F.units) T.specs[u] = opt;
      F.heroes.forEach((h, i) => T.slots.push({ id: i + 1, type: h, col: 4, row: i * 2, paid: 0, hero: { type: h, lvl: 10, xp: 0, path: opt, skillCd: 0, ultCd: 0, unit: null } }));
    });
    const cast = new Set();
    s.nextWave = 0.01;
    for (let i = 0; i < 150 / TICK && s.winner < 0; i++) {
      if (i % 160 === 1) for (const t of [0, 1]) s.roster(t).forEach((u, k) => { for (let n = 0; n < 2; n++) s.spawnUnit(u, t, (t ? 1 : -1) * (10 + n * 2), k * 2.6 - 9); });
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

test('taking damage pays, and the fortress strikes back', () => {
  const s = new Sim(), fort = s.struct(0, 'fort');
  const e = s.spawnUnit('ogre', 1, fort.x + 8, 0);
  s.rehash();
  const g = s.teams[0].gold;
  s.hurt(e, fort, 5000, 'siege');
  assert.ok(s.teams[0].gold > g + 200, 'gold for damage absorbed');
  assert.ok(s.events.some((q) => q.type === 'wrath'));
  run(s, 1);
  assert.ok(e.hp < e.maxHp * 0.7, 'wrath hurts attackers');
});

test('late in a match the shrine decides it', () => {
  const s = new Sim(); s.wave = RULES.shrineWave + 5; s.nextWave = 1e9; s.mid = { owner: 1, prog: -1 };
  run(s, 300);
  assert.equal(s.winner, 1);
});

test('a doctrine opens its unit and changes the army', () => {
  const s = rich({ factions: ['ember', 'dawn'] });
  assert.match(s.blocked(0, 'rhino'), /Beast Pens/);
  s.upgrade(0, 'tier', 'beast');
  assert.equal(s.blocked(0, 'rhino'), '');
  assert.match(s.blocked(0, 'berserker'), /Blood Pact/);
  assert.ok(s.cost(0, 'wolf') < UNITS.wolf.cost);
  assert.equal(s.cost(0, 'grunt'), UNITS.grunt.cost);
});

test('rival upgrades exclude each other and reach units already fighting', () => {
  const s = rich({ factions: ['ember', 'dawn'] }), u = s.spawnUnit('grunt', 0, 0, 0), hp = u.maxHp;
  assert.ok(s.specialise(0, 'grunt', 1));
  assert.equal(s.specialise(0, 'grunt', 0), false);
  assert.equal(Math.round(u.maxHp), Math.round(hp * 1.3));
});

test('a hero path opens at level 2 and grows by itself', () => {
  const s = rich(), slot = s.place(0, 'wren', 2, 4);
  assert.equal(s.choosePath(0, slot.id, 0), false, 'too early');
  run(s, RULES.firstWave + 0.1);
  s.gainXp(slot.hero.unit, 600);
  assert.ok(s.choosePath(0, slot.id, 0));
  assert.equal(s.choosePath(0, slot.id, 1), false, 'for good');
  assert.equal(slot.hero.unit.m.range, 2);
  s.gainXp(slot.hero.unit, 20000);
  assert.equal(slot.hero.unit.m.dmg, 1.4);
});

test('every choice in the game is well formed', () => {
  const s = new Sim();
  for (const f of ['dawn', 'ember']) {
    for (const d of Object.values(DOCTRINES[f])) assert.equal(UNITS[d.unit].faction, f);
    for (const h of FACTIONS[f].heroes) assert.deepEqual(PATHS[h].map((p) => p.stages.length), [3, 3]);
  }
  for (const [k, two] of Object.entries(SPECS)) { assert.equal(two.length, 2); assert.ok(UNITS[k]); }
  for (const k of [...Object.keys(SPECS), ...Object.keys(PATHS)]) for (const i of [0, 1]) for (const f of ['dawn', 'ember']) for (const d of Object.keys(DOCTRINES[f])) {
    Object.assign(s.teams[0], { faction: f, doctrine: d, tier: 3, specs: { [k]: i } });
    s.buildMods(0, k, PATHS[k] ? { path: i, lvl: 10 } : null); // throws on a modifier it does not know
  }
});
