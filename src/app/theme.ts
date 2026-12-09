import type { Settings } from '../domain/models';
import { getStateKey } from '../infrastructure/persistence/snapshotRepository';

export function applyTheme(settings: Settings, dark: boolean) {
  const resolved = settings.theme === 'system' ? (dark ? 'dark' : 'light') : settings.theme;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.dataset.accent = settings.accent;
  document.documentElement.style.colorScheme = resolved;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', resolved === 'dark' ? '#14121b' : '#f5f4f8');
}

// Set before React paints, without modifying an unknown/corrupt snapshot.
export function bootstrapTheme() {
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  let theme: Settings['theme'] = 'system';
  let accent: Settings['accent'] = 'violet';
  try {
    const value = JSON.parse(localStorage.getItem(getStateKey(location.pathname)) ?? 'null');
    const settings = value?.data?.settings;
    if (['light', 'dark', 'system'].includes(settings?.theme)) theme = settings.theme;
    if (['violet', 'blue', 'teal', 'rose'].includes(settings?.accent)) accent = settings.accent;
  } catch {
    /* Recovery is handled by the persistence boundary. */
  }
  document.documentElement.dataset.theme =
    theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;
  document.documentElement.dataset.accent = accent;
  document.documentElement.style.colorScheme = document.documentElement.dataset.theme;
}
