# DirectPunch

A one-on-one browser strategy game against the computer, in the spirit of the Warcraft III map *Direct Strike*. You place units in a camp. Every 30 seconds a copy of the whole camp marches out and fights on its own. Break the enemy fortress to win.

## Play

Play online at https://evgiz0r.github.io/DirectPunch/, or run it yourself:

```
npm start
```

Then open http://localhost:8080. There is nothing to install or build: Node only serves the files, and any static web server works too.

## How it works

- **Two armies.** Dawnguard (armour, healing, range) and Emberfang (big bodies, wolves, lightning), six units and three heroes each.
- **Gold** comes in every second. Gold mines and holding the shrine in the middle raise it. Destroying a watchtower pays 250.
- **Tiers.** Tier 2 and 3 unlock stronger units, another hero and higher upgrades.
- **Heroes** gain levels, cast a skill, learn an ultimate at level 4, and return with the next wave when they fall.
- **Upgrades.** Weapons, armour, and one mastery (the star on each card) that changes how a unit fights.
- **Counters.** Piercing beats light armour and flyers, magic beats heavy armour, siege beats buildings. Melee units cannot reach flyers.

| Input | Action |
| --- | --- |
| Click a card, then a tile | Place a unit |
| Click or drag a unit in camp | Sell or move it |
| 1 to 6, Q W E, T G A S | Units, heroes, upgrades |
| Drag, arrow keys, wheel | Move and zoom the camera |
| Space | Follow the fight, or return to camp |
| P, M, + and - | Pause, sound, speed |

## Code

- `src/data.js` holds every number: costs, health, damage, timers. Balance changes go here.
- `src/sim.js` is the battle, with no graphics in it. `src/ai.js` is the opponent, which plays by the same rules.
- `src/render/` draws it with Three.js. Models (`models.js`), animation (`poses.js`) and effects (`fx.js`) are all code, with no art files.
- `src/ui.js`, `src/audio.js` and `src/main.js` are the interface, the synthesised sound, and the camera, input and frame loop.

```
npm test                 # rules, spells and a full computer match
npm run balance -- 10    # computer against computer, 10 games per pairing
```

`tools/viewer.html` shows every model in any pose while the server is running. Three.js is included in `vendor/` under its MIT licence.

The online version is served by GitHub Pages from the `gh-pages` branch. To update it, push the finished version there.
