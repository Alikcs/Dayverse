import { describe, expect, it } from 'vitest';
import type { Habit, HabitCheck, HabitDraft, HabitSchedule } from './models';
import {
  getHabitSchedule,
  getHabitStats,
  isHabitScheduled,
  reviseHabit,
  setHabitCheck,
  validateHabitDraft,
} from './habits';

const id = 'a4d25b7f-ecdf-4b99-949a-78c95c21f55f';
const now = '2026-12-12T09:00:00Z';
function makeHabit(schedule: HabitSchedule = { kind: 'daily' }, startDate = '2026-12-07'): Habit {
  return {
    id,
    title: 'Читать',
    description: '',
    color: 'violet',
    startDate,
    scheduleVersions: [{ effectiveFrom: startDate, schedule }],
    createdAt: now,
    updatedAt: now,
  };
}
function makeChecks(...dates: string[]): HabitCheck[] {
  return dates.map((date) => ({ habitId: id, date, completedAt: now }));
}
function draft(habit: Habit, schedule: HabitSchedule): HabitDraft {
  return {
    title: habit.title,
    description: habit.description,
    color: habit.color,
    startDate: habit.startDate,
    schedule,
  };
}

describe('habit commands and scheduling', () => {
  it('supports daily, selected weekdays and anchored N-day schedules', () => {
    expect(isHabitScheduled(makeHabit(), '2026-12-06')).toBe(false);
    expect(isHabitScheduled(makeHabit(), '2026-12-12')).toBe(true);
    const weekdays = makeHabit({ kind: 'weekdays', days: [1, 3, 5] });
    expect(isHabitScheduled(weekdays, '2026-12-11')).toBe(true);
    expect(isHabitScheduled(weekdays, '2026-12-12')).toBe(false);
    const interval = makeHabit({ kind: 'everyNDays', interval: 3, anchor: '2026-12-08' });
    expect(isHabitScheduled(interval, '2026-12-07')).toBe(false);
    expect(isHabitScheduled(interval, '2026-12-11')).toBe(true);
    expect(isHabitScheduled(interval, '2026-12-12')).toBe(false);
    expect(getHabitSchedule(interval, '2026-12-06')).toBeNull();
  });
  it('makes explicit completion idempotent and rejects unscheduled/future dates', () => {
    const habit = makeHabit();
    const checks = setHabitCheck(habit, [], '2026-12-11', true, '2026-12-12', now);
    expect(setHabitCheck(habit, checks, '2026-12-11', true, '2026-12-12', now)).toBe(checks);
    expect(setHabitCheck(habit, checks, '2026-12-11', false, '2026-12-12', now)).toEqual([]);
    expect(() => setHabitCheck(habit, [], '2026-12-13', true, '2026-12-12', now)).toThrow(
      'будущий',
    );
    expect(() => setHabitCheck(habit, [], '2026-12-06', true, '2026-12-12', now)).toThrow(
      'не запланирована',
    );
    expect(() =>
      setHabitCheck(
        makeHabit({ kind: 'weekdays', days: [1] }),
        [],
        '2026-12-12',
        true,
        '2026-12-12',
        now,
      ),
    ).toThrow('не запланирована');
  });
  it('keeps past schedules and replaces only the current same-day revision', () => {
    const habit = makeHabit();
    const changed = reviseHabit(
      habit,
      draft(habit, { kind: 'weekdays', days: [1] }),
      '2026-12-12',
      now,
    );
    expect(isHabitScheduled(changed, '2026-12-11')).toBe(true);
    expect(isHabitScheduled(changed, '2026-12-12')).toBe(false);
    expect(changed.scheduleVersions).toHaveLength(2);
    const again = reviseHabit(
      changed,
      draft(changed, { kind: 'weekdays', days: [2] }),
      '2026-12-12',
      now,
    );
    expect(again.scheduleVersions).toHaveLength(2);
    expect(() =>
      reviseHabit(
        habit,
        { ...draft(habit, { kind: 'daily' }), startDate: '2026-12-01' },
        '2026-12-12',
        now,
      ),
    ).toThrow('сохраняет историю');
  });
  it('defers a schedule edit until tomorrow if today is already complete', () => {
    const habit = makeHabit();
    const checks = makeChecks('2026-12-11', '2026-12-12');
    const changed = reviseHabit(
      habit,
      draft(habit, { kind: 'weekdays', days: [1] }),
      '2026-12-12',
      now,
      checks,
    );
    expect(changed.scheduleVersions.at(-1)?.effectiveFrom).toBe('2026-12-13');
    expect(isHabitScheduled(changed, '2026-12-11')).toBe(true);
    expect(isHabitScheduled(changed, '2026-12-12')).toBe(true);
    expect(isHabitScheduled(changed, '2026-12-13')).toBe(false);
    expect(checks).toHaveLength(2);
  });

  it('records completion timezone but still rejects new future marks after changing zones', () => {
    const habit = makeHabit();
    const checks = setHabitCheck(
      habit,
      [],
      '2026-12-12',
      true,
      '2026-12-12',
      '2026-12-11T21:30:00Z',
      'Europe/Moscow',
    );
    expect(checks[0].timeZoneAtCompletion).toBe('Europe/Moscow');
    expect(() =>
      setHabitCheck(
        habit,
        [],
        '2026-12-12',
        true,
        '2026-12-11',
        '2026-12-11T21:30:00Z',
        'America/New_York',
      ),
    ).toThrow('будущий');
    const changed = reviseHabit(
      habit,
      draft(habit, { kind: 'weekdays', days: [1] }),
      '2026-12-11',
      '2026-12-11T21:30:00Z',
      checks,
    );
    expect(changed.scheduleVersions.at(-1)?.effectiveFrom).toBe('2026-12-13');
    expect(isHabitScheduled(changed, '2026-12-12')).toBe(true);
  });
  it('validates bounded intervals, unique weekdays and nonempty titles', () => {
    const habit = makeHabit();
    expect(() =>
      validateHabitDraft(
        draft(habit, { kind: 'everyNDays', interval: 366, anchor: habit.startDate }),
      ),
    ).toThrow('365');
    expect(() => validateHabitDraft(draft(habit, { kind: 'weekdays', days: [1, 1] }))).toThrow(
      'повторяться',
    );
    expect(() => validateHabitDraft({ ...draft(habit, { kind: 'daily' }), title: '' })).toThrow(
      'название',
    );
  });
});

