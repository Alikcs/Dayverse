import { describe, expect, it } from 'vitest';
import { getAge, getToday, getZodiac, parseLocalDate } from './profile';

describe('local profile dates', () => {
  it('validates Gregorian dates without Date UTC year shortcuts', () => {
    expect(parseLocalDate('2000-02-29')).toEqual({ year: 2000, month: 2, day: 29 });
    expect(parseLocalDate('1900-02-29')).toBeNull();
    expect(parseLocalDate('2026-04-31')).toBeNull();
    expect(parseLocalDate('0000-01-01')).toBeNull();
    expect(parseLocalDate('2026-1-01')).toBeNull();
  });

  it('calculates age before and after the birthday', () => {
    expect(getAge('2000-12-10', '2026-12-09')).toBe(25);
    expect(getAge('2000-12-10', '2026-12-10')).toBe(26);
    expect(getAge('2027-01-01', '2026-12-09')).toBeNull();
    expect(getAge(null, '2026-12-09')).toBeNull();
  });

  it('uses March 1 for a leap birthday in a non-leap year', () => {
    expect(getAge('2000-02-29', '2025-02-28')).toBe(24);
    expect(getAge('2000-02-29', '2025-03-01')).toBe(25);
  });

  it('derives today in the selected time zone instead of the host time zone', () => {
    const instant = new Date('2026-12-08T22:30:00Z');
    expect(getToday('Europe/Moscow', instant)).toBe('2026-12-09');
    expect(getToday('America/New_York', instant)).toBe('2026-12-08');
  });

  it('handles zodiac year wrap and transition boundaries', () => {
    expect(getZodiac('2000-01-01')?.id).toBe('capricorn');
    expect(getZodiac('2000-01-19')?.id).toBe('capricorn');
    expect(getZodiac('2000-01-20')?.id).toBe('aquarius');
    expect(getZodiac('2000-03-20')?.id).toBe('pisces');
    expect(getZodiac('2000-03-21')?.id).toBe('aries');
    expect(getZodiac('2000-12-22')?.id).toBe('capricorn');
    expect(getZodiac('2000-02-30')).toBeNull();
  });
});
