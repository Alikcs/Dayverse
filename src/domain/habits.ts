import { z } from 'zod';
import { isValidTimeZone } from './profile';
import {
  dayNumber,
  dateFromDayNumber,
  descriptionSchema,
  getPeriodBounds,
  localDateSchema,
  titleSchema,
  weekdayOf,
} from './calendar';
import type {
  Habit,
  HabitCheck,
  HabitDraft,
  HabitSchedule,
  HabitStats,
  StatPeriod,
} from './models';
export type {
  Habit,
  HabitCheck,
  HabitDraft,
  HabitSchedule,
  HabitScheduleVersion,
  HabitStats,
  HabitStatsPoint,
  StatPeriod,
} from './models';

export const habitScheduleSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('daily') }).strict(),
  z
    .object({
      kind: z.literal('weekdays'),
      days: z
        .array(
          z.union([
            z.literal(1),
            z.literal(2),
            z.literal(3),
            z.literal(4),
            z.literal(5),
            z.literal(6),
            z.literal(7),
          ]),
        )
        .min(1, 'Выберите хотя бы один день недели')
        .max(7)
        .refine((days) => new Set(days).size === days.length, 'Дни недели не должны повторяться'),
    })
    .strict(),
  z
    .object({
      kind: z.literal('everyNDays'),
      interval: z
        .number()
        .int()
        .min(1, 'Интервал должен быть не меньше 1')
        .max(365, 'Интервал: не больше 365 дней'),
      anchor: localDateSchema,
    })
    .strict(),
]);
export const habitDraftSchema = z
  .object({
    title: titleSchema,
    description: descriptionSchema,
    color: z.enum(['violet', 'blue', 'teal', 'rose']),
    startDate: localDateSchema,
    schedule: habitScheduleSchema,
  })
  .strict();
