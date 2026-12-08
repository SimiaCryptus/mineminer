import {
  check,
  compile,
  locator,
  rat,
  eq,
  sub,
  toNumber,
  AudioEngine,
} from '../../vendor/tartlet-player.mjs';

/**
 * Zero-asset procedural Tartlet SFX Engine for MineMiner.
 * Harmonized in D minor to sit cleanly inside `audio/soundtrack.tartlet`.
 *
 * Safeguards:
 *  - Per-category cooldowns prevent audio spam during large 3D cascades
 *  - Sliding-window polyphony cap (max 10 voices per 250 ms) with priority bypass
 *  - Lightweight FM + `peak` resonance (no per-hit ConvolverNodes)
 *  - Cached compiled Tartlet pattern stingers for Quantum Collapse, Boom, and Victory
 */

const OPTS = { documentId: 'mineminer-sfx', blobIndex: '0' };
// F# dorian MIDI notes (harmonizes with subterranean soundtrack.tartlet)
const D_MINOR_SCALE = [54, 57, 59, 61, 63, 64, 66, 69, 71, 73, 75, 76, 78, 81];

const CATEGORY_COOLDOWNS_MS = {
  crunch: 34,
  clink: 30,
  cascade: 80,
  hit: 32,
  ui: 45,
};

const VOICE_WINDOW_MS = 250;
const MAX_VOICES_PER_WINDOW = 10;

export class SfxEngine {
  constructor(player = null, initialVolume = 0.6) {
    this.player = player;
    this.engine = null;
    this.muted = false;
    this.volume = Math.max(0, Math.min(1, initialVolume));
    this._cache = new Map();
    this._lastCategoryMs = new Map();
    this._voiceTimestamps = [];
    this._sustainedVoices = new Set();
  }

