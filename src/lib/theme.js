export const THEME_STORAGE_KEY = 'sushil-pokharel-theme';

export function normalizeTheme(value) {
  return value === 'dark' ? 'dark' : 'light';
}

export function getStoredTheme(storage) {
  if (!storage) return null;

  try {
    const value = storage.getItem(THEME_STORAGE_KEY);
    return value === 'dark' || value === 'light' ? value : null;
  } catch {
    return null;
  }
}

export function getInitialTheme({ storage, mediaQuery } = {}) {
  const storedTheme = getStoredTheme(storage);
  if (storedTheme) return storedTheme;
  return mediaQuery?.matches ? 'dark' : 'light';
}

export function applyTheme(theme, documentRef = document) {
  const normalizedTheme = normalizeTheme(theme);
  documentRef.documentElement.dataset.theme = normalizedTheme;
  documentRef
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', normalizedTheme === 'dark' ? '#101714' : '#f7f8fa');
  return normalizedTheme;
}

export function storeTheme(theme, storage) {
  const normalizedTheme = normalizeTheme(theme);

  try {
    storage?.setItem(THEME_STORAGE_KEY, normalizedTheme);
  } catch {
    // Theme persistence is optional; applying the theme still works.
  }

  return normalizedTheme;
}
