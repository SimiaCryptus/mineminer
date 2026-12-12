import { esc, fmtTime } from './Hud.js';
import { LIVES_OPTIONS, QUANTUM_LIVES_OPTIONS } from '../core/settings.js';
import { THEME_GROUPS } from '../core/themes.js';
import { CUSTOM_LIMITS } from '../game/LevelDefs.js';
import { neighbourCount, TESSELLATIONS } from '../game/Tessellation.js';

const WEIGHT_OPTS = [
  ['1', 'Counts as 1'],
  ['0.5', 'Counts as ½'],
  ['0', 'Ignored'],
];

function select(name, label, options, value, disabled = false) {
  const opts = options
    .map(
      ([v, text]) =>
        `<option value="${v}" ${String(v) === String(value) ? 'selected' : ''}>${text}</option>`
    )
    .join('');
  return `<label class="row"><span>${label}</span><select name="${name}" ${disabled ? 'disabled' : ''}>${opts}</select></label>`;
}
/** Like select(), but with <optgroup>s — used for the 35-strand theme list. */
function selectGroups(name, label, groups, value) {
  const opts = groups
    .map(([group, options]) => {
      const inner = options
        .map(
          ([v, text]) =>
            `<option value="${v}" ${String(v) === String(value) ? 'selected' : ''}>${esc(text)}</option>`
        )
        .join('');
      return `<optgroup label="${esc(group)}">${inner}</optgroup>`;
    })
    .join('');
  return `<label class="row"><span>${label}</span><select name="${name}">${opts}</select></label>`;
}

function check(name, label, value) {
  return `<label class="row"><span>${label}</span><input type="checkbox" name="${name}" ${value ? 'checked' : ''}></label>`;
}

function number(name, label, value, min, max) {
  const lim = `min="${min}" ${max !== null && max !== undefined ? `max="${max}"` : ''}`;
  return `<label class="row"><span>${label}</span><input type="number" name="${name}" ${lim} value="${value}"></label>`;
}

