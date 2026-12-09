import { createContext, useContext } from 'react';
import type { Profile, Settings, Snapshot } from '../domain/models';

export interface AppContextValue {
  state: Snapshot;
  status: 'loading' | 'ready' | 'recovery';
  error: string | null;
  saving: boolean;
  conflict: boolean;
  updateProfile(profile: Profile, avatarFile?: File | null): Promise<void>;
  updateSettings(settings: Settings): Promise<void>;
  dismissWelcome(): Promise<void>;
  reset(): Promise<void>;
  reload(): Promise<void>;
  exportSnapshot(): void;
  clearError(): void;
  avatarUrl: string | null;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp должен вызываться внутри AppProvider');
  return value;
}
