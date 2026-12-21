// The interface: cards, tooltips, clock, lane map, hints and menus.
// It reads the simulation and calls back into the game; it never changes the battle itself.
import { UNITS, FACTIONS, BUILDINGS, RULES, MAP, DIFFICULTY, DAMAGE, TYPE_NAMES } from './data.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };
const fmt = (n) => Math.round(n).toLocaleString('en');
const KEYS_U = ['1', '2', '3', '4', '5', '6'], KEYS_H = ['Q', 'W', 'E'];
const ICON = {
  mine: '<path d="M8 34h32M12 34l5-14h14l5 14M20 20V9l4-4 4 4v11M20 27h8"/>', tier: '<path d="M8 40V22l8-6v-8h4v5h8V8h4v8l8 6v18zM20 40V30h8v10"/>',
  weapons: '<path d="M10 38 34 14l4-8-8 4L6 34zM10 26l12 12M38 38 14 14 10 6l8 4 20 20M38 26 26 38"/>', armor: '<path d="M24 5 8 11v13c0 10 7 16 16 20 9-4 16-10 16-20V11zM24 5v39M8 22h32"/>',
};
const UPS = {
  tier: { name: 'Next tier', key: 'T', text: (T) => (T.tier === 1 ? 'Unlocks Tier 2 units, a second hero and level 2 upgrades.' : 'Unlocks Tier 3 units, a third hero and level 3 upgrades.'), max: 2, lvl: (T) => T.tier - 1 },
  mine: { name: 'Gold mine', key: 'G', text: () => `Earns ${RULES.mineIncome} more gold per second for the rest of the battle.`, max: RULES.mineCosts.length, lvl: (T) => T.mines },
  weapons: { name: 'Weapons', key: 'A', text: () => `All units deal ${RULES.weaponStep * 100}% more damage. Also strengthens healing and hero spells.`, max: 3, lvl: (T) => T.weapons },
  armor: { name: 'Armour', key: 'S', text: () => `All units gain ${RULES.armorStep} armour, about 10% less damage taken.`, max: 3, lvl: (T) => T.armor },
};

export class UI {
  constructor(game) {
    this.g = game; this.cards = {}; this.heroEls = {}; this.hintT = 0;
    $('speed').onclick = () => game.cycleSpeed();
    $('pause').onclick = () => game.togglePause();
    $('mute').onclick = () => { $('mute').textContent = game.sound.toggle() ? 'Sound on' : 'Sound off'; };
    $('gfx').onclick = () => game.cycleQuality();
    $('sell').onclick = () => game.sellSelected();
    $('unpick').onclick = () => game.select(null);
    const lane = $('lane');
    const go = (e) => { const r = lane.getBoundingClientRect(); game.lookAt(((e.clientX - r.left) / r.width * 2 - 1) * MAP.halfLen); };
    lane.onpointerdown = (e) => { lane.setPointerCapture(e.pointerId); go(e); }; lane.onpointermove = (e) => { if (e.buttons) go(e); };
    this.lane = lane.getContext('2d');
    addEventListener('keydown', (e) => this.key(e));
  }

  // ------------------------------------------------------------ menu

  menu(portraits, start) {
    this.portraits = portraits;
    let army = 'dawn', level = 'normal';
    try { army = localStorage.getItem('dp-army') || army; level = localStorage.getItem('dp-level') || level; } catch { /* private mode */ }
    if (!FACTIONS[army]) army = 'dawn'; if (!DIFFICULTY[level]) level = 'normal';
    const A = $('armies'), L = $('levels');
    const paint = () => {
      for (const b of A.children) b.setAttribute('aria-checked', b.dataset.id === army);
      for (const b of L.children) b.setAttribute('aria-checked', b.dataset.id === level);
      $('levelText').textContent = DIFFICULTY[level].text;
    };
    A.replaceChildren(...Object.entries(FACTIONS).map(([id, f]) => {
      const b = el('button', 'army', `<div class="pic" style="--c:${f.css}55">${[f.heroes[1], f.heroes[2], f.heroes[0]].map((h) => `<img alt="" src="${portraits[h]}">`).join('')}</div><div><b>${f.name}</b>${f.text}</div>`);
      b.setAttribute('role', 'radio'); b.dataset.id = id; b.onclick = () => { army = id; this.g.sound.start(); this.g.sound.play('click'); paint(); };
      return b;
    }));
    L.replaceChildren(...Object.entries(DIFFICULTY).map(([id, d]) => {
      const b = el('button', '', d.name); b.setAttribute('role', 'radio'); b.dataset.id = id; b.onclick = () => { level = id; this.g.sound.start(); this.g.sound.play('click'); paint(); };
      return b;
    }));
    paint();
    const p = $('play'); p.disabled = false; p.textContent = 'March out';
    p.onclick = () => { try { localStorage.setItem('dp-army', army); localStorage.setItem('dp-level', level); } catch { /* private mode */ } start(army, level); };
    $('again').onclick = () => start(army, level);
    $('tomenu').onclick = () => { $('end').hidden = true; $('menu').hidden = false; this.g.attract(); };
  }