/** Pause/settings and end-of-run panels. Emits (act, data) via handlers.onAction. */
export class Overlay {
  constructor(root, handlers) {
    this.h = handlers;
    this.mode = null;
    this.current = null;
    this._prevFocus = null;
    this.el = document.createElement('div');
    this.el.className = 'overlay hidden';
    this.panel = document.createElement('div');
    this.panel.className = 'panel';
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-modal', 'true');
    this.panel.setAttribute('aria-labelledby', 'overlay-title');
    this.el.appendChild(this.panel);
    root.appendChild(this.el);

    this.el.addEventListener('click', (e) => {
      if (e.target === this.el && this.mode !== 'end' && this.mode !== 'welcome') this.hide();
    });
    this.panel.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      const data = { ...btn.dataset };
      if (act === 'dig') {
        const form = this.panel.querySelector('form.settings');
        data.seed = form?.seed?.value ?? '';
        data.settings = form ? this.readSettings(form) : this.current;
      }
      this.h.onAction(act, data);
    });
    // Enter inside a number field must never reload the page.
    this.panel.addEventListener('submit', (e) => e.preventDefault());
    this.panel.addEventListener('change', (e) => {
      if (e.target.name === 'difficulty') {
        this.h.onDifficultyChange?.(e.target.value);
        return;
      }
      const form = e.target.closest('form.settings');
      if (form && e.target.name !== 'seed') this.h.onSettingsChange(this.readSettings(form));
    });
    this.panel.addEventListener('input', (e) => {
      if (e.target.name === 'volume') this.h.onSettingsChange(this.readSettings(e.target.form));
    });
  }

  isOpen() {
    return !this.el.classList.contains('hidden');
  }

  open(mode, html, { focusSelector = '.btn.primary' } = {}) {
    if (!this.isOpen()) {
      this._prevFocus =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    this.mode = mode;
    this.panel.innerHTML = html;
    this.el.classList.remove('hidden');
    if (focusSelector) {
      const target = this.panel.querySelector(focusSelector);
      if (target instanceof HTMLElement) {
        requestAnimationFrame(() => target.focus());
      }
    }
  }

  syncTheme(choice) {
    if (this.current) this.current = { ...this.current, theme: choice };
    const sel = this.panel.querySelector('select[name="theme"]');
    if (sel && sel.value !== choice) {
      const hasOpt = Array.from(sel.options).some((o) => o.value === choice);
      if (hasOpt) sel.value = choice;
    }
  }

  syncVolume(volume) {
    if (this.current) this.current = { ...this.current, volume };
    const range = this.panel.querySelector('input[name="volume"]');
    if (range && Number(range.value) !== Number(volume)) {
      range.value = String(volume);
    }
  }

  syncDifficulty(difficultyId, difficultyConfig, { classicMode = false } = {}) {
    const sel = this.panel.querySelector('select[name="difficulty"]');
    if (sel && sel.value !== difficultyId) {
      sel.value = difficultyId;
    }
    const meta = this.panel.querySelector('.welcome-diff-meta');
    if (meta && difficultyConfig) {
      meta.textContent = classicMode
        ? difficultyConfig.classicSummary
        : difficultyConfig.vaultSummary;
    }
  }

  hide() {
    if (!this.isOpen()) return;
    this.el.classList.add('hidden');
    this.mode = null;
    if (
      this._prevFocus &&
      typeof this._prevFocus.focus === 'function' &&
      this._prevFocus.isConnected
    ) {
      this._prevFocus.focus();
    }
    this._prevFocus = null;
    this.h.onClose?.();
  }

  readSettings(form) {
    const fd = new FormData(form);
    // Disabled selects (a weight class the current shape does not have) are not
    // submitted; keep whatever the player had.
    const weight = (name) => (fd.has(name) ? Number(fd.get(name)) : this.current[name]);
    return {
      ...this.current,
      classicMode: form.classicMode ? form.classicMode.checked : this.current.classicMode,
      classicPreset: fd.get('classicPreset') || this.current.classicPreset || 'intermediate',
      tessellation: fd.get('tessellation') || this.current.tessellation,
      boardW: Number(fd.get('boardW')) || this.current.boardW,
      boardD: Number(fd.get('boardD')) || this.current.boardD,
      boardH: Number(fd.get('boardH')) || this.current.boardH,
      boardMines: Number(fd.get('boardMines')) || this.current.boardMines,
      cascade: fd.get('cascade') || this.current.cascade,
      quantumLives: fd.get('quantumLives') ?? this.current.quantumLives,
      edgeWeight: weight('edgeWeight'),
      cornerWeight: weight('cornerWeight'),
      lives: fd.get('lives') || this.current.lives,
      safeFirstStrike: form.safeFirstStrike.checked,
      strictMarks: form.strictMarks.checked,
      undo: form.undo.checked,
      hideSatisfied: form.hideSatisfied.checked,
      colourblind: form.colourblind.checked,
      reducedMotion: form.reducedMotion.checked,
      theme: fd.get('theme') || this.current.theme,
      effects: fd.get('effects') || this.current.effects,
      volume: Number(fd.get('volume')),
    };
  }

  showWelcome({ classicMode, difficultyId, difficultyConfig, bestMs }) {
    const modeDesc = classicMode
      ? 'Classic 2D Minesweeper · flat single-layer board · 8 neighbours · locked top-down view'
      : '3D stone vault · layered neighbours · orbit & first-person tunnel camera';
    const diffSummary = difficultyConfig
      ? classicMode
        ? difficultyConfig.classicSummary
        : difficultyConfig.vaultSummary
      : '';
    const bestText =
      bestMs !== null && bestMs !== undefined
        ? `Personal best: ${fmtTime(bestMs)}`
        : 'No clear recorded yet for this setup';

    this.open(
      'welcome',
      `
      <div class="welcome-card">
        <h1 id="overlay-title">MineMiner</h1>
        <p class="hook">Clear every safe block by reading neighbour mine counts — in a 3D vault or classic 2D.</p>
        <div class="segmented" role="group" aria-label="Game Mode">
          <button
            type="button"
            id="btn-signature-mode"
            class="seg-btn ${!classicMode ? 'active' : ''}"
            data-act="set-classic"
            data-classic="0"
            aria-pressed="${!classicMode}"
          >Signature 3D</button>
          <button
            type="button"
            id="btn-classic-mode"
            class="seg-btn ${classicMode ? 'active' : ''}"
            data-act="set-classic"
            data-classic="1"
            aria-pressed="${classicMode}"
          >Classic 2D</button>
        </div>
        <p class="mode-desc">${esc(modeDesc)}</p>
        <div class="welcome-diff">
          <label class="welcome-diff-row">
            <span>Difficulty</span>
            <select id="welcome-difficulty" name="difficulty" aria-label="Difficulty"></select>
          </label>
          <div class="welcome-diff-meta">${esc(diffSummary)}</div>
        </div>
        <div class="welcome-best">${esc(bestText)}</div>
        <button type="button" class="btn primary welcome-play" data-act="play">Play</button>
        <div class="welcome-utils">
          <button type="button" class="btn" data-act="help">How to Play (?)</button>
          <button type="button" class="btn" data-act="settings">Settings (⚙)</button>
        </div>
      </div>
      `,
      { focusSelector: '.welcome-play' }
    );
    const diffSel = this.panel.querySelector('#welcome-difficulty');
    if (diffSel) {
      this.h.populateDifficultySelect?.(diffSel);
      if (difficultyId) diffSel.value = difficultyId;
    }
  }

  showHelp({ classicMode, fromWelcome = false } = {}) {
    this.open(
      'help',
      `
      <h2 id="overlay-title">How to Play &amp; Controls</h2>
      <p class="sub">${
        classicMode
          ? 'Classic 2D Minesweeper: reveal every safe square on a flat top-down board using 8-neighbour counts.'
          : '3D Minesweeper: clear safe blocks in a layered stone vault using neighbour counts.'
      }</p>
      <h3>Mouse &amp; Touch</h3>
      <div class="help-grid">
        <kbd>Left Click / Tap</kbd><span>Strike / reveal block</span>
        <kbd>Right Click / Long-press</kbd><span>Flag / mark mine (or tap ⛏/🚩 toggle on mobile)</span>
        <kbd>Middle Click</kbd><span>Chord / probe around a satisfied number</span>
        <kbd>${classicMode ? 'Scroll / Pinch' : 'Drag / Pinch'}</kbd><span>${
          classicMode ? 'Zoom or pan the 2D board (orbit locked)' : 'Orbit and zoom the 3D vault'
        }</span>
      </div>
      <h3>Keyboard Shortcuts</h3>
      <div class="help-grid">
        <kbd>Esc</kbd><span>Close dialog or pause / resume</span>
        <kbd>P</kbd><span>Pause / resume</span>
        <kbd>?</kbd><span>Toggle this help screen</span>
        <kbd>E / Q / F</kbd><span>Strike / Mark / Probe hovered block</span>
        <kbd>Z / Ctrl+Z</kbd><span>Undo last move</span>
        <kbd>R / N</kbd><span>Restart same seed / New random seed</span>
        <kbd>M</kbd><span>Toggle sound mute</span>
        <kbd>T / Shift+T</kbd><span>Cycle colour theme</span>
        ${
          classicMode
            ? ''
            : `<kbd>1–9 / 0</kbd><span>Isolate layer / show all layers</span>
               <kbd>Alt (hold)</kbd><span>X-ray view through solid blocks</span>
               <kbd>V</kbd><span>Toggle first-person Miner camera</span>`
        }
      </div>
      <div class="actions">
        <button type="button" class="btn primary" data-act="${fromWelcome ? 'welcome' : 'resume'}">${
          fromWelcome ? 'Back' : 'Close'
        }</button>
      </div>
      `,
      { focusSelector: '.btn.primary' }
    );
  }

  showSettings(settings, ctx) {
    this.current = settings;
    const cls = ctx.tess.classes;
    const isClassic = Boolean(settings.classicMode);
    const weightLabel = (what, n) =>
      n ? `${what} neighbours (${n})` : `${what} neighbours (none in this shape)`;
    const shapes = TESSELLATIONS.map((t) => [t.id, `${t.name} · ${neighbourCount(t)} neighbours`]);
    const { min, max } = CUSTOM_LIMITS;
    this.open(
      'settings',
      `
      <h2 id="overlay-title">Paused · Settings</h2>
      <form class="settings">
        <h3>Difficulty &amp; Mode</h3>
        <label class="row">
          <span>Difficulty</span>
          <select id="cfg-difficulty" name="difficulty"></select>
        </label>
        <label class="row">
          <span>Classic 2D Mode (flat board, 8 neighbours)</span>
          <input type="checkbox" id="cfg-classic-mode" name="classicMode" ${isClassic ? 'checked' : ''}>
        </label>
        ${
          isClassic
            ? `<p class="sub" style="margin-top:4px">${esc(ctx.difficultyConfig?.classicSummary || '')}</p>`
            : `
        <h3>Vault</h3>
        ${select('tessellation', 'Cell shape', shapes, settings.tessellation)}
        <div class="grid">
          ${number('boardW', 'Width', settings.boardW, min, max)}
          ${number('boardD', 'Depth', settings.boardD, min, max)}
          ${number('boardH', 'Height (layers)', settings.boardH, 1, max)}
          ${number('boardMines', 'Mines', settings.boardMines, 1)}
        </div>
        <label class="row"><span>Seed</span><input type="text" name="seed" placeholder="random"></label>
        <div class="actions">
          <button type="button" class="btn primary" data-act="dig">Dig new vault</button>
          <span class="sub">Current: <code>${esc(ctx.tess.name)}</code> seed <code>${esc(ctx.seed)}</code></span>
        </div>`
        }
        <h3>Rules</h3>
        ${
          isClassic
            ? `
        ${check('strictMarks', 'Strict marks (limited to mine count)', settings.strictMarks)}
        ${check('undo', 'Undo (Z)', settings.undo)}
        <p class="sub" style="margin-top:4px">Classic Mode uses standard single-layer 2D Minesweeper rules (8 neighbours, 1 life, safe first click).</p>`
            : `
        ${select(
          'cascade',
          'Cascade',
          [
            ['on', 'On'],
            ['off', 'Off'],
            ['single-layer', 'Single layer'],
          ],
          settings.cascade
        )}
        ${select('quantumLives', 'Quantum lives (Ψ)', QUANTUM_LIVES_OPTIONS, settings.quantumLives)}
        ${select('edgeWeight', weightLabel('Edge', cls.edge), WEIGHT_OPTS, settings.edgeWeight, !cls.edge)}
        ${select('cornerWeight', weightLabel('Corner', cls.corner), WEIGHT_OPTS, settings.cornerWeight, !cls.corner)}
        ${select('lives', 'Lives (mistakes allowed)', LIVES_OPTIONS, settings.lives)}
        ${check('safeFirstStrike', 'Safe first strike', settings.safeFirstStrike)}
        ${check('strictMarks', 'Strict marks (limited to mine count)', settings.strictMarks)}
        ${check('undo', 'Undo (Z)', settings.undo)}`
        }
        <h3>Display &amp; Audio</h3>
         ${selectGroups('theme', 'Colour theme', THEME_GROUPS, settings.theme)}
        ${check('hideSatisfied', 'Hide solved numbers', settings.hideSatisfied)}
        ${check('colourblind', 'Colourblind digits (underline 6 / 9)', settings.colourblind)}
        ${check('reducedMotion', 'Reduced motion', settings.reducedMotion)}
        ${select(
          'effects',
          'Effects',
          [
            ['low', 'Low'],
            ['med', 'Medium'],
            ['high', 'High'],
          ],
          settings.effects
        )}
        <label class="row"><span>Volume</span>
          <input type="range" name="volume" min="0" max="1" step="0.05" value="${settings.volume}"></label>
      </form>
      <div class="actions">
        <button type="button" class="btn primary" data-act="${ctx.fromWelcome ? 'welcome' : 'resume'}">${
          ctx.fromWelcome ? 'Back' : 'Resume'
        }</button>
        <button type="button" class="btn" data-act="restart">Restart (R)</button>
        <button type="button" class="btn" data-act="newseed">New seed (N)</button>
        <button type="button" class="btn" data-act="copy">Copy link</button>
        <button type="button" class="btn" data-act="help">Help (?)</button>
        <button type="button" class="btn" data-act="welcome">Main Menu</button>
        <button type="button" class="btn" data-act="reset-defaults">Reset defaults</button>
      </div>
    `,
      { focusSelector: '.actions .btn.primary' }
    );
    const diffSel = this.panel.querySelector('#cfg-difficulty');
    if (diffSel) {
      this.h.populateDifficultySelect?.(diffSel);
      if (ctx.difficultyId) diffSel.value = ctx.difficultyId;
    }
  }

  showEnd(stats) {
    const cls = stats.won ? 'won' : 'lost';
    const livesLeft =
      stats.lives === Infinity
        ? '∞'
        : stats.lives !== null && stats.lives !== undefined
          ? String(Math.max(0, stats.lives))
          : null;
    const qLeft =
      stats.quantumLives === Infinity
        ? '∞'
        : stats.quantumLives !== null && stats.quantumLives !== undefined
          ? String(Math.max(0, stats.quantumLives))
          : null;
    this.open(
      'end',
      `
      <div class="end ${cls}">
        <h2 id="overlay-title">${stats.won ? (stats.classic ? 'Board cleared!' : 'Vault cleared!') : 'Detonation'}</h2>
        ${stats.classic ? `<div class="classic-badge" style="margin-bottom:8px">CLASSIC</div>` : ''}
        ${stats.won ? `<div class="stars big">${'★'.repeat(stats.stars)}${'☆'.repeat(3 - stats.stars)}</div>` : ''}
        <dl>
          ${stats.difficultyLabel ? `<dt>Difficulty</dt><dd>${esc(stats.difficultyLabel)}</dd>` : ''}
          <dt>Time</dt><dd>${fmtTime(stats.timeMs)}${stats.par ? ` <span class="sub">(par ${fmtTime(stats.par * 1000)})</span>` : ''}</dd>
          ${stats.best !== null && stats.best !== undefined ? `<dt>Best${stats.classic ? ' (Classic)' : ''}</dt><dd>${fmtTime(stats.best)}</dd>` : ''}
          <dt>Misfires</dt><dd>${stats.misfires}</dd>
          <dt>Detonations</dt><dd>${stats.detonations}</dd>
          ${
            stats.classic
              ? ''
              : `<dt>Collapses</dt><dd>Ψ ${stats.collapses ?? 0}${qLeft !== null ? ` <span class="sub">(${qLeft} left)</span>` : ''}</dd>`
          }
           ${livesLeft !== null ? `<dt>Lives left</dt><dd>${livesLeft}</dd>` : ''}
          <dt>Largest cascade</dt><dd>${stats.largestCascade} blocks</dd>
          <dt>Seed</dt><dd><code>${esc(stats.seed)}</code></dd>
        </dl>
        <div class="actions">
          <button type="button" class="btn primary" data-act="newseed">Play Again (N)</button>
          <button type="button" class="btn" data-act="restart">Retry seed (R)</button>
          <button type="button" class="btn" data-act="welcome">Main Menu</button>
          <button type="button" class="btn" data-act="settings">Settings</button>
          <button type="button" class="btn" data-act="copy">Copy link</button>
        </div>
      </div>
    `,
      { focusSelector: '.actions .btn.primary' }
    );
  }
}
