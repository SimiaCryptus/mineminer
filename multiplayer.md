# MineMiner — Multiplayer Design

> **Pattern:** 1. Communal Shared Board (`coop`) & 4. Seeded Race (`race`)  
> **Players:** 2–6 (default 4, server cap 16)  
> **Server Primitives Used:** Monotonic `seq`, Ring Buffer (`?since=seq`), Atomic `claimKey` (`coop`), Host `state:snapshot` fallback (`coop`)  
> **Hosting / Origin:** `games.cognotik.com/games/mineminer/` (same-origin `/api/mp/*` & `/ws/mp/*`, zero CSP changes)

---

## 1. Concept & Player Experience

Friends share a single `?room=<serverTag>-<roomCode>` link from `<cognotik-game-bar>` and drop directly into the same 3D stone vault (or Classic 2D board) with zero setup:

- **Co-op Vault Dig (`coop`):** Every player orbits or walks inside the same 3D vault simultaneously, carving from different faces and layers. Strikes, cascades, defusals, and color-coded player flags appear live on everyone's board in identical order. Players share the vault's life pool (and optional Quantum Grace collapses), turning a large `10×10×10` or faceted (`fcc`/`bcc`/`hex`) vault into a collaborative excavation with per-player contribution tallies (safe blocks cleared, mines defused, mistakes).
- **Seeded Speedrun Race (`race`):** Every player receives an independent local vault generated from the exact same `(spec, seed, weights)` and races to clear all safe blocks fastest. A compact live leaderboard in the HUD shows each rival's clearance `%`, remaining lives, and final time/status.

**Explicitly NOT synced:** Camera orbit angles, `MinerController` first-person walk position/look vectors, hover `Highlighter` cursors, `layerFocus` isolation (`1–9`), Alt X-ray toggles, local theme/audio preferences, and per-frame particle/shake animations. Each player inspects the vault from their own angle at 60 fps locally.

---

## 2. Codebase Readiness Audit

| Area                          | Current State in `games/mineminer/`                                                                                                                                                                                                                                                                                                                                                                                | Multiplayer Readiness & Gaps                                                                                                                                                                                                                  |
| :---------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Architecture**              | Zero-bundler ES modules + Three.js importmap (`src/main.js` → `src/core/App.js`). Pure logic cleanly decoupled from Three.js/DOM in `src/game/` (`Grid.js`, `Board.js`, `MineGenerator.js`, `Solver.js`, `GameState.js`, `LevelDefs.js`, `Tessellation.js`).                                                                                                                                                       | **High.** `Board` already implements event-sourced `applyAction(action)`, `replay(log)`, `snapshot()`, and `restore(s)` (`Board.js:272-280, 424-466`).                                                                                        |
| **Game Modes & URL Settings** | Signature 3D (`cubic`, `hex`, `fcc`, `bcc`; `w/d/h/mines`, `edgeWeight`, `cornerWeight`, `cascade`, `lives`, `quantumLives`, `safeFirstStrike`, `strictMarks`) and Classic 2D (`?classic=1&diff=beginner\|intermediate\|expert`). Hash encodes `#w=&d=&h=&m=&t=&seed=&we=&wc=`. `App.js:53` already checks `p.has('room')` to auto-skip the Welcome overlay.                                                       | **Minor gap:** `App.js:206` binds `hashchange → startFromHash()`; in a room, server config must override local hash restarts. `KeyR`/`KeyN` (`App.js:496-501`) and local `undo` (`KeyZ`, `App.js:502`) must be gated in multiplayer.          |
| **RNG & Seeding**             | `src/core/rng.js` provides deterministic `mulberry32` + `hashString` with serializable `.state`. `placeMines()` (`MineGenerator.js`) and `Board.rng` (`rngFromSeed(\`${seed}:relocate\`)`for`relocateMinesAwayFrom`and`Solver.js`quantum collapses) are **100% seeded**. Only`App.js:645`(SFX crunch probability),`Scene.js:285-287`(camera shake), and`rng.js:58-59` (`randomSeedString()`) call `Math.random()`. | **Zero gameplay `Math.random()` bugs.** However, in `coop`, `relocateMinesAwayFrom` and `Board.collapse()` mutate `Board.rng` sequentially — all clients **must** apply `coop` actions in canonical server `seq` order to stay bit-identical. |
| **Local 2P / AI Hooks**       | None (`Solver.js` is a constraint solver for Quantum Grace, not an AI opponent).                                                                                                                                                                                                                                                                                                                                   | N/A — clean slate for `src/core/multiplayer.js`.                                                                                                                                                                                              |
| **CSP & Game Bar**            | `index.html:7` sets `connect-src 'self' https://cdn.jsdelivr.net`. `<cognotik-game-bar>` is injected (`index.html:137-140`). `styles/hud.css:17-26` already offsets `.hud-tl`/`.hud-tr` using `--cognotik-bar-height` and `--cognotik-safe-left`. `MarkRenderer.js` uses `THREE.InstancedMesh` for flags.                                                                                                          | **Zero CSP changes.** `MarkRenderer.flag` can support per-player flag colors via `setColorAt(i, color)` with minimal code.                                                                                                                    |

