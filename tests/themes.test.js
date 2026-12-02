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

test('ThemeCAD manifest exposes diverse dark and light themes with valid swatches', () => {
  assert.ok(manifestThemes.length >= 6, 'expected at least 6 themes');
  assert.equal(defaultTheme, 'dark');
  const darkCount = manifestThemes.filter((t) => t.colorScheme === 'dark').length;
  const lightCount = manifestThemes.filter((t) => t.colorScheme === 'light').length;
  assert.ok(darkCount >= 4, 'expected multiple dark themes');
  assert.ok(lightCount >= 4, 'expected multiple light themes');

  const hexRe = /^#[0-9a-f]{6}$/i;
  for (const t of manifestThemes) {
    assert.ok(t.id && t.label, `theme ${t.id} needs id and label`);
    for (const key of ['canvas', 'surface', 'text', 'brand', 'accent']) {
      assert.match(t.swatches[key], hexRe, `${t.id}.swatches.${key} should be a 6-digit hex`);
    }
  }
});

test('themes.js dynamically mirrors manifest themes and handles auto/unknown ids', () => {
  assert.deepEqual(THEMES, ['auto', ...themeIds]);
  assert.equal(themeFromSetting('dark'), 'dark');
  assert.equal(themeFromSetting('system'), 'auto');
  assert.equal(themeFromSetting('nonexistent'), 'auto');
  assert.equal(themeLabel('auto'), 'Follow system');
  assert.equal(themeLabel('emeraldCavern'), 'Emerald Cavern');
  assert.equal(isLightTheme('dark'), false);
  assert.equal(isLightTheme('light'), true);
  assert.equal(isLightTheme('sakura'), true);
  assert.equal(THEME_GROUPS.length, 3);
  assert.equal(applyTheme('blueprint'), 'blueprint');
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
});
