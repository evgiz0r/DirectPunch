// All game numbers live here, so balance changes never touch the engine.

export const TICK = 1 / 20;

export const MAP = {
  halfLen: 79, halfWid: 11,
  fortX: 57, innerX: 37, towerX: 19,
  midR: 6,
  grid: { cols: 6, rows: 9, cell: 2.2, backX: 78, spawnShift: 25 },
};

export const RULES = {
  startGold: 450,
  firstWave: 20,
  waveEvery: 30,
  lifespan: 150,
  baseIncome: 7,
  midIncome: 2,
  mineIncome: 1.25,
  mineCosts: [150, 200, 250, 300, 350, 400],
  tierCosts: [400, 800],
  upgradeCosts: [200, 350, 500],
  weaponStep: 0.12,
  armorStep: 2,
  heroCost: 400,
  // Coming back: whoever is being hit earns gold for it, and the fortress fights back.
  siegeGold: 0.075, // gold for each point of damage your buildings absorb
  towerBounty: 125,
  wrathAt: [0.65, 0.3], // fortress health at which it lashes out
  wrathDamage: 430, wrathRange: 17,
  shrineWave: 40, // from this wave on, holding the shrine burns the enemy fortress, so no match drags on
  sellBack: 0.75,
  xpFor: (lvl) => 220 + lvl * 160,
  maxHeroLevel: 10,
  ultLevel: 4,
};

// Attack type (row) against armour type (column).
export const DAMAGE = {
  normal: { light: 1.0, heavy: 1.0, fort: 0.6 },
  pierce: { light: 1.5, heavy: 0.75, fort: 0.4 },
  magic: { light: 0.9, heavy: 1.4, fort: 0.35 },
  siege: { light: 0.85, heavy: 0.9, fort: 1.8 },
};

export const TYPE_NAMES = {
  normal: 'Normal', pierce: 'Piercing', magic: 'Magic', siege: 'Siege',
  light: 'Light', heavy: 'Heavy', fort: 'Fortified',
};

const melee = { range: 0.7, hitAir: false };

