/**
 * MineMiner 11-level difficulty calibration table.
 *
 * Maps the canonical Cognotik scale (`grade-3`..`grade-10` [Normal], `hard`,
 * `very-hard`, `insane`) onto both Signature 3D vault mechanics and Classic 2D
 * board mechanics.
 *
 * Anchor: `grade-10` (Normal) matches MineMiner's exact default balance:
 *   - Signature 3D: 8×8×8 cubic vault, 30 mines (5.86%), edgeWeight 1,
 *     cornerWeight 0.5, 2 lives, ∞ quantum lives, safe first strike,
 *     strict marks, undo enabled, 10s misfire / 30s boom penalty.
 *   - Classic 2D: 16×16 board, 40 mines (15.63%, Classic Intermediate).
 *
 * Lower grades (3–9) ramp spatial complexity monotonically:
 *   - Grades 3–4: compact 3D vaults with face-only (6-neighbour) counts,
 *     generous lives (∞ / 5), free flagging, and unlimited quantum grace.
 *   - Grades 5–6: introduce half-weighted edge neighbours (fractional counts).
 *   - Grades 7–8: upgrade edge neighbours to full weight (18 neighbours).
 *   - Grades 9–10: add half-weighted corners (26 neighbours, Normal baseline).
 *
 * Challenge tiers (`hard`, `very-hard`, `insane`) scale up vault volume,
 * mine density, full 26-neighbour unweighted counts, limited/no quantum grace,
 * single-life runs, and disabled undo while keeping safe first strike enabled
 * so every vault remains fair and solvable.
 */

import {
  DIFFICULTY_LEVELS,
  describeDifficulty,
  interpolateDifficulty,
  normalizeDifficulty,
} from './difficultySync.js';

