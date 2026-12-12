import { describe, expect, it } from 'vitest';
import { createSnapshot, validateProfile, validateSettings, validateSnapshot } from './snapshot';
import { drawDailyTarot, ensureDailyResult, rollDailyDice } from './daily';
import { createNewsState } from './news';

const now = new Date('2026-12-09T12:00:00Z');
const id = 'a4d25b7f-ecdf-4b99-949a-78c95c21f55f';

describe('snapshot schemas', () => {
  it('creates a valid empty local profile', () => {
    const snapshot = createSnapshot(now, id);
    expect(validateSnapshot(snapshot, now)).toEqual(snapshot);
    expect(snapshot.data.profile.displayName).toBe('');
    expect(snapshot.data.settings.theme).toBe('system');
    expect(snapshot.schemaVersion).toBe(4);
    expect(snapshot.data.dailyResults).toEqual([]);
    expect(snapshot.data.newsState).toEqual(createNewsState(now.toISOString()));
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
    expect(() => validateSnapshot({ ...snapshot, schemaVersion: 99 }, now)).toThrow(
      'Версия данных',
    );
    expect(() => validateSnapshot({ ...snapshot, revision: -1 }, now)).toThrow('повреждена');
    expect(() => validateSnapshot({ ...snapshot, extra: true }, now)).toThrow('повреждена');
  });

  it('rejects orphaned, duplicate, future and unscheduled habit checks', () => {
    const snapshot = createSnapshot(now, id);
    snapshot.data.habits.push({
      id,
      title: 'Тест',
      description: '',
      color: 'violet',
      startDate: '2026-12-07',
      scheduleVersions: [
        { effectiveFrom: '2026-12-07', schedule: { kind: 'weekdays', days: [1] } },
      ],
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });
    const check = { habitId: id, date: '2026-12-07', completedAt: now.toISOString() };
    expect(
      validateSnapshot({ ...snapshot, data: { ...snapshot.data, habitChecks: [check] } }, now).data
        .habitChecks,
    ).toHaveLength(1);
    for (const checks of [
      [check, check],
      [{ ...check, habitId: '733c1347-569d-4414-9f35-df1cbbac69be' }],
      [{ ...check, date: '2026-12-08' }],
      [{ ...check, date: '2026-12-14' }],
    ])
      expect(() =>
        validateSnapshot({ ...snapshot, data: { ...snapshot.data, habitChecks: checks } }, now),
      ).toThrow('История');
    const habit = snapshot.data.habits[0];
    expect(() =>
      validateSnapshot(
        {
          ...snapshot,
          data: {
            ...snapshot.data,
            habits: [
              {
                ...habit,
                scheduleVersions: [...habit.scheduleVersions, habit.scheduleVersions[0]],
              },
            ],
          },
        },
        now,
      ),
    ).toThrow('повреждена');
  });

  it('keeps a completed day valid when settings move across a timezone date boundary', () => {
    const instant = new Date('2026-12-11T21:30:00Z'); // Moscow Dec 12, New York Dec 11.
    const snapshot = createSnapshot(instant, id);
    snapshot.data.habits = [
      {
        id,
        title: 'Читать',
        description: '',
        color: 'violet',
        startDate: '2026-12-07',
        scheduleVersions: [{ effectiveFrom: '2026-12-07', schedule: { kind: 'daily' } }],
        createdAt: instant.toISOString(),
        updatedAt: instant.toISOString(),
      },
    ];
    snapshot.data.settings.timeZone = 'America/New_York';
    const check = {
      habitId: id,
      date: '2026-12-12',
      completedAt: instant.toISOString(),
      timeZoneAtCompletion: 'Europe/Moscow',
    };
    snapshot.data.habitChecks = [check];
    expect(validateSnapshot(snapshot, instant).data.habitChecks[0]).toEqual(check);
    expect(() =>
      validateSnapshot(
        {
          ...snapshot,
          data: { ...snapshot.data, habitChecks: [{ ...check, date: '2026-12-13' }] },
        },
        instant,
      ),
    ).toThrow('История');
    expect(() =>
      validateSnapshot(
        {
          ...snapshot,
          data: {
            ...snapshot.data,
            habitChecks: [{ ...check, completedAt: '2026-12-12T21:30:00Z' }],
          },
        },
        instant,
      ),
    ).toThrow('История');
    expect(() =>
      validateSnapshot(
        {
          ...snapshot,
          data: {
            ...snapshot.data,
            habitChecks: [{ ...check, timeZoneAtCompletion: 'Unknown/Place' }],
          },
        },
        instant,
      ),
    ).toThrow('повреждена');
  });

  it('migrates schema 2 in memory preserving personal records, IDs and revision metadata', () => {
    const current = createSnapshot(now, id);
    const { dailyResults: _dailyResults, newsState: _newsState, ...oldData } = current.data;
    const legacy = {
      ...current,
      schemaVersion: 2,
      revision: 17,
      data: {
        ...oldData,
        profile: {
          ...oldData.profile,
          displayName: 'Анна',
          birthDate: '2000-01-20',
          avatarAssetId: id,
          interestCategoryIds: ['science', 'space'],
        },
        onboardingDismissed: true,
        events: [
          {
            id,
            title: 'Встреча',
            description: 'Поговорить',
            date: '2026-12-09',
            time: '18:30',
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
          },
        ],
        habits: [
          {
            id,
            title: 'Читать',
            description: '',
            color: 'violet',
            startDate: '2026-12-01',
            scheduleVersions: [{ effectiveFrom: '2026-12-01', schedule: { kind: 'daily' } }],
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
          },
        ],
        habitChecks: [{ habitId: id, date: '2026-12-08', completedAt: now.toISOString() }],
      },
    };
    const original = JSON.stringify(legacy);
    const migrated = validateSnapshot(legacy, now);
    expect(migrated).toEqual({
      ...legacy,
      schemaVersion: 4,
      data: { ...legacy.data, dailyResults: [], newsState: createNewsState(legacy.updatedAt) },
    });
    expect(JSON.stringify(legacy)).toBe(original);
    expect(() =>
      validateSnapshot(
        {
          ...legacy,
          data: { ...legacy.data, dailyResults: [] },
        },
        now,
      ),
    ).toThrow('повреждена');
    expect(() =>
      validateSnapshot(
        {
          ...legacy,
          data: { ...legacy.data, habits: [{ ...legacy.data.habits[0], id: 'broken' }] },
        },
        now,
      ),
    ).toThrow('повреждена');
  });

  it('strictly validates daily references, counters, dates, duplicates and content versions', () => {
    const snapshot = createSnapshot(now, id);
    const base = ensureDailyResult(undefined, '9999-12-31', id, 'aries');
    const result = rollDailyDice(
      drawDailyTarot(base, 0.1, now.toISOString()),
      0.1,
      now.toISOString(),
    );
    const withResults = (dailyResults: unknown[]) => ({
      ...snapshot,
      data: { ...snapshot.data, dailyResults },
    });
    // Future selected dates remain playable; action timestamps are actual instants.
    expect(validateSnapshot(withResults([result]), now).data.dailyResults).toEqual([result]);
    const invalidResults = [
      { ...result, date: '2026-02-30' },
      { ...result, contentVersion: 2 },
      { ...result, quoteId: 'unknown' },
      { ...result, horoscopes: [{ signId: 'unknown', textId: result.horoscopes[0].textId }] },
      { ...result, horoscopes: [{ signId: 'aries', textId: 'unknown' }] },
      { ...result, horoscopes: [result.horoscopes[0], result.horoscopes[0]] },
      { ...result, tarot: { ...result.tarot, cardId: 'unknown' } },
      { ...result, tarot: { ...result.tarot, drawnAt: 'invalid' } },
      { ...result, dice: { ...result.dice, value: 7 } },
      { ...result, dice: { ...result.dice, value: 1.5 } },
      { ...result, dice: { ...result.dice, rollCount: 0 } },
      { ...result, dice: { ...result.dice, rollCount: 1.5 } },
      { ...result, dice: { ...result.dice, rollCount: Number.MAX_SAFE_INTEGER + 1 } },
      { ...result, dice: { ...result.dice, rolledAt: 'invalid' } },
      { ...result, extra: true },
    ];
    for (const invalid of invalidResults)
      expect(() => validateSnapshot(withResults([invalid]), now)).toThrow('повреждена');
    expect(() => validateSnapshot(withResults([result, result]), now)).toThrow('Повторяющиеся');
    const dates = Array.from({ length: 5001 }, (_, index) => ({
      ...base,
      date: `${String(index + 1).padStart(4, '0')}-01-01`,
    }));
    expect(() => validateSnapshot(withResults(dates), now)).toThrow('повреждена');
    const { dailyResults: _dailyResults, ...missingDaily } = snapshot.data;
    expect(() => validateSnapshot({ ...snapshot, data: missingDaily }, now)).toThrow('повреждена');
  });

  it('migrates schema 3 without changing daily results or revision and rejects unknown old fields', () => {
    const snapshot = createSnapshot(now, id);
    const { newsState: _newsState, ...version3Data } = snapshot.data;
    const daily = rollDailyDice(
      drawDailyTarot(
        ensureDailyResult(undefined, '2026-12-09', id, 'aries'),
        0.1,
        now.toISOString(),
      ),
      0.9,
      now.toISOString(),
    );
    const legacy = {
      ...snapshot,
      schemaVersion: 3,
      revision: 23,
      data: { ...version3Data, dailyResults: [daily] },
    };
    const raw = JSON.stringify(legacy);
    const migrated = validateSnapshot(legacy, now);
    expect(migrated).toEqual({
      ...legacy,
      schemaVersion: 4,
      data: { ...legacy.data, newsState: createNewsState(legacy.updatedAt) },
    });
    expect(validateSnapshot(legacy, new Date('2026-12-11T12:00:00Z'))).toEqual(migrated);
    expect(JSON.stringify(legacy)).toBe(raw);
    expect(() =>
      validateSnapshot(
        { ...legacy, data: { ...legacy.data, newsState: createNewsState(now.toISOString()) } },
        now,
      ),
    ).toThrow('повреждена');
    expect(() =>
      validateSnapshot(
        {
          ...snapshot,
          data: {
            ...snapshot.data,
            newsState: { ...snapshot.data.newsState, algorithmVersion: 2 },
          },
        },
        now,
      ),
    ).toThrow('повреждена');
  });
});
