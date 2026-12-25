// Plays computer against computer and prints who wins, how long it takes and
// which units do the work. `npm run balance -- 20` plays 20 games per pairing.
import { Sim } from '../src/sim.js';
import { AI } from '../src/ai.js';
import { TICK } from '../src/data.js';

const N = Number(process.argv[2]) || 12;
const all = [['dawn', 'ember'], ['ember', 'dawn'], ['dawn', 'dawn'], ['ember', 'ember']];
const pairs = process.argv[3] ? [all[process.argv[3]]] : all; // second argument: only one pairing
const off = Number(process.argv[4]) || 0; // third argument: other random seeds
const dmg = {}, count = {}, tally = {};
const won = (k, w) => { const t = (tally[k] ||= [0, 0]); t[0] += w; t[1]++; };
let comeback = 0, firsts = 0;
let peak = 0, worst = 0;
for (const f of pairs) {
  let wins = 0, none = 0; const len = [];
  for (let i = 0; i < N; i++) {
    const sim = new Sim({ factions: f, seed: (i + off) * 97 + 5 });
    const ais = [new AI(sim, 0, 'hard', (i + off) * 31 + 3), new AI(sim, 1, 'hard', (i + off) * 53 + 11)];
    let first = -1;
    while (sim.winner < 0 && sim.time < 2700) {
      const t = performance.now();
      ais.forEach((a) => a.step(TICK)); sim.step(); sim.events.length = 0;
      if (first < 0) first = sim.structs.find((s) => s.dead)?.team ?? -1;
      worst = Math.max(worst, performance.now() - t);
      peak = Math.max(peak, sim.units.length);
    }
    if (sim.winner === 0) wins++; else if (sim.winner < 0) none++;
    if (first >= 0 && sim.winner >= 0) { firsts++; if (sim.winner === first) comeback++; }
    len.push(sim.time / 60);
    for (const T of sim.teams) {
      const w = sim.winner === T.team ? 1 : 0;
      if (T.doctrine) won(`doctrine ${T.doctrine}`, w);
      for (const s of T.slots) if (s.hero) { won(`hero ${s.type}`, w); if (s.hero.path >= 0) won(`path ${s.type} ${s.hero.path}`, w); }
      for (const [k, v] of Object.entries(T.specs)) won(`spec ${k} ${v}`, w);
      for (const [k, v] of Object.entries(T.stats.damage)) dmg[k] = (dmg[k] || 0) + v;
      for (const s of T.slots) count[s.type] = (count[s.type] || 0) + 1;
    }
  }
  len.sort((a, b) => a - b);
  console.log(`${f.join(' v ')}: left wins ${wins}/${N}, unfinished ${none}, minutes min ${len[0].toFixed(1)} median ${len[N >> 1].toFixed(1)} max ${len[N - 1].toFixed(1)}`);
}
console.log(`the side that lost the first tower still won ${comeback}/${firsts}`);
for (const k of Object.keys(tally).sort()) console.log(k.padEnd(22), `${tally[k][0]}/${tally[k][1]}`);
console.log('damage per game / final count per game');
const games = N * pairs.length;
for (const k of Object.keys(dmg).sort((a, b) => dmg[b] - dmg[a])) console.log(k.padEnd(10), Math.round(dmg[k] / games), ((count[k] || 0) / games).toFixed(1));
console.log(`peak units ${peak}, slowest tick ${worst.toFixed(1)} ms`);
