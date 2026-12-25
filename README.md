# DirectPunch

A one-on-one browser strategy game against the computer, in the spirit of the Warcraft III map *Direct Strike*. You place units in a camp. Every 30 seconds a copy of the whole camp marches out and fights on its own. Break the enemy fortress to win.

## Play

Play online at https://evgiz0r.github.io/DirectPunch/, or run it yourself:

```
npm start
```

Then open http://localhost:8080. There is nothing to install or build: Node only serves the files, and any static web server works too.

## How it works

- **Two armies.** Dawnguard (armour, healing, range) and Emberfang (big bodies, wolves, lightning), with seven common units, three doctrine units and five heroes each.
- **Coming back.** Each side has a watchtower, a bastion and a fortress. The side being hit earns gold for every point of damage its buildings absorb, and the fortress twice throws back everyone around it.
- **Doctrines.** Going to Tier 2 means picking one of three doctrines for the rest of the match. Each gives a bonus, a stronger bonus at Tier 3, and a unit of its own.
- **Unit upgrades.** Every unit has two rival upgrades. You can only ever take one of them.
- **Heroes** gain levels, cast a skill, learn an ultimate at level 4, and return with the next wave when they fall. At level 2 each picks one of two paths, which grows again at levels 5 and 8.
- **Gold** comes in every second. Gold mines and holding the shrine in the middle raise it. From wave 40 the shrine burns the enemy fortress, so matches end.
- **Counters.** Piercing beats light armour, magic beats heavy armour, siege beats buildings, pikes beat large units. Melee units cannot reach flyers.

| Input | Action |
| --- | --- |
| Click a card, then a tile | Place a unit |
| Click or drag a unit in camp | Sell or move it |
| 1 to 8, Q W E, T G A S | Units, heroes, upgrades for the whole army |
| The button under a unit | Compare and choose its upgrade |
| Drag, arrow keys, wheel | Move and zoom the camera |
| Space | Follow the fight, or return to camp |
| P, M, + and - | Pause, sound, speed |

## Code

- `src/data.js` holds every number: costs, health, damage, timers. Balance changes go here.
- `src/tech.js` holds the choices: doctrines, unit upgrades and hero paths, as plain modifiers.
- `src/sim.js` is the battle, with no graphics in it. `src/ai.js` is the opponent, which plays by the same rules.
- `src/render/` draws it with Three.js. Models (`models.js`), animation (`poses.js`) and effects (`fx.js`) are all code, with no art files.
- `src/ui.js`, `src/audio.js` and `src/main.js` are the interface, the synthesised sound, and the camera, input and frame loop.

```
npm test                 # rules, spells and a full computer match
npm run balance -- 10    # computer against computer, 10 games per pairing
```

`tools/viewer.html` shows every model in any pose while the server is running. Three.js is included in `vendor/` under its MIT licence.

The online version is served by GitHub Pages from the `gh-pages` branch. To update it, push the finished version there.
