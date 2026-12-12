import { createContext, useContext } from 'react';
import type { EventDraft, HabitDraft, Profile, Settings, Snapshot } from '../domain/models';

export interface AppContextValue {
  state: Snapshot;
  status: 'loading' | 'ready' | 'recovery';
  error: string | null;
  saving: boolean;
  conflict: boolean;
  updateProfile(profile: Profile, avatarFile?: File | null): Promise<void>;
  updateSettings(settings: Settings): Promise<void>;
  dismissWelcome(): Promise<void>;
  saveEvent(draft: EventDraft, id?: string): Promise<void>;
  deleteEvent(id: string): Promise<void>;
  saveHabit(draft: HabitDraft, id?: string): Promise<void>;
  deleteHabit(id: string): Promise<void>;
  setHabitCompletion(habitId: string, date: string, completed: boolean): Promise<void>;
  ensureDaily(date: string, signId?: string | null): Promise<void>;
  drawTarot(date: string): Promise<void>;
  rollDice(date: string): Promise<void>;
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
