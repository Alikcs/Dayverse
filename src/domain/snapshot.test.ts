import { describe, expect, it } from 'vitest';
import { createSnapshot, validateProfile, validateSettings, validateSnapshot } from './snapshot';

const now = new Date('2026-12-09T12:00:00Z');
const id = 'a4d25b7f-ecdf-4b99-949a-78c95c21f55f';

describe('snapshot schemas', () => {
  it('creates a valid empty local profile', () => {
    const snapshot = createSnapshot(now, id);
    expect(validateSnapshot(snapshot, now)).toEqual(snapshot);
    expect(snapshot.data.profile.displayName).toBe('');
    expect(snapshot.data.settings.theme).toBe('system');
  });

  it('rejects future birthday, duplicated and unknown interests', () => {
    const profile = createSnapshot(now, id).data.profile;
    expect(() =>
      validateProfile({ ...profile, birthDate: '2026-12-10' }, 'Europe/Moscow', now),
    ).toThrow('будущем');
    expect(() =>
      validateProfile({ ...profile, interestCategoryIds: ['science', 'science'] }, 'UTC', now),
    ).toThrow('повторяться');
    expect(() =>
      validateProfile({ ...profile, interestCategoryIds: ['unknown'] }, 'UTC', now),
    ).toThrow('Неизвестный интерес');
  });

  it('validates agreed text limits and normalizes whitespace', () => {
    const snapshot = createSnapshot(now, id);
    expect(
      validateProfile({ ...snapshot.data.profile, displayName: '  Анна  ' }, 'UTC', now)
        .displayName,
    ).toBe('Анна');
    expect(() =>
      validateProfile({ ...snapshot.data.profile, displayName: 'а'.repeat(61) }, 'UTC', now),
    ).toThrow('60');
    expect(() =>
      validateSettings({ ...snapshot.data.settings, productDisplayName: 'а'.repeat(41) }),
    ).toThrow('40');
    expect(() => validateSettings({ ...snapshot.data.settings, productDisplayName: '  ' })).toThrow(
      'название',
    );
    expect(() =>
      validateSettings({ ...snapshot.data.settings, timeZone: 'Unknown/Somewhere' }),
    ).toThrow('часовой пояс');
  });

  it('rejects newer and malformed snapshots without migration or data loss', () => {
    const snapshot = createSnapshot(now, id);
    expect(() => validateSnapshot({ ...snapshot, schemaVersion: 2 }, now)).toThrow('Версия данных');
    expect(() => validateSnapshot({ ...snapshot, revision: -1 }, now)).toThrow('повреждена');
    expect(() => validateSnapshot({ ...snapshot, extra: true }, now)).toThrow('повреждена');
  });
});
