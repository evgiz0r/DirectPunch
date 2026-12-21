// All game numbers live here, so balance changes never touch the engine.

export const TICK = 1 / 20;

export const MAP = {
  halfLen: 66, halfWid: 11,
  fortX: 44, towerX: 20,
  midR: 6,
  grid: { cols: 6, rows: 9, cell: 2.2, backX: 65, spawnShift: 26 },
};

export const RULES = {
  startGold: 450,
  firstWave: 20,
  waveEvery: 30,
  lifespan: 130,
  baseIncome: 7,
  midIncome: 2,
  mineIncome: 1.25,
  mineCosts: [150, 200, 250, 300, 350, 400],
  tierCosts: [400, 800],
  upgradeCosts: [200, 350, 500],
  weaponStep: 0.12,
  armorStep: 2,
  heroCost: 400,
  towerBounty: 250,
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
    mastery: { name: 'Shield Wall', cost: 175, text: 'Blocks half the damage of ranged attacks.' },
  },
  crossbow: {
    name: 'Crossbowman', faction: 'dawn', tier: 1, cost: 120, role: 'Ranged, hits air',
    hp: 230, dmg: 29, cd: 1.5, range: 9, hitAir: true, speed: 3.1, radius: 0.5, armor: 0, armorType: 'light', atk: 'pierce',
    proj: 'bolt', projSpeed: 26,
    blurb: 'Cheap damage from the back. Your first answer to flyers.',
    mastery: { name: 'Punching Bolts', cost: 200, text: 'Bolts pass through and hit a second enemy.' },
  },
  cleric: {
    name: 'Cleric', faction: 'dawn', tier: 2, cost: 160, role: 'Healer',
    hp: 260, dmg: 16, cd: 1.8, range: 8, hitAir: true, speed: 3.0, radius: 0.5, armor: 0, armorType: 'light', atk: 'magic',
    proj: 'holy', projSpeed: 18, heal: 42, healCd: 1.8, healRange: 9,
    blurb: 'Mends the most wounded ally nearby.',
    mastery: { name: 'Shared Light', cost: 225, text: 'Each heal jumps to a second wounded ally.' },
  },
  lancer: {
    name: 'Lancer', faction: 'dawn', tier: 2, cost: 240, role: 'Cavalry',
    hp: 660, dmg: 46, cd: 1.4, range: 1.1, hitAir: false, speed: 5.2, radius: 0.85, armor: 3, armorType: 'heavy', atk: 'normal', charge: 2.5,
    blurb: 'Opens every fight with a charge for 2.5 times damage.',
    mastery: { name: 'Thundering Charge', cost: 225, text: 'The charge knocks its target into the air.' },
  },
  ballista: {
    name: 'Ballista', faction: 'dawn', tier: 3, cost: 300, role: 'Siege, ground only',
    hp: 360, dmg: 125, cd: 3.6, range: 15, hitAir: false, speed: 2.4, radius: 0.95, armor: 1, armorType: 'heavy', atk: 'siege',
    proj: 'spear', projSpeed: 24, splash: 2.6,
    blurb: 'Breaks buildings and packed crowds from far away.',
    mastery: { name: 'Pitch Fire', cost: 300, text: 'Shots leave the ground burning.' },
  },
  gryphon: {
    name: 'Gryphon Rider', faction: 'dawn', tier: 3, cost: 340, role: 'Flyer, splash',
    hp: 540, dmg: 49, cd: 1.9, range: 5.5, hitAir: true, speed: 4.4, radius: 0.9, armor: 1, armorType: 'light', atk: 'magic', fly: true,
    proj: 'hammer', projSpeed: 20, splash: 1.5,
    blurb: 'Out of reach of every melee unit. Fears piercing shots.',
    mastery: { name: 'Storm Hammers', cost: 300, text: 'Hammers arc lightning to two more enemies.' },
  },
  // ---------- Emberfang ----------
  grunt: {
    name: 'Grunt', faction: 'ember', tier: 1, cost: 110, role: 'Front line',
    hp: 520, dmg: 33, cd: 1.35, ...melee, speed: 3.2, radius: 0.6, armor: 1, armorType: 'heavy', atk: 'normal',
    blurb: 'Tougher and angrier than a Footman, with less armour.',
    mastery: { name: 'Blood Rage', cost: 175, text: 'Attacks 45% faster when below half health.' },
  },
  spear: {
    name: 'Spearhurler', faction: 'ember', tier: 1, cost: 120, role: 'Ranged, hits air',
    hp: 260, dmg: 33, cd: 1.7, range: 8, hitAir: true, speed: 3.2, radius: 0.5, armor: 0, armorType: 'light', atk: 'pierce',
    proj: 'javelin', projSpeed: 20,
    blurb: 'Heavy throws at a shorter range. Kills flyers.',
    mastery: { name: 'Barbed Tips', cost: 200, text: 'Wounds bleed for extra damage over 4 seconds.' },
  },
  shaman: {
    name: 'Shaman', faction: 'ember', tier: 2, cost: 170, role: 'Caster',
    hp: 290, dmg: 28, cd: 2.0, range: 8.5, hitAir: true, speed: 3.0, radius: 0.5, armor: 0, armorType: 'light', atk: 'magic', chain: 3,
    blurb: 'Lightning that jumps between three enemies. Melts heavy armour.',
    mastery: { name: 'Bloodlust', cost: 225, text: 'Sends an ally into a frenzy: 35% faster for 8 seconds.' },
  },
  wolf: {
    name: 'Wolf Rider', faction: 'ember', tier: 2, cost: 200, role: 'Cavalry',
    hp: 660, dmg: 42, cd: 1.05, range: 1.0, hitAir: false, speed: 5.6, radius: 0.85, armor: 2, armorType: 'heavy', atk: 'normal',
    blurb: 'Fast, with quick bites. Great at reaching the back line.',
    mastery: { name: 'Savage Hunger', cost: 225, text: 'Heals for 30% of the damage it deals.' },
  },
  ogre: {
    name: 'Ogre Crusher', faction: 'ember', tier: 3, cost: 320, role: 'Siege, splash',
    hp: 1300, dmg: 92, cd: 2.4, range: 1.2, hitAir: false, speed: 2.7, radius: 1.05, armor: 3, armorType: 'heavy', atk: 'siege', splash: 2.6,
    blurb: 'A walking battering ram. Every slam hits a crowd.',
    mastery: { name: 'Groundbreaker', cost: 300, text: 'Slams throw smaller enemies off their feet.' },
  },
  drake: {
    name: 'Ember Drake', faction: 'ember', tier: 3, cost: 350, role: 'Flyer, splash',
    hp: 630, dmg: 55, cd: 2.0, range: 5.5, hitAir: true, speed: 4.2, radius: 0.95, armor: 1, armorType: 'light', atk: 'magic', fly: true,
    proj: 'fire', projSpeed: 17, splash: 2.0,
    blurb: 'Breathes fire on the crowd below. Fears piercing shots.',
    mastery: { name: 'Lingering Flame', cost: 300, text: 'Fire keeps burning on everyone it touches.' },
  },
  // ---------- Heroes ----------
  aldric: {
    name: 'Aldric', title: 'the Sunblade', faction: 'dawn', hero: true, role: 'Warrior',
    hp: 1150, dmg: 58, cd: 1.35, range: 0.9, hitAir: false, speed: 3.4, radius: 0.7, armor: 4, armorType: 'heavy', atk: 'normal',
    blurb: 'Walks at the front and keeps it standing.',
    skill: { id: 'nova', name: 'Radiant Nova', cd: 9, text: 'A burst of light that heals allies and burns enemies around him.' },
    ult: { id: 'dawnfall', name: 'Dawnfall', cd: 42, text: 'Calls down a pillar of sunlight that stuns, and shields allies nearby.' },
  },
  ysolde: {
    name: 'Ysolde', title: 'the Winter Magister', faction: 'dawn', hero: true, role: 'Mage',
    hp: 680, dmg: 42, cd: 1.7, range: 9.5, hitAir: true, speed: 3.1, radius: 0.6, armor: 1, armorType: 'light', atk: 'magic',
    proj: 'frost', projSpeed: 20,
    blurb: 'Slows whole armies, then drops the sky on them.',
    skill: { id: 'icefall', name: 'Icefall', cd: 11, text: 'Shards of ice rain on an area, damaging and slowing.' },
    ult: { id: 'comet', name: 'Comet', cd: 40, text: 'A burning comet hits the thickest crowd and throws it into the air.' },
  },
  wren: {
    name: 'Wren', title: 'the Hawkeye', faction: 'dawn', hero: true, role: 'Archer',
    hp: 740, dmg: 42, cd: 1.0, range: 10.5, hitAir: true, speed: 3.5, radius: 0.55, armor: 1, armorType: 'light', atk: 'pierce',
    proj: 'arrow', projSpeed: 30,
    blurb: 'The quickest shot on the field. Ruins flyers.',
    skill: { id: 'fan', name: 'Fan of Arrows', cd: 7, text: 'Looses arrows at up to seven enemies at once.' },
    ult: { id: 'hawk', name: 'Spirit Hawk', cd: 38, text: 'A giant spectral hawk sweeps down the lane through everything.' },
  },
  gorrak: {
    name: 'Gorrak', title: 'the Whirling Blade', faction: 'ember', hero: true, role: 'Warrior',
    hp: 1280, dmg: 72, cd: 1.3, range: 0.9, hitAir: false, speed: 3.7, radius: 0.7, armor: 3, armorType: 'heavy', atk: 'normal',
    blurb: 'Jumps into the middle and spins until it is quiet.',
    skill: { id: 'bladestorm', name: 'Bladestorm', cd: 10, text: 'Spins for three seconds, cutting everyone around him.' },
    ult: { id: 'frenzy', name: 'War Frenzy', cd: 40, text: 'Allies nearby attack and move far faster, and drain life.' },
  },
  zulmak: {
    name: 'Zulmak', title: 'the Stormcaller', faction: 'ember', hero: true, role: 'Mage',
    hp: 720, dmg: 48, cd: 1.7, range: 9.5, hitAir: true, speed: 3.1, radius: 0.6, armor: 1, armorType: 'light', atk: 'magic',
    proj: 'spark', projSpeed: 22,
    blurb: 'The more enemies, the better his lightning gets.',
    skill: { id: 'chain', name: 'Chain Lightning', cd: 7.5, text: 'A bolt that leaps through six enemies.' },
    ult: { id: 'storm', name: 'Thunderhead', cd: 42, text: 'A storm cloud hammers an area with lightning for six seconds.' },
  },
  morga: {
    name: 'Morga', title: 'the Earthbreaker', faction: 'ember', hero: true, role: 'Tank',
    hp: 1350, dmg: 56, cd: 1.6, range: 1.0, hitAir: false, speed: 3.1, radius: 0.8, armor: 4, armorType: 'heavy', atk: 'normal',
    blurb: 'Splits the ground open and sends people flying.',
    skill: { id: 'quake', name: 'Rockspine', cd: 9, text: 'A line of stone spikes bursts forward, stunning.' },
    ult: { id: 'eruption', name: 'Eruption', cd: 44, text: 'The ground explodes around her and keeps burning.' },
  },
};