  /**
   * Must be invoked inside a user gesture (click / pointerdown / keydown).
   */
  async unlock() {
    if (!this.engine) {
      this.engine = await AudioEngine.create();
    }
    if (this.engine?.ctx && this.engine.ctx.state === 'suspended') {
      await this.engine.ctx.resume();
    }
    return this.engine;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.muted) {
      this.stopAllSustainedVoices();
    }
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, Number(vol) || 0));
  }

  _nowMs() {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  _pruneVoiceWindow(nowMs) {
    const cutoff = nowMs - VOICE_WINDOW_MS;
    while (this._voiceTimestamps.length > 0 && this._voiceTimestamps[0] < cutoff) {
      this._voiceTimestamps.shift();
    }
  }

  _canPlayCategory(category, priority = false) {
    const nowMs = this._nowMs();
    const cooldown = CATEGORY_COOLDOWNS_MS[category] ?? 0;
    if (cooldown > 0) {
      const prev = this._lastCategoryMs.get(category) ?? -Infinity;
      if (nowMs - prev < cooldown) return false;
    }

    this._pruneVoiceWindow(nowMs);
    if (!priority && this._voiceTimestamps.length >= MAX_VOICES_PER_WINDOW) {
      return false;
    }

    if (cooldown > 0) {
      this._lastCategoryMs.set(category, nowMs);
    }
    return true;
  }

  _hasHeadroom(maxActive = 7) {
    this._pruneVoiceWindow(this._nowMs());
    return this._voiceTimestamps.length < maxActive;
  }

  /**
   * Trigger a single synthesized voice directly through Tartlet's AudioEngine.
   * Normalizes numeric MIDI notes to `{ kind: 'midi', value }`.
   */
  _triggerVoice(controls, dur = 0.16, delayOffset = 0, priority = false) {
    if (this.muted || !this.engine || this.volume <= 0.01) return;
    const nowMs = this._nowMs();
    this._pruneVoiceWindow(nowMs);
    if (!priority && this._voiceTimestamps.length >= MAX_VOICES_PER_WINDOW) return;

    this._voiceTimestamps.push(nowMs);
    const now = this.engine.ctx.currentTime + 0.006 + delayOffset;
    const gain = Math.min(0.65, (controls.gain ?? 0.25) * this.volume);
    const normalized = { ...controls, gain };
    if (typeof normalized.note === 'number') {
      normalized.note = { kind: 'midi', value: normalized.note };
    }
    this.engine.play(normalized, now, dur);
  }

  /**
   * Compile once, cache, and play a short Tartlet pattern stinger over cycle [0, 1].
   */
  _playPattern(source, gainScale = 1) {
    if (this.muted || !this.engine || this.volume <= 0.01) return;
    let compiled = this._cache.get(source);
    if (!compiled) {
      const r = check(source, OPTS);
      if (!r.program) return;
      const program = compile(r.program, { locate: locator(source), ...OPTS });
      const cps = toNumber(r.program.settings.cps);
      compiled = { program, cps };
      this._cache.set(source, compiled);
    }

    const now = this.engine.ctx.currentTime + 0.01;
    const { program, cps } = compiled;
    const events = program.query({ begin: rat(0), end: rat(1) }, { provenance: false }).events;
    for (const ev of events) {
      if (!ev.whole || !eq(ev.whole.begin, ev.part.begin)) continue;
      const at = now + toNumber(ev.whole.begin) / cps;
      const dur = toNumber(sub(ev.whole.end, ev.whole.begin)) / cps;
      const val = {
        ...ev.value,
        gain: Math.min(0.65, (ev.value.gain ?? 0.28) * this.volume * gainScale),
      };
      this.engine.play(val, at, dur);
    }
  }

  // --- MineMiner Gameplay & UI SFX ---

  /** Tactile stone/block strike when mining a block. */
  crunch({ xNorm = 0.5, combo = 1 } = {}) {
    if (!this._canPlayCategory('crunch')) return;
    const pan = 0.18 + Math.max(0, Math.min(1, xNorm)) * 0.64;
    const baseMidi = 38 + (Math.max(0, combo - 1) % 5);
    this._triggerVoice(
      {
        note: baseMidi,
        s: 'sine',
        penv: 14,
        pdecay: 0.045,
        fm: 0.65,
        fmh: 3.1,
        peak: 5,
        peakfreq: 620,
        peakq: 2.0,
        lpf: 1200,
        attack: 0.002,
        decay: 0.08,
        sustain: 0,
        release: 0.05,
        pan,
        room: 0.14,
        gain: 0.34,
      },
      0.09
    );
    if (this._hasHeadroom(8)) {
      this._triggerVoice(
        {
          s: 'brown',
          lpf: 950,
          hpf: 180,
          attack: 0.002,
          decay: 0.075,
          sustain: 0,
          release: 0.04,
          pan,
          gain: 0.28,
        },
        0.085
      );
    }
  }

  /** Metallic pickaxe / flag clink when marking or unmarking a block. */
  clink(on = true, { xNorm = 0.5 } = {}) {
    if (!this._canPlayCategory('clink')) return;
    const pan = 0.18 + Math.max(0, Math.min(1, xNorm)) * 0.64;
    this._triggerVoice(
      {
        note: on ? 74 : 69,
        s: 'sine',
        fm: 2.6,
        fmh: 2.76,
        peak: 6,
        peakfreq: on ? 2200 : 1500,
        peakq: 3.2,
        attack: 0.002,
        decay: 0.07,
        sustain: 0,
        release: 0.08,
        pan,
        room: 0.18,
        gain: on ? 0.24 : 0.18,
      },
      0.09
    );
  }

  /** Ascending D-minor crystalline arpeggio — longer for bigger 3D cascades. */
  cascade(shells = 3) {
    if (!this._canPlayCategory('cascade')) return;
    const steps = Math.min(Math.max(2, shells), 7);
    for (let i = 0; i < steps; i++) {
      if (!this._hasHeadroom(9) && i > 2) break;
      const midi = D_MINOR_SCALE[(i + 3) % D_MINOR_SCALE.length];
      this._triggerVoice(
        {
          note: midi,
          s: 'triangle',
          timbre: 'glass',
          peak: 4,
          peakfreq: 2400,
          peakq: 2.0,
          lpf: 3600,
          attack: 0.004,
          decay: 0.12,
          sustain: 0.03,
          release: 0.16,
          pan: 0.25 + (i / Math.max(1, steps - 1)) * 0.5,
          room: 0.34,
          gain: 0.18,
        },
        0.16,
        0.03 + i * 0.055
      );
    }
  }

  /** Disarming chime when a mine is defused. */
  defuse() {
    this._playPattern(
      'setcpm(180/4); $: note("c#6 a5 f#5").s("sine").fm(2).fmh(2.76).attack(0.004).decay(0.22).sustain(0.04).release(0.28).room(0.45).gain(0.24);'
    );
  }

  /** Low dissonant warning buzz when marking a provably safe block. */
  misfire() {
    this._playPattern(
      'setcpm(150/4); $: note("[f#2,g2] [e2,f2]").s("sawtooth").lpf(950).decay(0.14).sustain(0.12).release(0.1).room(0.25).gain(0.28);'
    );
  }

  /** Quantum collapse (Ψ): rising crystalline shimmer unique to Quantum Grace. */
  collapse() {
    this._playPattern(
      'setcpm(200/4); $: note("f#5 a5 c#6 f#6").echo(2, 1/12, 0.55).s("sine").fm(1.2).fmh(5.4).attack(0.003).decay(0.18).sustain(0.04).release(0.28).room(0.52).gain(0.26);'
    );
  }

  /** Two-layer subterranean mine detonation. */
  boom() {
    this._playPattern(
      'setcpm(120/4); $: s("white").crush(4).lpf(1400).decay(0.48).sustain(0).release(0.28).room(0.5).gain(0.36); $: note("f#1").s("sine").penv(24).pdecay(0.18).decay(0.48).sustain(0).gain(0.45);'
    );
  }

  /** Vault cleared victory fanfare. */
  win() {
    this._playPattern(
      'setcpm(180/4); $: note("f#4 a4 c#5 d#5 f#5 a5").s("sine").fm(1.6).fmh(2.76).lpf(3600).attack(0.005).release(0.45).room(0.55).gain(0.3);'
    );
  }

  playUiClick() {
    if (!this._canPlayCategory('ui')) return;
    this._triggerVoice(
      {
        s: 'click',
        hpf: 2500,
        decay: 0.03,
        sustain: 0,
        gain: 0.24,
      },
      0.04
    );
  }

  // Standard convenience aliases for shared verification helpers
  playHit({ combo = 1, xNorm = 0.5 } = {}) {
    this.crunch({ xNorm, combo });
  }

  playPowerup() {
    this.collapse();
  }

  playLevelClear() {
    this.win();
  }

  playGameOver() {
    this.boom();
  }

  // --- Sustained Continuous Voices (optional proximity / charge loops) ---

  updateSustainedVoice(id, controls, glideSec = 0.1) {
    if (this.muted || !this.player || this.volume <= 0.01) {
      this.stopSustainedVoice(id);
      return;
    }
    const scaled = {
      ...controls,
      gain: Math.min(0.4, (controls.gain ?? 0.2) * this.volume),
    };
    if (!this._sustainedVoices.has(id)) {
      if (typeof this.player.noteOn === 'function') {
        this._sustainedVoices.add(id);
        this.player.noteOn(id, scaled).catch(() => {
          this._sustainedVoices.delete(id);
        });
      }
    } else if (typeof this.player.updateVoice === 'function') {
      this.player.updateVoice(id, scaled, glideSec);
    }
  }

  stopSustainedVoice(id) {
    if (this._sustainedVoices.has(id) && this.player && typeof this.player.noteOff === 'function') {
      this.player.noteOff(id);
    }
    this._sustainedVoices.delete(id);
  }

  stopAllSustainedVoices() {
    for (const id of Array.from(this._sustainedVoices)) {
      this.stopSustainedVoice(id);
    }
  }
}
