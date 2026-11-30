# Wild Fury: Concrete Reckoning

A slingshot physics game. Wildlife takes the land back from overeager developers.

## Play

Open `index.html` in a browser. Nothing to install or build.

To make it installable on a phone (home-screen icon, works offline), host this folder on any static web host over HTTPS.

## What is in the game

- 36 campaign sites across 6 worlds, each world adding something new (glass, propane, rock terraces, steel, crane platforms, the CEO).
- 6 animals, unlocked through the campaign, each with a mid-air move and a material it beats.
- Daily Site: one generated site per day (UTC), the same for everyone.
- Endless Sites: generated sites that get harder, built from the animals you have unlocked.
- Stars, best scores, world gates, pause, settings, and saved progress (in the browser's local storage).
- All art is drawn in code and all sound and music is synthesized. There are no image or audio files besides the app icons.

## Files

| File | Purpose |
|---|---|
| `js/data.js` | Animals, materials, developers, worlds, tuning constants |
| `js/levels.js` | Level builder, the 36 campaign sites, the site generator, daily site |
| `js/game.js` | Simulation: rigid-body physics, special moves, scoring, win and lose rules |
| `js/render.js` | All drawing |
| `js/audio.js` | Sound effects and music |
| `js/save.js` | Progress and settings |
| `js/app.js` | Menus, input, camera, game loop |
| `sw.js`, `manifest.webmanifest`, `icons/` | Install and offline support. Bump `VERSION` in `sw.js` when files change. |

## Tests

The tests need Node and Playwright with Chromium.

- `node tests/sim.js` checks every level for overlapping blocks and confirms nothing moves or breaks before the first shot.
- `node tests/solve.js` runs a look-ahead bot that must win every campaign level and a sample of generated sites. Its scores set the star thresholds (`TUNE` in `js/levels.js`).
- `node tests/ui.js` drives the real page: menus, a mouse shot, pause, results, saving, unlocks, phone layout.
- `node tests/make-icons.js` redraws the app icons.