export const habitSchema = z
  .object({
    id: z.string().uuid(),
    title: titleSchema,
    description: descriptionSchema,
    color: z.enum(['violet', 'blue', 'teal', 'rose']),
    startDate: localDateSchema,
    scheduleVersions: z
      .array(z.object({ effectiveFrom: localDateSchema, schedule: habitScheduleSchema }).strict())
      .min(1)
      .max(5000),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .strict()
  .superRefine((habit, context) => {
    if (habit.scheduleVersions[0]?.effectiveFrom !== habit.startDate)
      context.addIssue({
        code: 'custom',
        message: 'Первое расписание должно начинаться в дату начала привычки',
      });
    for (let index = 1; index < habit.scheduleVersions.length; index++) {
      if (
        habit.scheduleVersions[index].effectiveFrom <=
        habit.scheduleVersions[index - 1].effectiveFrom
      )
        context.addIssue({
          code: 'custom',
          message: 'Версии расписания должны идти по возрастанию без повторов',
        });
    }
  });
export const habitCheckSchema = z
  .object({
    habitId: z.string().uuid(),
    date: localDateSchema,
    completedAt: z.string().datetime(),
    timeZoneAtCompletion: z
      .string()
      .refine(isValidTimeZone, 'Неизвестный часовой пояс отметки')
      .optional(),
  })
  .strict();

export function validateHabitDraft(draft: HabitDraft): HabitDraft {
  const parsed = habitDraftSchema.safeParse(draft);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Проверьте привычку');
  return parsed.data;
}

export function reviseHabit(
  habit: Habit,
  draft: HabitDraft,
  today: string,
  now: string,
  checks: readonly HabitCheck[] = [],
): Habit {
  const valid = validateHabitDraft(draft);
  if (valid.startDate !== habit.startDate)
    throw new Error('Дата начала существующей привычки не меняется: это сохраняет историю');
  const protectedDate = checks
    .filter((check) => check.habitId === habit.id && check.date >= today)
    .reduce<string | null>(
      (latest, check) => (latest === null || check.date > latest ? check.date : latest),
      null,
    );
  const changeDate = protectedDate ? dateFromDayNumber(dayNumber(protectedDate) + 1) : today;
  const effectiveFrom = changeDate > habit.startDate ? changeDate : habit.startDate;
  const currentSchedule = getHabitSchedule(habit, effectiveFrom);
  const same =
    JSON.stringify(normalizeSchedule(currentSchedule!)) ===
    JSON.stringify(normalizeSchedule(valid.schedule));
  const versions = same
    ? habit.scheduleVersions
    : [
        ...habit.scheduleVersions.filter((version) => version.effectiveFrom < effectiveFrom),
        { effectiveFrom, schedule: normalizeSchedule(valid.schedule) },
      ];
  return {
    ...habit,
    title: valid.title,
    description: valid.description,
    color: valid.color,
    scheduleVersions: versions,
    updatedAt: now,
  };
}

export function normalizeSchedule(schedule: HabitSchedule): HabitSchedule {
  return schedule.kind === 'weekdays'
    ? { kind: 'weekdays', days: [...schedule.days].sort((a, b) => a - b) }
    : { ...schedule };
}

function versionIndex(habit: Habit, date: string): number {
  let low = 0;
  let high = habit.scheduleVersions.length - 1;
  let result = -1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    if (habit.scheduleVersions[middle].effectiveFrom <= date) {
      result = middle;
      low = middle + 1;
    } else high = middle - 1;
  }
  return result;
}

export function getHabitSchedule(habit: Habit, date: string): HabitSchedule | null {
  if (date < habit.startDate) return null;
  return habit.scheduleVersions[versionIndex(habit, date)]?.schedule ?? null;
}

export function isHabitScheduled(habit: Habit, date: string): boolean {
  const schedule = getHabitSchedule(habit, date);
  if (!schedule) return false;
  if (schedule.kind === 'daily') return true;
  if (schedule.kind === 'weekdays')
    return schedule.days.includes(weekdayOf(date) as 1 | 2 | 3 | 4 | 5 | 6 | 7);
  const difference = dayNumber(date) - dayNumber(schedule.anchor);
  return difference >= 0 && difference % schedule.interval === 0;
}

export function isHabitCompleted(
  checks: readonly HabitCheck[],
  habitId: string,
  date: string,
): boolean {
  return checks.some((check) => check.habitId === habitId && check.date === date);
}

export function setHabitCheck(
  habit: Habit,
  checks: readonly HabitCheck[],
  date: string,
  completed: boolean,
  today: string,
  now: string,
  timeZoneAtCompletion?: string,
): HabitCheck[] {
  if (timeZoneAtCompletion !== undefined && !isValidTimeZone(timeZoneAtCompletion))
    throw new Error('Неизвестный часовой пояс отметки');
  if (!localDateSchema.safeParse(date).success) throw new Error('Укажите действительную дату');
  if (date > today) throw new Error('Нельзя отметить выполнение за будущий день');
  if (!isHabitScheduled(habit, date))
    throw new Error('На выбранную дату привычка не запланирована');
  const exists = isHabitCompleted(checks, habit.id, date);
  if (exists === completed) return checks as HabitCheck[];
  return completed
    ? [
        ...checks,
        {
          habitId: habit.id,
          date,
          completedAt: now,
          ...(timeZoneAtCompletion ? { timeZoneAtCompletion } : {}),
        },
      ]
    : checks.filter((check) => check.habitId !== habit.id || check.date !== date);
}

function scheduledInRange(habit: Habit, start: number, end: number): number {
  start = Math.max(start, dayNumber(habit.startDate));
  if (end <= start) return 0;
  let index = Math.max(0, versionIndex(habit, dateFromDayNumber(start)));
  let total = 0;
  for (; index < habit.scheduleVersions.length; index++) {
    const version = habit.scheduleVersions[index];
    const from = Math.max(start, dayNumber(version.effectiveFrom));
    const to = Math.min(
      end,
      index + 1 < habit.scheduleVersions.length
        ? dayNumber(habit.scheduleVersions[index + 1].effectiveFrom)
        : end,
    );
    if (from >= end) break;
    if (to <= from) continue;
    const schedule = version.schedule;
    if (schedule.kind === 'daily') total += to - from;
    else if (schedule.kind === 'everyNDays') {
      const anchor = dayNumber(schedule.anchor);
      const firstIndex = Math.max(0, Math.ceil((from - anchor) / schedule.interval));
      const lastIndex = Math.floor((to - 1 - anchor) / schedule.interval);
      total += Math.max(0, lastIndex - firstIndex + 1);
    } else {
      const length = to - from;
      total += Math.floor(length / 7) * schedule.days.length;
      const firstWeekday = weekdayOf(dateFromDayNumber(from));
      for (let remainder = 0; remainder < length % 7; remainder++) {
        if (
          schedule.days.includes(
            (((firstWeekday - 1 + remainder) % 7) + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7,
          )
        )
          total++;
      }
    }
  }
  return total;
}

export function getHabitStats(
  habit: Habit,
  checks: readonly HabitCheck[],
  period: StatPeriod,
  selectedDate: string,
  today: string,
): HabitStats {
  const bounds = getPeriodBounds(period, selectedDate);
  const periodStart = dayNumber(bounds.start);
  const periodEnd = dayNumber(bounds.endExclusive);
  const todayDay = dayNumber(today);
  const cutoff = Math.min(dayNumber(selectedDate), todayDay);
  const completedDays = [
    ...new Set(
      checks
        .filter(
          (check) =>
            check.habitId === habit.id &&
            check.date <= today &&
            isHabitScheduled(habit, check.date),
        )
        .map((check) => dayNumber(check.date)),
    ),
  ].sort((a, b) => a - b);
  const completedSet = new Set(completedDays);
  const percentage = (done: number, total: number) => (total ? (done / total) * 100 : null);
  const scheduled = scheduledInRange(habit, periodStart, Math.min(periodEnd, todayDay + 1));
  const completed = completedDays.filter((day) => day >= periodStart && day < periodEnd).length;
  const series: HabitStats['series'] = [];
  if (period === 'year') {
    for (let month = 1; month <= 12; month++) {
      const start = `${selectedDate.slice(0, 4)}-${String(month).padStart(2, '0')}-01`;
      const interval = getPeriodBounds('month', start);
      const from = dayNumber(interval.start),
        to = dayNumber(interval.endExclusive);
      const available = scheduledInRange(habit, from, Math.min(to, todayDay + 1));
      const done = completedDays.filter((day) => day >= from && day < to).length;
      series.push({
        key: start.slice(0, 7),
        scheduled: available,
        completed: done,
        percentage: percentage(done, available),
      });
    }
  } else {
    for (let day = periodStart; day < periodEnd; day++) {
      const available = day <= todayDay ? scheduledInRange(habit, day, day + 1) : 0;
      const done = completedSet.has(day) ? 1 : 0;
      series.push({
        key: dateFromDayNumber(day),
        scheduled: available,
        completed: done,
        percentage: percentage(done, available),
      });
    }
  }
  let previous: number | null = null,
    streak = 0,
    bestStreak = 0;
  for (const day of completedDays) {
    if (day > cutoff) break;
    streak = previous !== null && scheduledInRange(habit, previous + 1, day) === 0 ? streak + 1 : 1;
    bestStreak = Math.max(bestStreak, streak);
    previous = day;
  }
  const graceEnd = cutoff === todayDay && !completedSet.has(todayDay) ? todayDay : cutoff + 1;
  const currentStreak =
    previous !== null && scheduledInRange(habit, previous + 1, graceEnd) === 0 ? streak : 0;
  return {
    scheduled,
    completed,
    percentage: percentage(completed, scheduled),
    currentStreak,
    bestStreak,
    periodStart: bounds.start,
    periodEndExclusive: bounds.endExclusive,
    series,
  };
}
