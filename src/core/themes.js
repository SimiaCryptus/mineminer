import {
  themes as manifestThemes,
  themeIds,
  getTheme,
  applyTheme as applyManifestTheme,
} from './theme-manifest.js';

const CANONICAL_CORE_IDS = new Set([
  'mainMenu',
  'newGame',
  'hardcoreMode',
  'synthwave',
  'hydroZone',
  'jungleBiome',
  'questLog',
  'powerUp',
]);

const coreEntries = manifestThemes
  .filter((t) => CANONICAL_CORE_IDS.has(t.id))
  .map((t) => [t.id, t.label]);

const darkSignatureEntries = manifestThemes
  .filter((t) => !CANONICAL_CORE_IDS.has(t.id) && t.colorScheme !== 'light')
  .map((t) => [t.id, t.label]);

const lightSignatureEntries = manifestThemes
  .filter((t) => !CANONICAL_CORE_IDS.has(t.id) && t.colorScheme === 'light')
  .map((t) => [t.id, t.label]);

/**
 * The themes defined in theme-manifest.js / tokens.css, grouped for the selector.
 * 'auto' follows the OS light/dark preference (mainMenu / newGame).
 */
export const THEME_GROUPS = Object.freeze([
  ['Core', [['auto', 'Follow system'], ...coreEntries]],
  ['Signature dark', darkSignatureEntries],
  ['Signature light', lightSignatureEntries],
]);

/** Flat id list, in manifest order (with 'auto' first) — used for cycling with the T key. */
export const THEMES = Object.freeze(['auto', ...themeIds]);

export const LIGHT_THEMES = Object.freeze(
  new Set(manifestThemes.filter((t) => t.colorScheme === 'light').map((t) => t.id))
);

export function isLightTheme(id) {
  return LIGHT_THEMES.has(id);
}

/** Unknown / missing ids fall back to 'auto'. */
export function themeFromSetting(value) {
  if (!value || value === 'auto' || value === 'system') return 'auto';
  return themeIds.includes(value) ? value : 'auto';
}

/** Human label for a theme id (for the HUD flash). */
export function themeLabel(value) {
  if (value === 'auto' || value === 'system') return 'Follow system';
  const entry = getTheme(value);
  return entry ? entry.label : String(value);
}

/**
 * Writes the chosen theme onto <html>. tokens.css then supplies every --color-*
 * token and color-scheme matches polarity. Returns the id actually applied.
 */
export function applyTheme(value) {
  const id = themeFromSetting(value);
  const root = globalThis.document?.documentElement;
  if (!root) return id;
  if (id === 'auto') {
    const dark =
      !globalThis.window?.matchMedia ||
      globalThis.window.matchMedia('(prefers-color-scheme: dark)').matches;
    const resolved = dark ? 'mainMenu' : 'newGame';
    applyManifestTheme(resolved, root);
    root.dataset.themeChoice = 'auto';
    root.dataset.themeScheme = dark ? 'dark' : 'light';
    return 'auto';
  }
  const theme = applyManifestTheme(id, root);
  root.dataset.themeChoice = id;
  root.dataset.themeScheme = theme?.colorScheme === 'light' ? 'light' : 'dark';
  return id;
}
