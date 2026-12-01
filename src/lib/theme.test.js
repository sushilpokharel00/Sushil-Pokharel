import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getInitialTheme,
  getStoredTheme,
  normalizeTheme,
  storeTheme,
  THEME_STORAGE_KEY,
} from './theme.js';

test('normalizes unknown themes to light', () => {
  assert.equal(normalizeTheme('dark'), 'dark');
  assert.equal(normalizeTheme('sepia'), 'light');
});

test('reads a valid stored theme', () => {
  const storage = {
    getItem(key) {
      assert.equal(key, THEME_STORAGE_KEY);
      return 'dark';
    },
  };

  assert.equal(getStoredTheme(storage), 'dark');
});

test('uses system preference only when no theme is stored', () => {
  assert.equal(getInitialTheme({ storage: null, mediaQuery: { matches: true } }), 'dark');
  assert.equal(getInitialTheme({
    storage: { getItem: () => 'light' },
    mediaQuery: { matches: true },
  }), 'light');
});

test('stores the selected theme', () => {
  let saved;
  const storage = {
    setItem(key, value) {
      assert.equal(key, THEME_STORAGE_KEY);
      saved = value;
    },
  };

  assert.equal(storeTheme('dark', storage), 'dark');
  assert.equal(saved, 'dark');
});