const TIER_TABLE = Object.freeze({
  'grade-3': Object.freeze({
    vault: Object.freeze({
      w: 5,
      d: 5,
      h: 3,
      mines: 3,
      tess: 'cubic',
      edgeWeight: 0,
      cornerWeight: 0,
      lives: 'inf',
      quantumLives: 'inf',
      safeFirstStrike: true,
      strictMarks: false,
      undo: true,
      cascade: 'on',
    }),
    classic: Object.freeze({
      w: 7,
      d: 7,
      h: 1,
      mines: 5,
      tess: 'cubic',
      strictMarks: false,
      undo: true,
    }),
    penalties: Object.freeze({ misfirePenalty: 3, boomPenalty: 10 }),
  }),
  'grade-4': Object.freeze({
    vault: Object.freeze({
      w: 5,
      d: 5,
      h: 4,
      mines: 4,
      tess: 'cubic',
      edgeWeight: 0,
      cornerWeight: 0,
      lives: '5',
      quantumLives: 'inf',
      safeFirstStrike: true,
      strictMarks: false,
      undo: true,
      cascade: 'on',
    }),
    classic: Object.freeze({
      w: 8,
      d: 8,
      h: 1,
      mines: 7,
      tess: 'cubic',
      strictMarks: false,
      undo: true,
    }),
    penalties: Object.freeze({ misfirePenalty: 4, boomPenalty: 12 }),
  }),
  'grade-5': Object.freeze({
    vault: Object.freeze({
      w: 5,
      d: 5,
      h: 5,
      mines: 6,
      tess: 'cubic',
      edgeWeight: 0.5,
      cornerWeight: 0,
      lives: '5',
      quantumLives: 'inf',
      safeFirstStrike: true,
      strictMarks: false,
      undo: true,
      cascade: 'on',
    }),
    classic: Object.freeze({
      w: 9,
      d: 9,
      h: 1,
      mines: 10,
      tess: 'cubic',
      strictMarks: false,
      undo: true,
    }),
    penalties: Object.freeze({ misfirePenalty: 5, boomPenalty: 15 }),
  }),
  'grade-6': Object.freeze({
    vault: Object.freeze({
      w: 6,
      d: 6,
      h: 5,
      mines: 9,
      tess: 'cubic',
      edgeWeight: 0.5,
      cornerWeight: 0,
      lives: '3',
      quantumLives: 'inf',
      safeFirstStrike: true,
      strictMarks: true,
      undo: true,
      cascade: 'on',
    }),
    classic: Object.freeze({
      w: 10,
      d: 10,
      h: 1,
      mines: 13,
      tess: 'cubic',
      strictMarks: true,
      undo: true,
    }),
    penalties: Object.freeze({ misfirePenalty: 6, boomPenalty: 18 }),
  }),
  'grade-7': Object.freeze({
    vault: Object.freeze({
      w: 6,
      d: 6,
      h: 6,
      mines: 11,
      tess: 'cubic',
      edgeWeight: 1,
      cornerWeight: 0,
      lives: '3',
      quantumLives: 'inf',
      safeFirstStrike: true,
      strictMarks: true,
      undo: true,
      cascade: 'on',
    }),
    classic: Object.freeze({
      w: 12,
      d: 12,
      h: 1,
      mines: 20,
      tess: 'cubic',
      strictMarks: true,
      undo: true,
    }),
    penalties: Object.freeze({ misfirePenalty: 7, boomPenalty: 21 }),
  }),
  'grade-8': Object.freeze({
    vault: Object.freeze({
      w: 7,
      d: 7,
      h: 6,
      mines: 16,
      tess: 'cubic',
      edgeWeight: 1,
      cornerWeight: 0,
      lives: '3',
      quantumLives: 'inf',
      safeFirstStrike: true,
      strictMarks: true,
      undo: true,
      cascade: 'on',
    }),
    classic: Object.freeze({
      w: 13,
      d: 13,
      h: 1,
      mines: 24,
      tess: 'cubic',
      strictMarks: true,
      undo: true,
    }),
    penalties: Object.freeze({ misfirePenalty: 8, boomPenalty: 24 }),
  }),
  'grade-9': Object.freeze({
    vault: Object.freeze({
      w: 7,
      d: 7,
      h: 7,
      mines: 19,
      tess: 'cubic',
      edgeWeight: 1,
      cornerWeight: 0.5,
      lives: '2',
      quantumLives: 'inf',
      safeFirstStrike: true,
      strictMarks: true,
      undo: true,
      cascade: 'on',
    }),
    classic: Object.freeze({
      w: 14,
      d: 14,
      h: 1,
      mines: 30,
      tess: 'cubic',
      strictMarks: true,
      undo: true,
    }),
    penalties: Object.freeze({ misfirePenalty: 9, boomPenalty: 27 }),
  }),
  // Anchor: exact original Normal baseline.
  'grade-10': Object.freeze({
    vault: Object.freeze({
      w: 8,
      d: 8,
      h: 8,
      mines: 30,
      tess: 'cubic',
      edgeWeight: 1,
      cornerWeight: 0.5,
      lives: '2',
      quantumLives: 'inf',
      safeFirstStrike: true,
      strictMarks: true,
      undo: true,
      cascade: 'on',
    }),
    classic: Object.freeze({
      w: 16,
      d: 16,
      h: 1,
      mines: 40,
      tess: 'cubic',
      strictMarks: true,
      undo: true,
    }),
    penalties: Object.freeze({ misfirePenalty: 10, boomPenalty: 30 }),
  }),
  hard: Object.freeze({
    vault: Object.freeze({
      w: 9,
      d: 9,
      h: 9,
      mines: 50,
      tess: 'cubic',
      edgeWeight: 1,
      cornerWeight: 0.5,
      lives: '2',
      quantumLives: '5',
      safeFirstStrike: true,
      strictMarks: true,
      undo: true,
      cascade: 'on',
    }),
    classic: Object.freeze({
      w: 20,
      d: 16,
      h: 1,
      mines: 56,
      tess: 'cubic',
      strictMarks: true,
      undo: true,
    }),
    penalties: Object.freeze({ misfirePenalty: 12, boomPenalty: 35 }),
  }),
  'very-hard': Object.freeze({
    vault: Object.freeze({
      w: 10,
      d: 10,
      h: 10,
      mines: 75,
      tess: 'cubic',
      edgeWeight: 1,
      cornerWeight: 1,
      lives: '1',
      quantumLives: '2',
      safeFirstStrike: true,
      strictMarks: true,
      undo: false,
      cascade: 'on',
    }),
    classic: Object.freeze({
      w: 24,
      d: 16,
      h: 1,
      mines: 74,
      tess: 'cubic',
      strictMarks: true,
      undo: false,
    }),
    penalties: Object.freeze({ misfirePenalty: 15, boomPenalty: 45 }),
  }),
  insane: Object.freeze({
    vault: Object.freeze({
      w: 11,
      d: 11,
      h: 11,
      mines: 115,
      tess: 'cubic',
      edgeWeight: 1,
      cornerWeight: 1,
      lives: '1',
      quantumLives: '0',
      safeFirstStrike: true,
      strictMarks: true,
      undo: false,
      cascade: 'on',
    }),
    classic: Object.freeze({
      w: 30,
      d: 16,
      h: 1,
      mines: 99,
      tess: 'cubic',
      strictMarks: true,
      undo: false,
    }),
    penalties: Object.freeze({ misfirePenalty: 20, boomPenalty: 60 }),
  }),
});

