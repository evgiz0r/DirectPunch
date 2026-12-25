// The choices that shape a match: doctrines (one per army, taken with Tier 2),
// two rival upgrades for every unit, and two paths for every hero.
//
// Each choice is a small set of modifiers. Keys in MUL multiply, all others add:
//   armor, range, splash, chain, healN     plain additions
//   leech, block, thorns, pierce, regen    fractions (0.2 = 20%; regen is of max health per second)
//   big, fortB, airB, heroB                extra damage against large units, buildings, flyers, heroes
//   bleed, burn                            damage per second left on whoever is hit
//   slow, toss, stunC                      seconds slowed, seconds thrown, chance to stun
//   frenzy                                 extra attack speed below half health
//   guard                                  shield on arrival, as a fraction of health
//   count, skHaste, auraArmor, auraDmg, auraHeal   hero skills and auras
export const MUL = new Set(['hp', 'dmg', 'rate', 'speed', 'cost', 'sk', 'skCd', 'skR', 'ultP', 'ultCd']);

export const SPEC_COST = { 1: 175, 2: 225, 3: 300 };
export const PATH_LEVELS = [2, 5, 8];

// `who` decides which units a doctrine touches.
export const DOCTRINES = {
  dawn: {
    shield: { name: 'Order of the Shield', unit: 'templar', icon: 'shield', style: 'Outlast them', text: 'Melee units gain 2 armour.', text3: 'Melee units gain 15% health.', who: (u) => u.range < 3, mods: { armor: 2 }, mods3: { hp: 1.15 } },
    arcane: { name: 'Arcane College', unit: 'battlemage', icon: 'star', style: 'Win with spells', text: 'Magic units deal 15% more damage and hero skills hit 15% harder.', text3: 'Magic units attack 20% faster and hero skills recharge 15% faster.', who: (u) => u.hero || u.atk === 'magic', mods: { dmg: 1.15, sk: 1.15, ultP: 1.15 }, mods3: { rate: 1.2, skCd: 0.85, ultCd: 0.85 }, heroSkills: true },
    sky: { name: 'Sky Reach', unit: 'falcon', icon: 'wing', style: 'Own the air', text: 'Flyers cost 20% less and ranged units gain 1 range.', text3: 'Flyers gain 25% health and attack 20% faster.', who: (u) => u.fly || u.range > 3, mods: { range: 1 }, fly: { cost: 0.8 }, fly3: { hp: 1.25, rate: 1.2 } },
  },
  ember: {
    blood: { name: 'Blood Pact', unit: 'berserker', icon: 'blood', style: 'Never stop attacking', text: 'Melee units heal for 16% of the damage they deal.', text3: 'Melee units attack 20% faster.', who: (u) => u.range < 3, mods: { leech: 0.16 }, mods3: { rate: 1.2 } },
    spirit: { name: 'Spirit Circle', unit: 'bonecaller', icon: 'skull', style: 'Bury them in the dead', text: 'Magic units deal 15% more damage, and 15% of your fallen rise as skeletons.', text3: '30% of your fallen rise, and hero skills hit 15% harder.', who: (u) => u.hero || u.atk === 'magic', mods: { dmg: 1.15 }, mods3: { sk: 1.15, ultP: 1.15 }, raise: 0.15, raise3: 0.3, heroSkills: true },
    beast: { name: 'Beast Pens', unit: 'rhino', icon: 'claw', style: 'Trample the line', text: 'Mounts and flyers cost 15% less.', text3: 'Mounts and flyers gain 20% health and move 15% faster.', who: (u) => u.beast, mods: { cost: 0.85 }, mods3: { hp: 1.2, speed: 1.15 } },
  },
};

const S = (name, style, text, mods) => ({ name, style, text, mods });

