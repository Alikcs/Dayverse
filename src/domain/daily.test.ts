import { describe, expect, it } from 'vitest';
import {
  dailyResultSchema,
  drawDailyTarot,
  ensureDailyResult,
  getHoroscope,
  getQuote,
  getTarotCard,
  HOROSCOPES,
  QUOTES,
  rollDailyDice,
  TAROT_CARDS,
  ZODIAC_SIGNS,
} from './daily';
import { getZodiac } from './profile';

const installationId = 'a4d25b7f-ecdf-4b99-949a-78c95c21f55f';
const date = '2026-12-12';
const now = '2026-12-12T10:00:00.000Z';

describe('daily entertainment', () => {
  it('creates only a stable quote before the user requests other results', () => {
    const result = ensureDailyResult(undefined, date, installationId);
    expect(result).toEqual({
      date,
      contentVersion: 1,
      quoteId: expect.any(String),
      horoscopes: [],
      tarot: null,
      dice: null,
    });
    expect(getQuote(result.quoteId)).toBeDefined();
    expect(ensureDailyResult(undefined, date, installationId)).toEqual(result);
    expect(ensureDailyResult(result, date, installationId)).toBe(result);
  });

  it('uses the date and installation for reproducible variety without needing today', () => {
    const dates = ['0001-01-01', '2024-02-29', '2026-12-11', '2026-12-12', '9999-12-31'];
    const quotes = dates.map((day) => ensureDailyResult(undefined, day, installationId).quoteId);
    expect(new Set(quotes).size).toBeGreaterThan(1);
    expect(quotes).toEqual(
      dates.map((day) => ensureDailyResult(undefined, day, installationId).quoteId),
    );
    expect(quotes).not.toEqual(
      dates.map(
        (day) => ensureDailyResult(undefined, day, '733c1347-569d-4414-9f35-df1cbbac69be').quoteId,
      ),
    );
    for (const invalid of ['2025-02-29', '2026-13-01', '2026-1-01', '0000-01-01', ''])
      expect(() => ensureDailyResult(undefined, invalid, installationId)).toThrow('дату');
  });

  it('keeps each requested sign and every prior result when adding another horoscope', () => {
    const first = ensureDailyResult(undefined, date, installationId, 'aries');
    const played = rollDailyDice(drawDailyTarot(first, 0.3, now), 0.7, now);
    const next = ensureDailyResult(played, date, installationId, 'pisces');
    expect(next.quoteId).toBe(first.quoteId);
    expect(next.horoscopes[0]).toEqual(first.horoscopes[0]);
    expect(next.horoscopes.map((item) => item.signId)).toEqual(['aries', 'pisces']);
    expect(next.tarot).toBe(played.tarot);
    expect(next.dice).toBe(played.dice);
    expect(played.horoscopes).toHaveLength(1);
    expect(ensureDailyResult(next, date, installationId, 'aries')).toBe(next);
    expect(ensureDailyResult(next, date, installationId, null)).toBe(next);
    expect(ensureDailyResult(undefined, date, installationId, 'pisces').horoscopes[0]).toEqual(
      next.horoscopes[1],
    );
    const allSigns = ZODIAC_SIGNS.map(
      (sign) => ensureDailyResult(undefined, date, installationId, sign.id).horoscopes[0].textId,
    );
    expect(new Set(allSigns).size).toBeGreaterThan(1);
    expect(allSigns.every((id) => getHoroscope(id) !== undefined)).toBe(true);
    expect(() => ensureDailyResult(first, '2026-12-13', installationId)).toThrow('Дата');
    expect(() => ensureDailyResult(first, date, installationId, 'unknown')).toThrow('знак');
  });

  it('uses the same twelve sign IDs and labels as the profile zodiac', () => {
    const birthdays = [
      '2000-03-21',
      '2000-04-20',
      '2000-05-21',
      '2000-06-21',
      '2000-07-23',
      '2000-08-23',
      '2000-09-23',
      '2000-10-23',
      '2000-11-22',
      '2000-12-22',
      '2000-01-20',
      '2000-02-19',
    ];
    expect(birthdays.map(getZodiac)).toEqual(ZODIAC_SIGNS);
  });

  it('draws every supported tarot card and keeps the first draw forever for that date', () => {
    const empty = ensureDailyResult(undefined, date, installationId);
    const cards = TAROT_CARDS.map(
      (_, index) => drawDailyTarot(empty, (index + 0.5) / TAROT_CARDS.length, now).tarot?.cardId,
    );
    expect(cards).toEqual(TAROT_CARDS.map((card) => card.id));
    const first = drawDailyTarot(empty, 0, now);
    const repeat = drawDailyTarot(first, 1 - Number.EPSILON, '2026-12-13T10:00:00.000Z');
    expect(repeat).toBe(first);
    expect(first.tarot?.drawnAt).toBe(now);
    expect(empty.tarot).toBeNull();
    expect(ensureDailyResult(undefined, '2026-12-13', installationId).tarot).toBeNull();
  });

  it('allows all six dice faces, repeated values and independently counted explicit rolls', () => {
    const empty = ensureDailyResult(undefined, date, installationId);
    expect(
      [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 1 - Number.EPSILON].map(
        (unit) => rollDailyDice(empty, unit, now).dice?.value,
      ),
    ).toEqual([1, 2, 3, 4, 5, 6]);
    const first = rollDailyDice(empty, 0.4, now);
    const second = rollDailyDice(first, 0.4, '2026-12-12T11:00:00.000Z');
    expect(second.dice).toEqual({ value: 3, rollCount: 2, rolledAt: '2026-12-12T11:00:00.000Z' });
    expect(first.dice?.rollCount).toBe(1);
    expect(empty.dice).toBeNull();
    expect(ensureDailyResult(undefined, '2026-12-13', installationId).dice).toBeNull();
  });

  it('rejects invalid randomness, timestamps and an overflowing dice counter', () => {
    const empty = ensureDailyResult(undefined, date, installationId);
    for (const invalid of [-1, 1, NaN, Infinity]) {
      expect(() => drawDailyTarot(empty, invalid, now)).toThrow('Случайное');
      expect(() => rollDailyDice(empty, invalid, now)).toThrow('Случайное');
    }
    expect(() => drawDailyTarot(empty, 0, 'tomorrow')).toThrow('время');
    expect(() => rollDailyDice(empty, 0, 'tomorrow')).toThrow('время');
    expect(() =>
      rollDailyDice(
        {
          ...empty,
          dice: { value: 1, rollCount: Number.MAX_SAFE_INTEGER, rolledAt: now },
        },
        0,
        now,
      ),
    ).toThrow('предельное');
  });

  it('has unique stable IDs and never fabricates unknown content', () => {
    for (const items of [QUOTES, HOROSCOPES, TAROT_CARDS, ZODIAC_SIGNS])
      expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
    expect(getQuote('unknown')).toBeUndefined();
    expect(getHoroscope('unknown')).toBeUndefined();
    expect(getTarotCard('unknown')).toBeUndefined();
    const played = rollDailyDice(
      drawDailyTarot(ensureDailyResult(undefined, date, installationId, 'aries'), 0.5, now),
      0.5,
      now,
    );
    expect(dailyResultSchema.safeParse(played).success).toBe(true);
  });
});
