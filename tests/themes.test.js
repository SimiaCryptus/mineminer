import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { themes as manifestThemes, themeIds, defaultTheme } from '../src/core/theme-manifest.js';
import {
  THEMES,
  THEME_GROUPS,
  isLightTheme,
  themeFromSetting,
  themeLabel,
  applyTheme,
} from '../src/core/themes.js';

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));

const CANONICAL_CORE = [
  'mainMenu',
  'newGame',
  'hardcoreMode',
  'synthwave',
  'hydroZone',
  'jungleBiome',
  'questLog',
  'powerUp',
];

const CORE_TOKENS = [
  '--color-canvas',
  '--color-surface-1',
  '--color-surface-2',
  '--color-text',
  '--color-text-muted',
  '--color-border',
  '--color-brand',
  '--color-brand-hover',
  '--color-accent',
  '--color-on-accent',
  '--color-link',
  '--color-success',
  '--color-warning',
  '--color-danger',
];

test('ThemeCAD manifest exposes all 8 Canonical Core themes, 14 Core UI Tokens, and valid swatches', () => {
  assert.ok(manifestThemes.length >= 8, 'expected at least 8 themes');
  assert.equal(defaultTheme, 'mainMenu');
  for (const id of CANONICAL_CORE) {
    assert.ok(themeIds.includes(id), `expected Canonical Core theme ${id}`);
  }
  const darkCount = manifestThemes.filter((t) => t.colorScheme === 'dark').length;
  const lightCount = manifestThemes.filter((t) => t.colorScheme === 'light').length;
  assert.ok(darkCount >= 5, 'expected at least 5 dark themes');
  assert.ok(lightCount >= 3, 'expected at least 3 light themes');

  const hexRe = /^#[0-9a-f]{6}$/i;
  for (const t of manifestThemes) {
    assert.ok(t.id && t.label, `theme ${t.id} needs id and label`);
    for (const key of ['canvas', 'surface', 'text', 'brand', 'accent']) {
      assert.match(t.swatches[key], hexRe, `${t.id}.swatches.${key} should be a 6-digit hex`);
    }
    for (const tok of CORE_TOKENS) {
      assert.ok(t.tokens[tok], `${t.id} must define core token ${tok}`);
    }
  }
});

test('themes.js dynamically mirrors manifest themes and handles auto/unknown ids', () => {
  assert.deepEqual(THEMES, ['auto', ...themeIds]);
  assert.equal(themeFromSetting('mainMenu'), 'mainMenu');
  assert.equal(themeFromSetting('system'), 'auto');
  assert.equal(themeFromSetting('nonexistent'), 'auto');
  assert.equal(themeLabel('auto'), 'Follow system');
  assert.equal(themeLabel('jungleBiome'), 'Jungle Biome');
  assert.equal(isLightTheme('mainMenu'), false);
  assert.equal(isLightTheme('newGame'), true);
  assert.equal(isLightTheme('questLog'), true);
  assert.equal(isLightTheme('powerUp'), true);
  assert.equal(isLightTheme('sakura'), true);
  assert.equal(THEME_GROUPS.length, 3);
  assert.equal(applyTheme('hydroZone'), 'hydroZone');
});

test('generated tokens.css has valid in-range oklch values for every theme', () => {
  const css = readFileSync(join(rootDir, 'styles/tokens.css'), 'utf8');
  assert.doesNotMatch(css, /oklch\(-/, 'tokens.css must not contain negative lightness');
  assert.doesNotMatch(css, /oklch\(1[0-9][0-9]/, 'tokens.css must not contain lightness > 100%');
  for (const id of themeIds) {
    assert.ok(
      css.includes(`[data-theme="${id}"]`) || css.includes(`[data-theme='${id}']`),
      `tokens.css should emit selector for ${id}`
    );
  }
  for (const tok of CORE_TOKENS) {
    assert.ok(css.includes(`${tok}:`), `tokens.css should define ${tok}`);
  }
});
