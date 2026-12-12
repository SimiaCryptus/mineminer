import * as THREE from 'three';
import { EventBus } from './EventBus.js';
import { themeLabel, THEMES } from './themes.js';
import { themes as manifestThemes } from './theme-manifest.js';
import { createThemeSync } from './themeSync.js';
import { createDifficultySync } from '../difficultySync.js';
import { getDifficultyConfig, settingsFromDifficulty } from '../difficultyConfig.js';
import {
  boardFromSettings,
  DEFAULT_SETTINGS,
  livesFromSetting,
  loadSettings,
  quantumLivesFromSetting,
  saveSettings,
  weightsFromSettings,
} from './settings.js';
import { randomSeedString, rngFromSeed } from './rng.js';
import { Grid, MINED, normaliseWeights } from '../game/Grid.js';
import { Board } from '../game/Board.js';
import { placeMines } from '../game/MineGenerator.js';
import { customLevel } from '../game/LevelDefs.js';
import { GameState, loadProgress, recordProgress } from '../game/GameState.js';
import { SceneRig } from '../render/Scene.js';
import { BoardView } from '../render/BoardView.js';
import { Highlighter } from '../render/Highlighter.js';
import { pick, pickRay } from '../input/Picker.js';
import { InputRouter } from '../input/InputRouter.js';
import { MinerController } from '../input/MinerController.js';
import { Hud } from '../ui/Hud.js';
import { Overlay } from '../ui/Overlay.js';
import { AudioManager } from '../audio/audioManager.js';

const HINT =
  'LMB strike · RMB mark · MMB probe · drag to orbit · 1-9 isolate layer · Alt x-ray · V miner view · ? help · Esc pause';
const CLASSIC_HINT =
  'LMB strike · RMB mark · MMB chord · scroll/pinch zoom · Z undo · ? help · Esc pause';

function parseQuery() {
  const p = new URLSearchParams(location.search);
  const classicRaw = p.get('classic');
  const modeRaw = (p.get('mode') || '').toLowerCase();
  const hasClassic = p.has('classic') || modeRaw === 'classic';
  const classic = classicRaw === '1' || classicRaw === 'true' || modeRaw === 'classic';
  const autostart = p.get('autostart') === '1' || p.has('room');
  return { hasClassic, classic, autostart };
}

function parseWeights(p) {
  // Legacy links used adj=26 / adj=6; the modern form is we=<edge>&wc=<corner>.
  const legacy = Number(p.get('adj')) === 6 ? 0 : 1;
  const num = (key) => (p.has(key) ? Number(p.get(key)) : legacy);
  return normaliseWeights({ face: 1, edge: num('we'), corner: num('wc') });
}