export const DIFFICULTY_CALIBRATION = Object.freeze(
  Object.fromEntries(
    DIFFICULTY_LEVELS.map((lvl) => {
      const tier = TIER_TABLE[lvl.id];
      const parMultiplier = Number(interpolateDifficulty(1.8, 1.0, 0.75, lvl.id).toFixed(3));
      const vaultCells = tier.vault.w * tier.vault.d * tier.vault.h;
      const classicCells = tier.classic.w * tier.classic.d;
      const livesLabel =
        tier.vault.lives === 'inf'
          ? '∞ lives'
          : `${tier.vault.lives} ${tier.vault.lives === '1' ? 'life' : 'lives'}`;
      const quantumLabel =
        tier.vault.quantumLives === 'inf'
          ? 'Ψ ∞'
          : tier.vault.quantumLives === '0'
            ? 'Classical'
            : `Ψ ${tier.vault.quantumLives}`;
      return [
        lvl.id,
        Object.freeze({
          ...lvl,
          vault: tier.vault,
          classic: tier.classic,
          penalties: tier.penalties,
          parMultiplier,
          vaultCells,
          vaultDensity: tier.vault.mines / vaultCells,
          classicCells,
          classicDensity: tier.classic.mines / classicCells,
          vaultSummary: `${tier.vault.w}×${tier.vault.d}×${tier.vault.h} · ${tier.vault.mines} mines · ${livesLabel} · ${quantumLabel}`,
          classicSummary: `${tier.classic.w}×${tier.classic.d} · ${tier.classic.mines} mines`,
        }),
      ];
    })
  )
);

/**
 * Returns the calibrated MineMiner configuration for any canonical difficulty ID,
 * alias, rank number, or info object.
 */
export function getDifficultyConfig(levelOrId) {
  const id = normalizeDifficulty(levelOrId);
  return DIFFICULTY_CALIBRATION[id] || DIFFICULTY_CALIBRATION['grade-10'];
}

/**
 * Returns the subset of MineMiner settings fields controlled by a difficulty tier.
 */
export function settingsFromDifficulty(levelOrId, { classicMode = false } = {}) {
  const cfg = getDifficultyConfig(levelOrId);
  const v = cfg.vault;
  const c = cfg.classic;
  return {
    boardW: v.w,
    boardD: v.d,
    boardH: v.h,
    boardMines: v.mines,
    tessellation: v.tess,
    edgeWeight: v.edgeWeight,
    cornerWeight: v.cornerWeight,
    lives: v.lives,
    quantumLives: v.quantumLives,
    safeFirstStrike: v.safeFirstStrike,
    strictMarks: classicMode ? c.strictMarks : v.strictMarks,
    undo: classicMode ? c.undo : v.undo,
    cascade: v.cascade,
  };
}

/** Convenience re-export for UI helpers. */
export function describeDifficultyConfig(levelOrId) {
  return {
    ...describeDifficulty(levelOrId),
    ...getDifficultyConfig(levelOrId),
  };
}
