import { App } from './core/App.js';

const canvas = document.getElementById('scene');
const uiRoot = document.getElementById('ui');

// Exposed for debugging in the console: window.mineminer.board, .grid, etc.
const app = new App({ canvas, uiRoot });
window.mineminer = app;

// Standardized read-only playtest observation adapter (visible state ONLY — never exposes grid.content)
window.__cognotikPlaytest = Object.freeze({
  version: 1,
  gameId: 'mineminer',
  getConfig() {
    const diffId = app.difficultyInfo?.id || 'grade-10';
    const params = new URLSearchParams();
    if (diffId !== 'grade-10') params.set('difficulty', diffId);
    if (app.settings?.classicMode) params.set('classic', '1');
    if (app.seed) params.set('seed', app.seed);
    const qs = params.toString();
    const cfg = app.difficultyConfig || {};
    const g = app.grid;
    const dims = g
      ? `${g.width ?? g.w ?? g.sizeX ?? '?'}x${g.depth ?? g.d ?? g.sizeZ ?? '?'}x${g.height ?? g.h ?? g.sizeY ?? '?'}`
      : undefined;
    return {
      difficultyId: diffId,
      levelOrMode: app.settings?.classicMode ? 'classic' : '3d-vault',
      seed: app.seed || undefined,
      params: {
        boardSize: dims,
        mineCount: g?.mineCount ?? g?.mines,
        lives: cfg.lives ?? app.settings?.lives,
      },
      shareUrl: qs ? `../../index.html?${qs}` : '../../index.html',
    };
  },
  getPhase() {
    if (!app.board || !app.gameState) return 'title';
    if (app.gameState.won) return 'won';
    if (app.gameState.lost) return 'lost';
    if (app.gameState.pausedAt !== null || app.overlay?.isOpen?.()) return 'paused';
    return 'playing';
  },
  getMetrics() {
    const g = app.grid;
    const gs = app.gameState;
    let mined = 0;
    let marked = 0;
    if (g) {
      for (let i = 0; i < g.cellCount; i++) {
        if (g.state[i] === 2) mined++;
        else if (g.state[i] === 1) marked++;
      }
    }
    const safeTotal = g ? Math.max(1, g.cellCount - (g.mineCount || 0)) : 1;
    return {
      score: mined * 10 + marked * 5 - (gs?.misfires || 0) * 15 - (gs?.detonations || 0) * 50,
      elapsedMs: gs ? gs.elapsedMs() : 0,
      lives: app.board?.lives ?? undefined,
      moves: mined + marked + (gs?.misfires || 0) + (gs?.detonations || 0),
      progress: Math.max(0, Math.min(1, mined / safeTotal)),
      mistakes: (gs?.misfires || 0) + (gs?.detonations || 0),
      custom: { mined, marked, safeTotal, detonations: gs?.detonations || 0 },
    };
  },
  getVisibleState() {
    const g = app.grid;
    if (!g) return null;
    // STRICT NO-CHEATING: only reveal counts for cells whose state === 2 (MINED)
    const states = Array.from(g.state);
    const visibleCounts = new Array(g.cellCount);
    for (let i = 0; i < g.cellCount; i++) {
      visibleCounts[i] = g.state[i] === 2 ? g.counts[i] : null;
    }
    return {
      w: g.w,
      d: g.d,
      h: g.h,
      cellCount: g.cellCount,
      mineCount: g.mineCount,
      states,
      visibleCounts,
      layerFocus: app.layerFocus ?? -1,
    };
  },
});