export const SPECS = {
  footman: [S('Shield Wall', 'Tougher', 'Blocks half the damage of ranged attacks.', { block: 0.5 }), S('Swordmaster', 'Hits harder', '40% more damage, but 1 less armour.', { dmg: 1.4, armor: -1 })],
  pikeman: [S('Phalanx', 'Tougher', '25% more health and 2 armour.', { hp: 1.25, armor: 2 }), S('Beast Slayer', 'Hunts large units', 'Another 100% damage against large units.', { big: 1 })],
  crossbow: [S('Punching Bolts', 'Hits crowds', 'Bolts pass through and hit a second enemy for 70%.', { pierce: 0.7 }), S('Sky Hunter', 'Hunts flyers', '2 more range and 75% more damage against flyers.', { range: 2, airB: 0.75 })],
  cleric: [S('Shared Light', 'More healing', 'Each heal jumps to a second wounded ally.', { healN: 1 }), S('Battle Prayer', 'Buffs damage', 'Allies near a Cleric deal 12% more damage. Does not stack.', { auraDmg: 0.12 })],
  lancer: [S('Thundering Charge', 'Disrupts', 'The charge throws its target into the air.', { toss: 0.8 }), S('Heavy Barding', 'Tougher', '30% more health and 2 armour.', { hp: 1.3, armor: 2 })],
  ballista: [S('Pitch Fire', 'Hits crowds', 'Shots leave the ground burning.', { fireZone: 1 }), S('Wall Breaker', 'Hunts buildings', '60% more damage against buildings and 2 more range.', { fortB: 0.6, range: 2 })],
  gryphon: [S('Storm Hammers', 'Hits crowds', 'Hammers arc lightning to two more enemies.', { arc: 2 }), S('Iron Feathers', 'Tougher', '25% more health and 4 armour.', { hp: 1.25, armor: 4 })],
  templar: [S('Holy Bulwark', 'Tougher', 'Arrives with a shield worth 40% of its health.', { guard: 0.4 }), S('Judgement', 'Disrupts', '25% chance to stun for a second.', { stunC: 0.25 })],
  battlemage: [S('Frost Lore', 'Slows', 'Blasts slow everyone hit for 1.5 seconds.', { slow: 1.5 }), S('Fire Lore', 'Hits harder', 'Blasts are 40% wider and leave enemies burning.', { splash: 0.7, burn: 10 })],
  falcon: [S('Rending Dive', 'Damage over time', 'Wounds bleed for 14 damage a second.', { bleed: 14 }), S('Swift Wings', 'Faster', 'Attacks 35% faster and flies 20% faster.', { rate: 1.35, speed: 1.2 })],

  grunt: [S('Blood Rage', 'Hits harder', 'Attacks 45% faster when below half health.', { frenzy: 0.45 }), S('Thick Hide', 'Tougher', '30% more health.', { hp: 1.3 })],
  spear: [S('Barbed Tips', 'Damage over time', 'Wounds bleed for 9 damage a second.', { bleed: 9 }), S('Skewer', 'Hunts large units', '50% more damage against large units and flyers.', { big: 0.5, airB: 0.5 })],
  sapper: [S('Bigger Barrels', 'Hits crowds', 'Explosions are 40% wider and 25% stronger.', { splash: 0.9, dmg: 1.25 }), S('Tar Bombs', 'Slows', 'Explosions slow everyone hit for 3 seconds.', { slow: 3 })],
  shaman: [S('Bloodlust', 'Buffs allies', 'Sends an ally into a frenzy: 35% faster for 8 seconds.', { lust: 1 }), S('Forked Lightning', 'Hits crowds', 'Lightning jumps to two more enemies.', { chain: 2 })],
  wolf: [S('Savage Hunger', 'Tougher', 'Heals for 30% of the damage it deals.', { leech: 0.3 }), S('Pack Hunters', 'Hunts the back line', '60% more damage against light armour.', { lightB: 0.6 })],
  ogre: [S('Groundbreaker', 'Disrupts', 'Slams throw smaller enemies off their feet.', { toss: 0.6 }), S('Demolisher', 'Hunts buildings', '60% more damage against buildings.', { fortB: 0.6 })],
  drake: [S('Lingering Flame', 'Damage over time', 'Fire keeps burning on everyone it touches.', { burn: 14 }), S('Elder Scales', 'Tougher', '25% more health and 4 armour.', { hp: 1.25, armor: 4 })],
  berserker: [S('Whirling Axes', 'Hits crowds', 'Every swing hits everyone close by.', { splash: 1.6 }), S('Deathless', 'Tougher', 'Heals for another 25% of the damage it deals.', { leech: 0.25 })],
  bonecaller: [S('Mass Grave', 'More skeletons', 'Raises two skeletons at a time.', { count: 1 }), S('Withering', 'Slows', 'Attacks slow for 2 seconds and deal 25% more damage.', { slow: 2, dmg: 1.25 })],
  rhino: [S('War Drums', 'Buffs damage', 'Allies nearby deal 15% more damage. Does not stack.', { auraDmg: 0.15 }), S('Spiked Plates', 'Tougher', 'Returns 35% of melee damage and gains 3 armour.', { thorns: 0.35, armor: 3 })],
};

const P = (name, style, ...stages) => ({ name, style, stages: stages.map(([text, mods]) => ({ text, mods })) });