export const UNITS = {
  // ---------- Dawnguard ----------
  footman: {
    name: 'Footman', faction: 'dawn', tier: 1, cost: 100, role: 'Front line',
    hp: 440, dmg: 26, cd: 1.3, ...melee, speed: 3.2, radius: 0.55, armor: 3, armorType: 'heavy', atk: 'normal',
    blurb: 'Holds the line so everyone behind can work.',
  },
  pikeman: {
    name: 'Pikeman', faction: 'dawn', tier: 1, cost: 110, role: 'Anti-cavalry',
    hp: 350, dmg: 24, cd: 1.45, range: 1.9, hitAir: false, speed: 3.1, radius: 0.55, armor: 1, armorType: 'light', atk: 'normal', base: { big: 1 },
    blurb: 'Long reach, and double damage to large units: cavalry, ogres and machines.',
  },
  crossbow: {
    name: 'Crossbowman', faction: 'dawn', tier: 1, cost: 120, role: 'Ranged, hits air',
    hp: 230, dmg: 29, cd: 1.5, range: 9, hitAir: true, speed: 3.1, radius: 0.5, armor: 0, armorType: 'light', atk: 'pierce',
    proj: 'bolt', projSpeed: 26,
    blurb: 'Cheap damage from the back. Your first answer to flyers.',
  },
  cleric: {
    name: 'Cleric', faction: 'dawn', tier: 2, cost: 160, role: 'Healer',
    hp: 260, dmg: 16, cd: 1.8, range: 8, hitAir: true, speed: 3.0, radius: 0.5, armor: 0, armorType: 'light', atk: 'magic',
    proj: 'holy', projSpeed: 18, heal: 42, healCd: 1.8, healRange: 9,
    blurb: 'Mends the most wounded ally nearby.',
  },
  lancer: {
    name: 'Lancer', faction: 'dawn', beast: true, tier: 2, cost: 240, role: 'Cavalry',
    hp: 660, dmg: 46, cd: 1.4, range: 1.1, hitAir: false, speed: 5.2, radius: 0.85, armor: 3, armorType: 'heavy', atk: 'normal', charge: 2.5,
    blurb: 'Opens every fight with a charge for 2.5 times damage.',
  },
  ballista: {
    name: 'Ballista', faction: 'dawn', tier: 3, cost: 300, role: 'Siege, ground only',
    hp: 360, dmg: 125, cd: 3.6, range: 15, hitAir: false, speed: 2.4, radius: 0.95, armor: 1, armorType: 'heavy', atk: 'siege',
    proj: 'spear', projSpeed: 24, splash: 2.6,
    blurb: 'Breaks buildings and packed crowds from far away.',
  },
  gryphon: {
    name: 'Gryphon Rider', faction: 'dawn', tier: 3, cost: 340, role: 'Flyer, splash',
    hp: 540, dmg: 49, cd: 1.9, range: 5.5, hitAir: true, speed: 4.4, radius: 0.9, armor: 1, armorType: 'light', atk: 'magic', fly: true,
    proj: 'hammer', projSpeed: 20, splash: 1.5,
    blurb: 'Out of reach of every melee unit. Fears piercing shots.',
  },
  templar: {
    name: 'Templar', faction: 'dawn', tier: 2, doctrine: 'shield', cost: 260, role: 'Elite front line',
    hp: 840, dmg: 44, cd: 1.6, ...melee, speed: 2.9, radius: 0.7, armor: 5, armorType: 'heavy', atk: 'magic',
    blurb: 'A walking wall whose hammer ignores heavy armour.',
  },
  battlemage: {
    name: 'Battlemage', faction: 'dawn', tier: 2, doctrine: 'arcane', cost: 230, role: 'Area caster',
    hp: 300, dmg: 38, cd: 2.0, range: 9, hitAir: true, speed: 3.0, radius: 0.5, armor: 0, armorType: 'light', atk: 'magic', splash: 1.7,
    proj: 'frost', projSpeed: 19,
    blurb: 'Blasts groups from range. Needs a wall in front.',
  },
  falcon: {
    name: 'War Falcon', faction: 'dawn', tier: 2, doctrine: 'sky', cost: 180, role: 'Fast flyer',
    hp: 330, dmg: 32, cd: 1.1, range: 3.2, hitAir: true, speed: 6, radius: 0.7, armor: 0, armorType: 'light', atk: 'pierce', fly: true,
    proj: 'feather', projSpeed: 26,
    blurb: 'Cheap air power that shreds other flyers and archers.',
  },
  // ---------- Emberfang ----------
  grunt: {
    name: 'Grunt', faction: 'ember', tier: 1, cost: 110, role: 'Front line',
    hp: 520, dmg: 33, cd: 1.35, ...melee, speed: 3.2, radius: 0.6, armor: 1, armorType: 'heavy', atk: 'normal',
    blurb: 'Tougher and angrier than a Footman, with less armour.',
  },
  spear: {
    name: 'Spearhurler', faction: 'ember', tier: 1, cost: 120, role: 'Ranged, hits air',
    hp: 260, dmg: 33, cd: 1.7, range: 8, hitAir: true, speed: 3.2, radius: 0.5, armor: 0, armorType: 'light', atk: 'pierce',
    proj: 'javelin', projSpeed: 20,
    blurb: 'Heavy throws at a shorter range. Kills flyers.',
  },
  sapper: {
    name: 'Goblin Sapper', faction: 'ember', tier: 1, cost: 80, role: 'Suicide bomber',
    hp: 170, dmg: 105, cd: 1, range: 0.4, hitAir: false, speed: 5.4, radius: 0.45, armor: 0, armorType: 'light', atk: 'siege', splash: 2.2, suicide: true,
    blurb: 'Runs in and blows up. Superb against crowds and towers, wasted on lone units.',
  },
  shaman: {
    name: 'Shaman', faction: 'ember', tier: 2, cost: 170, role: 'Caster',
    hp: 290, dmg: 28, cd: 2.0, range: 8.5, hitAir: true, speed: 3.0, radius: 0.5, armor: 0, armorType: 'light', atk: 'magic', chain: 3,
    blurb: 'Lightning that jumps between three enemies. Melts heavy armour.',
  },
  wolf: {
    name: 'Wolf Rider', faction: 'ember', beast: true, tier: 2, cost: 200, role: 'Cavalry',
    hp: 660, dmg: 42, cd: 1.05, range: 1.0, hitAir: false, speed: 5.6, radius: 0.85, armor: 2, armorType: 'heavy', atk: 'normal',
    blurb: 'Fast, with quick bites. Great at reaching the back line.',
  },
  ogre: {
    name: 'Ogre Crusher', faction: 'ember', tier: 3, cost: 320, role: 'Siege, splash',
    hp: 1300, dmg: 92, cd: 2.4, range: 1.2, hitAir: false, speed: 2.7, radius: 1.05, armor: 3, armorType: 'heavy', atk: 'siege', splash: 2.6,
    blurb: 'A walking battering ram. Every slam hits a crowd.',
  },
  drake: {
    name: 'Ember Drake', faction: 'ember', beast: true, tier: 3, cost: 350, role: 'Flyer, splash',
    hp: 630, dmg: 55, cd: 2.0, range: 5.5, hitAir: true, speed: 4.2, radius: 0.95, armor: 1, armorType: 'light', atk: 'magic', fly: true,
    proj: 'fire', projSpeed: 17, splash: 2.0,
    blurb: 'Breathes fire on the crowd below. Fears piercing shots.',
  },
  berserker: {
    name: 'Berserker', faction: 'ember', tier: 2, doctrine: 'blood', cost: 240, role: 'Elite fighter',
    hp: 700, dmg: 43, cd: 0.95, ...melee, speed: 3.9, radius: 0.65, armor: 1, armorType: 'heavy', atk: 'normal', base: { frenzy: 0.4 },
    blurb: 'Two axes, no patience. Speeds up when badly hurt.',
  },
  bonecaller: {
    name: 'Bonecaller', faction: 'ember', tier: 2, doctrine: 'spirit', cost: 230, role: 'Summoner',
    hp: 290, dmg: 26, cd: 2.0, range: 8.5, hitAir: true, speed: 3.0, radius: 0.5, armor: 0, armorType: 'light', atk: 'magic', summon: 'skeleton', summonCd: 9,
    proj: 'hex', projSpeed: 17,
    blurb: 'Raises a skeleton every 9 seconds to hold the line for it.',
  },
  rhino: {
    name: 'Thunderhide', faction: 'ember', tier: 2, doctrine: 'beast', beast: true, cost: 330, role: 'Living battering ram',
    hp: 1250, dmg: 52, cd: 1.9, range: 1.0, hitAir: false, speed: 3.6, radius: 1.1, armor: 3, armorType: 'heavy', atk: 'siege', splash: 1.8, charge: 2,
    blurb: 'Charges in and soaks up an incredible amount of damage.',
  },
  // ---------- Summoned, never bought ----------
  skeleton: {
    name: 'Skeleton', summoned: true, tier: 1, cost: 40, role: 'Summoned', life: 22,
    hp: 190, dmg: 17, cd: 1.2, ...melee, speed: 3.6, radius: 0.45, armor: 0, armorType: 'light', atk: 'normal', blurb: '',
  },
  direwolf: {
    name: 'Dire Wolf', summoned: true, beast: true, tier: 1, cost: 60, role: 'Summoned', life: 26,
    hp: 340, dmg: 28, cd: 0.95, range: 0.8, hitAir: false, speed: 5.8, radius: 0.65, armor: 1, armorType: 'light', atk: 'normal', blurb: '',
  },
  turret: {
    name: 'Field Turret', summoned: true, tier: 1, cost: 60, role: 'Summoned', life: 24,
    hp: 380, dmg: 24, cd: 0.75, range: 9, hitAir: true, speed: 0, radius: 0.7, armor: 3, armorType: 'heavy', atk: 'pierce', proj: 'bolt', projSpeed: 28, blurb: '',
  },
  // ---------- Heroes ----------
  aldric: {
    name: 'Aldric', title: 'the Sunblade', faction: 'dawn', hero: true, role: 'Tank and healer',
    hp: 1150, dmg: 58, cd: 1.35, range: 0.9, hitAir: false, speed: 3.4, radius: 0.7, armor: 4, armorType: 'heavy', atk: 'normal',
    blurb: 'Walks at the front and keeps it standing.',
    skill: { id: 'nova', name: 'Radiant Nova', cd: 9, text: 'A burst of light that heals allies and burns enemies around him.' },
    ult: { id: 'dawnfall', name: 'Dawnfall', cd: 42, text: 'Calls down a pillar of sunlight that stuns, and shields allies nearby.' },
  },
  ysolde: {
    name: 'Ysolde', title: 'the Winter Magister', faction: 'dawn', hero: true, role: 'Area control',
    hp: 680, dmg: 42, cd: 1.7, range: 9.5, hitAir: true, speed: 3.1, radius: 0.6, armor: 1, armorType: 'light', atk: 'magic',
    proj: 'frost', projSpeed: 20,
    blurb: 'Slows whole armies, then drops the sky on them.',
    skill: { id: 'icefall', name: 'Icefall', cd: 11, text: 'Shards of ice rain on an area, damaging and slowing.' },
    ult: { id: 'comet', name: 'Comet', cd: 40, text: 'A burning comet hits the thickest crowd and throws it into the air.' },
  },
  wren: {
    name: 'Wren', title: 'the Hawkeye', faction: 'dawn', hero: true, role: 'Ranged killer',
    hp: 740, dmg: 42, cd: 1.0, range: 10.5, hitAir: true, speed: 3.5, radius: 0.55, armor: 1, armorType: 'light', atk: 'pierce',
    proj: 'arrow', projSpeed: 30,
    blurb: 'The quickest shot on the field. Ruins flyers.',
    skill: { id: 'fan', name: 'Fan of Arrows', cd: 7, text: 'Looses arrows at up to seven enemies at once.' },
    ult: { id: 'hawk', name: 'Spirit Hawk', cd: 38, text: 'A giant spectral hawk sweeps down the lane through everything.' },
  },
  brannoc: {
    name: 'Brannoc', title: 'the Forgewright', faction: 'dawn', hero: true, role: 'Builder',
    hp: 900, dmg: 54, cd: 1.5, range: 8, hitAir: true, speed: 3.0, radius: 0.65, armor: 3, armorType: 'heavy', atk: 'siege',
    proj: 'shell', projSpeed: 24,
    blurb: 'Plants turrets that hold ground, and flattens buildings.',
    skill: { id: 'turret', name: 'Field Turret', cd: 13, text: 'Builds a turret that shoots for 24 seconds.' },
    ult: { id: 'bombard', name: 'Bombardment', cd: 44, text: 'Calls shell after shell onto an area for five seconds.' },
  },
  maelis: {
    name: 'Maelis', title: 'the Oathkeeper', faction: 'dawn', hero: true, role: 'Healer',
    hp: 780, dmg: 34, cd: 1.7, range: 8.5, hitAir: true, speed: 3.2, radius: 0.6, armor: 2, armorType: 'light', atk: 'magic',
    proj: 'holy', projSpeed: 20,
    blurb: 'Heals many at once, and even death is not final around her.',
    skill: { id: 'mend', name: 'Mending Light', cd: 6, text: 'Heals the five most wounded allies nearby.' },
    ult: { id: 'revive', name: 'Second Dawn', cd: 48, text: 'Brings back up to six allies who fell nearby in the last 15 seconds.' },
  },
  gorrak: {
    name: 'Gorrak', title: 'the Whirling Blade', faction: 'ember', hero: true, role: 'Brawler',
    hp: 1280, dmg: 72, cd: 1.3, range: 0.9, hitAir: false, speed: 3.7, radius: 0.7, armor: 3, armorType: 'heavy', atk: 'normal',
    blurb: 'Jumps into the middle and spins until it is quiet.',
    skill: { id: 'bladestorm', name: 'Bladestorm', cd: 10, text: 'Spins for three seconds, cutting everyone around him.' },
    ult: { id: 'frenzy', name: 'War Frenzy', cd: 40, text: 'Allies nearby attack and move far faster, and drain life.' },
  },
  zulmak: {
    name: 'Zulmak', title: 'the Stormcaller', faction: 'ember', hero: true, role: 'Area damage',
    hp: 720, dmg: 48, cd: 1.7, range: 9.5, hitAir: true, speed: 3.1, radius: 0.6, armor: 1, armorType: 'light', atk: 'magic',
    proj: 'spark', projSpeed: 22,
    blurb: 'The more enemies, the better his lightning gets.',
    skill: { id: 'chain', name: 'Chain Lightning', cd: 7.5, text: 'A bolt that leaps through six enemies.' },
    ult: { id: 'storm', name: 'Thunderhead', cd: 42, text: 'A storm cloud hammers an area with lightning for six seconds.' },
  },
  morga: {
    name: 'Morga', title: 'the Earthbreaker', faction: 'ember', hero: true, role: 'Tank and stunner',
    hp: 1500, dmg: 60, cd: 1.6, range: 1.0, hitAir: false, speed: 3.1, radius: 0.8, armor: 4, armorType: 'heavy', atk: 'normal',
    blurb: 'Splits the ground open and sends people flying.',
    skill: { id: 'quake', name: 'Rockspine', cd: 9, text: 'A line of stone spikes bursts forward, stunning.' },
    ult: { id: 'eruption', name: 'Eruption', cd: 44, text: 'The ground explodes around her and keeps burning.' },
  },
  vexa: {
    name: 'Vexa', title: 'the Gravewitch', faction: 'ember', hero: true, role: 'Summoner',
    hp: 760, dmg: 42, cd: 1.7, range: 9, hitAir: true, speed: 3.1, radius: 0.6, armor: 1, armorType: 'light', atk: 'magic',
    proj: 'hex', projSpeed: 19,
    blurb: 'Keeps a line of skeletons in front of your army.',
    skill: { id: 'raise', name: 'Raise Dead', cd: 10, text: 'Raises three skeletons that fight for 22 seconds.' },
    ult: { id: 'harvest', name: 'Soul Harvest', cd: 42, text: 'Tears life from every enemy around her target and heals allies near her.' },
  },
  throk: {
    name: 'Throk', title: 'the Beastcaller', faction: 'ember', hero: true, role: 'Summoner and hunter',
    hp: 1050, dmg: 60, cd: 1.5, range: 7, hitAir: true, speed: 3.5, radius: 0.7, armor: 2, armorType: 'heavy', atk: 'pierce',
    proj: 'axe', projSpeed: 20,
    blurb: 'Fast wolves for the back line, throwing axes for everything else.',
    skill: { id: 'pack', name: 'Call the Pack', cd: 14, text: 'Two dire wolves join the fight for 26 seconds.' },
    ult: { id: 'stampede', name: 'Stampede', cd: 42, text: 'Spirit beasts charge down the lane and trample everything.' },
  },
};

