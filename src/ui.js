// The interface: cards, tooltips, clock, lane map, hints and menus.
// It reads the simulation and calls back into the game; it never changes the battle itself.
import { DOCTRINES, SPECS, PATHS, PATH_LEVELS } from './tech.js';
import { UNITS, FACTIONS, BUILDINGS, RULES, MAP, DIFFICULTY, DAMAGE, TYPE_NAMES } from './data.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };
const fmt = (n) => Math.round(n).toLocaleString('en');
const KEYS_U = ['1', '2', '3', '4', '5', '6', '7', '8'], KEYS_H = ['Q', 'W', 'E'];
const ICON = {
  mine: '<path d="M8 34h32M12 34l5-14h14l5 14M20 20V9l4-4 4 4v11M20 27h8"/>', tier: '<path d="M8 40V22l8-6v-8h4v5h8V8h4v8l8 6v18zM20 40V30h8v10"/>',
  weapons: '<path d="M10 38 34 14l4-8-8 4L6 34zM10 26l12 12M38 38 14 14 10 6l8 4 20 20M38 26 26 38"/>', armor: '<path d="M24 5 8 11v13c0 10 7 16 16 20 9-4 16-10 16-20V11zM24 5v39M8 22h32"/>',
};
const SHORT = { crossbow: 'Crossbow', gryphon: 'Gryphon', sapper: 'Sapper', spear: 'Spears' }; // names that do not fit a card
const UPS = {
  tier: { name: (T) => (T.tier < 3 ? `Tier ${T.tier + 1}` : 'Tier 3'), gain: (T) => ['Pick a doctrine', 'Bigger units', 'Reached'][T.tier - 1], key: 'T', text: (T) => (T.tier === 1 ? 'Choose one of three doctrines. Also unlocks Tier 2 units, a second hero and level 2 upgrades.' : 'Makes your doctrine stronger. Also unlocks Tier 3 units, a third hero and level 3 upgrades.'), max: 2, lvl: (T) => T.tier - 1 },
  mine: { name: () => 'Gold mine', gain: () => `+${RULES.mineIncome} gold/sec`, key: 'G', text: () => `Earns ${RULES.mineIncome} more gold per second for the rest of the battle.`, max: RULES.mineCosts.length, lvl: (T) => T.mines },
  weapons: { name: () => 'Weapons', gain: () => `+${RULES.weaponStep * 100}% damage`, key: 'A', text: () => `All units deal ${RULES.weaponStep * 100}% more damage. Also strengthens healing and hero spells.`, max: 3, lvl: (T) => T.weapons },
  armor: { name: () => 'Armour', gain: () => `+${RULES.armorStep} armour`, key: 'S', text: () => `All units gain ${RULES.armorStep} armour, about 10% less damage taken.`, max: 3, lvl: (T) => T.armor },
};

