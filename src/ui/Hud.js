export function fmtTime(ms) {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  const tenths = Math.floor((ms % 1000) / 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${tenths}`;
}

export function esc(s) {
  return String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c]
  );
}

/** Plain-DOM heads-up display layered over the canvas. */
export class Hud {
  constructor(root, handlers) {
    this.h = handlers;
    this.el = document.createElement('div');
    this.el.className = 'hud';
    this.el.innerHTML = `
      <div class="hud-tl">
        <div class="mines-ring"><div class="mines-count" aria-live="polite">0</div></div>
        <div class="hud-stack">
          <div class="timer">00:00.0</div>
          <div class="lives"></div>
          <div class="collapses" title="Quantum collapses spent (Ψ) · quantum lives left"></div>
          <div class="hud-badges">
            <span class="difficulty-badge" data-difficulty-badge></span>
            <span class="classic-badge" data-classic-badge hidden>CLASSIC</span>
          </div>
          <div class="level-name"></div>
        </div>
      </div>
      <div class="hud-tr">
        <button id="btn-mute" type="button" class="btn" aria-pressed="false" title="Toggle sound (M)">Sound: On</button>
        <button id="btn-audio-drawer" type="button" class="btn" aria-expanded="false" title="Toggle Tartlet adaptive soundtrack synth">Synth</button>
        <button class="btn theme" type="button" title="Next colour theme (T · Shift+T for previous)">🎨</button>
        <button id="btn-help" type="button" class="btn" title="Help &amp; keyboard shortcuts (?)">?</button>
        <button class="btn gear" type="button" title="Pause / vault &amp; settings (Esc / Space)">⚙</button>
      </div>
      <section id="audio-drawer" class="audio-drawer" hidden>
        <div class="drawer-header">
          <strong>Tartlet Adaptive Soundtrack</strong>
          <span class="drawer-hint">Parameters morph live with excavation</span>
        </div>
        <tartlet-player
          id="soundtrack-player"
          document-id="mineminer"
          blob-index="soundtrack"
          seed="v1"
        ></tartlet-player>
      </section>
      <div class="hud-bc">
        <button class="btn touch-mode hidden" title="Tap action">⛏</button>
        <div class="hint"></div>
      </div>
      <div class="flash" aria-live="polite"></div>
      <div class="crosshair"></div>
    `;
    root.appendChild(this.el);
    const q = (sel) => this.el.querySelector(sel);
    this.minesEl = q('.mines-count');
    this.ringEl = q('.mines-ring');
    this.timerEl = q('.timer');
    this.livesEl = q('.lives');
    this.collapsesEl = q('.collapses');
    this.classicBadgeEl = q('.classic-badge');
    this.difficultyBadgeEl = q('.difficulty-badge');
    this.levelEl = q('.level-name');
    this.touchBtn = q('.touch-mode');
    this.hintEl = q('.hint');
    this.flashEl = q('.flash');
    this.muteBtn = q('#btn-mute');
    this.helpBtn = q('#btn-help');
    this.audioDrawerBtn = q('#btn-audio-drawer');
    this.audioDrawerEl = q('#audio-drawer');
    this.playerEl = q('#soundtrack-player');

    q('.gear').addEventListener('click', () => this.h.onSettings());
    this.helpBtn.addEventListener('click', () => this.h.onHelp?.());
    q('.theme').addEventListener('click', (e) => this.h.onTheme?.(e.shiftKey ? -1 : 1));
    this.muteBtn.addEventListener('click', () => this.h.onMute?.());
    this.audioDrawerBtn.addEventListener('click', () => this.h.onAudioDrawer?.());
    this.touchBtn.addEventListener('click', () => this.h.onTouchMode());
    if ('ontouchstart' in window || navigator.maxTouchPoints > 0)
      this.touchBtn.classList.remove('hidden');
  }

  setClassicMode(on) {
    if (this.classicBadgeEl) this.classicBadgeEl.hidden = !on;
  }

  setDifficulty(info) {
    if (!this.difficultyBadgeEl || !info) return;
    this.difficultyBadgeEl.textContent = info.shortLabel || info.label || '';
    this.difficultyBadgeEl.title = `Difficulty: ${info.label || info.id}`;
    this.difficultyBadgeEl.dataset.tier = info.tier || 'grade';
  }

  setLevel(name, seed) {
    this.levelEl.innerHTML = `${esc(name)} · <code>${esc(seed)}</code>`;
  }

  setMines(n) {
    this.minesEl.textContent = String(n);
  }

  setProgress(frac) {
    this.ringEl.style.setProperty('--p', String(Math.round(frac * 100)));
  }

  setLives(n) {
    this.livesEl.textContent = n === Infinity ? '⛏ ∞' : '⛏'.repeat(Math.max(0, n));
  }

  /**
   * Decoherence counter: collapses spent, and how many quantum lives are left before
   * grace switches off and the classical lives start paying.
   */
  setQuantum(used, left = Infinity, show = true) {
    if (!show && used === 0) {
      this.collapsesEl.textContent = '';
      return;
    }
    const remaining = left === Infinity ? '∞' : String(Math.max(0, left));
    this.collapsesEl.textContent = `Ψ ${used} · ${remaining} left`;
    this.collapsesEl.classList.toggle('spent', left !== Infinity && left <= 0);
  }

  setTime(ms) {
    const text = fmtTime(ms);
    if (this.timerEl.textContent !== text) this.timerEl.textContent = text;
  }

  setLayers(count) {
    let html = `<button class="btn" data-layer="-1" title="All layers (0)">0</button>`;
    for (let y = 0; y < count; y++) {
      html += `<button class="btn" data-layer="${y}" title="Isolate layer ${y + 1}">${y + 1}</button>`;
    }
  }

  setLayer(y) {}

  setCameraMode(mode) {
    if (!this.camBtn) return;
    this.camBtn.textContent = mode === 'miner' ? '⛏ Miner' : '🎥 Orbit';
  }

  setTouchMode(mode) {
    this.touchBtn.textContent = mode === 'mark' ? '🚩' : '⛏';
  }

  setHint(text) {
    this.hintEl.textContent = text;
  }

  setMuted(muted) {
    this.muteBtn.textContent = muted ? 'Sound: Off' : 'Sound: On';
    this.muteBtn.setAttribute('aria-pressed', String(Boolean(muted)));
  }

  setAudioDrawerOpen(open) {
    this.audioDrawerEl.hidden = !open;
    this.audioDrawerBtn.setAttribute('aria-expanded', String(Boolean(open)));
  }

  isAudioDrawerOpen() {
    return !this.audioDrawerEl.hidden;
  }

  flash(text, ms = 1800) {
    this.flashEl.textContent = text;
    this.flashEl.classList.add('show');
    clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => this.flashEl.classList.remove('show'), ms);
  }
}