  // ------------------------------------------------------------ building the bar

  begin(sim, names) {
    this.sim = sim; this.guide = 0; this.shownTip = null;
    $('menu').hidden = true; $('end').hidden = true; $('hud').hidden = false; $('tip').hidden = true; $('picked').hidden = true;
    const F = FACTIONS[sim.teams[0].faction], E = FACTIONS[sim.teams[1].faction];
    document.documentElement.style.setProperty('--me', F.css); document.documentElement.style.setProperty('--foe', F === E ? '#e0ac3c' : E.css);
    $('sideL').querySelector('span').textContent = F.name; $('sideR').querySelector('span').textContent = E.name; $('sideR').querySelector('em').textContent = names;
    this.cards = {}; this.heroEls = {}; $('heroes').replaceChildren(); this.scoutKey = '';
    const unit = (id, key) => {
      const u = UNITS[id], box = el('div', 'cardbox'), b = el('button', 'card', `<img alt="${u.name}" src="${this.portraits[id]}"><kbd>${key}</kbd><span class="n"></span><span class="lock" hidden></span><span class="cost">${u.cost}</span>`);
      b.onclick = () => this.g.pick(id); this.tipOn(b, () => this.unitTip(id)); box.append(b);
      let star = null;
      if (u.mastery) { star = el('button', 'star', '★'); star.setAttribute('aria-label', `${u.mastery.name}, ${u.mastery.cost} gold`); star.onclick = () => this.g.master(id); this.tipOn(star, () => this.masteryTip(id)); box.append(star); }
      this.cards[id] = { b, star, n: b.querySelector('.n'), lock: b.querySelector('.lock') };
      return box;
    };
    $('unitCards').replaceChildren(...F.units.map((id, i) => unit(id, KEYS_U[i])));
    $('heroCards').replaceChildren(...F.heroes.map((id, i) => unit(id, KEYS_H[i])));
    $('upCards').replaceChildren(...Object.entries(UPS).map(([id, u]) => {
      const b = el('button', 'card', `<svg viewBox="0 0 48 48" aria-hidden="true">${ICON[id]}</svg><kbd>${u.key}</kbd><span class="pips">${'<i></i>'.repeat(u.max)}</span><span class="lock" hidden></span><span class="cost"></span>`);
      b.setAttribute('aria-label', u.name); b.onclick = () => this.g.upgrade(id); this.tipOn(b, () => this.upTip(id));
      this.cards[id] = { b, cost: b.querySelector('.cost'), lock: b.querySelector('.lock'), pips: b.querySelectorAll('.pips i') };
      return b;
    }));
    this.keys = {};
    F.units.forEach((id, i) => { this.keys[KEYS_U[i]] = () => this.g.pick(id); }); F.heroes.forEach((id, i) => { this.keys[KEYS_H[i].toLowerCase()] = () => this.g.pick(id); });
    for (const [id, u] of Object.entries(UPS)) this.keys[u.key.toLowerCase()] = () => this.g.upgrade(id);
  }