export class UI {
  constructor(game) {
    this.g = game; this.cards = {}; this.heroEls = {}; this.hintT = 0; this.panelOpen = false;
    $('panel').onclick = (e) => { if (e.target === $('panel')) this.closePanel(); };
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
    const name = (n) => `<span class="name">${n}</span>`;
    $('unitCards').replaceChildren(...[...F.units, 'doctrine'].map((id, i) => {
      const box = el('div', 'cardbox'), b = el('button', 'card'), up = el('button', 'up');
      b.onclick = () => (id === 'doctrine' && !sim.teams[0].doctrine ? this.openDoctrines() : this.g.pick(this.idOf(id)));
      up.onclick = () => (id === 'doctrine' && !sim.teams[0].doctrine ? this.openDoctrines() : this.openSpecs(this.idOf(id)));
      this.tipOn(b, () => (id === 'doctrine' && !sim.teams[0].doctrine ? this.doctrineTip() : this.unitTip(this.idOf(id))));
      box.append(b, up);
      const c = (this.cards[id] = { b, up });
      c.fill = (u) => {
        const U = UNITS[u];
        b.innerHTML = U ? `<img alt="" src="${this.portraits[u]}"><kbd>${KEYS_U[i]}</kbd><span class="n"></span><span class="lock" hidden></span>${name(SHORT[u] || U.name)}<span class="cost"></span>` : `<span class="q">?</span><kbd>${KEYS_U[i]}</kbd>${name('Doctrine')}<span class="cost">Tier 2</span>`;
        c.n = b.querySelector('.n'); c.lock = b.querySelector('.lock'); c.cost = b.querySelector('.cost'); c.shown = u;
      };
      c.fill(id === 'doctrine' ? null : id);
      return box;
    }));
    $('heroCards').replaceChildren(...[0, 1, 2].map((i) => {
      const b = el('button', 'card slot'); b.onclick = () => this.openSlot(i);
      (this.slotEls ||= [])[i] = b; b.dataset.key = '';
      return b;
    }));
    $('upCards').replaceChildren(...Object.entries(UPS).map(([id, u]) => {
      const b = el('button', 'card wide', `<svg viewBox="0 0 48 48" aria-hidden="true">${ICON[id]}</svg><kbd>${u.key}</kbd><span class="pips">${'<i></i>'.repeat(u.max)}</span><span class="lock" hidden></span>${name('')}<span class="gain"></span><span class="cost"></span>`);
      b.onclick = () => this.g.upgrade(id); this.tipOn(b, () => this.upTip(id));
      this.cards[id] = { b, cost: b.querySelector('.cost'), lock: b.querySelector('.lock'), name: b.querySelector('.name'), gain: b.querySelector('.gain'), pips: b.querySelectorAll('.pips i') };
      return b;
    }));
    this.keys = {};
    [...F.units, 'doctrine'].forEach((id, i) => { this.keys[KEYS_U[i]] = () => this.cards[id].b.click(); }); KEYS_H.forEach((k, i) => { this.keys[k.toLowerCase()] = () => this.openSlot(i); });
    for (const [id, u] of Object.entries(UPS)) this.keys[u.key.toLowerCase()] = () => this.g.upgrade(id);
  }

