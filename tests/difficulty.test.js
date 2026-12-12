import test from 'node:test';
import assert from 'node:assert/strict';

import { DIFFICULTY_LEVELS, normalizeDifficulty } from '../src/difficultySync.js';
import { getDifficultyConfig, settingsFromDifficulty } from '../src/difficultyConfig.js';
import { DEFAULT_SETTINGS, livesFromSetting, quantumLivesFromSetting } from '../src/core/settings.js';
import { CLASSIC_PRESETS, customLevel, DEFAULT_LEVEL } from '../src/game/LevelDefs.js';

test('all 11 canonical difficulty levels produce valid, complete configs', () => {
  assert.equal(DIFFICULTY_LEVELS.length, 11);
  for (const lvl of DIFFICULTY_LEVELS) {
    const cfg = getDifficultyConfig(lvl.id);
    assert.equal(cfg.id, lvl.id);
    assert.equal(cfg.rank, lvl.rank);
    assert.ok(Number.isFinite(cfg.parMultiplier) && cfg.parMultiplier > 0);
    assert.ok(Number.isFinite(cfg.vaultCells) && cfg.vaultCells > 0);
    assert.ok(Number.isFinite(cfg.vaultDensity) && cfg.vaultDensity > 0 && cfg.vaultDensity < 0.5);
    assert.ok(Number.isFinite(cfg.classicCells) && cfg.classicCells > 0);
    assert.ok(
      Number.isFinite(cfg.classicDensity) && cfg.classicDensity > 0 && cfg.classicDensity < 0.5
    );
    assert.ok(cfg.vault.safeFirstStrike === true, `${lvl.id} keeps safe first strike`);
    assert.ok(
      cfg.vault.mines + 27 <= cfg.vaultCells,
      `${lvl.id} 3D vault leaves room for safe-first-strike relocation`
    );
    assert.ok(
      cfg.classic.mines + 9 <= cfg.classicCells,
      `${lvl.id} 2D board leaves room for safe-first-strike relocation`
    );

    // Ensure customLevel accepts every tier without clamping dimensions or mines.
    const spec3d = customLevel(cfg.vault);
    assert.equal(spec3d.w, cfg.vault.w);
    assert.equal(spec3d.d, cfg.vault.d);
    assert.equal(spec3d.h, cfg.vault.h);
    assert.equal(spec3d.mines, cfg.vault.mines);

    const spec2d = customLevel(cfg.classic);
    assert.equal(spec2d.w, cfg.classic.w);
    assert.equal(spec2d.d, cfg.classic.d);
    assert.equal(spec2d.h, 1);
    assert.equal(spec2d.mines, cfg.classic.mines);
  }
});

test('grade-10 (Normal) matches the exact original MineMiner baseline', () => {
  const normal = getDifficultyConfig('grade-10');
  assert.equal(normal.vault.w, DEFAULT_LEVEL.w);
  assert.equal(normal.vault.d, DEFAULT_LEVEL.d);
  assert.equal(normal.vault.h, DEFAULT_LEVEL.h);
  assert.equal(normal.vault.mines, DEFAULT_LEVEL.mines);
  assert.equal(normal.vault.tess, DEFAULT_LEVEL.tess);
  assert.equal(normal.vault.edgeWeight, DEFAULT_SETTINGS.edgeWeight);
  assert.equal(normal.vault.cornerWeight, DEFAULT_SETTINGS.cornerWeight);
  assert.equal(normal.vault.lives, DEFAULT_SETTINGS.lives);
  assert.equal(normal.vault.quantumLives, DEFAULT_SETTINGS.quantumLives);
  assert.equal(normal.vault.safeFirstStrike, DEFAULT_SETTINGS.safeFirstStrike);
  assert.equal(normal.vault.strictMarks, DEFAULT_SETTINGS.strictMarks);
  assert.equal(normal.vault.undo, DEFAULT_SETTINGS.undo);
  assert.equal(normal.penalties.misfirePenalty, 10);
  assert.equal(normal.penalties.boomPenalty, 30);
  assert.equal(normal.parMultiplier, 1);

  assert.equal(normal.classic.w, CLASSIC_PRESETS.intermediate.w);
  assert.equal(normal.classic.d, CLASSIC_PRESETS.intermediate.d);
  assert.equal(normal.classic.mines, CLASSIC_PRESETS.intermediate.mines);
});

test('difficulty parameters progress monotonically from grade-3 through insane', () => {
  const configs = DIFFICULTY_LEVELS.map((l) => getDifficultyConfig(l.id));

  for (let i = 1; i < configs.length; i++) {
    const prev = configs[i - 1];
    const curr = configs[i];

    // Signature 3D progression
    assert.ok(curr.vaultCells > prev.vaultCells, `vaultCells increases at ${curr.id}`);
    assert.ok(curr.vault.mines > prev.vault.mines, `vault mines increases at ${curr.id}`);
    assert.ok(curr.vaultDensity >= prev.vaultDensity, `vault density non-decreasing at ${curr.id}`);
    assert.ok(curr.vault.edgeWeight >= prev.vault.edgeWeight, `edgeWeight monotonic at ${curr.id}`);
    assert.ok(
      curr.vault.cornerWeight >= prev.vault.cornerWeight,
      `cornerWeight monotonic at ${curr.id}`
    );
    assert.ok(
      livesFromSetting(curr.vault.lives) <= livesFromSetting(prev.vault.lives),
      `lives non-increasing at ${curr.id}`
    );
    assert.ok(
      quantumLivesFromSetting(curr.vault.quantumLives) <=
        quantumLivesFromSetting(prev.vault.quantumLives),
      `quantumLives non-increasing at ${curr.id}`
    );

    // Classic 2D progression
    assert.ok(curr.classicCells > prev.classicCells, `classicCells increases at ${curr.id}`);
    assert.ok(curr.classic.mines > prev.classic.mines, `classic mines increases at ${curr.id}`);
    assert.ok(
      curr.classicDensity > prev.classicDensity,
      `classic density increases at ${curr.id}`
    );

    // Penalties & par scaling
    assert.ok(
      curr.penalties.misfirePenalty > prev.penalties.misfirePenalty,
      `misfirePenalty increases at ${curr.id}`
    );
    assert.ok(
      curr.penalties.boomPenalty > prev.penalties.boomPenalty,
      `boomPenalty increases at ${curr.id}`
    );
    assert.ok(curr.parMultiplier < prev.parMultiplier, `parMultiplier decreases at ${curr.id}`);
  }
});

test('settingsFromDifficulty maps aliases and unknown values cleanly', () => {
  assert.equal(normalizeDifficulty('normal'), 'grade-10');
  assert.equal(normalizeDifficulty('g4'), 'grade-4');
  assert.equal(normalizeDifficulty('very hard'), 'very-hard');
  assert.equal(normalizeDifficulty('unknown-value'), 'grade-10');

  const g3 = settingsFromDifficulty('grade-3');
  assert.equal(g3.boardW, 5);
  assert.equal(g3.boardH, 3);
  assert.equal(g3.edgeWeight, 0);
  assert.equal(g3.cornerWeight, 0);
  assert.equal(g3.lives, 'inf');

  const ins = settingsFromDifficulty('insane');
  assert.equal(ins.boardW, 11);
  assert.equal(ins.boardMines, 115);
  assert.equal(ins.lives, '1');
  assert.equal(ins.quantumLives, '0');
  assert.equal(ins.undo, false);
});
