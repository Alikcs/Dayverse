import { useSyncExternalStore } from 'react';
import type { Theme } from '../domain/models';

const query = '(prefers-color-scheme: dark)';
function subscribe(notify: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
}
const getSnapshot = () => window.matchMedia(query).matches;

export function useResolvedTheme(theme: Theme): 'light' | 'dark' {
  const systemDark = useSyncExternalStore(subscribe, getSnapshot, () => false);
  return theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;
}
