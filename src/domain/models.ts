import type { NewsPersonalization } from './newsTypes';

export interface Profile {
  displayName: string;
  birthDate: string | null;
  avatarAssetId: string | null;
  interestCategoryIds: string[];
}

export type Theme = 'light' | 'dark' | 'system';
export type Accent = 'violet' | 'blue' | 'teal' | 'rose';

export interface Settings {
  productDisplayName: string;
  theme: Theme;
  accent: Accent;
  locale: 'ru-RU';
  timeZone: string;
}

export interface Snapshot {
  schemaVersion: 4;
  revision: number;
  updatedAt: string;
  installationId: string;
  data: {
    profile: Profile;
    settings: Settings;
    onboardingDismissed: boolean;
    events: CalendarEvent[];
    habits: Habit[];
    habitChecks: HabitCheck[];
    dailyResults: DailyResult[];
    newsState: NewsPersonalization;
  };
}

export interface DailyResult {
  date: string;
  contentVersion: 1;
  quoteId: string;
  horoscopes: Array<{ signId: string; textId: string }>;
  tarot: { cardId: string; drawnAt: string } | null;
  dice: { value: 1 | 2 | 3 | 4 | 5 | 6; rollCount: number; rolledAt: string } | null;
}

export type LocalDate = string;
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type StatPeriod = 'week' | 'month' | 'year';
export interface EventDraft {
  title: string;
  description: string;
  date: LocalDate;
  time: string | null;
}
export interface CalendarEvent extends EventDraft {
  id: string;
  createdAt: string;
  updatedAt: string;
}
export type HabitSchedule =
  | { kind: 'daily' }
  | { kind: 'weekdays'; days: Weekday[] }
  | { kind: 'everyNDays'; interval: number; anchor: LocalDate };
export interface HabitScheduleVersion {
  effectiveFrom: LocalDate;
  schedule: HabitSchedule;
}
export interface HabitDraft {
  title: string;
  description: string;
  color: Accent;
  startDate: LocalDate;
  schedule: HabitSchedule;
}
export interface Habit {
  id: string;
  title: string;
  description: string;
  color: Accent;
  startDate: LocalDate;
  scheduleVersions: HabitScheduleVersion[];
  createdAt: string;
  updatedAt: string;
}
export interface HabitCheck {
  habitId: string;
  date: LocalDate;
  completedAt: string;
  timeZoneAtCompletion?: string;
}
export interface HabitStatsPoint {
  key: string;
  scheduled: number;
  completed: number;
  percentage: number | null;
}
export interface HabitStats {
  scheduled: number;
  completed: number;
  percentage: number | null;
  currentStreak: number;
  bestStreak: number;
  periodStart: LocalDate;
  periodEndExclusive: LocalDate;
  series: HabitStatsPoint[];
}
