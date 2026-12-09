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
  schemaVersion: 1;
  revision: number;
  updatedAt: string;
  installationId: string;
  data: {
    profile: Profile;
    settings: Settings;
    onboardingDismissed: boolean;
  };
}
