import { getTessellation } from './Tessellation.js';

export const CUSTOM_LIMITS = { min: 3, max: 40 };

/** The vault you get when nothing else has been chosen. */
export const DEFAULT_LEVEL = Object.freeze({ w: 8, d: 8, h: 8, mines: 30, tess: 'cubic' });

/** Standard Classic 2D Minesweeper presets (single-layer depth = 1, 8 neighbours). */
export const CLASSIC_PRESETS = Object.freeze({
  beginner: Object.freeze({
    id: 'beginner',
    label: 'Beginner',
    meta: '9×9 · 10 mines',
    w: 9,
    d: 9,
    h: 1,
    mines: 10,
    tess: 'cubic',
  }),
  intermediate: Object.freeze({
    id: 'intermediate',
    label: 'Intermediate',
    meta: '16×16 · 40 mines',
    w: 16,
    d: 16,
    h: 1,
    mines: 40,
    tess: 'cubic',
  }),
  expert: Object.freeze({
    id: 'expert',
    label: 'Expert',
    meta: '30×16 · 99 mines',
    w: 30,
    d: 16,
    h: 1,
    mines: 99,
    tess: 'cubic',
  }),
});

/** Signature 3D vault presets for the Welcome Screen. */
export const SIGNATURE_PRESETS = Object.freeze({
  small: Object.freeze({
    id: 'small',
    label: 'Small',
    meta: '5×5×5 · 12 mines',
    w: 5,
    d: 5,
    h: 5,
    mines: 12,
    tess: 'cubic',
  }),
  standard: Object.freeze({
    id: 'standard',
    label: 'Standard',
    meta: '8×8×8 · 30 mines',
    w: 8,
    d: 8,
    h: 8,
    mines: 30,
    tess: 'cubic',
  }),
  large: Object.freeze({
    id: 'large',
    label: 'Large',
    meta: '10×10×10 · 60 mines',
    w: 10,
    d: 10,
    h: 10,
    mines: 60,
    tess: 'cubic',
  }),
});

export function classicLevel(presetId = 'intermediate') {
  const p = CLASSIC_PRESETS[presetId] || CLASSIC_PRESETS.intermediate;
  const spec = customLevel(p);
  return {
    ...spec,
    id: `classic-${p.id}`,
    name: `Classic ${p.label} ${p.w}×${p.d}`,
    classic: true,
    preset: p.id,
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Sanitises a board spec so it is always playable. */
export function customLevel({ w, d, h, mines, tess } = {}) {
  const width = clamp(
    Math.round(Number(w) || DEFAULT_LEVEL.w),
    CUSTOM_LIMITS.min,
    CUSTOM_LIMITS.max
  );
  const depth = clamp(Math.round(Number(d) || width), CUSTOM_LIMITS.min, CUSTOM_LIMITS.max);
  const height = clamp(Math.round(Number(h) || DEFAULT_LEVEL.h), 1, CUSTOM_LIMITS.max);
  const cells = width * depth * height;
  // Keep mineCount + 27 <= cellCount where possible so safe-first-strike can always relocate.
  const maxMines = Math.max(1, Math.min(cells - 28, cells - 1));
  const wanted =
    Number(mines) ||
    Math.round(
      (cells * DEFAULT_LEVEL.mines) / (DEFAULT_LEVEL.w * DEFAULT_LEVEL.d * DEFAULT_LEVEL.h)
    );
  const mineCount = clamp(Math.round(wanted), 1, maxMines);
  const tessellation = getTessellation(tess);
  return {
    id: `${tessellation.id}-${width}x${depth}x${height}-${mineCount}`,
    name: `${tessellation.name} ${width}×${depth}×${height}`,
    w: width,
    d: depth,
    h: height,
    mines: mineCount,
    tess: tessellation.id,
    // Rough par: a bit over half a second per safe block plus two per mine.
    par: Math.round(0.6 * (cells - mineCount) + 2 * mineCount),
    custom: true,
  };
}