describe('habit opportunities, streaks and reports', () => {
  it('counts planned days through today and never counts duplicate check records twice', () => {
    const habit = makeHabit();
    const checks = makeChecks('2026-12-10', '2026-12-11', '2026-12-11');
    const stats = getHabitStats(habit, checks, 'week', '2026-12-12', '2026-12-12');
    expect(stats.scheduled).toBe(6);
    expect(stats.completed).toBe(2);
    expect(stats.percentage).toBeCloseTo(100 / 3);
    expect(stats.currentStreak).toBe(2);
    expect(stats.bestStreak).toBe(2);
    expect(stats.series).toHaveLength(7);
    expect(stats.series.at(-1)).toMatchObject({ scheduled: 0, completed: 0, percentage: null });
  });
  it('uses selected historical cutoff, giving grace only to the actual current day', () => {
    const habit = makeHabit();
    const checks = makeChecks('2026-12-10', '2026-12-11');
    expect(getHabitStats(habit, checks, 'week', '2026-12-10', '2026-12-12').currentStreak).toBe(1);
    expect(getHabitStats(habit, checks, 'week', '2026-12-09', '2026-12-12').currentStreak).toBe(0);
    expect(getHabitStats(habit, checks, 'week', '2026-12-12', '2026-12-13').currentStreak).toBe(0);
  });
  it('does not break a streak on unplanned weekends', () => {
    const habit = makeHabit({ kind: 'weekdays', days: [1, 3, 5] });
    const stats = getHabitStats(
      habit,
      makeChecks('2026-12-07', '2026-12-09', '2026-12-11'),
      'week',
      '2026-12-13',
      '2026-12-13',
    );
    expect(stats.currentStreak).toBe(3);
    expect(stats.percentage).toBe(100);
  });
  it('uses schedule history in the denominator and groups annual chart into 12 months', () => {
    const initial = makeHabit();
    const habit = reviseHabit(
      initial,
      draft(initial, { kind: 'weekdays', days: [1] }),
      '2026-12-10',
      now,
    );
    const stats = getHabitStats(
      habit,
      makeChecks('2026-12-07', '2026-12-08', '2026-12-09'),
      'year',
      '2026-12-12',
      '2026-12-12',
    );
    expect(stats.scheduled).toBe(3);
    expect(stats.percentage).toBe(100);
    expect(stats.series).toHaveLength(12);
    expect(stats.series[11]).toMatchObject({ key: '2026-12', scheduled: 3, completed: 3 });
  });
  it('shows no percentage when no opportunities exist', () => {
    const stats = getHabitStats(
      makeHabit({ kind: 'daily' }, '2027-01-01'),
      [],
      'month',
      '2026-12-12',
      '2026-12-12',
    );
    expect(stats.scheduled).toBe(0);
    expect(stats.percentage).toBeNull();
    expect(stats.currentStreak).toBe(0);
  });
  it('handles centuries of history arithmetically rather than iterating every day', () => {
    const stats = getHabitStats(
      makeHabit({ kind: 'daily' }, '0001-01-01'),
      makeChecks('2026-12-11', '2026-12-12'),
      'week',
      '2026-12-12',
      '2026-12-12',
    );
    expect(stats.currentStreak).toBe(2);
    expect(stats.bestStreak).toBe(2);
    expect(stats.scheduled).toBe(6);
  });
});