for (const [id, u] of Object.entries(UNITS)) {
  u.id = id;
  if (u.hero) { u.cost = RULES.heroCost; u.tier = 1; }
}

export const FACTIONS = {
  dawn: {
    name: 'Dawnguard', color: 0x3d86f0, css: '#5b9bff',
    text: 'Armour, healing and long range. Forgiving, and strongest when the line holds.',
    units: ['footman', 'crossbow', 'cleric', 'lancer', 'ballista', 'gryphon'],
    heroes: ['aldric', 'ysolde', 'wren'],
  },
  ember: {
    name: 'Emberfang', color: 0xe0452c, css: '#ff6a4a',
    text: 'Big bodies, fast wolves and lightning. Hits hard and does not heal.',
    units: ['grunt', 'spear', 'shaman', 'wolf', 'ogre', 'drake'],
    heroes: ['gorrak', 'zulmak', 'morga'],
  },
};

export const BUILDINGS = {
  tower: { name: 'Watchtower', hp: 2600, dmg: 46, cd: 0.8, range: 11, radius: 1.7, armor: 4, armorType: 'fort', atk: 'pierce', proj: 'orb', projSpeed: 26, hitAir: true, building: true },
  fort: { name: 'Fortress', hp: 6500, dmg: 75, cd: 0.7, range: 13, radius: 3.6, armor: 5, armorType: 'fort', atk: 'normal', proj: 'orb', projSpeed: 26, splash: 1.8, hitAir: true, building: true },
};

export const DIFFICULTY = {
  easy: { name: 'Easy', income: 0.65, think: 3, smart: 0.2, text: 'Learn the units. The enemy earns less gold.' },
  normal: { name: 'Normal', income: 0.9, think: 1.5, smart: 0.6, text: 'A fair fight against a careful opponent.' },
  hard: { name: 'Hard', income: 1.15, think: 0.7, smart: 1, text: 'It counters your army and earns more.' },
  brutal: { name: 'Brutal', income: 1.45, think: 0.4, smart: 1, text: 'You will need a plan, and some luck.' },
};