export const PATHS = {
  aldric: [
    P('Guardian', 'Protects the army', ['Allies nearby gain 3 armour.', { auraArmor: 3 }], ['Radiant Nova heals 60% more.', { healP: 0.6 }], ['35% more health, and he recovers 1.5% of it every second.', { hp: 1.35, regen: 0.015 }]),
    P('Judge', 'Fights at the front', ['30% more damage.', { dmg: 1.3 }], ['Every swing hits a small area.', { splash: 2 }], ['Dawnfall is 50% stronger and returns 25% sooner.', { ultP: 1.5, ultCd: 0.75 }])],
  ysolde: [
    P('Deep Winter', 'Controls the field', ['Icefall covers a 30% wider area.', { skR: 1.3 }], ['Her attacks slow for 1.5 seconds.', { slow: 1.5 }], ['Icefall returns 40% sooner.', { skCd: 0.6 }]),
    P('Starcaller', 'One huge spell', ['Comet is 35% stronger.', { ultP: 1.35 }], ['Comet returns 30% sooner.', { ultCd: 0.7 }], ['Her attacks explode and hit an area.', { splash: 2.2 }])],
  wren: [
    P('Sharpshooter', 'Kills big targets', ['2 more range and 50% more damage against large units.', { range: 2, big: 0.5 }], ['50% more damage against heroes and flyers.', { heroB: 0.5, airB: 0.5 }], ['40% more damage.', { dmg: 1.4 }]),
    P('Volley', 'Clears crowds', ['Fan of Arrows is 30% stronger.', { sk: 1.3 }], ['Fan of Arrows returns 35% sooner.', { skCd: 0.65 }], ['Every arrow passes through to a second enemy.', { pierce: 0.8 }])],
  brannoc: [
    P('Fortifier', 'More turrets', ['Turrets are 50% stronger.', { sk: 1.5 }], ['Field Turret returns 30% sooner.', { skCd: 0.7 }], ['Builds two turrets at a time.', { count: 1 }]),
    P('Bombardier', 'Breaks buildings', ['His shots explode and hit an area.', { splash: 1.8 }], ['60% more damage against buildings.', { fortB: 0.6 }], ['Bombardment is 50% stronger and returns 25% sooner.', { ultP: 1.5, ultCd: 0.75 }])],
  maelis: [
    P('Mercy', 'Keeps everyone alive', ['Mending Light heals 35% more.', { healP: 0.35 }], ['Allies nearby recover 7 health a second.', { auraHeal: 7 }], ['Second Dawn brings back three more fallen.', { count: 3 }]),
    P('Zeal', 'Makes the army deadly', ['Allies nearby deal 12% more damage.', { auraDmg: 0.12 }], ['Mending Light also speeds up everyone it heals.', { skHaste: 4 }], ['Mending Light returns 35% sooner.', { skCd: 0.65 }])],
  gorrak: [
    P('Hurricane', 'Lives in the crowd', ['Bladestorm lasts 1.5 seconds longer.', { spin: 1.5 }], ['Heals for 25% of the damage he deals.', { leech: 0.25 }], ['Bladestorm is 40% wider and 25% stronger.', { skR: 1.4, sk: 1.25 }]),
    P('Warlord', 'Leads the army', ['Allies nearby deal 12% more damage.', { auraDmg: 0.12 }], ['Allies nearby gain 2 armour.', { auraArmor: 2 }], ['War Frenzy returns 35% sooner.', { ultCd: 0.65 }])],
  zulmak: [
    P('Conductor', 'Constant lightning', ['Chain Lightning jumps three more times.', { count: 3 }], ['Chain Lightning returns 30% sooner.', { skCd: 0.7 }], ['His attacks arc to two more enemies.', { arc: 2 }]),
    P('Tempest', 'One huge storm', ['Thunderhead is 35% stronger.', { ultP: 1.35 }], ['His attacks have a 25% chance to stun.', { stunC: 0.25 }], ['Thunderhead returns 35% sooner.', { ultCd: 0.65 }])],
  morga: [
    P('Mountain', 'Cannot be moved', ['25% more health.', { hp: 1.25 }], ['Returns 35% of melee damage.', { thorns: 0.35 }], ['5 armour, and she recovers 1.5% health every second.', { armor: 5, regen: 0.015 }]),
    P('Magma', 'Burns everything', ['Her attacks leave enemies burning.', { burn: 28 }], ['Rockspine is 40% stronger.', { sk: 1.4 }], ['Eruption is 40% stronger and returns 25% sooner.', { ultP: 1.4, ultCd: 0.75 }])],
  vexa: [
    P('Gravelord', 'Leads the dead', ['Raise Dead brings one more skeleton.', { count: 1 }], ['Skeletons are 40% stronger.', { sk: 1.4 }], ['Raise Dead returns 35% sooner.', { skCd: 0.65 }]),
    P('Bloodwitch', 'Drains the living', ['Heals for 30% of the damage she deals.', { leech: 0.3 }], ['Soul Harvest covers a 25% wider area and is 25% stronger.', { ultR: 0.25, ultP: 1.25 }], ['Soul Harvest returns 35% sooner.', { ultCd: 0.65 }])],
  throk: [
    P('Alpha', 'Bigger packs', ['Call the Pack brings one more wolf.', { count: 1 }], ['Wolves are 40% stronger.', { sk: 1.4 }], ['Call the Pack returns 30% sooner.', { skCd: 0.7 }]),
    P('Hunter', 'Kills big targets', ['75% more damage against large units.', { big: 0.75 }], ['Wounds bleed for 26 damage a second.', { bleed: 26 }], ['Stampede is 40% stronger and returns 25% sooner.', { ultP: 1.4, ultCd: 0.75 }])],
};