function parseHash() {
  const raw = location.hash.replace(/^#/, '');
  if (!raw) return null;
  const p = new URLSearchParams(raw);
  if (!p.has('w')) return null;
  return {
    w: Number(p.get('w')),
    d: Number(p.get('d')) || Number(p.get('w')),
    h: Number(p.get('h')) || 1,
    mines: Number(p.get('m')) || 1,
    tess: p.get('t') || 'cubic',
    seed: p.get('seed') || randomSeedString(),
    weights: parseWeights(p),
  };
}

function buildHash(spec, seed, weights) {
  return (
    `w=${spec.w}&d=${spec.d}&h=${spec.h}&m=${spec.mines}&t=${spec.tess}` +
    `&seed=${encodeURIComponent(seed)}&we=${weights.edge}&wc=${weights.corner}`
  );
}

export class App {
  constructor({ canvas, uiRoot }) {
    this.canvas = canvas;
    this.settings = loadSettings();
    const query = parseQuery();
    if (query.hasClassic) {
      this.settings = { ...this.settings, classicMode: query.classic };
    }
    this._openedFromWelcome = false;
    this.difficultyInfo = null;
    this.difficultyConfig = null;
    this.difficultySync = createDifficultySync({
      legacyValueMap: {
        beginner: 'grade-5',
        intermediate: 'grade-10',
        expert: 'insane',
        small: 'grade-5',
        standard: 'grade-10',
        large: 'very-hard',
      },
      onApply: (info, meta) => this.onDifficultyApply(info, meta),
    });
    this._reducedMotionMq = window.matchMedia?.('(prefers-reduced-motion: reduce)') || null;
    this.prefersReducedMotion = Boolean(this._reducedMotionMq?.matches);

    this.bus = new EventBus();
    // Paint the palette before anything samples it: SceneRig reads the CSS tokens.
    this.themeSync = createThemeSync({
      gameId: 'mineminer',
      themes: manifestThemes,
      legacyStorageKeys: ['mineminer-theme'],
      legacySettingsKey: 'mineminer.settings',
      onApply: (_themeId, meta) => {
        this.settings = { ...this.settings, theme: meta.choice };
        this.rig?.applyTheme();
        this.overlay?.syncTheme(meta.choice);
      },
    });

    this.rig = new SceneRig(canvas);
    this.rig.setEffects(this.settings.effects);
    this.rig.setReducedMotion(this.isReducedMotion());
    this._reducedMotionMq?.addEventListener?.('change', (e) => {
      this.prefersReducedMotion = e.matches;
      this.rig.setReducedMotion(this.isReducedMotion());
    });
    this.highlighter = new Highlighter(this.rig.scene);

    this.hud = new Hud(uiRoot, {
      onLayer: (y) => this.setLayerFocus(y),
      onCamera: () => this.toggleCameraMode(),
      onSettings: () => this.openSettings(),
      onHelp: () => this.openHelp(),
      onTouchMode: () => this.toggleTouchMode(),
      onTheme: (dir) => this.cycleTheme(dir),
      onMute: () => this.toggleMute(),
      onAudioDrawer: () => this.toggleAudioDrawer(),
    });
    this.hud.setDifficulty(this.difficultyInfo);
    this.audio = new AudioManager(this.hud.playerEl, {
      volume: this.settings.volume,
      onSyncChange: (prefs) => {
        this.hud.setMuted(prefs.muted);
        if (this.settings && this.settings.volume !== prefs.volume) {
          this.settings = { ...this.settings, volume: prefs.volume };
        }
        this.overlay?.syncVolume(prefs.volume);
      },
    });
    this.sfx = this.audio.sfx;
    this.audio.loadSoundtrack('./audio/soundtrack.tartlet');
    this.xrayActive = false;
    this.audioMomentum = 0;
    this.quantumPulse = 0;
    this.dangerSpike = 0;

    canvas.addEventListener('pointerdown', () => {
      this.audio.unlockAndStartMusic();
    });

    this.overlay = new Overlay(uiRoot, {
      onSettingsChange: (s) => this.applySettings(s),
      onDifficultyChange: (id) => this.difficultySync.set(id),
      populateDifficultySelect: (el) => this.difficultySync.populateSelect(el),
      onAction: (act, data) => this.overlayAction(act, data),
      onClose: () => this.gameState?.resume(),
    });
    this.input = new InputRouter(canvas, {
      onHover: (x, y) => this.hover(x, y),
      onIntent: (intent) => this.handleIntent(intent),
      onKey: (e) => this.handleKey(e),
      onXray: (on) => {
        this.xrayActive = Boolean(on);
        this.view?.setXray(on);
      },
    });
    this.miner = new MinerController(this.rig.camera, canvas);
    this.miner.onExit = () => this.exitMiner();

    this.cameraMode = 'orbit';
    this.layerFocus = -1;
    this.touchMode = 'strike';
    this.revealQueue = [];
    this.undoStack = [];
    this.lastPointer = { x: -1, y: -1 };
    this.ndc = new THREE.Vector2();
    this.pickOut = {};
    this.runToken = 0;

    this.grid = null;
    this.board = null;
    this.view = null;
    this.gameState = null;
    this.spec = null;
    this.seed = null;

    this.bus.on('board:action', (r) => this.onAction(r));
    this.bus.on('board:started', () => this.hud.setHint(''));

    document.addEventListener('visibilitychange', () => {
      if (
        document.hidden &&
        this.gameState &&
        this.gameState.startTime !== null &&
        this.gameState.endTime === null &&
        !this.overlay.isOpen()
      ) {
        this.openSettings();
      }
    });

    window.addEventListener('hashchange', () => this.startFromHash());
    const startedFromHash = this.startFromHash();
    if (!startedFromHash) {
      this.startBoard(this.specFromSettings(), randomSeedString(), {
        keepOverlay: !query.autostart,
      });
      if (!query.autostart) {
        this.showWelcome();
      }
    }

    this.last = performance.now();
    this.loop = this.loop.bind(this);
    this.xrSession = null;
    this.xrTool = 'strike';
    this._registerXR();
    this.rig.renderer.setAnimationLoop(this.loop);
  }

  _registerXR() {
    const enter = (ctx = {}) => this.enterXR(ctx);
    const exit = () => this.xrSession && this.xrSession.end();
    if (window.CognotikGameBar && typeof window.CognotikGameBar.registerXR === 'function') {
      window.CognotikGameBar.registerXR({ enter, exit });
    }
    document.addEventListener('cognotik:xrrequest', (ev) => {
      enter((ev && ev.detail) || {}).catch((err) => console.warn('[mineminer XR]', err));
    });
  }

  async enterXR(ctx = {}) {
    const { CognotikXR } = await import('cognotik-xr');
    if (this.overlay.isOpen()) this.overlay.hide();
    if (this.cameraMode === 'miner' && typeof this.setCameraMode === 'function') {
      this.setCameraMode('orbit');
    }
    const contentObjects = this.rig.scene.children.filter(
      (c) => !c.isLight && c !== this.rig.dir.target && c.name !== 'cognotik-xr-root'
    );
    this.rig.xrActive = true;
    const inv = new THREE.Matrix4();
    const pickLocalRay = (raycaster) => {
      if (!this.grid || !this.board || !this.xrSession) return -1;
      this.xrSession.contentPivot.updateMatrixWorld(true);
      inv.copy(this.xrSession.contentPivot.matrixWorld).invert();
      const localRay = raycaster.ray.clone().applyMatrix4(inv);
      const hit = pickRay(
        localRay.origin,
        localRay.direction,
        this.grid,
        (i) => this.board.state[i] === 0 || this.board.state[i] === 2
      );
      return hit ? hit.cell : -1;
    };

    const hudControls = [
      {
        id: 'tool',
        label: this.xrTool === 'strike' ? 'Tool: Dig' : 'Tool: Flag',
        onClick: () => {
          this.xrTool = this.xrTool === 'strike' ? 'mark' : 'strike';
          hudControls[0].label = this.xrTool === 'strike' ? 'Tool: Dig' : 'Tool: Flag';
          this.xrSession?.hudPanel?.redraw();
        },
      },
      {
        id: 'new',
        label: 'New Vault',
        onClick: () => this.startBoard(this.specFromSettings(), randomSeedString()),
      },
    ];

    this.xrSession = await CognotikXR.start({
      renderer: this.rig.renderer,
      scene: this.rig.scene,
      camera: this.rig.camera,
      controls: this.rig.controls,
      contentObjects,
      tabletopSizeMeters: 0.76,
      simulator: Boolean(ctx.simulator),
      onSelect: (raycaster) => {
        if (!this.board || this.overlay.isOpen()) return;
        this.flushReveals();
        const cell = pickLocalRay(raycaster);
        if (cell < 0) return;
        if (this.xrTool === 'strike') this.board.strike(cell);
        else this.board.toggleMark(cell);
      },
      hud: { controls: hudControls },
      onSessionEnd: () => {
        this.rig.xrActive = false;
        this.xrSession = null;
      },
    });
    return this.xrSession;
  }

  isReducedMotion() {
    return this.prefersReducedMotion || Boolean(this.settings?.reducedMotion);
  }

  onDifficultyApply(info, { source }) {
    this.difficultyInfo = info;
    this.difficultyConfig = getDifficultyConfig(info.id);
    const isClassic = Boolean(this.settings.classicMode);

    if (source === 'boot' || source === 'url') {
      if (source === 'url' || info.id !== 'grade-10') {
        this.settings = {
          ...this.settings,
          ...settingsFromDifficulty(info.id, { classicMode: isClassic }),
        };
      }
      return;
    }

    this.settings = {
      ...this.settings,
      ...settingsFromDifficulty(info.id, { classicMode: isClassic }),
    };
    saveSettings(this.settings);
    this.hud?.setDifficulty(info);
    this.overlay?.syncDifficulty(info.id, this.difficultyConfig, { classicMode: isClassic });

    const midGame = Boolean(
      this.gameState && this.gameState.startTime !== null && this.gameState.endTime === null
    );
    if (source === 'game' || !midGame || this.overlay?.mode === 'welcome') {
      this.startBoard(this.specFromSettings(), randomSeedString(), {
        keepOverlay: Boolean(this.overlay?.isOpen()),
      });
      if (this.overlay?.mode === 'welcome') this.showWelcome();
      else if (this.overlay?.mode === 'settings') this.openSettings();
      if (source !== 'game') this.hud?.flash(`Difficulty: ${info.label}`);
    } else {
      this.syncUrl();
      this.hud?.flash(`Difficulty: ${info.label} — applies on next vault (N)`);
    }
  }

  // ------------------------------------------------------------------ boards

  specFromSettings(s = this.settings) {
    const cfg = this.difficultyConfig || getDifficultyConfig('grade-10');
    if (s.classicMode) {
      const c = cfg.classic;
      const spec = customLevel(c);
      return {
        ...spec,
        id: `classic-${cfg.id}`,
        name: `Classic ${cfg.shortLabel} ${c.w}×${c.d}`,
        classic: true,
        preset: cfg.id,
        par: Math.max(10, Math.round(spec.par * cfg.parMultiplier)),
      };
    }
    const spec = customLevel(boardFromSettings(s));
    return {
      ...spec,
      par: Math.max(10, Math.round(spec.par * cfg.parMultiplier)),
    };
  }

  /** Progress is kept per mode, board spec and rule set; Classic and Signature are isolated. */
  progressKey(spec = this.spec, grid = this.grid) {
    if (spec?.classic || this.settings.classicMode) {
      const preset = spec?.preset || this.settings.classicPreset || 'intermediate';
      return `classic:${preset}:${spec.w}x${spec.d}-${spec.mines}`;
    }
    const w = grid?.weights || weightsFromSettings(this.settings);
    return `${spec.id}:e${w.edge}c${w.corner}`;
  }

  syncUrl() {
    if (!this.spec || !this.grid) return;
    const params = new URLSearchParams(location.search);
    if (this.settings.classicMode) {
      params.set('classic', '1');
      if (params.get('mode') === 'classic') params.delete('mode');
    } else {
      params.delete('classic');
      if (params.get('mode') === 'classic') params.delete('mode');
    }
    params.delete('diff');
    const diffId = this.difficultyInfo?.id || 'grade-10';
    if (diffId !== 'grade-10') params.set('difficulty', diffId);
    else params.delete('difficulty');
    const qs = params.toString();
    const hash = buildHash(this.spec, this.seed, this.grid.weights);
    const nextUrl = `${location.pathname}${qs ? `?${qs}` : ''}#${hash}`;
    history.replaceState(null, '', nextUrl);
  }

  startFromHash() {
    const p = parseHash();
    if (!p) return false;
    const isClassic = this.settings.classicMode && p.h === 1 && p.tess === 'cubic';
    if (!isClassic) {
      this.settings = {
        ...this.settings,
        classicMode: false,
        edgeWeight: p.weights.edge,
        cornerWeight: p.weights.corner,
      };
    }
    const spec = isClassic
      ? {
          ...customLevel(p),
          classic: true,
          preset: this.settings.classicPreset || 'intermediate',
          name: `Classic ${p.w}×${p.d}`,
        }
      : customLevel(p);
    this.startBoard(spec, p.seed);
    return true;
  }

  startBoard(spec, seed, { keepOverlay = false } = {}) {
    this.runToken++;
    const isClassic = Boolean(spec.classic || this.settings.classicMode);
    this.spec = isClassic ? { ...spec, classic: true } : spec;
    this.seed = seed;
    this.disposeBoard();

    // Keep Signature vault dimensions untouched when playing Classic 2D mode.
    if (!isClassic) {
      this.settings = {
        ...this.settings,
        boardW: spec.w,
        boardD: spec.d,
        boardH: spec.h,
        boardMines: spec.mines,
        tessellation: spec.tess,
      };
    }
    const s = this.settings;
    const weights = isClassic ? { face: 1, edge: 1, corner: 1 } : weightsFromSettings(s);
    const grid = new Grid(
      spec.w,
      spec.d,
      isClassic ? 1 : spec.h,
      weights,
      isClassic ? 'cubic' : spec.tess
    );
    placeMines(grid, spec.mines, rngFromSeed(seed));
    this.grid = grid;
    const quantumLives = isClassic ? 0 : quantumLivesFromSetting(s.quantumLives);
    this.board = new Board(
      grid,
      {
        cascade: isClassic ? 'on' : s.cascade,
        strictMarks: s.strictMarks,
        lives: isClassic ? 1 : livesFromSetting(s.lives),
        safeFirstStrike: isClassic ? true : s.safeFirstStrike,
        quantum: quantumLives > 0 ? 'on' : 'off',
        quantumLives,
        seed,
      },
      this.bus
    );
    this.gameState = new GameState(this.bus, {
      level: this.spec,
      ...(this.difficultyConfig?.penalties || {}),
    });
    this.view = new BoardView(this.rig.scene, grid, {
      colourblind: s.colourblind,
      hideSatisfied: s.hideSatisfied,
    });
    this.view.syncAll();
    this.highlighter.setShape(grid.tess);

    this.rig.buildVault(grid);
    if (this.cameraMode === 'miner') this.exitMiner(false);
    this.rig.frameBoard(grid, false, { classic: isClassic });

    this.revealQueue.length = 0;
    this.undoStack.length = 0;
    this.layerFocus = -1;
    this.hud.setLayers(grid.height);
    this.setLayerFocus(-1);
    this.hud.setClassicMode(isClassic);
    this.hud.setDifficulty(this.difficultyInfo);
    this.hud.setLevel(this.spec.name, seed);
    this.hud.setHint(isClassic ? CLASSIC_HINT : HINT);
    this.updateHud();
    this.highlighter.hide();
    if (!keepOverlay) this.overlay.hide();

    this.syncUrl();
  }

  disposeBoard() {
    this.view?.dispose();
    this.gameState?.dispose();
    this.view = null;
    this.gameState = null;
    this.board = null;
  }

  // ------------------------------------------------------------------ input

  hover(x, y) {
    this.lastPointer.x = x;
    this.lastPointer.y = y;
    if (this.cameraMode === 'miner' || this.overlay.isOpen() || !this.grid) return;
    this.highlighter.set(this.grid, this.pickAt(x, y, 'solid'));
  }

  pickAt(x, y, mode = 'solid') {
    if (!this.grid) return -1;
    if (this.cameraMode === 'miner') {
      this.ndc.set(0, 0);
    } else {
      const rect = this.canvas.getBoundingClientRect();
      this.ndc.set(
        ((x - rect.left) / rect.width) * 2 - 1,
        -(((y - rect.top) / rect.height) * 2 - 1)
      );
    }
    const grid = this.grid;
    const focus = this.layerFocus;
    const onLayer = (i) => focus < 0 || grid.y(i) === focus;
    const predicate =
      mode === 'probe'
        ? (i) =>
            onLayer(i) &&
            (grid.isSolid(i) ||
              (grid.state[i] === MINED && grid.counts[i] > 0 && !this.view?.isSatisfied(i)))
        : (i) => onLayer(i) && grid.isSolid(i);
    const hit = pick(this.rig.camera, this.ndc, grid, predicate, this.pickOut);
    return hit ? hit.cell : -1;
  }

  handleIntent(intent) {
    this.audio.unlockAndStartMusic();
    if (!this.board || this.overlay.isOpen()) return;
    this.flushReveals();
    const cell = this.pickAt(intent.x, intent.y, intent.type === 'probe' ? 'probe' : 'solid');
    if (cell < 0) return;
    if (this.settings.undo) this.pushUndo();
    let r;
    if (intent.type === 'strike') r = this.board.strike(cell);
    else if (intent.type === 'mark') r = this.board.toggleMark(cell);
    else if (intent.type === 'probe') r = this.board.probe(cell);
    else return;
    if (r.kind === 'noop') {
      if (this.settings.undo) this.undoStack.pop();
      if (r.reason === 'mark-limit') this.hud.flash('No marks left — unmark something first');
      else if (r.reason === 'marks-mismatch')
        this.hud.flash('Marks around this number do not match it');
    }
    this.hover(this.lastPointer.x, this.lastPointer.y);
  }

  handleKey(e) {
    this.audio.unlockAndStartMusic();
    const isHelpKey = e.key === '?' || e.code === 'F1';

    if (e.key === 'Escape' || e.code === 'Escape') {
      e.preventDefault();
      if (this.hud.isAudioDrawerOpen()) {
        this.hud.setAudioDrawerOpen(false);
        return;
      }
      if (this.overlay.isOpen()) {
        if (
          (this.overlay.mode === 'help' || this.overlay.mode === 'settings') &&
          this._openedFromWelcome
        ) {
          this.showWelcome();
        } else if (this.overlay.mode !== 'end') {
          this.overlay.hide();
        }
        return;
      }
      if (this.cameraMode === 'miner') {
        this.exitMiner();
        return;
      }
      this.openSettings();
      return;
    }

    if (isHelpKey) {
      e.preventDefault();
      if (this.overlay.isOpen() && this.overlay.mode === 'help') {
        if (this._openedFromWelcome) this.showWelcome();
        else this.overlay.hide();
      } else {
        this.openHelp();
      }
      return;
    }

    if (this.overlay.isOpen()) {
      if (this.overlay.mode === 'welcome' && (e.code === 'Enter' || e.code === 'Space')) {
        if (document.activeElement?.closest('.welcome-card button')) return;
        e.preventDefault();
        this.overlay.hide();
        return;
      }
      if (this.overlay.mode === 'settings' && (e.code === 'KeyP' || e.code === 'Space')) {
        e.preventDefault();
        if (this._openedFromWelcome) this.showWelcome();
        else this.overlay.hide();
      }
      return;
    }

    switch (e.code) {
      case 'KeyV':
        this.toggleCameraMode();
        break;
      case 'Space':
      case 'KeyP':
        e.preventDefault();
        this.openSettings();
        break;
      case 'KeyM':
        this.toggleMute();
        break;
      case 'KeyR':
        this.startBoard(this.spec, this.seed);
        break;
      case 'KeyN':
        this.startBoard(this.spec, randomSeedString());
        break;
      case 'KeyZ':
        this.undo();
        break;
      case 'KeyT':
        this.cycleTheme(e.shiftKey ? -1 : 1);
        break;
      default: {
        if (this.settings.classicMode) break;
        const m = /^(Digit|Numpad)(\d)$/.exec(e.code);
        if (m) {
          const n = Number(m[2]);
          if (n === 0) this.setLayerFocus(-1);
          else if (n <= this.grid.height) this.setLayerFocus(n - 1);
        }
      }
    }
  }

  // ---------------------------------------------------------------- results

  onAction(r) {
    const now = performance.now();
    const instant = this.isReducedMotion();
    // Revealing / marking a cell can satisfy (or un-satisfy) every number around
    // it, so every touched cell dirties its whole neighbourhood.
    const dirty = new Set();
    for (const c of r.changed) this.view.markDirty(c, dirty);
    let maxDelay = 0;
    for (const item of r.revealed) {
      const d = instant ? 0 : item.delay;
      if (d > maxDelay) maxDelay = d;
      this.queueReveal(item.cell, now + d, now, dirty);
    }
    for (const item of r.defused) {
      const d = instant ? 0 : item.delay;
      if (d > maxDelay) maxDelay = d;
      this.queueReveal(item.cell, now + d, now, dirty);
    }
    this.view.syncDirty(dirty);
    const xNorm =
      this.canvas.width > 0 && this.lastPointer.x >= 0
        ? Math.max(0, Math.min(1, this.lastPointer.x / this.canvas.getBoundingClientRect().width))
        : 0.5;
    switch (r.kind) {
      case 'cleared':
        this.audioMomentum = Math.min(
          1.5,
          this.audioMomentum + 0.25 + Math.min(0.6, r.revealed.length * 0.04)
        );
        this.sfx.crunch({ xNorm, combo: Math.min(14, r.revealed.length) });
        if (r.revealed.length > 3) this.sfx.cascade(Math.ceil(maxDelay / this.board.opts.shellMs));
        break;
      case 'marked':
        this.sfx.clink(true, { xNorm });
        break;
      case 'unmarked':
        this.sfx.clink(false, { xNorm });
        break;
      case 'defused':
        this.audioMomentum = Math.min(1.5, this.audioMomentum + 0.35);
        this.sfx.defuse();
        break;
      case 'misfire':
        this.dangerSpike = Math.min(1, this.dangerSpike + 0.45);
        this.sfx.misfire();
        this.hud.flash('Misfire! That block was safe.');
        break;
      case 'boom':
        this.dangerSpike = 1;
        this.sfx.boom();
        this.rig.shake(instant ? 0 : 0.6);
        if (!r.lost)
          this.hud.flash(
            `Detonation! ${this.board.lives} ${this.board.lives === 1 ? 'life' : 'lives'} left.`
          );
        break;
    }
    if (r.collapse) {
      this.quantumPulse = 1;
      this.sfx.collapse();
      const left = this.board.quantumLives;
      this.hud.flash(
        left === Infinity
          ? 'Ψ Superposition collapsed — the vault took your branch'
          : left > 0
            ? `Ψ Superposition collapsed — ${left} quantum ${left === 1 ? 'life' : 'lives'} left`
            : 'Ψ Last quantum life spent — the vault is classical from here'
      );
    }
    this.updateHud();
    if (r.lost) this.onLost();
    else if (r.won) this.onWon(maxDelay);
  }

  onLost() {
    this.flushReveals();
    this.view.revealMines();
    const token = this.runToken;
    setTimeout(() => token === this.runToken && this.showEnd(), 1300);
  }

  onWon(maxDelay) {
    const token = this.runToken;
    setTimeout(() => token === this.runToken && this.sfx.win(), maxDelay);
    const stats = this.gameState.summary();
    recordProgress(this.progressKey(), { timeMs: stats.timeMs, stars: stats.stars });
    setTimeout(() => token === this.runToken && this.showEnd(), maxDelay + 900);
  }

  showEnd() {
    const stats = this.gameState.summary();
    this.overlay.showEnd({
      ...stats,
      classic: Boolean(this.spec?.classic || this.settings.classicMode),
      difficultyLabel: this.difficultyInfo?.label,
      seed: this.seed,
      lives: this.board?.lives,
      quantumLives: this.board?.quantumLives,
      best: loadProgress()[this.progressKey()]?.best ?? null,
    });
  }

  queueReveal(cell, at, now, dirty = null) {
    if (at > now) {
      this.revealQueue.push({ cell, at });
      return;
    }
    if (dirty) this.view.markDirty(cell, dirty);
    else this.view.syncNeighbourhood(cell);
  }

  processReveals(now) {
    if (!this.revealQueue.length) return;
    let write = 0;
    let popped = 0;
    const dirty = new Set();
    for (let i = 0; i < this.revealQueue.length; i++) {
      const item = this.revealQueue[i];
      if (item.at <= now) {
        this.view.markDirty(item.cell, dirty);
        popped++;
      } else {
        this.revealQueue[write++] = item;
      }
    }
    this.revealQueue.length = write;
    this.view.syncDirty(dirty);
    if (popped && Math.random() < 0.25) this.sfx.crunch();
  }

  flushReveals() {
    if (!this.revealQueue.length) return;
    const dirty = new Set();
    for (const item of this.revealQueue) this.view.markDirty(item.cell, dirty);
    this.revealQueue.length = 0;
    this.view.syncDirty(dirty);
  }

  pushUndo() {
    this.undoStack.push(this.board.snapshot());
    if (this.undoStack.length > 200) this.undoStack.shift();
  }

  undo() {
    if (!this.settings.undo) {
      this.hud.flash('Undo is disabled in settings');
      return;
    }
    const snap = this.undoStack.pop();
    if (!snap) return;
    this.flushReveals();
    this.board.restore(snap);
    this.view.minesRevealed = false;
    this.view.syncAll();
    this.updateHud();
    this.overlay.hide();
  }

  updateHud() {
    if (!this.board) return;
    this.hud.setMines(this.board.minesRemaining);
    this.hud.setLives(this.board.lives);
    this.hud.setProgress(this.board.progress);
    this.hud.setQuantum(
      this.board.collapses,
      this.board.quantumLives,
      this.board.opts.quantum !== 'off'
    );
  }

  // ------------------------------------------------------------- view modes

  setLayerFocus(y) {
    if (!this.grid) return;
    if (y >= this.grid.height) y = -1;
    this.layerFocus = y;
    this.view.setLayerFocus(y);
    this.hud.setLayer(y);
    this.bus.emit('layer:isolated', y);
  }

  toggleCameraMode() {
    if (this.settings.classicMode) {
      this.hud.flash('Miner view is only available in Signature 3D mode');
      return;
    }
    if (this.cameraMode === 'miner') {
      this.exitMiner();
      return;
    }
    if (this.grid.height < 2) {
      this.hud.flash('Miner view needs a board at least 2 layers tall');
      return;
    }
    const spawn = this.miner.findSpawn(this.grid);
    if (!spawn) {
      this.hud.flash('Tunnel out a pocket first, then drop in');
      return;
    }
    this.cameraMode = 'miner';
    this.rig.controls.enabled = false;
    this.rig.tween = null;
    this.miner.enter(spawn, this.grid);
    this.highlighter.hide();
    document.body.classList.add('miner');
    this.hud.setCameraMode('miner');
    this.bus.emit('camera:mode', 'miner');
  }

  exitMiner(animate = true) {
    if (this.cameraMode !== 'miner') return;
    this.cameraMode = 'orbit';
    this.miner.exit();
    this.rig.controls.enabled = true;
    document.body.classList.remove('miner');
    this.hud.setCameraMode('orbit');
    this.highlighter.hide();
    if (animate) this.rig.frameBoard(this.grid, true);
    this.bus.emit('camera:mode', 'orbit');
  }

  toggleTouchMode() {
    this.touchMode = this.touchMode === 'strike' ? 'mark' : 'strike';
    this.input.setTouchMode(this.touchMode);
    this.hud.setTouchMode(this.touchMode);
  }

  async toggleMute() {
    const muted = this.audio.toggleMute();
    if (!muted && !this.audio.unlocked) {
      await this.audio.unlockAndStartMusic();
    }
    this.hud.setMuted(muted);
  }

  toggleAudioDrawer() {
    const open = !this.hud.isAudioDrawerOpen();
    this.hud.setAudioDrawerOpen(open);
    if (this.audio.unlocked) {
      this.sfx.playUiClick();
    }
  }
  // ----------------------------------------------------------------- themes
  /** Selects a palette from tokens.css via themeSync and re-tints the 3D scene. */
  setTheme(theme) {
    this.themeSync.select(theme);
    return this.themeSync.getChoice();
  }
  cycleTheme(dir = 1) {
    const current = this.themeSync.getChoice();
    const at = THEMES.indexOf(current);
    const next = THEMES[((at < 0 ? 0 : at) + dir + THEMES.length) % THEMES.length];
    this.hud.flash(`Theme: ${themeLabel(this.setTheme(next))}`);
  }

  // ---------------------------------------------------------------- overlay

  showWelcome() {
    this._openedFromWelcome = false;
    this.gameState?.pause();
    const bestMs = loadProgress()[this.progressKey()]?.best ?? null;
    this.overlay.showWelcome({
      classicMode: Boolean(this.settings.classicMode),
      difficultyId: this.difficultyInfo?.id || 'grade-10',
      difficultyConfig: this.difficultyConfig || getDifficultyConfig('grade-10'),
      bestMs,
    });
  }

  openHelp() {
    this._openedFromWelcome = this.overlay.mode === 'welcome';
    this.gameState?.pause();
    this.overlay.showHelp({
      classicMode: Boolean(this.settings.classicMode),
      fromWelcome: this._openedFromWelcome,
    });
  }

  openSettings() {
    if (this.overlay.mode === 'welcome') this._openedFromWelcome = true;
    else if (!this.overlay.isOpen()) this._openedFromWelcome = false;
    this.gameState?.pause();
    this.overlay.showSettings(this.settings, {
      seed: this.seed,
      tess: this.grid.tess,
      difficultyId: this.difficultyInfo?.id || 'grade-10',
      difficultyConfig: this.difficultyConfig || getDifficultyConfig('grade-10'),
      fromWelcome: this._openedFromWelcome,
    });
  }

  overlayAction(act, data) {
    switch (act) {
      case 'play':
      case 'resume':
        this._openedFromWelcome = false;
        this.audio.unlockAndStartMusic();
        this.overlay.hide();
        break;
      case 'welcome':
        this.showWelcome();
        break;
      case 'help':
        this.openHelp();
        break;
      case 'set-classic': {
        const nextClassic = data.classic === '1';
        if (Boolean(this.settings.classicMode) !== nextClassic) {
          const diffId = this.difficultyInfo?.id || 'grade-10';
          const diffFields = settingsFromDifficulty(diffId, { classicMode: nextClassic });
          this.settings = {
            ...this.settings,
            classicMode: nextClassic,
            strictMarks: diffFields.strictMarks,
            undo: diffFields.undo,
          };
          saveSettings(this.settings);
          this.startBoard(this.specFromSettings(), randomSeedString(), { keepOverlay: true });
        }
        this.showWelcome();
        break;
      }
      case 'reset-defaults': {
        const next = {
          ...DEFAULT_SETTINGS,
          theme: this.settings.theme,
          volume: this.settings.volume,
        };
        this.applySettings(next, { restart: false });
        this.difficultySync.set('grade-10');
        this.startBoard(this.specFromSettings(), randomSeedString(), { keepOverlay: true });
        this.openSettings();
        this.hud.flash('Settings reset to defaults');
        break;
      }
      case 'restart':
        this._openedFromWelcome = false;
        this.startBoard(this.spec, this.seed);
        break;
      case 'newseed':
        this._openedFromWelcome = false;
        this.startBoard(this.spec, randomSeedString());
        break;
      case 'settings':
        this.openSettings();
        break;
      case 'dig': {
        this._openedFromWelcome = false;
        // Take the panel's current values (rules included) and dig a fresh vault
        // from them; the rule-change restart is skipped since we restart anyway.
        if (data.settings) this.applySettings(data.settings, { restart: false });
        const seed = (data.seed || '').trim() || randomSeedString();
        this.startBoard(this.specFromSettings(), seed);
        break;
      }
      case 'copy':
        navigator.clipboard?.writeText(location.href);
        this.hud.flash('Board link copied');
        break;
    }
  }

  applySettings(next, { restart = true } = {}) {
    const prev = this.settings;
    this.settings = next;
    saveSettings(next);
    this.rig.setReducedMotion(this.isReducedMotion());
    if (prev.volume !== next.volume) {
      this.audio.setVolume(next.volume);
    }
    if (prev.theme !== next.theme) {
      this.themeSync.select(next.theme);
    }
    if (prev.effects !== next.effects) this.rig.setEffects(next.effects);
    if (this.board) {
      this.board.opts.cascade = next.classicMode ? 'on' : next.cascade;
      this.board.opts.strictMarks = next.strictMarks;
      this.board.opts.safeFirstStrike = next.classicMode ? true : next.safeFirstStrike;
      this.updateHud();
    }
    if (prev.colourblind !== next.colourblind && this.grid) {
      this.flushReveals();
      this.view.dispose();
      this.view = new BoardView(this.rig.scene, this.grid, {
        colourblind: next.colourblind,
        hideSatisfied: next.hideSatisfied,
      });
      this.view.minesRevealed = this.board.status === 'lost';
      this.view.syncAll();
      this.view.setLayerFocus(this.layerFocus);
    } else if (prev.hideSatisfied !== next.hideSatisfied) {
      this.view?.setHideSatisfied(next.hideSatisfied);
    }
    const modeChanged = Boolean(prev.classicMode) !== Boolean(next.classicMode);
    if (modeChanged && restart) {
      this.startBoard(this.specFromSettings(next), randomSeedString(), { keepOverlay: true });
      this.hud.flash(
        next.classicMode
          ? `Classic 2D mode (${this.difficultyInfo?.label || 'Normal'})`
          : 'Signature 3D vault mode'
      );
      this.openSettings();
      return;
    }
    const rulesChanged =
      !next.classicMode &&
      (prev.edgeWeight !== next.edgeWeight ||
        prev.cornerWeight !== next.cornerWeight ||
        prev.lives !== next.lives ||
        prev.quantumLives !== next.quantumLives ||
        prev.tessellation !== next.tessellation);
    if (rulesChanged && restart) {
      this.startBoard(customLevel({ ...this.spec, tess: next.tessellation }), this.seed, {
        keepOverlay: true,
      });
      this.hud.flash('Board restarted to apply the new rules');
      this.openSettings();
    }
  }

  // ------------------------------------------------------------------- loop

  loop(t) {
    const dt = Math.min(0.1, (t - this.last) / 1000);
    this.last = t;
    this.processReveals(t);
    if (this.cameraMode === 'miner') {
      this.miner.update(dt);
      this.highlighter.set(this.grid, this.pickAt(0, 0, 'solid'));
    }
    this.rig.update(dt);
    if (this.gameState) this.hud.setTime(this.gameState.elapsedMs());

    // Decay transient audio telemetry and steer adaptive soundtrack params
    this.audioMomentum = Math.max(0, this.audioMomentum - dt * 0.22);
    this.quantumPulse = Math.max(0, this.quantumPulse - dt * 0.45);
    this.dangerSpike = Math.max(0, this.dangerSpike - dt * 0.18);
    if (this.board) {
      const progress = this.board.progress || 0;
      const lives = this.board.lives;
      const lowLifeDanger = lives === 0 ? 0.85 : lives === 1 ? 0.55 : 0;
      const quantumSpentDanger =
        this.board.opts.quantum !== 'off' && this.board.quantumLives === 0 ? 0.2 : 0;
      const endgameDanger = progress > 0.65 ? (progress - 0.65) * 0.6 : 0;
      const danger = Math.min(
        1,
        lowLifeDanger + quantumSpentDanger + endgameDanger + this.dangerSpike
      );
      this.audio.update(dt, {
        progress,
        momentum: this.audioMomentum,
        danger,
        xray: this.xrayActive,
        minerView: this.cameraMode === 'miner',
        layerIsolated: this.layerFocus >= 0,
        paused: this.overlay.isOpen(),
        quantumPulse: this.quantumPulse,
      });
    }

    if (this.xrSession) this.xrSession.update(dt);
    this.rig.render();
  }
}