  key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || $('hud').hidden || !$('end').hidden) return;
    const g = this.g, k = e.key.toLowerCase();
    if (this.panelOpen) { if (k === 'escape') this.closePanel(); return; }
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

  /** The numbers as they are now, with every upgrade and choice counted in. */
  stats(id) {
    const u = UNITS[id], T = this.sim.teams[0], m = this.sim.modsOf(0, id);
    return { hp: u.hp * m.hp, dmg: u.dmg * m.dmg * (1 + RULES.weaponStep * T.weapons), rate: m.rate / u.cd, armor: u.armor + m.armor + RULES.armorStep * T.armor, range: u.range + m.range };
  }

  statRow(id) {
    const u = UNITS[id], q = this.stats(id);
    return `<dl><dt>Health</dt><dd>${fmt(q.hp)}</dd><dt>Damage</dt><dd>${fmt(q.dmg)} ${TYPE_NAMES[u.atk]}</dd><dt>Armour</dt><dd>${q.armor} ${TYPE_NAMES[u.armorType]}</dd><dt>Range</dt><dd>${u.range < 2 ? 'Melee' : Math.round(q.range * 10) / 10}</dd></dl>`;
  }

  unitTip(id) {
    const u = UNITS[id], why = this.sim.blocked(0, id), row = DAMAGE[u.atk], T = this.sim.teams[0], spec = SPECS[id][T.specs[id]];
    const good = u.base?.big ? 'large units' : row.fort > 1 ? 'buildings' : row.light > 1.2 ? 'light armour' : row.heavy > 1.2 ? 'heavy armour' : '';
    return `<h3>${u.name}</h3><span class="role">${u.role}, Tier ${u.tier}</span><p>${u.blurb}</p>${this.statRow(id)}
      <p>${good ? `Strong against ${good}.` : 'Even against every armour.'} ${u.hitAir ? 'Can hit flyers.' : 'Cannot hit flyers.'}</p>
      ${spec ? `<p><b>${spec.name}.</b> ${spec.text}</p>` : ''}${why ? `<p class="no">${why}</p>` : ''}`;
  }

  doctrineTip() { return '<h3>Doctrine unit</h3><p>At Tier 2 you choose one of three doctrines. Each one changes how your army fights and unlocks a unit of its own. Click to compare them.</p>'; }

  upTip(id) {
    const T = this.sim.teams[0], u = UPS[id], why = this.sim.upgradeBlocked(0, id), c = this.sim.upgradeCost(0, id);
    return `<h3>${u.name(T)}</h3><span class="role">Level ${u.lvl(T)} of ${u.max}${c ? `, next costs ${c}` : ''}</span><p>${u.text(T)}</p>${why ? `<p class="no">${why}</p>` : ''}`;
  }

  // ------------------------------------------------------------ choice panels
  // Anything that can only be chosen once opens here, large, with the battle paused.

  idOf(card) { if (card !== 'doctrine') return card; const T = this.sim.teams[0]; return DOCTRINES[T.faction][T.doctrine].unit; }

  panel(title, lead, body, wide = false) {
    const box = $('panel').firstElementChild;
    this.g.pick(null); this.g.select(null); this.shownTip = null; $('tip').hidden = true;
    box.className = `box${wide ? ' wide' : ''}`;
    box.innerHTML = `<header><div><h2 id="panelTitle">${title}</h2><p>${lead}</p></div><button class="x" aria-label="Close">×</button></header>${body}<footer>The battle waits while you decide.</footer>`;
    box.querySelector('.x').onclick = () => this.closePanel();
    for (const b of box.querySelectorAll('[data-do]')) b.onclick = () => this.act(b.dataset.do.split(':'));
    $('panel').hidden = false; this.panelOpen = true; box.scrollTop = 0; box.focus(); this.g.sound.play('click');
  }

  closePanel() { $('panel').hidden = true; this.panelOpen = false; }

  act([what, a, b]) {
    const g = this.g;
    if (what === 'spec') g.specialise(a, +b); else if (what === 'doctrine') g.takeDoctrine(a); else if (what === 'path') g.takePath(+a, +b);
    else if (what === 'hire') { this.closePanel(); g.pick(a); if (g.placing) this.hint(`Click a tile in your camp to place ${UNITS[a].name}`, 5); }
    else if (what === 'show') { this.closePanel(); const u = this.sim.teams[0].slots.find((s) => s.id === +a)?.hero.unit; g.lookAt(u ? u.x : -MAP.fortX - 8); }
  }

  /** A buy button that explains itself when it cannot be used. */
  buy(why, action, label) {
    return why ? `<button class="take" disabled>${why === 'Not enough gold' ? `${label} (you have ${fmt(Math.floor(this.sim.teams[0].gold))})` : why}</button>` : `<button class="take" data-do="${action}">${label}</button>`;
  }

  openSpecs(id) {
    if (!this.g.playing()) return;
    const { sim } = this, T = sim.teams[0], u = UNITS[id], got = T.specs[id], cost = sim.specCost(id), why = sim.specBlocked(0, id);
    this.panel(`Upgrade the ${u.name}`, got === undefined ? 'Pick one. The other is gone for this match. It reaches every one you own, even those already fighting.' : 'You have made this choice for the match.',
      `<div class="choices two">${SPECS[id].map((q, i) => `<article class="choice${got === i ? ' got' : got !== undefined ? ' lost' : ''}"><img alt="" src="${this.portraits[id]}"><em>${q.style}</em><h3>${q.name}</h3><p>${q.text}</p>${got === i ? '<b class="mark">Chosen</b>' : got !== undefined ? '<b class="mark">Not taken</b>' : this.buy(why, `spec:${id}:${i}`, `Choose for ${cost} gold`)}</article>`).join('')}</div>`);
  }

  openDoctrines() {
    if (!this.g.playing()) return;
    const { sim } = this, T = sim.teams[0], why = sim.upgradeBlocked(0, 'tier');
    this.panel('Choose your doctrine', T.doctrine ? 'You have made this choice for the match.' : 'Pick one to reach Tier 2. It shapes your army for the rest of the match. Tier 2 also opens a second hero and stronger units.',
      `<div class="choices three">${Object.entries(DOCTRINES[T.faction]).map(([id, d]) => `<article class="choice${T.doctrine === id ? ' got' : T.doctrine ? ' lost' : ''}"><img alt="" src="${this.portraits[d.unit]}"><em>${d.style}</em><h3>${d.name}</h3><p><b>Now.</b> ${d.text}</p><p><b>At Tier 3.</b> ${d.text3}</p><p class="unlock"><b>Unlocks the ${UNITS[d.unit].name}.</b> ${UNITS[d.unit].blurb}</p>${T.doctrine === id ? '<b class="mark">Chosen</b>' : T.doctrine ? '<b class="mark">Not taken</b>' : this.buy(why, `doctrine:${id}`, `Choose for ${RULES.tierCosts[0]} gold`)}</article>`).join('')}</div>`, true);
  }

  heroSlots() { return this.sim.teams[0].slots.filter((s) => s.hero); }
  openSlot(i) {
    if (!this.g.playing()) return;
    const s = this.heroSlots()[i];
    if (s) this.openHero(s); else this.openGallery();
  }

  skills(u) { return `<p><b>${u.skill.name}.</b> ${u.skill.text}</p><p><b>${u.ult.name}</b>, from level ${RULES.ultLevel}. ${u.ult.text}</p>`; }

  openGallery() {
    const { sim } = this, F = FACTIONS[sim.teams[0].faction];
    this.panel('Hire a hero', 'Heroes gain levels, cast their own spells, and return with the next wave when they fall. At level 2 each one follows one of two paths.',
      `<div class="choices five">${F.heroes.map((id) => { const u = UNITS[id], why = sim.blocked(0, id); return `<article class="choice hire"><img alt="" src="${this.portraits[id]}"><em>${u.role}</em><h3>${u.name}</h3><p class="blurb">${u.blurb}</p>${this.skills(u)}<p class="ways"><b>Paths</b>${PATHS[id].map((q) => `<span><b>${q.name}</b> ${q.style.toLowerCase()}</span>`).join('')}</p>${this.buy(why, `hire:${id}`, `Hire for ${sim.cost(0, id)} gold`)}</article>`; }).join('')}</div>`, true);
  }

  openHero(s) {
    const u = UNITS[s.type], h = s.hero, wait = this.sim.pathWaiting(s);
    const lead = wait ? 'Choose a path. It is free, and it is for the rest of the match.' : h.path < 0 ? `The path opens at level ${PATH_LEVELS[0]}.` : `Following the path of the ${PATHS[s.type][h.path].name}.`;
    this.panel(`${u.name} ${u.title}`, `Level ${h.lvl} ${u.role.toLowerCase()}. ${lead}`,
      `<div class="sheetTop"><img alt="" src="${this.portraits[s.type]}"><div>${this.skills(u)}<button class="plain small" data-do="show:${s.id}">Show on the battlefield</button></div></div>
      <div class="choices two">${PATHS[s.type].map((q, i) => `<article class="choice path${h.path === i ? ' got' : h.path >= 0 ? ' lost' : ''}"><em>${q.style}</em><h3>${q.name}</h3><ol>${q.stages.map((g, k) => `<li class="${h.path === i && h.lvl >= PATH_LEVELS[k] ? 'on' : ''}"><b>Level ${PATH_LEVELS[k]}</b>${g.text}</li>`).join('')}</ol>${h.path === i ? '<b class="mark">Chosen</b>' : h.path >= 0 ? '<b class="mark">Not taken</b>' : this.buy(wait ? '' : `Opens at level ${PATH_LEVELS[0]}`, `path:${s.id}:${i}`, 'Choose this path')}</article>`).join('')}</div>`);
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
    for (const [t, id] of [[0, 'sideL'], [1, 'sideR']]) { const s = $(id), bars = s.querySelectorAll('.bar i'); (t ? ['fort', 'inner', 'tower'] : ['fort', 'tower', 'inner']).forEach((k, i) => { const b = sim.struct(t, k); bars[i].style.transform = `scaleX(${Math.max(0, b.hp / b.maxHp)})`; }); }
    $('sideL').querySelector('em').textContent = T.doctrine ? DOCTRINES[T.faction][T.doctrine].name : `Tier ${T.tier}`;
    const count = {}; for (const s of T.slots) count[s.type] = (count[s.type] || 0) + 1;
    const F = FACTIONS[T.faction];
    for (const card of [...F.units, 'doctrine']) {
      const c = this.cards[card], id = card === 'doctrine' ? (T.doctrine ? this.idOf(card) : null) : card;
      if (c.shown !== id) c.fill(id);
      if (!id) { c.b.className = 'card unknown'; c.up.className = 'up'; this.put(c.up, 'Compare\ndoctrines'); continue; }
      const why = sim.blocked(0, id), lock = why && why !== 'Not enough gold' ? (why.startsWith('Needs') ? why.slice(6) : 'Camp full') : '';
      c.b.className = `card${g.placing === id ? ' on' : ''}${lock ? ' locked' : why ? ' poor' : ''}`; c.lock.hidden = !lock; this.put(c.lock, lock); this.put(c.n, count[id] ? `×${count[id]}` : ''); this.put(c.cost, String(sim.cost(0, id)));
      const spec = SPECS[id][T.specs[id]], w = sim.specBlocked(0, id);
      c.up.className = `up${spec ? ' got' : !w ? ' can' : ''}`; this.put(c.up, spec ? spec.name : `Upgrade\n${sim.specCost(id)} gold`);
    }
    this.drawSlots(T);
    $('heroHead').textContent = `Heroes ${sim.heroCount(0)} of ${sim.heroSlots(0)}`;
    for (const id in UPS) {
      const c = this.cards[id], cost = sim.upgradeCost(0, id), why = sim.upgradeBlocked(0, id), lvl = UPS[id].lvl(T);
      this.put(c.name, UPS[id].name(T)); this.put(c.gain, UPS[id].gain(T)); c.b.className = `card wide${cost === null ? ' done' : why ? ' poor' : ''}`; c.cost.textContent = cost ?? 'Done'; c.lock.hidden = !why.startsWith('Next'); c.lock.textContent = why.startsWith('Next') ? `Tier ${T.tier + 1}` : ''; c.pips.forEach((p, i) => p.classList.toggle('y', i < lvl));
    }
    if (this.shownTip && !$('tip').hidden) this.drawTip();
    this.drawHeroes(T); this.drawScout(); this.drawLane(); this.coach(T, dt);
  }

  put(e, text) { if (e.textContent !== text) e.textContent = text; }

  /** Three hero places: a hero, an open place, or one that waits for a tier. */
  drawSlots(T) {
    const mine = this.heroSlots(), open = this.sim.heroSlots(0);
    this.slotEls.forEach((b, i) => {
      const s = mine[i], wait = s && this.sim.pathWaiting(s), poor = T.gold < RULES.heroCost;
      const key = s ? `${s.type}${s.hero.lvl}${s.hero.path}` : i < open ? `open${poor}` : 'shut';
      if (b.dataset.key === key) return;
      b.dataset.key = key; b.className = `card slot${wait ? ' wait' : ''}${s ? ' owned' : i < open ? ' open' : ' locked'}`;
      const foot = s ? (wait ? 'Choose a path' : s.hero.path < 0 ? `Path at level ${PATH_LEVELS[0]}` : PATHS[s.type][s.hero.path].name) : '';
      b.innerHTML = s ? `<img alt="" src="${this.portraits[s.type]}"><kbd>${KEYS_H[i]}</kbd><span class="n">Lv ${s.hero.lvl}</span><span class="name">${UNITS[s.type].name}</span><span class="foot">${foot}</span>`
        : i < open ? `<span class="q">+</span><kbd>${KEYS_H[i]}</kbd><span class="name">Hire a hero</span><span class="foot${poor ? ' dear' : ''}">${RULES.heroCost} gold</span>` : `<span class="q">·</span><span class="name">Hero place</span><span class="foot">Opens at Tier ${i + 1}</span>`;
    });
  }

  drawHeroes(T) {
    const { sim } = this;
    for (const s of T.slots) {
      if (!s.hero) continue;
      const h = s.hero, u = UNITS[s.type];
      const c = (this.heroEls[s.type] ||= (() => { const b = el('button', 'hero', `<img alt="" src="${this.portraits[s.type]}"><b></b><div class="bar hp"><i></i></div><div class="bar xp"><i></i></div>`); b.onclick = () => { const q = T.slots.find((k) => k.type === s.type); if (!q) return; if (sim.pathWaiting(q)) this.openHero(q); else this.g.lookAt(q.hero.unit ? q.hero.unit.x : -MAP.fortX - 8); }; $('heroes').append(b); return b; })());
      c.className = `hero${h.unit ? '' : ' away'}${h.unit && h.lvl >= RULES.ultLevel && h.ultCd <= 0 ? ' ult' : ''}${sim.pathWaiting(s) ? ' wait' : ''}`;
      c.children[1].innerHTML = `${u.name} <small>${sim.pathWaiting(s) ? 'Pick a path' : `Level ${h.lvl}`}</small>`; c.querySelector('.hp i').style.transform = `scaleX(${h.unit ? h.unit.hp / h.unit.maxHp : 0})`; c.querySelector('.xp i').style.transform = `scaleX(${h.lvl >= RULES.maxHeroLevel ? 1 : h.xp / RULES.xpFor(h.lvl)})`;
      c.title = h.unit ? `Show ${u.name}` : `${u.name} returns with the next wave`;
    }
    for (const id in this.heroEls) if (!T.slots.some((s) => s.type === id)) { this.heroEls[id].remove(); delete this.heroEls[id]; }
  }

  /** What the enemy has in camp, so you can answer it. */
  drawScout() {
    const E = this.sim.teams[1], n = {}; for (const s of E.slots) n[s.type] = (n[s.type] || 0) + 1;
    const key = JSON.stringify([n, E.tier, E.doctrine]);
    if (key === this.scoutKey) return;
    this.scoutKey = key;
    $('scout').innerHTML = `<b class="doc">${E.doctrine ? DOCTRINES[E.faction][E.doctrine].name : `Tier ${E.tier}`}</b>` + Object.keys(n).sort((a, b) => !!UNITS[b].hero - !!UNITS[a].hero || n[b] - n[a]).map((id) => `<span title="${UNITS[id].name}"><img alt="${UNITS[id].name}" src="${this.portraits[id]}">${UNITS[id].hero ? '' : n[id]}</span>`).join('');
  }

  drawLane() {
    const c = this.lane, W = 720, H = 44, { sim } = this, X = (x) => (x / MAP.halfLen + 1) / 2 * W, css = getComputedStyle(document.documentElement), col = [css.getPropertyValue('--me'), css.getPropertyValue('--foe')];
    c.clearRect(0, 0, W, H);
    c.fillStyle = '#ffffff1c'; const w = this.g.viewWidth(); c.fillRect(X(this.g.cam.x - w / 2), 0, w / MAP.halfLen / 2 * W, H);
    c.fillStyle = sim.mid.owner < 0 ? '#ffffff30' : `${col[sim.mid.owner].trim()}66`; c.fillRect(X(-MAP.midR), 0, X(MAP.midR) - X(-MAP.midR), H);
    for (const s of sim.structs) if (!s.dead) { c.fillStyle = col[s.team]; const r = s.kind === 'fort' ? 11 : s.kind === 'inner' ? 8 : 6; c.fillRect(X(s.x) - r, H / 2 - r - 2, r * 2, r * 2 + 4); }
    for (const u of sim.units) { c.fillStyle = col[u.team]; const r = u.hero ? 6 : 3; c.beginPath(); c.arc(X(u.x), H / 2 + u.z / MAP.halfWid * 17, r, 0, 7); c.fill(); if (u.hero) { c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); } }
  }

  /** The first-minute guide. Each step waits for the player to do it. */
  coach(T) {
    const { sim, g } = this, army = T.slots.length;
    const steps = [
      [() => army >= 1, () => (g.placing ? 'Click a tile in your camp to place it.' : `Pick the ${UNITS[FACTIONS[T.faction].units[0]].name} below, or press 1.`)],
      [() => army >= 3 || sim.wave > 0, () => 'Good. Put fighters in front (right) and archers behind them.'],
      [() => sim.wave > 0, () => `Your camp marches out when the clock runs down. You keep it for every wave.`],
      [() => sim.wave > 1 || sim.heroCount(0) > 0, () => 'Save 400 gold and press Hire a hero. Scroll to zoom, drag to look around, Space follows the fight.'],
      [() => sim.mid.owner === 0 || sim.wave > 3, () => `Hold the shrine in the middle for ${RULES.midIncome} extra gold per second.`],
      [() => T.tier > 1 || sim.wave > 7, () => 'Next, save 400 gold for Tier 2. You will pick a doctrine that shapes your army.'],
      [() => Object.keys(T.specs).length > 0 || sim.wave > 10, () => 'Press Upgrade under a unit you own a lot of, and pick one of its two upgrades.'],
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
    e.querySelector('.lead').textContent = `${won ? 'The enemy fortress is rubble.' : 'Your fortress has fallen.'} ${m}:${s} on the clock, ${sim.wave} waves, ${fmt(S.kills)} enemies defeated. Your buildings earned you ${fmt(S.absorbed)} gold by holding out.`;
    const top = Object.entries(S.damage).filter(([k]) => !BUILDINGS[k]).sort((a, b) => b[1] - a[1]).slice(0, 5), max = top[0]?.[1] || 1;
    $('stats').innerHTML = `${top.length ? '<span>Damage dealt</span>' : ''}${top.map(([k, v]) => `<div class="stat"><img alt="" src="${this.portraits[k]}"><span>${UNITS[k].name}</span><div class="bar"><i style="transform:scaleX(${v / max})"></i></div><b>${fmt(v)}</b></div>`).join('')}`;
    e.hidden = false; $('again').focus();
  }

  hide() { $('hud').hidden = true; }
}