---

## 3. Multiplayer Modes & Rules

### Mode 1: Co-op Vault Dig (`coop`, default)

- **Setup:** Host picks vault settings (Signature 3D or Classic 2D); server generates `seed`. All players initialize identical `Grid` + `Board` instances.
- **Turn / Claim Rules:** Free-for-all simultaneous digging (`turnMode: false`). Local clicks do **not** immediately mutate `Board`; instead, they emit `voxel:strike`, `voxel:mark`, or `voxel:probe` to the bus and apply upon receiving the server-sequenced echo (~30–80 ms RTT).
- **Shared Pool & Scoring:** Lives (`board.lives`) and Quantum Lives (`board.quantumLives`) are shared across the team. Each client tracks a deterministic per-player tally derived solely from `ev.senderId` on echoed actions: `+1` per safe block revealed (including cascade cells triggered by that player), `+3` per mine defused, `-1` mistake counter on misfire/detonation.
- **Win / Loss:** Team wins when `board.isWon()` (`minedSafe >= safeTotal`), triggering `Overlay.showEnd()` with a team breakdown sorted by contribution. Team loses if shared `board.lives` hits `0`. Host can trigger a room-wide rematch (`match:restart`).

### Mode 2: Seeded Speedrun Race (`race`)

- **Setup:** All players build independent local `Board` instances from the room's `(settings, seed)`. To ensure fair starts, `safeFirstStrike` is respected per player (or disabled via room setting for identical raw mine layouts), `undo` is locked `false`, and `GameState.pause()` on tab blur/settings is disabled.
- **Start / Progress:** Host clicks **Start Race** (emits `match:start` with a 3-second countdown, or auto-starts on first strike when 2+ players are ready). Each client broadcasts `race:progress` at ≤ 1 Hz (or immediately on life loss / win / loss).
- **Win / Scoring:** Ranked by: (1) `won` before `lost`/unfinished, (2) lowest `timeMs` (which includes `GameState`'s `+10s` misfire / `+30s` detonation penalties), (3) fewest mistakes/collapses.

---

## 4. Room Settings, Determinism & URL Format

`getSettings()` returns the subset of `App.settings` + `App.spec` that defines board geometry and rules (excluding local-only preferences like `theme`, `volume`, `effects`, `colourblind`, `hideSatisfied`, `reducedMotion`):

```js
{
  classicMode: false,         // true -> Classic 2D (h=1, cubic, lives=1, quantumLives='0')
  classicPreset: 'intermediate',
  w: 8, d: 8, h: 8, mines: 30,
  tess: 'cubic',              // 'cubic' | 'hex' | 'fcc' | 'bcc'
  edgeWeight: 1,              // 0 | 0.5 | 1
  cornerWeight: 0.5,          // 0 | 0.5 | 1
  cascade: 'on',              // 'on' | 'off' | 'single-layer'
  lives: '3',                 // '1' | '2' | '3' | '5' | 'inf'
  quantumLives: '2',          // '0' | '1' | '2' | '3' | '5' | 'inf'
  safeFirstStrike: true,
  strictMarks: true
}
```

- **Fairness via `seed`:** The server's 64-bit `seed` is converted to a canonical string `mp-<seed>` and passed to `startBoard(spec, seed)`. Both `placeMines(grid, spec.mines, rngFromSeed(seed))` and `Board.rng = rngFromSeed(\`${seed}:relocate\`)`consume only`mulberry32`. In `coop`, every client replays actions in exact `seq` order, so even first-strike relocation and Quantum Grace (`Solver.js`) produce identical `grid.content`, `grid.counts`, and `board.pinned` on every machine.
- **Example Share URL:**
  `https://games.cognotik.com/games/mineminer/?room=k4x9m2-7p2q8r#w=8&d=8&h=8&m=30&t=cubic&we=1&wc=0.5`
  (Query param `?room=` triggers `autostart` in `App.js:53` and lazy-loads `js/multiplayer.js`; `<cognotik-game-bar>` joins the room and invokes `applyRoomConfig`, which supersedes any hash values.)

---

## 5. Event Bus Protocol

| Event `type`     | Direction              | `claimKey` / `turnMode`                     | Payload JSON                                                                                                     | Rate / Frequency                   |
| :--------------- | :--------------------- | :------------------------------------------ | :--------------------------------------------------------------------------------------------------------------- | :--------------------------------- |
| `voxel:strike`   | C → Room (`coop`)      | `claimKey: "dig:<cell>"`                    | `{ "cell": 142 }`                                                                                                | On click (~0.5–3/s)                |
| `voxel:mark`     | C → Room (`coop`)      | `claimKey: "mark:<cell>:<epoch>"`           | `{ "cell": 142, "epoch": 0 }`                                                                                    | On right-click (~0.5–2/s)          |
| `voxel:probe`    | C → Room (`coop`)      | None (`seq`-ordered; stale probe is `noop`) | `{ "cell": 142 }`                                                                                                | On middle-click (~0.5/s)           |
| `state:snapshot` | Host → Target (`coop`) | None (up to 16 KB cap)                      | `{ "seq": 540, "rngState": 182931, "contentB64": "...", "stateB64": "...", "pinnedB64": "...", "stats": {...} }` | Only on late-join when `seq > 450` |
| `match:start`    | Host → Room (`race`)   | `claimKey: "start:<round>"`                 | `{ "round": 1, "startAtMs": 1765396520000 }`                                                                     | Once per round                     |
| `race:progress`  | C → Room (`race`)      | None                                        | `{ "pct": 64, "minedSafe": 308, "lives": 2, "timeMs": 42100, "status": "playing" }`                              | ≤ 1 Hz (or on status change)       |
| `race:finish`    | C → Room (`race`)      | `claimKey: "fin:<round>:<uid>"`             | `{ "won": true, "timeMs": 81400, "misfires": 0, "detonations": 0, "collapses": 1 }`                              | Once per player/round              |
| `match:restart`  | Host → Room (both)     | `claimKey: "restart:<round>"`               | `{ "round": 2, "seed": "mp-94827103", "settings": {...} }`                                                       | On host rematch click              |

**Reconnect & Replay (`?since=seq`):**

- On disconnect/reload, the SDK reconnects to `/ws/mp/rooms/:roomId?since=<lastSeq>`.
- If all missed events are in the server's ~500-event ring buffer, the client replays `voxel:strike` / `voxel:mark` / `voxel:probe` silently via `board.applyAction(...)` (suppressing `sfx` and cascade delays during catch-up) and calls `view.syncAll()`.
- If `seq` has wrapped past the ring buffer on a huge vault, the rejoining client requests a host `state:snapshot` (a `10×10×10` vault's `content` + `state` + `pinned` TypedArrays total 3 KB raw / ~4 KB base64 — well under the 16 KB host snapshot limit) and hydrates via `board.restore(...)`.

---

## 6. Client Integration Plan

### Files to Add / Modify

1. **Add `src/core/multiplayer.js`** — Self-contained adapter (~120 lines) that registers with `window.CognotikMultiplayer`, routes `coop` intents through the bus, tracks per-player scores/flag owners, and throttles `race:progress` heartbeats.
2. **Modify `src/core/App.js`** —
   - Wire `this.mp = new MultiplayerBridge(this)` in `constructor`.
   - In `handleIntent()` (`App.js:408`): if `this.mp.isCoop()`, forward `{ type, cell }` to `this.mp.sendIntent(...)` instead of mutating `this.board` directly.
   - Disable `undo()` (`App.js:661`), `KeyR`/`KeyN` non-host restarts (`App.js:496-501`), `hashchange` auto-restarts (`App.js:206`), and `visibilitychange` timer pausing (`App.js:194`) while in a multiplayer room.
3. **Modify `src/render/MarkRenderer.js`** — Accept optional `ownerColor` per cell and call `this.flag.setColorAt(i, color)` (setting `this.flag.instanceColor.needsUpdate = true`) so teammates' flags are visually distinct in `coop`.
4. **Modify `src/ui/Hud.js` & `styles/hud.css`** — Add a compact `.mp-standings` strip docked below `.hud-tl` (or right-aligned below `.hud-tr`), respecting existing `--cognotik-bar-height` / `--cognotik-safe-left` clearance and ThemeCAD tokens (`--panel`, `--border-muted`, `--fg`, `--accent`, `--accent2`, `--success`, `--danger`).

### Registration Sketch (`src/core/multiplayer.js`)

```js
window.CognotikMultiplayer?.registerGame({
  gameId: 'mineminer',
  modes: [
    { id: 'coop', label: 'Co-op Vault Dig', minPlayers: 2, maxPlayers: 6 },
    { id: 'race', label: 'Seeded Speedrun Race', minPlayers: 2, maxPlayers: 6 },
  ],
  getSettings: () => ({
    classicMode: app.settings.classicMode,
    classicPreset: app.settings.classicPreset,
    w: app.spec.w,
    d: app.spec.d,
    h: app.spec.h,
    mines: app.spec.mines,
    tess: app.spec.tess,
    edgeWeight: app.settings.edgeWeight,
    cornerWeight: app.settings.cornerWeight,
    cascade: app.settings.cascade,
    lives: app.settings.lives,
    quantumLives: app.settings.quantumLives,
    safeFirstStrike: app.settings.safeFirstStrike,
    strictMarks: app.settings.strictMarks,
  }),
  applyRoomConfig: ({ settings, seed, mode, isHost }) => {
    bridge.enterRoom({ settings, seed, mode, isHost });
    const spec = settings.classicMode
      ? classicLevel(settings.classicPreset)
      : customLevel(settings);
    app.applySettings({ ...app.settings, ...settings, undo: false }, { restart: false });
    app.startBoard(spec, `mp-${seed}`, { keepOverlay: false });
  },
  onEvent: (ev) => bridge.handleEvent(ev),
  onPresence: (players) => bridge.updateRoster(players),
});
```

---

## 7. Edge Cases & Verification

- **Simultaneous Clicks (`coop`):** Two players striking the same cell send `claimKey: "dig:<cell>"`; the server broadcasts the winner and rejects the loser with `409 already_claimed` (silently ignored on client). Simultaneous right-clicks send `claimKey: "mark:<cell>:<epoch>"` where `<epoch>` increments on every echoed mark/unmark of that cell, preventing accidental double-toggle.
- **Disconnects & Host Leaving:** If a non-host drops in `coop`, their already-cleared blocks and flags remain on the vault; reconnecting replays `?since=seq` seamlessly. If the host leaves, the Rust server promotes the next connected seat (or the oldest remaining player becomes snapshot/rematch authority via `onPresence`).
- **Rate Limit & Large Cascades:** A single `voxel:strike` or `voxel:probe` triggers the entire 3D BFS cascade locally on all clients — only **1 event** crosses the wire regardless of cascade size, staying well under the 10 events/sec guardrail.
- **Single-Player Offline Isolation:** When `?room=` is absent and the user has not opened the Multiplayer menu, `window.CognotikMultiplayer` is never loaded; `App.js` runs 100% offline with zero network calls, preserving local `undo`, `visibilitychange` auto-pause, and `mineminer.progress` localStorage records.

### 2-Player Playwright E2E Test Plan

1. **Setup:** Launch two isolated browser contexts (`hostCtx`, `guestCtx`) with mocked/test OAuth session cookies against local `serve` + local Rust MP server.
2. **Co-op Determinism & `claimKey` Test:**
   - `hostCtx` hosts a `coop` room on a `5×5×5` Small vault; `guestCtx` opens the invite URL (`?room=...`) and verifies Welcome overlay is skipped (`autostart`) and `window.mineminer.seed` matches `hostCtx`.
   - Both contexts simultaneously trigger `strike` on the same cell index `c0`; assert exactly one `voxel:strike` is broadcast (the other gets `409`), both boards reach identical `grid.state` and `grid.counts`, and `guestCtx` sees the cascade.
   - `guestCtx` marks cell `c1` → assert `hostCtx` renders the flag in `guestCtx`'s player color and `minesRemaining` decrements on both.
   - Reload `guestCtx` mid-game → assert `?since=seq` catch-up restores identical `board.minedSafe` and `board.marks`.
3. **Race Mode Test:**
   - Host creates a `race` room on Classic Beginner (`9×9`); both clients verify identical `grid.content` (pre-first-strike) and independent local board states.
   - `hostCtx` clears blocks → assert `guestCtx`'s board stays untouched while `.mp-standings` updates `hostCtx`'s progress `%`.
4. **Offline Isolation Check:** Open `/games/mineminer/` without `?room=` with network offline after load; assert single-player strike, mark, and `KeyZ` undo work with zero console errors.
