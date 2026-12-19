# MineMiner

[![CI](https://github.com/Simiacryptus/mineminer/actions/workflows/ci.yml/badge.svg)](https://github.com/Simiacryptus/mineminer/actions/workflows/ci.yml)
[![Play on GitHub Pages](https://img.shields.io/badge/Play-GitHub%20Pages-brightgreen)](https://simiacryptus.github.io/mineminer/)
[![Cognotik Games](https://img.shields.io/badge/Arcade-Cognotik%20Games-blue)](https://games.cognotik.com/games/mineminer/)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

> **Chip away at a 3D stone vault block by block, reading glowing number clues floating in mid-air to mark and defuse hidden mines—from orbit or inside the tunnels you carve.**

![MineMiner screenshot](demo/series/01-vault-basics/screenshots/02-cascade-carved.webp)

## Play Online

- **Play this repo (GitHub Pages):** https://simiacryptus.github.io/mineminer/
- **Play in the arcade:** https://games.cognotik.com/games/mineminer/
- **Player guide & game overview:** See [`COGNOTIK.md`](COGNOTIK.md).

## Quick Start (Local Development)

Requires **Node.js 20+** ([download here](https://nodejs.org/)).

```bash
git clone https://github.com/Simiacryptus/mineminer.git
cd mineminer
./setup
./serve
```

Open **http://localhost:8080** in your browser.
_(On Windows PowerShell/CMD, run `npm run setup` and `npm run serve`.)_

## Fork & Make It Yours

This repo is designed to be forked, customized, and self-hosted for free on GitHub Pages:

1. Click **Fork** at the top right of this repository.
2. In your fork, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Push any change to `main` — your live playable version will automatically deploy to `https://<your-username>.github.io/mineminer/`!

### Easy First Tweaks (5-Minute Experiments)

- **Change the colors & themes:** Edit `theme.themecad.js` and run `npm run solve:theme` to regenerate `styles/tokens.css` and `src/core/theme-manifest.js`.
- **Customize the procedural soundtrack:** Edit `audio/soundtrack.tartlet` and validate it with `npm run check:audio`.
- **Tweak vault presets & difficulty:** Adjust default dimensions, mine counts, or neighbour weights in `src/game/LevelDefs.js` and `src/core/settings.js`.
- **Experiment with 3D tessellations & quantum grace:** Explore `src/game/Tessellation.js`, `src/game/Board.js`, and `src/game/Solver.js`, and add matching unit tests in `tests/`.

## Project Map

```text
├── index.html          # Main entry page, CSP, and theme bootstrap
├── styles/             # Generated tokens.css, main layout, and HUD styles
├── src/
│   ├── main.js         # Browser entrypoint
│   ├── game/           # Pure 3D grid, tessellations, board rules, and quantum solver
│   ├── core/           # App controller, settings, RNG, event bus, and theme sync
│   ├── render/         # Three.js block instancing, floating digits, and X-ray views
│   ├── input/          # Orbit & first-person miner camera controls and ray picking
│   ├── ui/             # HUD controls and overlays
│   └── audio/          # Tartlet adaptive soundtrack and Web Audio SFX engine
├── audio/              # Procedural .tartlet soundtrack source
├── tests/              # Fast unit tests (run with ./test)
├── e2e/                # Playwright browser tests & narrated demo scripts
├── scripts/            # Standalone dist builder (build.mjs)
├── vendor/             # Local vendored Tartlet player runtime
├── theme.themecad.js   # ThemeCAD color palette definitions
├── COGNOTIK.md         # Player-facing arcade description
├── setup / serve / build / test / check  # Standard lifecycle scripts
└── .github/workflows/  # CI validation & GitHub Pages auto-deploy
```

## Scripts

| Command   | Windows / npm   | What it does                                            |
| :-------- | :-------------- | :------------------------------------------------------ |
| `./setup` | `npm run setup` | Checks Node version and installs dev dependencies       |
| `./serve` | `npm run serve` | Starts local dev server at `http://localhost:8080`      |
| `./test`  | `npm test`      | Runs fast unit tests (`./test --coverage` for coverage) |
| `./build` | `npm run build` | Builds standalone static bundle in `dist/`              |
| `./check` | `npm run check` | Runs format, lint, theme/audio checks, tests, and build |

## Contributing & License

Ideas, bug reports, new vault presets, and pull requests are all welcome! See [`CONTRIBUTING.md`](CONTRIBUTING.md) for a beginner-friendly walkthrough.

Licensed under the [Apache License 2.0](LICENSE).
