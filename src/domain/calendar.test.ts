import { describe, expect, it } from 'vitest';
import {
  getMonthGrid,
  getPeriodBounds,
  shiftDate,
  validateEventDraft,
  weekdayOf,
} from './calendar';

describe('calendar day arithmetic', () => {
  it('moves through leap days, month ends and low years without host DST', () => {
    expect(shiftDate('2024-02-28', 1)).toBe('2024-02-29');
    expect(shiftDate('2025-02-28', 1)).toBe('2025-03-01');
    expect(shiftDate('2026-01-01', -1)).toBe('2025-12-31');
    expect(shiftDate('0099-12-31', 1)).toBe('0100-01-01');
    expect(() => shiftDate('2026-02-30', 1)).toThrow('дата');
    expect(() => shiftDate('2026-12-12', Number.MAX_SAFE_INTEGER)).toThrow('диапазона');
  });
  it('returns Monday-based 6-week grids including neighbouring dates', () => {
    const grid = getMonthGrid(2026, 12);
    expect(grid).toHaveLength(42);
    expect(grid[0]).toBe('2026-11-30');
    expect(weekdayOf(grid[0])).toBe(1);
    expect(grid.at(-1)).toBe('2027-01-10');
    expect(getMonthGrid(1, 1)[0]).toBe('0001-01-01');
    expect(getMonthGrid(9999, 12).at(-1)).toMatch(/^10000-/);
  });
  it('returns half-open periods across a year boundary', () => {
    expect(getPeriodBounds('week', '2027-01-01')).toEqual({
      start: '2026-12-28',
      endExclusive: '2027-01-04',
    });
    expect(getPeriodBounds('month', '2024-02-10')).toEqual({
      start: '2024-02-01',
      endExclusive: '2024-03-01',
    });
    expect(getPeriodBounds('year', '2026-12-12')).toEqual({
      start: '2026-01-01',
      endExclusive: '2027-01-01',
    });
  });
  it('validates events instead of normalizing impossible dates and times', () => {
    const draft = {
      title: '  Прогулка  ',
      description: 'Парк\nУ озера',
      date: '2026-12-12',
      time: '09:30',
    };
    expect(validateEventDraft(draft).title).toBe('Прогулка');
    expect(() => validateEventDraft({ ...draft, title: '  ' })).toThrow('название');
    expect(() => validateEventDraft({ ...draft, time: '24:00' })).toThrow('Время');
    expect(() => validateEventDraft({ ...draft, date: '2026-02-30' })).toThrow('дату');
  });
});
