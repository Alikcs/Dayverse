import { z } from 'zod';
import { parseLocalDate } from './profile';
import type { EventDraft, StatPeriod } from './models';
export type { CalendarEvent, EventDraft, LocalDate, StatPeriod } from './models';

export const localDateSchema = z
  .string()
  .refine((value) => parseLocalDate(value) !== null, 'Укажите действительную дату');
export const titleSchema = z
  .string()
  .trim()
  .min(1, 'Введите название')
  .max(120, 'Название: не больше 120 символов')
  .refine(
    (value) => !/[\u0000-\u001f\u007f]/.test(value),
    'Название содержит недопустимые символы',
  );
export const descriptionSchema = z
  .string()
  .trim()
  .max(2000, 'Описание: не больше 2000 символов')
  .refine(
    (value) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value),
    'Описание содержит недопустимые символы',
  );
export const eventDraftSchema = z
  .object({
    title: titleSchema,
    description: descriptionSchema,
    date: localDateSchema,
    time: z
      .string()
      .regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Время должно быть в формате ЧЧ:ММ')
      .nullable(),
  })
  .strict();
export const eventSchema = eventDraftSchema.extend({
  id: z.string().uuid(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export function validateEventDraft(draft: EventDraft): EventDraft {
  const parsed = eventDraftSchema.safeParse(draft);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Проверьте событие');
  return parsed.data;
}

export function dayNumber(date: string): number {
  const parsed = date.startsWith('10000-')
    ? (() => {
        const tail = parseLocalDate(`2000-${date.slice(6)}`);
        return tail ? { ...tail, year: 10000 } : null;
      })()
    : parseLocalDate(date);
  // An exclusive period endpoint may be the first day after the last supported year.
  if (!parsed) throw new Error('Некорректная дата');
  const value = new Date(0);
  value.setUTCFullYear(parsed?.year ?? 10000, parsed ? parsed.month - 1 : 0, parsed?.day ?? 1);
  value.setUTCHours(0, 0, 0, 0);
  return value.getTime() / 86_400_000;
}

export function dateFromDayNumber(day: number): string {
  const value = new Date(day * 86_400_000);
  const year = value.getUTCFullYear();
  if (!Number.isFinite(value.getTime()) || year < 1 || year > 10000)
    throw new Error('Дата вне поддерживаемого диапазона');
  return `${String(year).padStart(4, '0')}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`;
}

export function shiftDate(date: string, days: number): string {
  if (!Number.isSafeInteger(days)) throw new Error('Смещение даты должно быть целым числом');
  return dateFromDayNumber(dayNumber(date) + days);
}

export function weekdayOf(date: string): number {
  const day = new Date(dayNumber(date) * 86_400_000).getUTCDay();
  return day === 0 ? 7 : day;
}

export function getMonthGrid(year: number, month: number): string[] {
  if (
    !Number.isInteger(year) ||
    year < 1 ||
    year > 9999 ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  )
    throw new Error('Некорректный месяц или год');
  const first = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`;
  const start = dayNumber(first) - weekdayOf(first) + 1;
  return Array.from({ length: 42 }, (_, index) => dateFromDayNumber(start + index));
}

export function getPeriodBounds(
  period: StatPeriod,
  date: string,
): { start: string; endExclusive: string } {
  const parsed = parseLocalDate(date);
  if (!parsed) throw new Error('Некорректная дата периода');
  if (period === 'week') {
    const start = shiftDate(date, 1 - weekdayOf(date));
    return { start, endExclusive: shiftDate(start, 7) };
  }
  const year = String(parsed.year).padStart(4, '0');
  if (period === 'year')
    return {
      start: `${year}-01-01`,
      endExclusive: `${String(parsed.year + 1).padStart(4, '0')}-01-01`,
    };
  if (period !== 'month') throw new Error('Неизвестный период');
  const start = `${year}-${String(parsed.month).padStart(2, '0')}-01`;
  const next = new Date(dayNumber(start) * 86_400_000);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { start, endExclusive: dateFromDayNumber(next.getTime() / 86_400_000) };
}
