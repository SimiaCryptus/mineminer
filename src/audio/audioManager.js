import { defineTartletPlayer } from '../../vendor/tartlet-player.mjs';
import { SfxEngine } from './sfxEngine.js';
import { createAudioSync } from './audioSync.js';

/**
 * Coordinates MineMiner's adaptive Tartlet soundtrack (`<tartlet-player>`)
 * and zero-asset procedural SfxEngine.
 * Strictly defers Web Audio startup until the first user gesture.
 *
 * Performance safeguards:
 *  - Batches & debounces `player.setParams()` (~200 ms steady-state cadence,
 *    60 ms min debounce floor for discrete state transitions)
 *  - Quantizes and diffs every parameter against the last sent snapshot,
 *    transmitting only changed keys and skipping worker IPC when unchanged
 */

const PARAM_BATCH_INTERVAL = 0.2; // 5 Hz steady-state batching
const PARAM_URGENT_DEBOUNCE = 0.06; // Min debounce floor for discrete state changes

function quantize(val, step) {
  return Math.round(val / step) * step;
}

function clamp(val, lo, hi) {
  return Math.max(lo, Math.min(hi, val));
}

export class AudioManager {
  constructor(playerElement, { volume = 0.6, onSyncChange = null } = {}) {
    defineTartletPlayer();
    this.player = playerElement;
    this.sfx = new SfxEngine(playerElement, volume);
    this._onSyncChange = onSyncChange;
    this.unlocked = false;
    this.muted = false;
    this.musicEnabled = true;
    this.sfxMuted = false;
    this.volume = clamp(Number(volume) || 0, 0, 1);
    this._sourceLoaded = false;

    // Batch / debounce state
    this._paramAccum = 0;
    this._urgentDirty = false;
    this._prevDiscreteKey = '';
    this._lastParams = null;
    this._sentParams = {};
    this._paramFlushCount = 0;

    // Smoothed soundtrack parameters (match soundtrack.tartlet defaults)
    this._cutoff = 1100;
    this._energy = 0.35;
    this._space = 0.3;
    this._tension = 0.16;

    this.audioSync = createAudioSync({
      onApply: (prefs, meta) => this._applySyncPrefs(prefs, meta),
    });
  }

  _applySyncPrefs(prefs, meta) {
    this.muted = Boolean(prefs.muted);
    this.musicEnabled = !Boolean(prefs.musicMuted);
    this.sfxMuted = Boolean(prefs.sfxMuted);
    this.volume = clamp(Number(prefs.volume ?? this.volume) || 0, 0, 1);

    this.sfx.setMuted(this.muted || this.sfxMuted);
    this.sfx.setVolume(this.volume);

    if (this.player) {
      const shouldPlay = this.unlocked && !this.muted && this.musicEnabled && this.volume > 0.01;
      if (!shouldPlay) {
        if (this.player.playing) this.player.stop();
      } else if (!this.player.playing) {
        this.player.play().catch(() => {});
      }
    }

    if (typeof this._onSyncChange === 'function') {
      this._onSyncChange(prefs, meta);
    }
  }

  get paramFlushCount() {
    return this._paramFlushCount;
  }

  getLastParams() {
    return this._lastParams ? { ...this._lastParams } : null;
  }

  async loadSoundtrack(url = './audio/soundtrack.tartlet') {
    if (this._sourceLoaded || !this.player) return;
    try {
      const resp = await fetch(url);
      if (!resp.ok) return;
      this.player.source = await resp.text();
      this._sourceLoaded = true;
      this._sentParams = {};
    } catch (err) {
      console.warn('Could not load Tartlet soundtrack:', err);
    }
  }

  /**
   * Call inside a user gesture (click, pointerdown, keydown) to unlock Web Audio.
   */
  async unlockAndStartMusic() {
    await this.sfx.unlock();
    this.unlocked = true;
    if (!this._sourceLoaded) {
      await this.loadSoundtrack();
    }
    if (
      !this.audioSync.isMuted() &&
      !this.audioSync.isMusicMuted() &&
      this.volume > 0.01 &&
      this.player &&
      !this.player.playing
    ) {
      try {
        await this.player.play();
      } catch (err) {
        console.warn('Tartlet player play() deferred:', err);
      }
    }
  }

  toggleMute() {
    const next = this.audioSync.toggleMute();
    return next.muted;
  }

  setMuted(muted) {
    this.audioSync.set({ muted: Boolean(muted) });
  }

  setVolume(vol) {
    this.audioSync.set({ volume: clamp(Number(vol) || 0, 0, 1) });
  }

  setMusicEnabled(enabled) {
    this.audioSync.set({ musicMuted: !Boolean(enabled) });
  }

  /**
   * Continuously steer Tartlet soundtrack `param(...)` values from live MineMiner
   * telemetry with smoothing, debouncing, quantization, and delta-diffing.
   */
  update(
    dt,
    {
      progress = 0,
      momentum = 0,
      combo = 0,
      danger = 0,
      xray = false,
      minerView = false,
      layerIsolated = false,
      paused = false,
      slowMo = false,
      quantumPulse = 0,
      discreteStateKey = '',
    } = {}
  ) {
    if (!this.unlocked || this.muted || this.volume <= 0.01) return;

    const discreteKey = `${xray ? 1 : 0}|${minerView ? 1 : 0}|${layerIsolated ? 1 : 0}|${paused || slowMo ? 1 : 0}|${discreteStateKey}`;
    if (discreteKey !== this._prevDiscreteKey) {
      this._prevDiscreteKey = discreteKey;
      this._urgentDirty = true;
    }

    this._paramAccum += dt;
    const minInterval = this._urgentDirty ? PARAM_URGENT_DEBOUNCE : PARAM_BATCH_INTERVAL;
    if (this._paramAccum < minInterval || !this.player || !this.player.playing) return;
    this._paramAccum = 0;
    this._urgentDirty = false;

    const drive = Math.max(momentum, combo * 0.25);
    const damped = paused || slowMo;

    const targetCutoff = damped
      ? 620
      : clamp(
          950 + progress * 1200 + drive * 850 + danger * 950 - (minerView ? 220 : 0),
          350,
          4100
        );

    const targetEnergy = damped
      ? 0.16
      : clamp(0.28 + progress * 0.3 + drive * 0.2 + danger * 0.22, 0.12, 0.92);

    const targetSpace = clamp(
      0.24 +
        (xray ? 0.24 : 0) +
        (minerView ? 0.18 : 0) +
        (layerIsolated ? 0.12 : 0) +
        (slowMo ? 0.28 : 0) +
        quantumPulse * 0.28,
      0.08,
      0.76
    );

    const targetTension = clamp(0.12 + danger * 0.74, 0.08, 0.88);

    const k = 0.45;
    this._cutoff += (targetCutoff - this._cutoff) * k;
    this._energy += (targetEnergy - this._energy) * k;
    this._space += (targetSpace - this._space) * k;
    this._tension += (targetTension - this._tension) * k;

    const nextParams = {
      cutoff: quantize(this._cutoff, 50),
      energy: Number(quantize(this._energy, 0.02).toFixed(2)),
      space: Number(quantize(this._space, 0.02).toFixed(2)),
      tension: Number(quantize(this._tension, 0.02).toFixed(2)),
    };

    const delta = {};
    let changed = false;
    for (const key in nextParams) {
      if (this._sentParams[key] !== nextParams[key]) {
        delta[key] = nextParams[key];
        this._sentParams[key] = nextParams[key];
        changed = true;
      }
    }

    this._lastParams = nextParams;
    if (changed) {
      this._paramFlushCount += 1;
      this.player.setParams(delta);
    }
  }
}