for (const [id, u] of Object.entries(UNITS)) {
  u.id = id;
  u.big = u.radius >= 0.8;
  if (u.hero) { u.cost = RULES.heroCost; u.tier = 1; }
}

export const FACTIONS = {
  dawn: {
    name: 'Dawnguard', color: 0x3d86f0, css: '#5b9bff',
    text: 'Armour, healing and long range. Forgiving, and strongest when the line holds.',
    units: ['footman', 'pikeman', 'crossbow', 'cleric', 'lancer', 'ballista', 'gryphon'],
    heroes: ['aldric', 'ysolde', 'wren', 'brannoc', 'maelis'],
  },
  ember: {
    name: 'Emberfang', color: 0xe0452c, css: '#ff6a4a',
    text: 'Big bodies, fast wolves, lightning and suicide bombers. Hits hard, heals little.',
    units: ['grunt', 'sapper', 'spear', 'shaman', 'wolf', 'ogre', 'drake'],
    heroes: ['gorrak', 'zulmak', 'morga', 'vexa', 'throk'],
  },
};

export const BUILDINGS = {
  tower: { name: 'Watchtower', hp: 3000, dmg: 50, cd: 0.8, range: 11, radius: 1.7, armor: 4, armorType: 'fort', atk: 'pierce', proj: 'orb', projSpeed: 26, hitAir: true, building: true },
  inner: { name: 'Bastion', hp: 4200, dmg: 62, cd: 0.7, range: 12, radius: 2.1, armor: 5, armorType: 'fort', atk: 'pierce', proj: 'orb', projSpeed: 26, splash: 1.2, hitAir: true, building: true },
  fort: { name: 'Fortress', hp: 8000, dmg: 85, cd: 0.7, range: 13, radius: 3.6, armor: 5, armorType: 'fort', atk: 'normal', proj: 'orb', projSpeed: 26, splash: 1.8, hitAir: true, building: true },
};

export const DIFFICULTY = {
  easy: { name: 'Easy', income: 0.65, think: 3, smart: 0.2, text: 'Learn the units. The enemy earns less gold.' },
  normal: { name: 'Normal', income: 0.9, think: 1.5, smart: 0.6, text: 'A fair fight against a careful opponent.' },
  hard: { name: 'Hard', income: 1.15, think: 0.7, smart: 1, text: 'It counters your army and earns more.' },
  brutal: { name: 'Brutal', income: 1.45, think: 0.4, smart: 1, text: 'You will need a plan, and some luck.' },
};