  key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || $('hud').hidden || !$('end').hidden) return;
    const g = this.g, k = e.key.toLowerCase();
    if (this.keys?.[k]) { this.keys[k](); e.preventDefault(); } else if (k === 'escape') { g.pick(null); g.select(null); } else if (k === 'delete' || k === 'backspace') g.sellSelected();
    else if (k === 'p') g.togglePause(); else if (k === 'm') $('mute').click(); else if (k === '+' || k === '=') g.cycleSpeed(1); else if (k === '-') g.cycleSpeed(-1);
    else if (k === ' ') { g.follow = !g.follow; e.preventDefault(); if (!g.follow) g.lookAt(-MAP.fortX - 8); this.hint(g.follow ? 'Following the front line' : 'Back to your camp', 1.6); }
  }

  // ------------------------------------------------------------ tooltips

  tipOn(b, html) {
    const show = () => { this.shownTip = html; this.tipFor = b; this.drawTip(); }, hide = () => { if (this.tipFor === b) { this.shownTip = null; $('tip').hidden = true; } };
    b.addEventListener('pointerenter', show); b.addEventListener('focus', show); b.addEventListener('pointerleave', hide); b.addEventListener('blur', hide);
  }

  drawTip() {
    if (!this.shownTip) return;
    const t = $('tip'); t.innerHTML = this.shownTip(); t.hidden = false;
    const r = this.tipFor.getBoundingClientRect(), w = Math.min(300, innerWidth - 16);
    t.style.width = `${w}px`; t.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
  }

  unitTip(id) {
    const u = UNITS[id], why = this.sim.blocked(0, id), T = this.sim.teams[0], d = u.dmg * (1 + RULES.weaponStep * T.weapons), row = DAMAGE[u.atk];
    const good = row.fort > 1 ? 'buildings' : row.light > 1.2 ? 'light armour and flyers' : row.heavy > 1.2 ? 'heavy armour' : '';
    return `<h3>${u.name}${u.title ? ` ${u.title}` : ''}</h3><span class="role">${u.role}${u.hero ? '' : `, Tier ${u.tier}`}</span><p>${u.blurb}</p>
      <dl><dt>Health</dt><dd>${u.hp}</dd><dt>Damage</dt><dd>${fmt(d)} ${TYPE_NAMES[u.atk]}</dd><dt>Armour</dt><dd>${u.armor + RULES.armorStep * T.armor} ${TYPE_NAMES[u.armorType]}</dd><dt>Range</dt><dd>${u.range < 2 ? 'Melee' : u.range}</dd></dl>
      ${u.hero ? `<p><b>${u.skill.name}.</b> ${u.skill.text}</p><p><b>${u.ult.name}</b> (level ${RULES.ultLevel}). ${u.ult.text}</p><p>Heroes gain levels and come back with the next wave.</p>` : `<p>${good ? `Strong against ${good}.` : 'Even against every armour.'} ${u.hitAir ? 'Can hit flyers.' : 'Cannot hit flyers.'}</p>`}
      ${why ? `<p class="no">${why}</p>` : ''}`;
  }

  masteryTip(id) {
    const m = UNITS[id].mastery, why = this.sim.masteryBlocked(0, id);
    return `<h3>${m.name}</h3><span class="role">${UNITS[id].name} mastery, ${m.cost} gold</span><p>${m.text}</p><p>Affects every ${UNITS[id].name}, including those already fighting.</p>${why ? `<p class="no">${why}</p>` : ''}`;
  }

  upTip(id) {
    const T = this.sim.teams[0], u = UPS[id], why = this.sim.upgradeBlocked(0, id), c = this.sim.upgradeCost(0, id);
    return `<h3>${u.name}</h3><span class="role">Level ${u.lvl(T)} of ${u.max}${c ? `, next costs ${c}` : ''}</span><p>${u.text(T)}</p>${why ? `<p class="no">${why}</p>` : ''}`;
  }

  // ------------------------------------------------------------ messages

  hint(text, secs = 0, bad = false) { const h = $('hint'); h.textContent = text; h.classList.toggle('no', bad); this.hintT = secs || Infinity; if (bad) this.g.sound.play('no'); }

  banner(text, small = '', color = '') {
    const b = $('banner'); b.classList.remove('show'); void b.offsetWidth; b.textContent = text; b.style.color = color;
    if (small) b.append(el('small', '', small)); b.classList.add('show');
  }

  selected(slot) {
    const p = $('picked'); p.hidden = !slot;
    if (slot) { p.querySelector('span').textContent = `${UNITS[slot.type].name}. Drag to move.`; $('sell').textContent = `Sell for ${this.sim.sellValue(slot)}`; }
  }

  // ------------------------------------------------------------ every few frames

  update(dt) {
    const { sim, g } = this, T = sim.teams[0];
    if ((this.hintT -= dt) <= 0) { $('hint').textContent = ''; this.hintT = Infinity; }
    $('gold').textContent = fmt(Math.floor(T.gold)); $('income').textContent = `+${sim.income(0).toFixed(1)} per second${sim.mid.owner === 0 ? ', holding the shrine' : ''}`;
    const left = Math.ceil(sim.nextWave), every = sim.wave ? RULES.waveEvery : RULES.firstWave;
    $('count').textContent = left; $('waveNo').textContent = `Wave ${sim.wave + 1}`; $('dial').style.strokeDashoffset = 100 - (sim.nextWave / every) * 100; $('clock').classList.toggle('soon', left <= 5);
    for (const [t, id] of [[0, 'sideL'], [1, 'sideR']]) { const s = $(id), f = sim.struct(t, 'fort'), w = sim.struct(t, 'tower'); s.querySelector('.fort i').style.transform = `scaleX(${Math.max(0, f.hp / f.maxHp)})`; s.querySelector('.tower i').style.transform = `scaleX(${Math.max(0, w.hp / w.maxHp)})`; }
    $('sideL').querySelector('em').textContent = `Tier ${T.tier}`;
    const count = {}; for (const s of T.slots) count[s.type] = (count[s.type] || 0) + 1;
    const F = FACTIONS[T.faction];
    for (const id of [...F.units, ...F.heroes]) {
      const c = this.cards[id], why = sim.blocked(0, id), u = UNITS[id], owned = u.hero && count[id];
      const lock = why && why !== 'Not enough gold' ? (owned ? 'Hired' : u.hero ? `Tier ${T.tier + 1}` : why.startsWith('Needs') ? why.slice(6) : 'Camp full') : '';
      c.b.className = `card${g.placing === id ? ' on' : ''}${lock ? (owned ? ' owned' : ' locked') : why ? ' poor' : ''}`; c.lock.hidden = !lock; c.lock.textContent = lock; c.n.textContent = !u.hero && count[id] ? `×${count[id]}` : '';
      if (c.star) { const w = sim.masteryBlocked(0, id); c.star.className = `star ${T.masteries[id] ? 'got' : !w ? 'can' : w.startsWith('Needs') ? 'locked' : ''}`; }
    }
    $('heroHead').textContent = `Heroes ${sim.heroCount(0)} of ${sim.heroSlots(0)}`;
    for (const id in UPS) {
      const c = this.cards[id], cost = sim.upgradeCost(0, id), why = sim.upgradeBlocked(0, id), lvl = UPS[id].lvl(T);
      c.b.className = `card${cost === null ? ' done' : why ? ' poor' : ''}`; c.cost.textContent = cost ?? 'Done'; c.lock.hidden = !why.startsWith('Next'); c.lock.textContent = why.startsWith('Next') ? `Tier ${T.tier + 1}` : ''; c.pips.forEach((p, i) => p.classList.toggle('y', i < lvl));
    }
    if (this.shownTip && !$('tip').hidden) this.drawTip();
    this.drawHeroes(T); this.drawScout(); this.drawLane(); this.coach(T, dt);
  }

  drawHeroes(T) {
    for (const s of T.slots) {
      if (!s.hero) continue;
      const h = s.hero, u = UNITS[s.type];
      const c = (this.heroEls[s.type] ||= (() => { const b = el('button', 'hero', `<img alt="" src="${this.portraits[s.type]}"><b></b><div class="bar hp"><i></i></div><div class="bar xp"><i></i></div>`); b.onclick = () => { const n = T.slots.find((q) => q.type === s.type)?.hero.unit; this.g.lookAt(n ? n.x : -MAP.fortX - 8); }; $('heroes').append(b); return b; })());
      c.className = `hero${h.unit ? '' : ' away'}${h.unit && h.lvl >= RULES.ultLevel && h.ultCd <= 0 ? ' ult' : ''}`;
      c.children[1].innerHTML = `${u.name} <small>Level ${h.lvl}</small>`; c.querySelector('.hp i').style.transform = `scaleX(${h.unit ? h.unit.hp / h.unit.maxHp : 0})`; c.querySelector('.xp i').style.transform = `scaleX(${h.lvl >= RULES.maxHeroLevel ? 1 : h.xp / RULES.xpFor(h.lvl)})`;
      c.title = h.unit ? `Show ${u.name}` : `${u.name} returns with the next wave`;
    }
    for (const id in this.heroEls) if (!T.slots.some((s) => s.type === id)) { this.heroEls[id].remove(); delete this.heroEls[id]; }
  }

  /** What the enemy has in camp, so you can answer it. */
  drawScout() {
    const E = this.sim.teams[1], n = {}; for (const s of E.slots) n[s.type] = (n[s.type] || 0) + 1;
    const key = JSON.stringify([n, E.tier]);
    if (key === this.scoutKey) return;
    this.scoutKey = key;
    $('scout').innerHTML = Object.keys(n).sort((a, b) => !!UNITS[b].hero - !!UNITS[a].hero || n[b] - n[a]).map((id) => `<span title="${UNITS[id].name}"><img alt="${UNITS[id].name}" src="${this.portraits[id]}">${UNITS[id].hero ? '' : n[id]}</span>`).join('');
  }

  drawLane() {
    const c = this.lane, W = 720, H = 44, { sim } = this, X = (x) => (x / MAP.halfLen + 1) / 2 * W, css = getComputedStyle(document.documentElement), col = [css.getPropertyValue('--me'), css.getPropertyValue('--foe')];
    c.clearRect(0, 0, W, H);
    c.fillStyle = '#ffffff1c'; const w = this.g.viewWidth(); c.fillRect(X(this.g.cam.x - w / 2), 0, w / MAP.halfLen / 2 * W, H);
    c.fillStyle = sim.mid.owner < 0 ? '#ffffff30' : `${col[sim.mid.owner].trim()}66`; c.fillRect(X(-MAP.midR), 0, X(MAP.midR) - X(-MAP.midR), H);
    for (const s of sim.structs) if (!s.dead) { c.fillStyle = col[s.team]; const r = s.kind === 'fort' ? 11 : 6; c.fillRect(X(s.x) - r, H / 2 - r - 2, r * 2, r * 2 + 4); }
    for (const u of sim.units) { c.fillStyle = col[u.team]; const r = u.hero ? 6 : 3; c.beginPath(); c.arc(X(u.x), H / 2 + u.z / MAP.halfWid * 17, r, 0, 7); c.fill(); if (u.hero) { c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); } }
  }

  /** The first-minute guide. Each step waits for the player to do it. */
  coach(T) {
    const { sim, g } = this, army = T.slots.length;
    const steps = [
      [() => army >= 1, () => (g.placing ? 'Click a tile in your camp to place it.' : `Pick the ${UNITS[FACTIONS[T.faction].units[0]].name} below, or press 1.`)],
      [() => army >= 3 || sim.wave > 0, () => 'Good. Put fighters in front (right) and archers behind them.'],
      [() => sim.wave > 0, () => `Your camp marches out when the clock runs down. You keep it for every wave.`],
      [() => sim.wave > 1 || sim.heroCount(0) > 0, () => 'Save 400 gold for a hero. Scroll to zoom, drag to look around, Space follows the fight.'],
      [() => sim.mid.owner === 0 || sim.wave > 3, () => `Hold the shrine in the middle for ${RULES.midIncome} extra gold per second.`],
    ];
    while (this.guide < steps.length && steps[this.guide][0]()) { this.guide++; $('hint').textContent = ''; this.hintT = Infinity; }
    if (this.guide < steps.length && this.hintT === Infinity && $('picked').hidden) { const t = steps[this.guide][1](); if ($('hint').textContent !== t) { $('hint').textContent = t; $('hint').classList.remove('no'); } }
  }

  // ------------------------------------------------------------ the end

  finish(won) {
    const { sim } = this, S = sim.teams[0].stats, e = $('end');
    $('tip').hidden = true; $('picked').hidden = true;
    e.querySelector('h1').textContent = won ? 'Victory' : 'Defeat';
    const m = Math.floor(sim.time / 60), s = String(Math.floor(sim.time % 60)).padStart(2, '0');
    e.querySelector('.lead').textContent = `${won ? 'The enemy fortress is rubble.' : 'Your fortress has fallen.'} ${m}:${s} on the clock, ${sim.wave} waves, ${fmt(S.kills)} enemies defeated.`;
    const top = Object.entries(S.damage).filter(([k]) => !BUILDINGS[k]).sort((a, b) => b[1] - a[1]).slice(0, 5), max = top[0]?.[1] || 1;
    $('stats').innerHTML = `${top.length ? '<span>Damage dealt</span>' : ''}${top.map(([k, v]) => `<div class="stat"><img alt="" src="${this.portraits[k]}"><span>${UNITS[k].name}</span><div class="bar"><i style="transform:scaleX(${v / max})"></i></div><b>${fmt(v)}</b></div>`).join('')}`;
    e.hidden = false; $('again').focus();
  }

  hide() { $('hud').hidden = true; }
}
